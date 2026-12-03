import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { smsFallbackFor } from './domain/sms';
import { MessagingService } from './messaging.service';
import { SmsProvider } from './providers/sms.provider';

/**
 * SMS fallback (ATOL-622): a critical WhatsApp alert that ends FAILED is sent once by SMS. "Once" is enforced by the
 * idempotency key `smsfb:<messageId>` (the messages table is unique on it) plus the `fallbackOfId` link, so a second
 * failure signal for the same message (send error, then a failed delivery report) never sends a second SMS.
 * Disabled until SMS_ENABLED and the MSG91 credentials are set.
 */
@Injectable()
export class SmsFallbackService implements OnModuleInit {
  private readonly logger = new Logger(SmsFallbackService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly settings: SettingsService,
    private readonly sms: SmsProvider,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.messaging.onFinalFailure((id) => this.fallback(id).then(() => undefined));
  }

  /** Returns the SMS message id, or null when no fallback applies (not eligible, off, or already sent). */
  async fallback(messageId: string): Promise<string | null> {
    const cfg = await this.settings.get('sms.fallback');
    if (!cfg.enabled || !this.sms.isEnabled()) return null;
    const msg = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!msg || msg.channel !== 'WHATSAPP' || msg.status !== 'FAILED' || msg.fallbackOfId)
      return null;
    const payload = (msg.payload ?? {}) as Record<string, unknown>;
    const waCode =
      typeof payload['templateCode'] === 'string' ? payload['templateCode'] : undefined;
    if (!waCode || !msg.recipientVendorContactId) return null;
    const phone = await this.settings.get('help.helpdeskPhone');
    const fb = smsFallbackFor(waCode, payload, phone);
    if (!fb) return null;
    const already = await this.prisma.message.count({ where: { fallbackOfId: msg.id } });
    if (already) return null;
    const res = await this.messaging.enqueue({
      channel: 'SMS',
      idempotencyKey: `smsfb:${msg.id}`,
      recipient: { vendorContactId: msg.recipientVendorContactId },
      language: msg.language,
      templateCode: fb.code,
      payload: { vars: fb.vars, ...fb.vars },
      entityType: msg.entityType ?? undefined,
      entityId: msg.entityId ?? undefined,
      branchId: msg.branchId ?? undefined,
    });
    if (res.duplicate) return null;
    await this.prisma.message.update({
      where: { id: res.messageId },
      data: { fallbackOfId: msg.id },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'Message',
      entityId: res.messageId,
      branchId: msg.branchId,
      after: { fallbackOf: msg.id, template: fb.code, channel: 'SMS' },
    });
    this.logger.log(`SMS fallback ${res.messageId} for failed WhatsApp ${msg.id}`);
    return res.messageId;
  }
}
