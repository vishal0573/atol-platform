import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { bullConnection } from '../../common/queue/queue.module';
import type { Env } from '../../config/env.schema';
import { workersEnabled } from '../messaging/messaging.worker';
import {
  ANALYTICS_QUEUE,
  ANALYTICS_REFRESH_JOB,
  ANALYTICS_REFRESH_SCHEDULER,
  REFRESH_CRON,
  REFRESH_TZ,
} from './analytics.constants';
import { RefreshService } from './refresh.service';

/**
 * The `analytics` queue: one repeatable job (a BullMQ job scheduler, idempotent per scheduler id, so starting the API and
 * the worker both re-registers the same schedule instead of duplicating it) that refreshes the materialized views once a night
 * (02:30 IST, outside working hours; an earlier release used `every 15 minutes`, and upserting the same scheduler id
 * replaces that repeat rule). Off under NODE_ENV=test (tests call `RefreshService.refreshAll()` directly).
 */
@Injectable()
export class RefreshWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RefreshWorker.name);
  private worker?: Worker;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly refresh: RefreshService,
    @InjectQueue(ANALYTICS_QUEUE) private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    if (!workersEnabled(this.config)) return;
    try {
      await this.queue.upsertJobScheduler(
        ANALYTICS_REFRESH_SCHEDULER,
        { pattern: REFRESH_CRON, tz: REFRESH_TZ },
        {
          name: ANALYTICS_REFRESH_JOB,
          opts: {
            attempts: 2,
            backoff: { type: 'fixed', delay: 30_000 },
            removeOnComplete: { count: 50 },
            removeOnFail: { count: 200 },
          },
        },
      );
    } catch (e) {
      this.logger.error(`Could not schedule the analytics refresh: ${String(e)}`);
    }
    this.worker = new Worker(
      ANALYTICS_QUEUE,
      async (job) => {
        if (job.name !== ANALYTICS_REFRESH_JOB) return undefined;
        const out = await this.refresh.refreshAll();
        if (out.views.some((v) => !v.ok))
          throw new Error('One or more analytics views failed to refresh');
        return { skipped: out.skipped, totalMs: out.totalMs };
      },
      {
        connection: bullConnection(this.config.get('REDIS_URL', { infer: true })),
        prefix: this.config.get('BULL_PREFIX', { infer: true }),
        concurrency: 1,
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.warn(`analytics job ${job?.id} failed: ${err.message}`),
    );
    this.worker.on('error', (err) => this.logger.warn(`analytics worker error: ${err.message}`));
    this.logger.log(`analytics refresh scheduled at "${REFRESH_CRON}" ${REFRESH_TZ}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
