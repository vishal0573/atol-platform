import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MessagingService } from '../messaging/messaging.service';
import type { AssistedQuoteEvent, QuoteNotifier } from '../quotes/quote-notifier';

const rupees = (paise: number): string => `₹${(paise / 100).toLocaleString('en-IN')}`;

/**
 * Implements the quotes module's `QUOTE_NOTIFIER` port: after staff record a rate for a vendor (call / WhatsApp reply)
 * the vendor gets the `quote_recorded_by_staff` template (WA-06) so a wrong entry is caught at once. One message per
 * quote and rate; consent and approved-template rules are applied by the messaging queue and provider.
 */
@Injectable()
export class WhatsAppQuoteNotifier implements QuoteNotifier {
  private readonly logger = new Logger(WhatsAppQuoteNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
  ) {}

  async assistedRecorded(e: AssistedQuoteEvent): Promise<void> {
    try {
      const contact = await this.prisma.vendorContact.findFirst({
        where: { vendorId: e.vendorId, isActive: true },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      if (!contact) return;
      const req =
        e.requirementKind === 'placement'
          ? await this.prisma.placement.findUnique({
              where: { id: e.requirementId },
              select: {
                branchId: true,
                route: {
                  select: {
                    origin: { select: { name: true } },
                    destination: { select: { name: true } },
                  },
                },
                vehicleType: { select: { name: true } },
              },
            })
          : null;
      const line =
        e.requirementKind === 'enquiry'
          ? await this.prisma.enquiryLine.findFirst({
              where: { enquiryId: e.requirementId },
              orderBy: { lineNo: 'asc' },
              select: {
                enquiry: { select: { branchId: true } },
                route: {
                  select: {
                    origin: { select: { name: true } },
                    destination: { select: { name: true } },
                  },
                },
                vehicleType: { select: { name: true } },
              },
            })
          : null;
      const r = req ?? line;
      const staff = e.enteredByUserId
        ? await this.prisma.user.findUnique({
            where: { id: e.enteredByUserId },
            select: { employee: { select: { name: true } } },
          })
        : null;
      await this.messaging.enqueue({
        channel: 'WHATSAPP',
        idempotencyKey: `quote-recorded:${e.quoteId}:${e.ratePaise}`,
        recipient: { vendorContactId: contact.id },
        templateCode: 'quote_recorded_by_staff',
        payload: {
          vars: {
            req_no: e.requirementNumber,
            route: r ? `${r.route.origin.name} → ${r.route.destination.name}` : '-',
            vehicle: r?.vehicleType.name ?? '-',
            rate: rupees(e.ratePaise),
            qty: e.qty,
            availability: 'today',
            staff_name: staff?.employee?.name ?? 'ATOL',
          },
        },
        entityType: e.requirementKind === 'placement' ? 'Placement' : 'Enquiry',
        entityId: e.requirementId,
        createdBy: e.enteredByUserId ?? undefined,
      });
    } catch (err) {
      this.logger.error(`assisted-quote confirmation failed: ${(err as Error).message}`); // never blocks the quote
    }
  }
}
