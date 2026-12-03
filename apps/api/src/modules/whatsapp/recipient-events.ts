import { PrismaService } from '../../common/prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

/**
 * `recipient.updated` shows who was reached and who declined, so it goes to staff only: every recipient vendor's own
 * socket room is excluded (same rule as `RequirementEvents.quote`). Sockets are hints; a failure never reaches the caller.
 */
export async function emitRecipientUpdated(
  prisma: PrismaService,
  realtime: RealtimeService,
  kind: 'enquiry' | 'placement',
  requirementId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    const rows = await prisma.requirementRecipient.findMany({
      where: {
        ...(kind === 'enquiry' ? { enquiryId: requirementId } : { placementId: requirementId }),
        vendorId: { not: null },
      },
      select: { vendorId: true },
    });
    realtime.toRequirementExceptVendors(
      kind,
      requirementId,
      rows.map((r) => r.vendorId as string),
      'recipient.updated',
      payload,
    );
  } catch {
    /* sockets are hints only */
  }
}
