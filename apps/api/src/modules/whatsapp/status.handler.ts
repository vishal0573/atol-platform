import { emitRecipientUpdated } from './recipient-events';
import { Injectable, Logger } from '@nestjs/common';
import { DeliveryStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeService } from '../realtime/realtime.service';
import { SmsFallbackService } from '../messaging/sms-fallback.service';
import { CostService } from './cost.service';
import { normaliseCategory } from './domain/cost';

interface MetaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | string;
  timestamp?: string;
  recipient_id?: string;
  errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[];
  pricing?: { billable?: boolean; pricing_model?: string; category?: string };
}

const MAP: Record<string, DeliveryStatus> = {
  sent: 'SENT',
  delivered: 'DELIVERED',
  read: 'READ',
  failed: 'FAILED',
};
/** A status never moves backwards (M08 US-M08-06): webhooks arrive out of order. FAILED only replaces QUEUED / SENT. */
const RANK: Record<DeliveryStatus, number> = {
  QUEUED: 0,
  SUPPRESSED: 0,
  SENT: 1,
  DELIVERED: 2,
  READ: 3,
  FAILED: 1,
};
export const advances = (from: DeliveryStatus, to: DeliveryStatus): boolean => {
  if (to === 'FAILED') return from === 'QUEUED' || from === 'SENT';
  if (from === 'FAILED') return to !== 'QUEUED' && to !== 'SUPPRESSED' && RANK[to] >= 1;
  return RANK[to] > RANK[from];
};

/** Thrown when the message a status refers to is not stored yet: the job retries (the send may still be committing). */
export class MessageNotFoundYet extends Error {}

/** Delivery statuses from Meta -> messages, wa_messages, requirement_recipients (+ cost row, failure alert, sockets). */
@Injectable()
export class StatusHandler {
  private readonly logger = new Logger(StatusHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly cost: CostService,
    private readonly notifications: NotificationsService,
    private readonly smsFallback: SmsFallbackService,
  ) {}

  /** Returns false when the status was for a message we never sent (ignored, not an error). */
  async handle(s: MetaStatus): Promise<boolean> {
    const next = MAP[s.status];
    if (!next) return true;
    const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
    const msg = await this.prisma.message.findFirst({ where: { providerMsgId: s.id } });
    let wa = await this.prisma.waMessage.findUnique({ where: { providerMsgId: s.id } });
    if (!wa && msg) wa = await this.prisma.waMessage.findFirst({ where: { messageId: msg.id } });
    if (!msg && !wa) {
      // sent from another channel of the same number (WhatsApp Business app), or the send is still committing
      if (Date.now() - at.getTime() < 120_000) throw new MessageNotFoundYet(s.id);
      return false;
    }
    const err = s.errors?.[0];
    const errorCode = err?.code !== undefined ? String(err.code) : undefined;
    const errorText = (err?.error_data?.details ?? err?.message ?? err?.title)?.slice(0, 500);

    if (msg) {
      const data: Prisma.MessageUpdateInput = {};
      if (advances(msg.status, next)) {
        data.status = next;
        if (next === 'SENT') data.sentAt = msg.sentAt ?? at;
        if (next === 'DELIVERED' || next === 'READ') {
          data.sentAt = msg.sentAt ?? at;
          data.deliveredAt = msg.deliveredAt ?? at;
        }
        if (next === 'READ') data.readAt = msg.readAt ?? at;
        if (next === 'FAILED') {
          data.failedAt = at;
          data.errorCode = (errorCode ?? 'FAILED').slice(0, 40);
          data.error = errorText;
        }
      }
      if (s.pricing) {
        const category = normaliseCategory(s.pricing.category);
        const billable = s.pricing.billable === true;
        data.billable = billable;
        data.costCategory = category;
        data.costPaise = BigInt(await this.cost.costFor(category, billable));
      }
      if (Object.keys(data).length) {
        await this.prisma.message.update({ where: { id: msg.id }, data });
        if (s.pricing) void this.cost.checkBudget().catch((e) => this.logger.warn(String(e)));
      }
      await this.updateRecipient(msg, next, at);
      if (next === 'FAILED' && advances(msg.status, 'FAILED')) {
        await this.alertFailure(msg, errorCode);
        // a critical alert that WhatsApp reported undelivered goes once by SMS (ATOL-622)
        await this.smsFallback.fallback(msg.id).catch((e) => this.logger.warn(String(e)));
      }
    }

    if (wa) {
      const data: Prisma.WaMessageUpdateInput = {};
      if (advances(wa.status, next)) data.status = next;
      if (!wa.providerMsgId) data.providerMsgId = s.id;
      if (Object.keys(data).length) {
        await this.prisma.waMessage.update({ where: { id: wa.id }, data });
        const conv = await this.prisma.waConversation.findUnique({
          where: { id: wa.conversationId },
          select: { branchId: true },
        });
        this.realtime.emit(
          conv?.branchId ? `branch:${conv.branchId}` : 'mgmt:company',
          'wa.message.status',
          {
            conversationId: wa.conversationId,
            waMessageId: wa.id,
            status: data.status ?? wa.status,
          },
        );
      }
    }
    return true;
  }

  /** Requirement delivery panel: per vendor channel status and times (M08 US-M08-06). */
  private async updateRecipient(
    msg: {
      id: string;
      entityType: string | null;
      entityId: string | null;
      recipientVendorContactId: string | null;
    },
    next: DeliveryStatus,
    at: Date,
  ): Promise<void> {
    if (!msg.entityId || !msg.recipientVendorContactId) return;
    if (msg.entityType !== 'Enquiry' && msg.entityType !== 'Placement') return;
    const contact = await this.prisma.vendorContact.findUnique({
      where: { id: msg.recipientVendorContactId },
      select: { vendorId: true },
    });
    if (!contact) return;
    const kind = msg.entityType === 'Enquiry' ? 'enquiry' : 'placement';
    const row = await this.prisma.requirementRecipient.findFirst({
      where: {
        vendorId: contact.vendorId,
        ...(kind === 'enquiry' ? { enquiryId: msg.entityId } : { placementId: msg.entityId }),
      },
    });
    if (!row || !advances(row.deliveryStatus, next)) return;
    const data: Prisma.RequirementRecipientUpdateInput = { deliveryStatus: next };
    if (next === 'SENT') data.sentAt = row.sentAt ?? at;
    if (next === 'DELIVERED' || next === 'READ') {
      data.sentAt = row.sentAt ?? at;
      data.deliveredAt = row.deliveredAt ?? at;
      if (row.contactStatus === 'SENT') data.contactStatus = 'DELIVERED';
    }
    if (next === 'READ') {
      data.readAt = row.readAt ?? at;
      if (row.contactStatus === 'SENT' || row.contactStatus === 'DELIVERED')
        data.contactStatus = 'SEEN';
    }
    const updated = await this.prisma.requirementRecipient.update({ where: { id: row.id }, data });
    await emitRecipientUpdated(this.prisma, this.realtime, kind, msg.entityId, {
      requirementId: msg.entityId,
      vendorId: contact.vendorId,
      contactStatus: updated.contactStatus,
      deliveryStatus: updated.deliveryStatus,
    });
  }

  /** EV-38: tell the staff member who sent it ("Not reached"). System-sent messages have no sender and only show in the log. */
  private async alertFailure(
    msg: {
      id: string;
      createdBy: string | null;
      entityType: string | null;
      entityId: string | null;
    },
    code?: string,
  ) {
    if (!msg.createdBy) return;
    await this.notifications.notify(
      { userIds: [msg.createdBy] },
      {
        type: 'message.failed',
        titleKey: 'notif.message.failed.title',
        bodyKey: 'notif.message.failed.body',
        params: { code: code ?? 'FAILED' },
        severity: 'WARN',
        entityType: msg.entityType ?? 'Message',
        entityId: msg.entityId ?? msg.id,
        deepLink: `/messages/${msg.id}`,
      },
    );
  }
}
