import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MessagingService } from '../messaging/messaging.service';
import type { EnqueueMessageInput } from '../messaging/messaging.types';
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
 * version, so a repeat call never double-sends. Vendors get WhatsApp to their primary contact, staff get push;
 * branch rows are reached through realtime rooms, not messages. Vendor payloads never carry rates or the client.
 */
@Injectable()
export class RequirementMessagingAdapter implements MessagingPort {
  private readonly logger = new Logger(RequirementMessagingAdapter.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
  ) {}

  async enqueueRequirement(m: RequirementMessage): Promise<void> {
    const rows = await this.prisma.requirementRecipient.findMany({
      where: { id: { in: m.recipientIds }, deliveryStatus: { not: 'SUPPRESSED' } },
      include: {
        vendor: {
          select: {
            language: true,
            vendorContacts: {
              where: { isActive: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              take: 1,
              select: { id: true },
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
    for (const r of rows) {
      const key = `req:${r.id}:v${m.version}:${m.reason}`;
      if (r.kind === 'VENDOR' && r.vendor?.vendorContacts[0]) {
        inputs.push({
          channel: 'WHATSAPP',
          idempotencyKey: key,
          recipient: { vendorContactId: r.vendor.vendorContacts[0].id },
          templateCode: TEMPLATE[m.reason],
          language: r.vendor.language,
          payload,
          entityType,
          entityId: m.requirementId,
        });
      } else if (r.kind === 'EMPLOYEE' && r.employeeId) {
        inputs.push({
          channel: 'PUSH',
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
      await this.messaging.enqueueMany(inputs);
    } catch (e) {
      this.logger.error(`enqueue failed for ${m.number}: ${String(e)}`);
    }
  }
}
