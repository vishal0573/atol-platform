import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker } from 'bullmq';
import { bullConnection } from '../../common/queue/queue.module';
import type { Env } from '../../config/env.schema';
import { MessagingService, type SentUpdate } from './messaging.service';
import { MESSAGING_QUEUE } from './messaging.types';

/**
 * Where queue consumers and job schedulers run: always in the worker process (`PROCESS_ROLE=worker`, `src/worker.ts`);
 * in the API process only when WORKERS_ENABLED=true, which defaults to ON outside production (so `pnpm dev` and the e2e
 * suite need no second process) and OFF in production. Never set it true on the API while a worker is running.
 */
export function workersEnabled(config: ConfigService<Env, true>): boolean {
  if (config.get('PROCESS_ROLE', { infer: true }) === 'worker') return true;
  const flag = config.get('WORKERS_ENABLED', { infer: true });
  return flag ?? config.get('NODE_ENV', { infer: true }) !== 'production';
}

/** Consumes the `messaging` queue: concurrency and rate limit from env (doc 04: 70/s). */
@Injectable()
export class MessagingWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MessagingWorker.name);
  private worker?: Worker;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly messaging: MessagingService,
  ) {}

  onApplicationBootstrap(): void {
    if (!workersEnabled(this.config)) return;
    const cfg = <K extends keyof Env>(k: K) => this.config.get(k, { infer: true });
    this.worker = new Worker(
      MESSAGING_QUEUE,
      async (job) => {
        const data = job.data as { messageId: string; sent?: SentUpdate };
        return this.messaging.deliver(
          data.messageId,
          { made: job.attemptsMade, max: job.opts.attempts ?? this.messaging.maxAttempts },
          { sent: data.sent, save: (sent) => job.updateData({ ...data, sent }) },
        );
      },
      {
        connection: bullConnection(cfg('REDIS_URL')),
        prefix: cfg('BULL_PREFIX'),
        concurrency: cfg('MESSAGING_CONCURRENCY'),
        limiter: { max: cfg('MESSAGING_RATE_PER_SEC'), duration: 1000 },
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.warn(`job ${job?.id} attempt ${job?.attemptsMade} failed: ${err.message}`),
    );
    this.worker.on('error', (err) => this.logger.warn(`worker error: ${err.message}`));
    this.logger.log(`messaging worker started (concurrency ${cfg('MESSAGING_CONCURRENCY')})`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
