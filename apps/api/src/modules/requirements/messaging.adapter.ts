import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MessagingService } from '../messaging/messaging.service';
import {
  FIRST_WAVE_PRIORITY,
  TAIL_PRIORITY,
  type EnqueueMessageInput,
  type EnqueueResult,
} from '../messaging/messaging.types';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { followUpKey } from '../messaging/push-follow-up.service';
import type { MessagingPort, RequirementMessage } from './ports';

const TEMPLATE: Record<RequirementMessage['reason'], string> = {
  POST: 'requirement_new',
  EDIT: 'requirement_updated',
  MANUAL_ADD: 'requirement_new',
  CANCEL: 'requirement_cancelled',
  EXTEND: 'requirement_extended',
};

/**
 * Binds the requirements MessagingPort to the messaging queue (M08). One message per stored recipient row and
 * version, so a repeat call never double-sends. Vendors go to their primary contact on the channel stored on the
 * recipient row: PUSH when it says PUSH, push is live and the contact has a signed-in app user with a device token,
 * otherwise WhatsApp. A vendor push is followed by a WhatsApp copy (now for urgent, after the configured delay for normal,
 * unless the push is seen); a push that fails is re-sent by WhatsApp at once (`PushFallbackService`). Staff get push; branch
 * rows are reached through realtime rooms, not messages. Vendor payloads never carry rates or the client.
 *
 * Fairness (D-LT-9): the first `MESSAGING_FIRST_WAVE` recipients of a fan-out (best rank first) are queued at
 * `FIRST_WAVE_PRIORITY`, the rest at `TAIL_PRIORITY`, so a new requirement's first messages never wait behind the long
 * tail of an older fan-out; the 70/s limiter is unchanged.
 */
@Injectable()
export class RequirementMessagingAdapter implements MessagingPort {
  private readonly logger = new Logger(RequirementMessagingAdapter.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly config: ConfigService<Env, true>,
    private readonly settings: SettingsService,
  ) {}

  async enqueueRequirement(m: RequirementMessage): Promise<void> {
    const rows = await this.prisma.requirementRecipient.findMany({
      where: { id: { in: m.recipientIds }, deliveryStatus: { not: 'SUPPRESSED' } },
      orderBy: [{ rank: 'asc' }, { createdAt: 'asc' }],
      include: {
        vendor: {
          select: {
            language: true,
            vendorContacts: {
              where: { isActive: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
              select: {
                id: true,
                users: {
                  select: {
                    devices: {
                      where: { revokedAt: null, fcmToken: { not: null } },
                      take: 1,
                      select: { id: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    const entityType = m.kind === 'ENQUIRY' ? 'Enquiry' : 'Placement';
    const payload = {
      number: m.number,
      kind: m.kind,
      priority: m.priority,
      requirementId: m.requirementId,
    };
    const inputs: EnqueueMessageInput[] = [];
    /** Vendor pushes (index in `inputs`) whose WhatsApp copy is scheduled once the push message exists. */
    const pushed: number[] = [];
    const pushLive = this.config.get('PUSH_ENABLED', { infer: true });
    const firstWave = this.config.get('MESSAGING_FIRST_WAVE', { infer: true });
    for (const r of rows) {
      const key = `req:${r.id}:v${m.version}:${m.reason}`;
      const priority = inputs.length < firstWave ? FIRST_WAVE_PRIORITY : TAIL_PRIORITY;
      if (r.kind === 'VENDOR' && r.vendor?.vendorContacts[0]) {
        const contact = r.vendor.vendorContacts[0];
        const push = r.channel === 'PUSH' && pushLive && !!contact.users?.devices.length;
        if (push) pushed.push(inputs.length);
        inputs.push({
          channel: push ? 'PUSH' : 'WHATSAPP',
          priority,
          idempotencyKey: key,
          recipient: { vendorContactId: contact.id },
          templateCode: TEMPLATE[m.reason],
          language: r.vendor.language,
          payload,
          entityType,
          entityId: m.requirementId,
        });
      } else if (r.kind === 'EMPLOYEE' && r.employeeId) {
        inputs.push({
          channel: 'PUSH',
          priority,
          idempotencyKey: key,
          recipient: { employeeId: r.employeeId },
          templateCode: TEMPLATE[m.reason],
          payload,
          entityType,
          entityId: m.requirementId,
        });
      }
    }
    // One batch (ATOL-702, D-LT-1): a fan-out of ~50 recipients was ~5 queries per message. The batch is idempotent on
    // each key and an unresolvable recipient is skipped and logged, so a failure never blocks the others.
    try {
      const results = await this.messaging.enqueueMany(inputs);
      if (pushed.length) await this.followUps(m, inputs, results, pushed);
    } catch (e) {
      this.logger.error(`enqueue failed for ${m.number}: ${String(e)}`);
    }
  }

  /**
   * M08 "push first, WhatsApp follows if not seen": for every vendor push a WhatsApp copy is queued under the key
   * `pushfb:<pushId>` (also the key of the failed-push fallback, so the vendor never gets two). Urgent and critical
   * requirements, or a configured delay of 0, send it at once; normal ones wait `channel.push.whatsappDelayMin`
   * minutes as a delayed job, which is held at send time if the push was seen or the requirement closed
   * (`PushFollowUpService`). A cancellation is still sent when the requirement is closed (that is its news).
   */
  private async followUps(
    m: RequirementMessage,
    inputs: EnqueueMessageInput[],
    results: (EnqueueResult | null)[],
    pushed: number[],
  ): Promise<void> {
    const delayMin = await this.settings.get('channel.push.whatsappDelayMin');
    const atOnce = m.priority !== 'NORMAL' || delayMin === 0;
    const copies: EnqueueMessageInput[] = [];
    for (const ix of pushed) {
      const push = inputs[ix];
      const res = results[ix];
      if (!push || !res) continue;
      copies.push({
        channel: 'WHATSAPP',
        priority: FIRST_WAVE_PRIORITY,
        idempotencyKey: followUpKey(res.messageId),
        recipient: push.recipient,
        templateCode: push.templateCode,
        language: push.language,
        payload: {
          ...push.payload,
          followUpOf: res.messageId,
          ...(m.reason === 'CANCEL' ? {} : { requireOpen: true }),
        },
        entityType: push.entityType,
        entityId: push.entityId,
        ...(atOnce ? {} : { delayMs: delayMin * 60_000 }),
      });
    }
    if (copies.length) await this.messaging.enqueueMany(copies);
  }
}
