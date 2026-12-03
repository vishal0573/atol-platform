import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailAccount, Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailIngestService } from './email-ingest.service';
import { EmailTriageService } from './email-triage.service';
import { MailProviderError } from './providers/mail-provider';
import { MailProviders } from './providers/mail-providers';

export interface SyncStats {
  fetched: number;
  created: number;
  skipped: number;
  threads: number;
  status: 'OK' | 'RECONNECT_NEEDED' | 'ERROR' | 'SKIPPED';
}

const LOCK_SEC = 300;

/**
 * Mailbox sync (ATOL-501, doc 05 section 2.2): one poll per account, serialised by a Redis lock, idempotent on the provider
 * message id. A rejected token flips the mailbox to RECONNECT_NEEDED and alerts the administrators; existing threads stay
 * readable. Rate limits back the account off (the polling interval grows from 90 s to 300 s).
 */
@Injectable()
export class EmailSyncService {
  private readonly logger = new Logger(EmailSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: MailProviders,
    private readonly ingest: EmailIngestService,
    private readonly triage: EmailTriageService,
    private readonly redis: RedisService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService<Env, true>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /** Accounts due for a poll now (interval from env, longer after rate limiting). */
  async pollDue(now = new Date()): Promise<number> {
    if (!(await this.settings.get('channel.email.enabled'))) return 0;
    const interval = this.config.get('EMAIL_POLL_INTERVAL_SEC', { infer: true }) * 1000;
    const accounts = await this.prisma.emailAccount.findMany({
      where: { isActive: true, status: 'CONNECTED' },
    });
    let n = 0;
    for (const a of accounts) {
      // a mailbox whose provider is not configured (no credentials yet) is simply not polled
      try {
        this.providers.forAccount(a);
      } catch {
        continue;
      }
      const backoff = Number(
        (await this.redis.cache.get(`email:backoff:${a.id}`).catch(() => null)) ?? 0,
      );
      const wait = Math.max(interval, backoff);
      if (a.lastSyncAt && now.getTime() - a.lastSyncAt.getTime() < wait) continue;
      await this.syncAccount(a.id).catch((e) =>
        this.logger.error(`sync ${a.address}: ${String(e)}`),
      );
      n++;
    }
    return n;
  }

  async syncAccount(accountId: string): Promise<SyncStats> {
    const stats: SyncStats = { fetched: 0, created: 0, skipped: 0, threads: 0, status: 'OK' };
    const lock = `email:sync:${accountId}`;
    const got = await this.redis.cache.set(lock, '1', 'EX', LOCK_SEC, 'NX').catch(() => 'OK');
    if (!got) return { ...stats, status: 'SKIPPED' };
    try {
      const account = await this.prisma.emailAccount.findUnique({ where: { id: accountId } });
      if (!account || !account.isActive || account.status === 'DISCONNECTED')
        return { ...stats, status: 'SKIPPED' };
      if (!(await this.settings.get('channel.email.enabled')))
        return { ...stats, status: 'SKIPPED' };
      const provider = this.providers.forAccount(account);
      const days = await this.settings.get('email.initialSyncDays');
      const cursor = (account.syncCursor ?? null) as Record<string, unknown> | null;
      let result;
      try {
        result = await provider.fetchNew(account, cursor, days);
      } catch (e) {
        return await this.fail(account, e);
      }
      stats.fetched = result.messages.length;
      const touched = new Set<string>();
      const fresh: string[] = [];
      for (const raw of result.messages) {
        const r = await this.ingest.ingest(account, raw);
        if (r.skipped) stats.skipped++;
        else {
          stats.created++;
          if (r.threadId) touched.add(r.threadId);
          if (r.createdThread && r.threadId) fresh.push(r.threadId);
        }
      }
      stats.threads = touched.size;
      for (const id of result.deletedProviderIds) await this.markDeleted(account.id, id);
      await this.prisma.emailAccount.update({
        where: { id: account.id },
        data: {
          syncCursor: result.cursor as Prisma.InputJsonValue,
          lastSyncAt: new Date(),
          lastSyncError: null,
          initialSyncDone: true,
        },
      });
      await this.redis.cache.del(`email:backoff:${account.id}`).catch(() => null);
      // classification never blocks or fails the sync
      for (const id of fresh)
        await this.triage.run(id).catch((e) => this.logger.warn(`triage ${id}: ${String(e)}`));
      return stats;
    } finally {
      await this.redis.cache.del(lock).catch(() => null);
    }
  }

  private async markDeleted(accountId: string, providerMsgId: string): Promise<void> {
    const m = await this.prisma.emailMessage.findUnique({
      where: { accountId_providerMsgId: { accountId, providerMsgId } },
      select: { threadId: true },
    });
    if (!m) return;
    await this.prisma.emailThread.update({
      where: { id: m.threadId },
      data: { deletedAtSource: new Date() },
    });
  }

  private async fail(account: EmailAccount, e: unknown): Promise<SyncStats> {
    const err = e as MailProviderError;
    const base = { fetched: 0, created: 0, skipped: 0, threads: 0 };
    if (err instanceof MailProviderError && err.code === 'RATE_LIMIT') {
      await this.redis.cache
        .set(`email:backoff:${account.id}`, String(300_000), 'EX', 900)
        .catch(() => null);
      return { ...base, status: 'ERROR' };
    }
    const reconnect = err instanceof MailProviderError && err.code === 'AUTH';
    await this.prisma.emailAccount.update({
      where: { id: account.id },
      data: {
        lastSyncError: String(err.message ?? e).slice(0, 500),
        ...(reconnect ? { status: 'RECONNECT_NEEDED' as const } : {}),
      },
    });
    if (reconnect) {
      await this.audit.record({
        action: 'UPDATE',
        entity: 'EmailAccount',
        entityId: account.id,
        actorRole: 'SYSTEM',
        before: { status: account.status },
        after: { status: 'RECONNECT_NEEDED', action: 'sync_auth_failed' },
      });
      await this.notifications.notify(
        { roles: ['ADMIN'] },
        {
          type: 'email.account',
          titleKey: 'notif.email.account.title',
          bodyKey: 'notif.email.account.body',
          params: { address: account.address, reason: 'reconnect needed' },
          severity: 'CRITICAL',
          entityType: 'EmailAccount',
          entityId: account.id,
          deepLink: '/settings/email',
          dedupeKey: `email:reconnect:${account.id}`,
        },
      );
    }
    this.logger.warn(`sync ${account.address} failed: ${err.message}`);
    return { ...base, status: reconnect ? 'RECONNECT_NEEDED' : 'ERROR' };
  }
}
