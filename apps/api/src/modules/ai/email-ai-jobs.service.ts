import { Injectable, Logger, OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { addDays } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { EmailReportService, todayIst } from '../email/email-report.service';
import { EmailSlaService } from '../email/email-sla.service';
import { EmailSyncService } from '../email/email-sync.service';
import { EmailTriageService } from '../email/email-triage.service';
import { TimersService } from '../requirements/timers.service';
import { BriefingService } from './briefing.service';

const TICK_MS = 30_000;
const TZ = 'Asia/Kolkata';

/**
 * One repeatable BullMQ job (`email-tick`, every 30 s, on the shared `timers` queue) drives the email and AI background
 * work (docs/architecture/04): mailbox polling, the overdue safety net, pending classification, and the three daily jobs
 * (morning briefing, email summary, nightly scorecard). Daily jobs run once per IST day (Redis NX marker), so a restart
 * or a second instance never repeats them. Every step catches its own errors: one failing mailbox never stops the rest.
 */
@Injectable()
export class EmailAiJobs implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(EmailAiJobs.name);

  constructor(
    private readonly timers: TimersService,
    private readonly cls: ClsService,
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly settings: SettingsService,
    private readonly sync: EmailSyncService,
    private readonly sla: EmailSlaService,
    private readonly triage: EmailTriageService,
    private readonly reports: EmailReportService,
    private readonly briefing: BriefingService,
  ) {}

  onModuleInit(): void {
    this.timers.register('email-tick', () => this.cls.run(() => this.tick()).then(() => undefined));
  }

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    await this.timers.scheduleRepeat('email-tick', 'email-tick', TICK_MS);
  }

  async tick(now = new Date()): Promise<void> {
    await this.step('poll', () => this.sync.pollDue(now));
    await this.step('overdue sweep', () => this.sla.sweepOverdue(now));
    await this.step('pending triage', () => this.triagePending());
    await this.daily(
      'briefing',
      now,
      async () => (await this.settings.get('ai.briefing')).time,
      () => this.briefing.runAll(now),
    );
    await this.daily(
      'digest',
      now,
      async () => (await this.settings.get('email.dailySummary')).time,
      () => this.reports.sendDigests(now),
    );
    await this.daily(
      'scorecard',
      now,
      async () => (await this.settings.get('email.dailySummary')).scorecardTime,
      () => this.reports.storeDaily(todayIst(addDays(now, -1))),
    );
  }

  /** Threads that arrived while AI was off or failed get classified once it is back (never blocks the inbox). */
  async triagePending(): Promise<number> {
    const rows = await this.prisma.emailThread.findMany({
      where: {
        aiAttempted: false,
        aiCategory: null,
        categoryByUser: false,
        noReplyNeeded: false,
        createdAt: { gte: addDays(new Date(), -2) },
        account: { aiConsent: true },
      },
      orderBy: { createdAt: 'asc' },
      take: 10,
      select: { id: true },
    });
    let n = 0;
    for (const r of rows) if ((await this.triage.run(r.id)) === 'CLASSIFIED') n++;
    return n;
  }

  /** Runs `fn` once per IST day after `time` (HH:mm). */
  async daily(
    name: string,
    now: Date,
    time: () => Promise<string>,
    fn: () => Promise<unknown>,
  ): Promise<boolean> {
    const at = await time();
    if (formatInTimeZone(now, TZ, 'HH:mm') < at) return false;
    const key = `jobs:done:${name}:${todayIst(now)}`;
    const got = await this.redis.cache.set(key, '1', 'EX', 129_600, 'NX');
    if (!got) return false;
    try {
      await fn();
      return true;
    } catch (e) {
      await this.redis.cache.del(key).catch(() => undefined);
      this.logger.error(`daily ${name} failed: ${String(e)}`);
      return false;
    }
  }

  private async step(name: string, fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (e) {
      this.logger.error(`email tick ${name} failed: ${String(e)}`);
    }
  }
}
