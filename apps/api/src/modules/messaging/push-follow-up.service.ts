import { Injectable, OnModuleInit } from '@nestjs/common';
import type { PlacementStatus } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OPEN_STATUSES as ENQUIRY_OPEN } from '../enquiries/domain/enquiry.machine';
import { MessagingService } from './messaging.service';

/** Placement statuses in which vendors can still act on the message. */
const PLACEMENT_OPEN: readonly PlacementStatus[] = [
  'POSTED',
  'QUOTES_RECEIVED',
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
];

/** Idempotency key of the WhatsApp copy that follows (or covers) a push; shared with `PushFallbackService`. */
export const followUpKey = (pushMessageId: string): string => `pushfb:${pushMessageId}`;

/**
 * Push seen tracking and the WhatsApp follow-up guard (M08 US-M08-04 / US-M08-12, rule "push first, WhatsApp follows if
 * not seen"). The follow-up is an ordinary delayed WhatsApp message (BullMQ delayed job `msg_<id>`, key
 * `pushfb:<pushId>`, so it can exist only once) whose payload says `followUpOf: <pushId>`. Nothing polls: when the job
 * comes due, `deliver` asks this guard, which holds the message if the push was seen or the requirement closed.
 * `markSeen` also cancels the waiting copy at once, so the log shows why it was not sent.
 */
@Injectable()
export class PushFollowUpService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.messaging.onBeforeSend((m) => this.guard(m.payload));
  }

  /** Returns the code that holds a follow-up (`PUSH_SEEN`, `REQUIREMENT_CLOSED`), or null when it may be sent. */
  async guard(payload: Record<string, unknown>): Promise<string | null> {
    const pushId = payload['followUpOf'];
    if (typeof pushId !== 'string') return null;
    const push = await this.prisma.message.findUnique({
      where: { id: pushId },
      select: { status: true, readAt: true },
    });
    if (push && (push.status === 'READ' || push.readAt)) return 'PUSH_SEEN';
    if (payload['requireOpen'] === true && !(await this.isOpen(payload)))
      return 'REQUIREMENT_CLOSED';
    return null;
  }

  private async isOpen(payload: Record<string, unknown>): Promise<boolean> {
    const id = payload['requirementId'];
    if (typeof id !== 'string') return true;
    if (payload['kind'] === 'ENQUIRY') {
      const e = await this.prisma.enquiry.findUnique({ where: { id }, select: { status: true } });
      return !!e && ENQUIRY_OPEN.includes(e.status);
    }
    const p = await this.prisma.placement.findUnique({ where: { id }, select: { status: true } });
    return !!p && PLACEMENT_OPEN.includes(p.status);
  }

  /**
   * The signed-in user opened the push (or the item it points to). Only the push addressed to this user can be marked;
   * any other id is NOT_FOUND, so message ids of other people leak nothing. Idempotent: a repeat changes nothing.
   */
  async markSeen(user: AuthUser, messageId: string): Promise<void> {
    const msg = await this.prisma.message.findFirst({
      where: { id: messageId, channel: 'PUSH', recipientAddress: `user:${user.id}` },
      select: { id: true, status: true, branchId: true },
    });
    if (!msg) throw new AppException('NOT_FOUND');
    const now = new Date();
    const done = await this.prisma.message.updateMany({
      where: { id: msg.id, status: { in: ['SENT', 'DELIVERED'] } },
      data: { status: 'READ', readAt: now },
    });
    if (done.count) {
      await this.audit.record({
        action: 'UPDATE',
        entity: 'Message',
        entityId: msg.id,
        branchId: msg.branchId,
        actorId: user.id,
        before: { status: msg.status },
        after: { status: 'READ' },
      });
    }
    // Whenever the push counts as seen (also on a repeat call), the waiting WhatsApp copy is not needed.
    if (done.count || msg.status === 'READ') {
      const copy = await this.prisma.message.findUnique({
        where: { idempotencyKey: followUpKey(msg.id) },
        select: { id: true, status: true },
      });
      if (copy?.status === 'QUEUED') await this.messaging.cancelQueued(copy.id, 'PUSH_SEEN');
    }
  }
}
