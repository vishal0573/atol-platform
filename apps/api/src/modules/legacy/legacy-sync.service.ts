import { createHash, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { LegacySyncLog, Prisma, SyncDirection, SyncMode, SyncStatus } from '@prisma/client';
import { format } from 'date-fns';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TimersService } from '../requirements/timers.service';
import { readCsv, writeCsv } from './legacy-csv';
import { GatewayError, LegacyGateway } from './legacy-gateway';
import { ApplyResult, LegacyInboundService, RowError } from './legacy-inbound.service';
import { LegacyOutboundService } from './legacy-outbound.service';
import { LegacyTokensService } from './legacy-tokens.service';
import {
  CSV_COLUMNS,
  INBOUND_ENTITIES,
  InboundEntity,
  isInbound,
  isOutbound,
  LEGACY_JOB_ATTEMPTS,
  MAX_LOGGED_ERRORS,
  OUTBOUND_ENTITIES,
  OutboundEntity,
} from './legacy.constants';
import { LegacyConfig } from './legacy.config';
import { LIST_CAP } from '../../common/dto/query-caps';

/** A failure that another attempt cannot fix (bad file, bad configuration): no retries, straight to FAILED and the alert. */
export class NonRetryable extends Error {}

interface RunOutcome extends ApplyResult {
  cursor?: string | null;
  fileName?: string | null;
  /** FILE inbound: how the file ended (moved to processed or rejected). */
  rejectFile?: boolean;
}

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/;
const FILE_PATTERN = new RegExp(`^(${INBOUND_ENTITIES.join('|')})_[A-Za-z0-9._-]+\\.csv$`, 'i');
const MAX_PAGES = 20;
const QUEUE_WAIT_MS = 5000;

/**
 * Scheduled and manual legacy syncs (ATOL-625/627). Every run is one `legacy_sync_logs` row keyed by `runKey`, so a replayed
 * job or a repeated tick never creates a second run. A failing run is retried 3 times (delays from settings, 1/5/15 min),
 * each retry a delayed BullMQ job with a deterministic id; after the last one the run is FAILED and the administrators are
 * alerted once (dedupe key per entity). Row-level problems do not retry: they make the run PARTIAL or FAILED with the rows listed.
 */
@Injectable()
export class LegacySyncService implements OnModuleInit {
  private readonly logger = new Logger(LegacySyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cfg: LegacyConfig,
    private readonly settings: SettingsService,
    private readonly timers: TimersService,
    private readonly notifications: NotificationsService,
    private readonly gateway: LegacyGateway,
    private readonly inbound: LegacyInboundService,
    private readonly outbound: LegacyOutboundService,
    private readonly tokens: LegacyTokensService,
  ) {}

  onModuleInit(): void {
    this.timers.register('legacy-run', (p) =>
      this.execute(String(p['logId']), Number(p['attempt'] ?? 1)).then(() => undefined),
    );
    this.timers.register('legacy-tick', () => this.tick().then(() => undefined));
  }

  // ------------------------------------------------------------------ runs

  /** Creates the run row, or returns the existing one for the same `runKey` (idempotent). */
  async createRun(input: {
    entity: string;
    direction: SyncDirection;
    mode: SyncMode;
    trigger: 'SCHEDULE' | 'MANUAL' | 'RETRY' | 'LEGACY_PUSH' | 'FILE_DROP';
    runKey: string;
    fileName?: string | null;
    retryOfId?: string | null;
    createdBy?: string | null;
  }): Promise<LegacySyncLog> {
    const existing = await this.prisma.legacySyncLog.findUnique({
      where: { runKey: input.runKey },
    });
    if (existing) return existing;
    try {
      return await this.prisma.legacySyncLog.create({
        data: {
          entity: input.entity,
          direction: input.direction,
          mode: input.mode,
          status: 'RUNNING',
          trigger: input.trigger,
          maxAttempts: LEGACY_JOB_ATTEMPTS,
          runKey: input.runKey,
          fileName: input.fileName ?? null,
          retryOfId: input.retryOfId ?? null,
          createdBy: input.createdBy ?? null,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return this.prisma.legacySyncLog.findUniqueOrThrow({ where: { runKey: input.runKey } });
      }
      throw e;
    }
  }

  /** Queues attempt `attempt` of a run; with no queue available the attempt runs right here so nothing is lost. */
  async enqueue(logId: string, attempt: number, delayMs = 0): Promise<void> {
    const due = new Date(Date.now() + delayMs);
    // a queue that does not answer must not stall the run: the tick sweeps RETRYING rows, so a lost delayed job is picked up
    const ok = await Promise.race([
      this.timers.schedule('legacy-run', { logId, attempt }, `legacy-run-${logId}-${attempt}`, due),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), QUEUE_WAIT_MS).unref()),
    ]);
    if (!ok && delayMs === 0) await this.execute(logId, attempt);
  }

  /** One attempt of a run. Never throws: the outcome is in the log row. Safe to call twice for the same attempt. */
  async execute(logId: string, attempt: number): Promise<SyncStatus | 'SKIPPED'> {
    const log = await this.prisma.legacySyncLog.findUnique({ where: { id: logId } });
    if (!log) return 'SKIPPED';
    // a finished run, or a stale job of an earlier attempt, must not run again
    if (['OK', 'PARTIAL', 'FAILED'].includes(log.status) || attempt < log.attempt) return 'SKIPPED';
    await this.prisma.legacySyncLog.update({
      where: { id: logId },
      data: { status: 'RUNNING', attempt, nextRetryAt: null },
    });
    try {
      const out = await this.run(log);
      const status: SyncStatus =
        out.failed === 0 ? 'OK' : out.ok > 0 ? 'PARTIAL' : out.total === 0 ? 'OK' : 'FAILED';
      await this.prisma.legacySyncLog.update({
        where: { id: logId },
        data: {
          status,
          recordsTotal: out.total,
          recordsOk: out.ok,
          recordsFailed: out.failed,
          cursor: out.cursor ?? log.cursor,
          fileName: out.fileName ?? log.fileName,
          errors: out.errors.length
            ? (out.errors as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
          error: status === 'FAILED' ? 'ALL_ROWS_FAILED' : null,
          finishedAt: new Date(),
        },
      });
      if (status === 'FAILED') await this.alert(log, 'ALL_ROWS_FAILED');
      return status;
    } catch (e) {
      return this.onError(log, attempt, e);
    }
  }

  private async onError(log: LegacySyncLog, attempt: number, e: unknown): Promise<SyncStatus> {
    const permanent =
      e instanceof NonRetryable ||
      e instanceof AppException ||
      (e instanceof GatewayError && !e.retryable);
    const message = e instanceof AppException ? e.code : e instanceof Error ? e.message : String(e);
    const error = message.replace(/[\r\n]+/g, ' ').slice(0, 200);
    if (!permanent && attempt < log.maxAttempts) {
      const delays = (await this.settings.resolve('legacy.retryDelaysMin')).value as number[];
      const delayMs = (delays[attempt - 1] ?? delays.at(-1) ?? 1) * 60_000;
      await this.prisma.legacySyncLog.update({
        where: { id: log.id },
        data: { status: 'RETRYING', error, attempt, nextRetryAt: new Date(Date.now() + delayMs) },
      });
      await this.enqueue(log.id, attempt + 1, delayMs);
      this.logger.warn(
        `legacy run ${log.entity} attempt ${attempt} failed (${error}); retry in ${delayMs / 60_000} min`,
      );
      return 'RETRYING';
    }
    await this.prisma.legacySyncLog.update({
      where: { id: log.id },
      data: { status: 'FAILED', error, finishedAt: new Date(), nextRetryAt: null },
    });
    await this.alert(log, error);
    return 'FAILED';
  }

  /** Tells the administrators once per entity (the notification dedupe key collapses repeats for two minutes). */
  private async alert(log: LegacySyncLog, error: string): Promise<void> {
    await this.audit.record({
      action: 'UPDATE',
      entity: 'LegacySyncLog',
      entityId: log.id,
      actorRole: 'SYSTEM',
      after: { status: 'FAILED', entity: log.entity, error },
    });
    await this.notifications.notify(
      { roles: ['ADMIN'] },
      {
        type: 'legacy.sync_failed',
        titleKey: 'notif.legacy.sync_failed.title',
        bodyKey: 'notif.legacy.sync_failed.body',
        params: { entity: log.entity, error: error.slice(0, 80) },
        severity: 'CRITICAL',
        entityType: 'LegacySyncLog',
        entityId: log.id,
        deepLink: '/integration/legacy',
        dedupeKey: `legacy:failed:${log.entity}:${log.direction}`,
      },
    );
  }

  // ------------------------------------------------------------------ the work

  private async run(log: LegacySyncLog): Promise<RunOutcome> {
    const { entity } = log;
    if (log.direction === 'INBOUND') {
      if (!isInbound(entity)) throw new NonRetryable(`UNKNOWN_ENTITY`);
      return log.mode === 'FILE' ? this.runFileIn(log, entity) : this.runApiIn(log, entity);
    }
    if (!isOutbound(entity)) throw new NonRetryable(`UNKNOWN_ENTITY`);
    return log.mode === 'FILE' ? this.runFileOut(log, entity) : this.runApiOut(log, entity);
  }

  private async lastCursor(entity: string, mode: SyncMode, direction: SyncDirection) {
    const last = await this.prisma.legacySyncLog.findFirst({
      where: { entity, mode, direction, status: { in: ['OK', 'PARTIAL'] }, cursor: { not: null } },
      orderBy: { startedAt: 'desc' },
      select: { cursor: true },
    });
    return last?.cursor ?? null;
  }

  private async runApiIn(log: LegacySyncLog, entity: InboundEntity): Promise<RunOutcome> {
    let cursor = await this.lastCursor(entity, 'API', 'INBOUND');
    const total: RunOutcome = { total: 0, ok: 0, failed: 0, errors: [], cursor };
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await this.gateway.pull(entity, cursor);
      if (res.items.length) merge(total, await this.inbound.apply(entity, res.items));
      cursor = res.nextCursor ?? cursor;
      total.cursor = cursor;
      if (!res.nextCursor || !res.items.length) break;
    }
    void log;
    return total;
  }

  private async runApiOut(log: LegacySyncLog, entity: OutboundEntity): Promise<RunOutcome> {
    const cursor = await this.lastCursor(entity, 'API', 'OUTBOUND');
    const batch = await this.outbound.build(entity, cursor);
    if (batch.rows.length) {
      await this.gateway.push(
        entity,
        batch.rows as Record<string, unknown>[],
        log.runKey ?? log.id,
      );
    }
    return {
      total: batch.rows.length,
      ok: batch.rows.length,
      failed: 0,
      errors: [],
      cursor: batch.cursor,
    };
  }

  private dir(sub: 'outbound' | 'inbound' | 'processed' | 'rejected'): string {
    return join(this.cfg.exchangeDir, sub);
  }

  private async ensureDirs(): Promise<void> {
    for (const d of ['outbound', 'inbound', 'processed', 'rejected'] as const) {
      await fs.mkdir(this.dir(d), { recursive: true });
    }
  }

  private async runFileOut(log: LegacySyncLog, entity: OutboundEntity): Promise<RunOutcome> {
    await this.ensureDirs();
    const cursor = await this.lastCursor(entity, 'FILE', 'OUTBOUND');
    const batch = await this.outbound.build(entity, cursor);
    // a file name made from the run start keeps names monotonic and a retried run overwrites its own file
    const name = log.fileName ?? `${entity}_${format(log.startedAt, 'yyyyMMdd_HHmmss')}.csv`;
    if (!SAFE_NAME.test(name)) throw new NonRetryable('BAD_FILE_NAME');
    const body = await writeCsv(CSV_COLUMNS[entity], batch.rows);
    const tmp = join(this.dir('outbound'), `${name}.tmp`);
    await fs.writeFile(tmp, body);
    await fs.rename(tmp, join(this.dir('outbound'), name));
    await fs.writeFile(
      join(this.dir('outbound'), `${name}.sha256`),
      `${createHash('sha256').update(body).digest('hex')}  ${name}\n`,
    );
    return {
      total: batch.rows.length,
      ok: batch.rows.length,
      failed: 0,
      errors: [],
      cursor: batch.cursor,
      fileName: name,
    };
  }

  private async runFileIn(log: LegacySyncLog, entity: InboundEntity): Promise<RunOutcome> {
    await this.ensureDirs();
    const name = log.fileName;
    if (!name || !SAFE_NAME.test(name) || !FILE_PATTERN.test(name))
      throw new NonRetryable('BAD_FILE_NAME');
    const path = join(this.dir('inbound'), name);
    let body: Buffer;
    try {
      body = await fs.readFile(path);
    } catch {
      throw new NonRetryable('FILE_MISSING');
    }
    // checksum when the sender supplied one (a half-copied file would otherwise import as a short file)
    const sum = await fs.readFile(`${path}.sha256`, 'utf8').catch(() => null);
    if (sum) {
      const want = Buffer.from(sum.trim().split(/\s+/)[0]!.toLowerCase());
      const got = Buffer.from(createHash('sha256').update(body).digest('hex'));
      if (want.length !== got.length || !timingSafeEqual(want, got)) {
        await this.reject(name, [
          { ref: name, code: 'CHECKSUM', message: 'sha256 does not match' },
        ]);
        throw new NonRetryable('CHECKSUM_MISMATCH');
      }
    }
    let out: ApplyResult;
    try {
      const cols = CSV_COLUMNS[entity] as readonly string[];
      const parsed = await readCsv(body, cols, requiredOf(entity));
      out = await this.inbound.apply(
        entity,
        parsed.rows.map((r) => r.values),
      );
    } catch (e) {
      // not a readable file for this entity: no use trying again
      await this.reject(name, [
        {
          ref: name,
          code: 'FILE_INVALID',
          message: e instanceof AppException ? e.code : 'unreadable',
        },
      ]);
      throw new NonRetryable('FILE_INVALID');
    }
    if (out.failed) await this.writeErrors(name, out.errors);
    await fs.rename(
      path,
      join(this.dir(out.ok === 0 && out.failed ? 'rejected' : 'processed'), name),
    );
    await fs.rm(`${path}.sha256`, { force: true });
    return { ...out, fileName: name };
  }

  private async writeErrors(name: string, errors: RowError[]): Promise<void> {
    const body = await writeCsv(
      ['ref', 'code', 'message'],
      errors as unknown as Record<string, string>[],
    );
    await fs.writeFile(join(this.dir('rejected'), `${name}.errors.csv`), body);
  }

  private async reject(name: string, errors: RowError[]): Promise<void> {
    await fs
      .rename(join(this.dir('inbound'), name), join(this.dir('rejected'), name))
      .catch(() => undefined);
    await this.writeErrors(name, errors).catch(() => undefined);
  }

  // ------------------------------------------------------------------ schedule

  /** One scheduler beat: queue every run of this interval (idempotent per interval), then housekeeping. */
  async tick(now = new Date()): Promise<{ queued: number }> {
    if (!this.cfg.enabled) return { queued: 0 };
    const every = (await this.settings.resolve('legacy.syncIntervalMin')).value as number;
    const bucket = Math.floor(now.getTime() / (every * 60_000));
    let queued = 0;
    const mode: SyncMode = this.cfg.mode === 'file' ? 'FILE' : 'API';
    if (mode === 'API' && !this.cfg.apiReady) {
      this.logger.warn(
        'LEGACY_MODE=api but LEGACY_BASE_URL or LEGACY_OUTBOUND_KEY is empty: sync skipped',
      );
    } else {
      const jobs: { entity: string; direction: SyncDirection; fileName?: string; key: string }[] = [
        ...OUTBOUND_ENTITIES.map((entity) => ({
          entity,
          direction: 'OUTBOUND' as const,
          key: `${mode}:${entity}:${bucket}`,
        })),
      ];
      if (mode === 'API') {
        for (const entity of ['outstanding', 'customers'] as const)
          jobs.push({ entity, direction: 'INBOUND', key: `${mode}:${entity}:${bucket}` });
      } else {
        jobs.push(...(await this.scanInbox()));
      }
      for (const j of jobs) {
        const before = await this.prisma.legacySyncLog.findUnique({
          where: { runKey: j.key },
          select: { id: true },
        });
        const run = await this.createRun({
          entity: j.entity,
          direction: j.direction,
          mode,
          trigger: j.fileName ? 'FILE_DROP' : 'SCHEDULE',
          runKey: j.key,
          fileName: j.fileName,
        });
        if (!before) {
          await this.enqueue(run.id, 1);
          queued++;
        }
      }
    }
    queued += await this.sweepRetries(now);
    await this.tokens.expireDue(now);
    const keepDays = (await this.settings.resolve('legacy.logRetentionDays')).value as number;
    const cutoff = new Date(now.getTime() - keepDays * 86_400_000);
    await this.prisma.legacyAccessLog.deleteMany({ where: { at: { lt: cutoff } } });
    await this.prisma.legacySyncLog.deleteMany({ where: { startedAt: { lt: cutoff } } });
    return { queued };
  }

  /** Safety net: a RETRYING run whose delayed job is overdue (lost with the queue) gets its next attempt queued again (same job id). */
  private async sweepRetries(now: Date): Promise<number> {
    const due = await this.prisma.legacySyncLog.findMany({
      take: LIST_CAP,
      where: { status: 'RETRYING', nextRetryAt: { lt: new Date(now.getTime() - 120_000) } },
      select: { id: true, attempt: true },
    });
    for (const r of due) await this.enqueue(r.id, r.attempt + 1);
    return due.length;
  }

  /** Inbound CSV drops waiting in the exchange folder, one run per file (key = name, size, modified time). */
  private async scanInbox() {
    await this.ensureDirs();
    const names = await fs.readdir(this.dir('inbound'));
    const out: { entity: string; direction: SyncDirection; fileName: string; key: string }[] = [];
    for (const name of names.sort()) {
      const m = FILE_PATTERN.exec(name);
      if (!m) continue;
      const st = await fs.stat(join(this.dir('inbound'), name));
      out.push({
        entity: m[1]!.toLowerCase(),
        direction: 'INBOUND',
        fileName: name,
        key: `FILE:in:${name}:${st.size}:${Math.floor(st.mtimeMs)}`.slice(0, 120),
      });
    }
    return out;
  }

  /** Admin: run one entity now. */
  async runNow(user: AuthUser, entity: string): Promise<LegacySyncLog> {
    if (!this.cfg.enabled) throw new AppException('LEGACY_DISABLED');
    const direction: SyncDirection = isInbound(entity) ? 'INBOUND' : 'OUTBOUND';
    if (!isInbound(entity) && !isOutbound(entity)) throw new AppException('NOT_FOUND');
    const mode: SyncMode = this.cfg.mode === 'file' ? 'FILE' : 'API';
    if (mode === 'API' && !this.cfg.apiReady) throw new AppException('LEGACY_DISABLED');
    let fileName: string | undefined;
    if (mode === 'FILE' && direction === 'INBOUND') {
      const files = (await this.scanInbox()).filter((f) => f.entity === entity);
      if (!files.length) throw new AppException('NOT_FOUND');
      fileName = files[0]!.fileName;
    }
    const run = await this.createRun({
      entity,
      direction,
      mode,
      trigger: 'MANUAL',
      runKey: `manual:${entity}:${Date.now()}`,
      fileName,
      createdBy: user.id,
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'LegacySyncLog',
      entityId: run.id,
      after: { entity, trigger: 'MANUAL' },
    });
    await this.enqueue(run.id, 1);
    return this.prisma.legacySyncLog.findUniqueOrThrow({ where: { id: run.id } });
  }

  /** Admin retry of a failed item (ATOL-628): a new run linked to the failed one; the failed row stays as history. */
  async retry(user: AuthUser, id: string): Promise<LegacySyncLog> {
    if (!this.cfg.enabled) throw new AppException('LEGACY_DISABLED');
    const log = await this.prisma.legacySyncLog.findUnique({ where: { id } });
    if (!log) throw new AppException('NOT_FOUND');
    if (!['FAILED', 'PARTIAL'].includes(log.status) || log.trigger === 'LEGACY_PUSH')
      throw new AppException('LEGACY_SYNC_NOT_RETRYABLE');
    const open = await this.prisma.legacySyncLog.count({
      where: { retryOfId: id, status: { in: ['RUNNING', 'RETRYING'] } },
    });
    if (open) throw new AppException('LEGACY_SYNC_NOT_RETRYABLE');
    if (log.mode === 'FILE' && log.direction === 'INBOUND' && log.fileName) {
      // a rejected file goes back to the inbox (its error list stays for comparison)
      const rejected = join(this.dir('rejected'), log.fileName);
      const inbox = join(this.dir('inbound'), log.fileName);
      if (
        await fs.stat(rejected).then(
          () => true,
          () => false,
        )
      )
        await fs.rename(rejected, inbox);
    }
    const run = await this.createRun({
      entity: log.entity,
      direction: log.direction,
      mode: log.mode,
      trigger: 'RETRY',
      runKey: `retry:${id}:${Date.now()}`,
      fileName: log.fileName,
      retryOfId: id,
      createdBy: user.id,
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'LegacySyncLog',
      entityId: id,
      before: { status: log.status },
      after: { retryRunId: run.id },
    });
    await this.enqueue(run.id, 1);
    return this.prisma.legacySyncLog.findUniqueOrThrow({ where: { id: run.id } });
  }

  /** Legacy pushed a batch to us (API route): applied now, logged, no retries (the legacy side retries its own call). */
  async acceptPush(entity: InboundEntity, items: Record<string, unknown>[], key: string) {
    const run = await this.createRun({
      entity,
      direction: 'INBOUND',
      mode: 'API',
      trigger: 'LEGACY_PUSH',
      runKey: `push:${entity}:${key}`.slice(0, 120),
    });
    // same Idempotency-Key from legacy = same answer, nothing applied twice
    if (run.status !== 'RUNNING' || run.finishedAt) return run;
    const out = await this.inbound.apply(entity, items);
    const status: SyncStatus = out.failed === 0 ? 'OK' : out.ok > 0 ? 'PARTIAL' : 'FAILED';
    return this.prisma.legacySyncLog.update({
      where: { id: run.id },
      data: {
        status,
        recordsTotal: out.total,
        recordsOk: out.ok,
        recordsFailed: out.failed,
        errors: out.errors.length
          ? (out.errors as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
        finishedAt: new Date(),
      },
    });
  }
}

function merge(into: RunOutcome, add: ApplyResult): void {
  into.total += add.total;
  into.ok += add.ok;
  into.failed += add.failed;
  for (const e of add.errors) if (into.errors.length < MAX_LOGGED_ERRORS) into.errors.push(e);
}

function requiredOf(entity: InboundEntity): string[] {
  switch (entity) {
    case 'outstanding':
      return ['outstanding_paise'];
    case 'customers':
      return ['external_id', 'name'];
    case 'consumed_tokens':
      return ['token_sha256', 'legacy_ref'];
  }
}
