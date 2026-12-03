import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { bullConnection } from '../../common/queue/queue.module';
import type { Env } from '../../config/env.schema';
import { TrendService } from '../drilldown/trend.service';
import { workersEnabled } from '../messaging/messaging.worker';
import { ScorecardsService } from '../scorecards/scorecards.service';
import {
  REPORT_JOB,
  REPORT_QUEUE,
  REPORT_TZ,
  ReportsSchedulerService,
} from './reports-scheduler.service';

export const NIGHTLY_SCORES_JOB = 'scorecards-nightly';
export const TREND_CHECK_JOB = 'trend-check';

/**
 * The `analytics-jobs` queue (API process, D-51): nightly scorecards 02:00 IST, route trend check 02:30 IST and one
 * job scheduler per active report schedule. Every handler is idempotent (snapshot keys, one trend row per route and
 * day, one run row per schedule and slot), so a retry or a second node is harmless. Off under NODE_ENV=test.
 */
@Injectable()
export class AnalyticsJobsWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsJobsWorker.name);
  private worker?: Worker;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly scorecards: ScorecardsService,
    private readonly trends: TrendService,
    private readonly reports: ReportsSchedulerService,
    @InjectQueue(REPORT_QUEUE) private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    if (!workersEnabled(this.config)) return;
    const opts = {
      attempts: 3,
      backoff: { type: 'exponential' as const, delay: 60_000 },
      removeOnComplete: { count: 30 },
      removeOnFail: { count: 100 },
    };
    try {
      await this.queue.upsertJobScheduler(
        NIGHTLY_SCORES_JOB,
        { pattern: '0 2 * * *', tz: REPORT_TZ },
        { name: NIGHTLY_SCORES_JOB, opts },
      );
      await this.queue.upsertJobScheduler(
        TREND_CHECK_JOB,
        { pattern: '30 2 * * *', tz: REPORT_TZ },
        { name: TREND_CHECK_JOB, opts },
      );
      await this.reports.syncAll();
    } catch (e) {
      this.logger.error(`Could not register the analytics jobs: ${String(e)}`);
    }
    this.worker = new Worker(
      REPORT_QUEUE,
      async (job) => {
        if (job.name === NIGHTLY_SCORES_JOB) return this.scorecards.nightly();
        if (job.name === TREND_CHECK_JOB) return this.trends.check();
        if (job.name === REPORT_JOB) {
          const { scheduleId } = job.data as { scheduleId: string };
          return this.reports.runSchedule(scheduleId, `job-${job.id ?? scheduleId}`);
        }
        return undefined;
      },
      {
        connection: bullConnection(this.config.get('REDIS_URL', { infer: true })),
        prefix: this.config.get('BULL_PREFIX', { infer: true }),
        concurrency: 1,
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.warn(`analytics job ${job?.name} failed: ${err.message}`),
    );
    this.worker.on('error', (err) =>
      this.logger.warn(`analytics-jobs worker error: ${err.message}`),
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
