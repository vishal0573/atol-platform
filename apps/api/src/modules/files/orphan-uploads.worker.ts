import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { bullConnection } from '../../common/queue/queue.module';
import type { Env } from '../../config/env.schema';
import { workersEnabled } from '../messaging/messaging.worker';
import { OrphanUploadsService } from './orphan-uploads.service';

export const FILES_QUEUE = 'files-maintenance';
export const ORPHAN_UPLOADS_JOB = 'orphan-uploads';

/**
 * The `files-maintenance` queue: one job scheduler (idempotent per scheduler id, so the API and the worker both
 * register the same rule) that runs the orphan upload sweep at minute 20 of every hour (IST). Off under NODE_ENV=test;
 * tests call `OrphanUploadsService.sweep()` directly.
 */
@Injectable()
export class OrphanUploadsWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OrphanUploadsWorker.name);
  private worker?: Worker;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly orphans: OrphanUploadsService,
    @InjectQueue(FILES_QUEUE) private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    if (!workersEnabled(this.config)) return;
    try {
      await this.queue.upsertJobScheduler(
        ORPHAN_UPLOADS_JOB,
        { pattern: '20 * * * *', tz: 'Asia/Kolkata' },
        {
          name: ORPHAN_UPLOADS_JOB,
          opts: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 60_000 },
            removeOnComplete: { count: 24 },
            removeOnFail: { count: 100 },
          },
        },
      );
    } catch (e) {
      this.logger.error(`Could not schedule the orphan upload sweep: ${String(e)}`);
    }
    this.worker = new Worker(
      FILES_QUEUE,
      async (job) => (job.name === ORPHAN_UPLOADS_JOB ? this.orphans.sweep() : undefined),
      {
        connection: bullConnection(this.config.get('REDIS_URL', { infer: true })),
        prefix: this.config.get('BULL_PREFIX', { infer: true }),
        concurrency: 1,
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.warn(`files job ${job?.id} failed: ${err.message}`),
    );
    this.worker.on('error', (err) => this.logger.warn(`files worker error: ${err.message}`));
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
