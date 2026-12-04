import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MessagingService } from '../messaging/messaging.service';
import type { MessagingPort, RequirementMessage } from './ports';

const TEMPLATE: Record<RequirementMessage['reason'], string> = {
  POST: 'requirement_new',
  EDIT: 'requirement_updated',
  MANUAL_ADD: 'requirement_new',
  CANCEL: 'requirement_cancelled',
  EXTEND: 'requirement_extended',
};

const ENQUEUE_CONCURRENCY = 8;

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
    const send = async (r: (typeof rows)[number]): Promise<void> => {
      const key = `req:${r.id}:v${m.version}:${m.reason}`;
      const payload = {
        number: m.number,
        kind: m.kind,
        priority: m.priority,
        requirementId: m.requirementId,
      };
      try {
        if (r.kind === 'VENDOR' && r.vendor?.vendorContacts[0]) {
          await this.messaging.enqueue({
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
          await this.messaging.enqueue({
            channel: 'PUSH',
            idempotencyKey: key,
            recipient: { employeeId: r.employeeId },
            templateCode: TEMPLATE[m.reason],
            payload,
            entityType,
            entityId: m.requirementId,
          });
        }
      } catch (e) {
        this.logger.error(`enqueue failed for recipient ${r.id}: ${String(e)}`);
      }
    };
    // Bounded concurrency (ATOL-639 load test): 50 sequential enqueues (about 5 queries each) made `post` take ~1 s on a quiet
    // system. Each enqueue is idempotent on its key and independent, so a few at a time is safe and keeps the DB pool free.
    for (let i = 0; i < rows.length; i += ENQUEUE_CONCURRENCY) {
      await Promise.all(rows.slice(i, i + ENQUEUE_CONCURRENCY).map(send));
    }
  }
}
