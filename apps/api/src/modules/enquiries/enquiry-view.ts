import type { Prisma } from '@prisma/client';
import { plain } from '../requirements/plain';
import { ENQUIRY_MACHINE } from './domain/enquiry.machine';

export const ENQUIRY_INCLUDE = {
  client: { select: { id: true, name: true } },
  clientContact: { select: { id: true, name: true, mobile: true } },
  branch: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
  rateSentBy: { select: { id: true, name: true } },
  reason: { select: { id: true, type: true, code: true, label: true, labelHi: true } },
  enquiryLines: {
    orderBy: { lineNo: 'asc' },
    include: {
      route: {
        select: {
          id: true,
          origin: { select: { id: true, name: true } },
          destination: { select: { id: true, name: true } },
        },
      },
      vehicleType: { select: { id: true, name: true, category: true } },
    },
  },
  placements: {
    select: { id: true, number: true, status: true, qtyRequired: true, enquiryLineId: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.EnquiryInclude;

export type EnquiryRow = Prisma.EnquiryGetPayload<{ include: typeof ENQUIRY_INCLUDE }>;

const DEAD_PLACEMENT = ['CANCELLED', 'FAILED'];

/** Vehicles of each line already converted to (non-dead) placements. */
export function convertedByLine(e: Pick<EnquiryRow, 'placements'>): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of e.placements) {
    if (!p.enquiryLineId || DEAD_PLACEMENT.includes(p.status)) continue;
    m.set(p.enquiryLineId, (m.get(p.enquiryLineId) ?? 0) + p.qtyRequired);
  }
  return m;
}

/**
 * Staff view. `clientRatePaise` and each line's `targetRatePaise` are removed later by the global field mask unless the
 * caller holds the `client_rate` group (never decided here).
 */
export function presentEnquiry(e: EnquiryRow) {
  const converted = convertedByLine(e);
  const totalQty = e.enquiryLines.reduce((s, l) => s + l.qty, 0);
  const convertedQty = e.enquiryLines.reduce(
    (s, l) => s + Math.min(l.qty, converted.get(l.id) ?? 0),
    0,
  );
  return plain({
    ...e,
    enquiryLines: e.enquiryLines.map((l) => ({
      ...l,
      convertedQty: Math.min(l.qty, converted.get(l.id) ?? 0),
      remainingQty: Math.max(0, l.qty - (converted.get(l.id) ?? 0)),
    })),
    totalQty,
    convertedQty,
    remainingQty: totalQty - convertedQty,
    flags: {
      rateNotUpdated: e.status === 'RATE_NOT_UPDATED',
      rateSentLate: e.rateSentLate,
    },
    actions: ENQUIRY_MACHINE.actionsFrom(e.status),
  });
}
