import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MessagingService } from './messaging.service';
import { FIRST_WAVE_PRIORITY } from './messaging.types';
import { followUpKey } from './push-follow-up.service';

/**
 * Push to WhatsApp fallback (M08 US-M08-04, doc 04 rule 10): a vendor push that ends FAILED (no usable device token,
 * FCM error) is sent once by WhatsApp with the same template. "Once" is the idempotency key `pushfb:<messageId>`, so a
 * repeated failure signal never sends a second message. The same key is used by the timed follow-up of a push that was
 * sent (`PushFollowUpService`), so a failed push whose follow-up is still waiting just makes that copy due now. `fallbackOfId` is left empty on purpose: it is what lets the
 * SMS fallback (ATOL-622) still cover this WhatsApp message if that fails too. WhatsApp consent still applies: without
 * it the fallback is recorded SUPPRESSED, like any other WhatsApp message.
 */
@Injectable()
export class PushFallbackService implements OnModuleInit {
  private readonly logger = new Logger(PushFallbackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.messaging.onFinalFailure((id) => this.fallback(id).then(() => undefined));
  }

  /** Returns the WhatsApp message id, or null when no fallback applies (staff push, no template, already done). */
  async fallback(messageId: string): Promise<string | null> {
    const msg = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!msg || msg.channel !== 'PUSH' || msg.status !== 'FAILED') return null;
    if (!msg.recipientVendorContactId) return null;
    const { templateCode, ...rest } = (msg.payload ?? {}) as Record<string, unknown>;
    if (typeof templateCode !== 'string') return null;
    const res = await this.messaging.enqueue({
      channel: 'WHATSAPP',
      idempotencyKey: followUpKey(msg.id),
      recipient: { vendorContactId: msg.recipientVendorContactId },
      language: msg.language,
      templateCode,
      payload: rest,
      entityType: msg.entityType ?? undefined,
      entityId: msg.entityId ?? undefined,
      branchId: msg.branchId ?? undefined,
      priority: FIRST_WAVE_PRIORITY,
    });
    if (res.duplicate) {
      // The timed follow-up (or an earlier fallback) already owns this key: the push failed, so do not wait any longer.
      if (res.status === 'QUEUED') await this.messaging.sendNow(res.messageId);
      return null;
    }
    await this.audit.record({
      action: 'CREATE',
      entity: 'Message',
      entityId: res.messageId,
      branchId: msg.branchId,
      after: { fallbackOf: msg.id, template: templateCode, channel: 'WHATSAPP' },
    });
    this.logger.log(`WhatsApp fallback ${res.messageId} for failed push ${msg.id}`);
    return res.messageId;
  }
}
