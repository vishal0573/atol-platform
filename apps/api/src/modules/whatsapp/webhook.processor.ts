import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker } from 'bullmq';
import { PrismaService } from '../../common/prisma/prisma.service';
import { bullConnection } from '../../common/queue/queue.module';
import type { Env } from '../../config/env.schema';
import { WhatsAppConfig } from './core/whatsapp.config';
import { InboundHandler } from './inbound.handler';
import { MessageNotFoundYet, StatusHandler } from './status.handler';
import { SystemEventsHandler } from './system-events.handler';
import type { WaEvent } from './domain/webhook-payload';
import { workersEnabled } from '../messaging/messaging.worker';
import { WEBHOOKS_QUEUE } from './whatsapp.constants';

/**
 * Processes `webhook_events` rows from the `webhooks` queue. Idempotent: PROCESSED rows are skipped and every handler
 * dedupes on the provider message id. The consumer runs in the worker process (`src/worker.ts`) when WHATSAPP_ENABLED;
 * the API only verifies, stores and enqueues (WebhookIngestService) and uses `process()` for the admin replay. In
 * dev/test (WORKERS_ENABLED unset, NODE_ENV not production) the API process consumes the queue itself.
 */
@Injectable()
export class WebhookProcessor implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WebhookProcessor.name);
  private worker?: Worker;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly cfg: WhatsAppConfig,
    private readonly prisma: PrismaService,
    private readonly status: StatusHandler,
    private readonly inbound: InboundHandler,
    private readonly system: SystemEventsHandler,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.cfg.enabled || !workersEnabled(this.config)) return;
    this.worker = new Worker(
      WEBHOOKS_QUEUE,
      async (job) =>
        this.process(
          (job.data as { webhookEventId: string }).webhookEventId,
          job.attemptsMade + 1,
          job.opts.attempts ?? 1,
        ),
      {
        connection: bullConnection(this.config.get('REDIS_URL', { infer: true })),
        prefix: this.config.get('BULL_PREFIX', { infer: true }),
        concurrency: 5,
      },
    );
    this.worker.on('error', (err) => this.logger.warn(`webhook worker error: ${err.message}`));
    this.logger.log('webhook processor started');
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }

  /** Exposed for tests and the admin replay. Returns the final row status. */
  async process(id: string, attempt = 1, maxAttempts = 1): Promise<string> {
    const row = await this.prisma.webhookEvent.findUnique({ where: { id } });
    if (!row) return 'MISSING';
    if (row.status === 'PROCESSED' || row.status === 'IGNORED' || !row.signatureValid)
      return row.status;
    const ev = row.payload as unknown as WaEvent;
    try {
      const ignored = await this.dispatch(ev);
      const status = ignored ? 'IGNORED' : 'PROCESSED';
      await this.prisma.webhookEvent.update({
        where: { id },
        data: { status, processedAt: new Date(), error: null },
      });
      return status;
    } catch (e) {
      const transient = e instanceof MessageNotFoundYet;
      const last = attempt >= maxAttempts;
      await this.prisma.webhookEvent.update({
        where: { id },
        data: {
          status: last ? 'FAILED' : 'RETRYING',
          error: (e as Error).message.slice(0, 500),
          ...(last ? { processedAt: new Date() } : {}),
        },
      });
      if (!transient)
        this.logger.error(
          `webhook ${ev.eventId} failed (attempt ${attempt}): ${(e as Error).message}`,
        );
      throw e;
    }
  }

  /** Returns true when the event is valid but needs nothing (ignored). */
  private async dispatch(ev: WaEvent): Promise<boolean> {
    const d = ev.data as Record<string, any>;
    switch (ev.kind) {
      case 'status':
        return !(await this.status.handle(d['status']));
      case 'message': {
        const contacts = (d['contacts'] ?? []) as { wa_id?: string; profile?: { name?: string } }[];
        const from = (d['message'] as { from: string }).from;
        const name =
          contacts.find((c) => c.wa_id === from)?.profile?.name ?? contacts[0]?.profile?.name;
        await this.inbound.handle(ev.phoneNumberId, d['message'], name);
        return false;
      }
      case 'template':
        await this.system.template(d['value']);
        return false;
      case 'quality':
        await this.system.qualityUpdate(ev.phoneNumberId, d['value']);
        return false;
      case 'account':
        await this.system.account(String(d['field']), d['value']);
        return false;
    }
  }
}
