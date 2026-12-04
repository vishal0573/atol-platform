import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import type { Env } from '../../config/env.schema';
import { delayUntil } from './domain/timer-math';

export const TIMERS_QUEUE = 'timers';

export type TimerJobName =
  | 'rate-not-updated'
  | 'quote-deadline'
  | 'enquiry-expire'
  | 'scheduled-post'
  | 'placement-deadline-missed'
  | 'task-ack-due'
  | 'escalate'
  | 'task-pause-due'
  | 'task-sweep'
  | 'blacklist-effective'
  | 'email-sla-due'
  | 'email-tick'
  // Sprint 6 (docs/architecture/04): announcements, follow-ups, documents, distance lookups, SMS
  | 'announcement-publish'
  | 'followup-remind'
  | 'followup-overdue'
  | 'distance-fetch'
  | 's6-tick'
  | 'docs-expiry-tick'
  | 'renewal-tick'
  // Phase 3 legacy integration (ADR-009)
  | 'legacy-run'
  | 'legacy-tick';

export type TimerHandler = (payload: Record<string, unknown>, job: Job) => Promise<void>;

/**
 * BullMQ `timers` queue (docs/architecture/04 sections 2-3): delayed, idempotent jobs with deterministic ids. Handlers
 * are registered by the owning module and always re-read the database before acting. The worker is off in tests
 * (NODE_ENV=test) where processors are called directly.
 */
@Injectable()
export class TimersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TimersService.name);
  private readonly handlers = new Map<string, TimerHandler>();
  private queue?: Queue;
  private worker?: Worker;
  private connections: Redis[] = [];

  constructor(private readonly config: ConfigService<Env, true>) {}

  private connection(): Redis {
    const c = new Redis(this.config.get('REDIS_URL', { infer: true }), {
      maxRetriesPerRequest: null,
    });
    c.on('error', (e) => this.logger.warn(`Timers Redis error: ${e.message}`));
    this.connections.push(c);
    return c;
  }

  private getQueue(): Queue {
    this.queue ??= new Queue(TIMERS_QUEUE, {
      connection: this.connection(),
      prefix: this.config.get('BULL_PREFIX', { infer: true }),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: { age: 7 * 86_400, count: 5000 },
        removeOnFail: { age: 14 * 86_400, count: 5000 },
      },
    });
    this.queue.on('error', (e) => this.logger.warn(`Timers queue error: ${e.message}`));
    return this.queue;
  }

  /** False when Redis is unreachable or too old for BullMQ (jobs then fail soft: logged, never thrown). */
  async isAvailable(): Promise<boolean> {
    try {
      await this.getQueue().waitUntilReady();
      return true;
    } catch {
      return false;
    }
  }

  register(name: TimerJobName, handler: TimerHandler): void {
    this.handlers.set(name, handler);
  }

  async handle(name: string, payload: Record<string, unknown>, job: Job): Promise<void> {
    const handler = this.handlers.get(name);
    if (!handler) {
      this.logger.warn(`No timer handler for job ${name}`);
      return;
    }
    await handler(payload, job);
  }

  onModuleInit(): void {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    // The standalone worker loads these services (WhatsApp, reports) but does not own the timer handlers' consumer:
    // consuming here would run handlers twice per process pair, so only the API process consumes `timers`.
    if (this.config.get('PROCESS_ROLE', { infer: true }) === 'worker') return;
    this.worker = new Worker(
      TIMERS_QUEUE,
      async (job) => {
        // other modules may add job names later; only handle ours, leave the rest to their workers
        if (!this.handlers.has(job.name)) return;
        this.logger.log({ jobId: job.id, name: job.name, attempt: job.attemptsMade }, 'timer job');
        await this.handle(job.name, job.data as Record<string, unknown>, job);
      },
      {
        connection: this.connection(),
        prefix: this.config.get('BULL_PREFIX', { infer: true }),
        concurrency: 20,
      },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.error(`Timer job ${job?.name} ${job?.id} failed: ${err.message}`),
    );
  }

  /** Adds (or keeps, same id) a delayed job that fires at `due`. Failures are logged, never thrown into the business write. */
  async schedule(
    name: TimerJobName,
    payload: Record<string, unknown>,
    jobId: string,
    due: Date,
  ): Promise<boolean> {
    try {
      await this.getQueue().add(name, payload, { jobId, delay: delayUntil(due) });
      return true;
    } catch (e) {
      this.logger.error(`Could not schedule ${name} ${jobId}: ${String(e)}`);
      return false;
    }
  }

  /** Repeating job (BullMQ job scheduler, idempotent per `schedulerId`): used by sweepers. Soft-fails like `schedule`. */
  async scheduleRepeat(
    name: TimerJobName,
    schedulerId: string,
    everyMs: number,
    payload: Record<string, unknown> = {},
  ): Promise<boolean> {
    try {
      await this.getQueue().upsertJobScheduler(
        schedulerId,
        { every: everyMs },
        { name, data: payload },
      );
      return true;
    } catch (e) {
      this.logger.error(`Could not schedule repeat ${name} ${schedulerId}: ${String(e)}`);
      return false;
    }
  }

  async cancel(jobId: string): Promise<void> {
    try {
      const job = await this.getQueue().getJob(jobId);
      if (job && (await job.isDelayed())) await job.remove();
    } catch (e) {
      this.logger.warn(`Could not cancel ${jobId}: ${String(e)}`);
    }
  }

  getJob(jobId: string) {
    return this.getQueue().getJob(jobId);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
    for (const c of this.connections) c.disconnect();
  }
}
