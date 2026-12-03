import { randomUUID, timingSafeEqual } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import type { Env } from '../../config/env.schema';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { WhatsAppConfig } from './core/whatsapp.config';
import { verifySignature } from './domain/signature';
import { extractEvents } from './domain/webhook-payload';
import { PROCESS_WEBHOOK_JOB, WA_PROVIDER, WEBHOOKS_QUEUE } from './whatsapp.constants';

/**
 * Receives Meta webhooks (ATOL-422): verify the signature over the RAW body, store one `webhook_events` row per item
 * (deduped on the item id), queue a BullMQ job per new row and return at once. Processing failures are never the
 * webhook caller's problem (they would cause a retry storm).
 */
@Injectable()
export class WebhookIngestService {
  private readonly logger = new Logger(WebhookIngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: WhatsAppConfig,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(WEBHOOKS_QUEUE) private readonly queue: Queue,
  ) {
    this.queue.on('error', (err) => this.logger.warn(`webhooks queue error: ${err.message}`));
  }

  /** GET handshake: echo `hub.challenge` when the verify token matches. */
  verifyChallenge(mode?: string, token?: string, challenge?: string): string {
    if (!this.cfg.enabled) throw new AppException('NOT_FOUND');
    const expected = this.cfg.verifyToken;
    if (mode !== 'subscribe' || !expected || !tokenMatches(token, expected) || !challenge)
      throw new AppException('FORBIDDEN');
    return challenge;
  }

  async receive(
    rawBody: Buffer | undefined,
    signature: string | undefined,
    body: unknown,
  ): Promise<{ received: number }> {
    if (!this.cfg.enabled) throw new AppException('NOT_FOUND');
    if (!verifySignature(rawBody, signature, this.cfg.appSecret)) {
      // keep a trace (no attacker content is stored) and reject
      await this.prisma.webhookEvent
        .create({
          data: {
            provider: WA_PROVIDER,
            eventId: `invalid:${randomUUID()}`,
            signatureValid: false,
            status: 'REJECTED',
            payload: { rejected: true, length: rawBody?.length ?? 0 },
          },
        })
        .catch(() => undefined);
      throw new AppException('WEBHOOK_SIGNATURE_INVALID');
    }
    let received = 0;
    for (const ev of extractEvents(body)) {
      try {
        const row = await this.prisma.webhookEvent.create({
          data: {
            provider: WA_PROVIDER,
            eventId: ev.eventId,
            signatureValid: true,
            payload: ev as unknown as Prisma.InputJsonValue,
          },
          select: { id: true },
        });
        received++;
        await this.enqueue(row.id);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue; // duplicate delivery
        this.logger.error(`could not store webhook event ${ev.eventId}: ${(e as Error).message}`);
      }
    }
    return { received };
  }

  /** Redis trouble must not lose the event: the row stays RECEIVED and `POST /admin/webhook-events/:id/replay` re-queues it. */
  async enqueue(webhookEventId: string): Promise<void> {
    try {
      await this.queue.add(
        PROCESS_WEBHOOK_JOB,
        { webhookEventId },
        {
          jobId: `wh_${webhookEventId}`,
          attempts: this.config.get('WEBHOOK_MAX_ATTEMPTS', { infer: true }),
          backoff: {
            type: 'exponential',
            delay: this.config.get('WEBHOOK_BACKOFF_MS', { infer: true }),
          },
          removeOnComplete: { age: 3600, count: 1000 },
          removeOnFail: { age: 14 * 86_400, count: 5000 },
        },
      );
    } catch (e) {
      this.logger.error(`could not queue webhook event ${webhookEventId}: ${(e as Error).message}`);
    }
  }
}

/** Constant-time comparison that is safe for different lengths (hashes are not needed: both sides are padded by length check). */
function tokenMatches(given: string | undefined, expected: string): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
