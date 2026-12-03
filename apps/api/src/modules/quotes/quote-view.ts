import type { Quote } from '@prisma/client';
import { totalPaise } from './domain/quote.rules';

/**
 * The vendor's view of its OWN quote: an explicit whitelist (never benchmark, variance, other vendors, or who
 * selected it). New columns stay invisible to vendors until added here.
 */
export function presentVendorQuote(q: Quote) {
  const rate = Number(q.ratePaise);
  const rate2 = q.rate2Paise === null ? null : Number(q.rate2Paise);
  return {
    id: q.id,
    placementId: q.placementId,
    enquiryId: q.enquiryId,
    enquiryLineId: q.enquiryLineId,
    vehicleTypeId: q.vehicleTypeId,
    status: q.status,
    ratePaise: rate,
    rate2Paise: rate2,
    totalPaise: totalPaise(rate, rate2),
    qtyAvailable: q.qtyAvailable,
    availability: q.availability,
    availableAt: q.availableAt,
    validTill: q.validTill,
    remarks: q.remarks,
    source: q.source,
    isLate: q.isLate,
    revisionNo: q.revisionNo,
    locked: !!q.lockedAt || q.status === 'SELECTED',
    receivedAt: q.receivedAt,
    updatedAt: q.updatedAt,
  };
}
