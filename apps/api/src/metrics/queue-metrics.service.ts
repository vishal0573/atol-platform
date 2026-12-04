import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectMetric } from '@willsoto/nestjs-prometheus';
import { Queue } from 'bullmq';
import type { Gauge } from 'prom-client';
import { bullConnection } from '../common/queue/queue.module';
import type { Env } from '../config/env.schema';
import { ANALYTICS_QUEUE } from '../modules/analytics/analytics.constants';
import { MESSAGING_QUEUE } from '../modules/messaging/messaging.types';
import { REPORT_QUEUE } from '../modules/reports-scheduler/reports-scheduler.service';
import { TIMERS_QUEUE } from '../modules/requirements/timers.service';
import { WEBHOOKS_QUEUE } from '../modules/whatsapp/whatsapp.constants';

export const METRIC_QUEUES = [
  MESSAGING_QUEUE,
  WEBHOOKS_QUEUE,
  ANALYTICS_QUEUE,
  REPORT_QUEUE,
  TIMERS_QUEUE,
] as const;
export const QUEUE_JOBS_METRIC = 'queue_jobs';
export const QUEUE_UP_METRIC = 'queue_metrics_up';
const STATES = ['waiting', 'active', 'delayed', 'failed'] as const;

/**
 * Queue depth per queue and state, read from Redis at scrape time (so the API shows the whole system, including what the
 * worker process consumes). `queue_metrics_up` is 0 when Redis could not be read, so a dead Redis is itself alertable.
 */
@Injectable()
export class QueueMetricsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueMetricsService.name);
  private queues: Queue[] = [];

  constructor(
    private readonly config: ConfigService<Env, true>,
    @InjectMetric(QUEUE_UP_METRIC) private readonly up: Gauge,
  ) {}

  onModuleInit(): void {
    const connection = bullConnection(this.config.get('REDIS_URL', { infer: true }));
    const prefix = this.config.get('BULL_PREFIX', { infer: true });
    this.queues = METRIC_QUEUES.map((name) => {
      const q = new Queue(name, { connection, prefix });
      q.on('error', () => undefined); // surfaced through queue_metrics_up
      return q;
    });
  }

  /** Called by the gauge providers at scrape time. */
  async collect(jobs: Gauge<'queue' | 'state'>): Promise<void> {
    try {
      const counts = await Promise.all(
        this.queues.map((q) =>
          Promise.race([
            q.getJobCounts(...STATES),
            new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Redis timeout')), 3000)),
          ]),
        ),
      );
      this.queues.forEach((q, i) => {
        for (const state of STATES) jobs.set({ queue: q.name, state }, counts[i]?.[state] ?? 0);
      });
      this.up.set(1);
    } catch (e) {
      this.logger.warn(`queue metrics unavailable: ${(e as Error).message}`);
      this.up.set(0);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.queues.map((q) => q.close().catch(() => undefined)));
  }
}
