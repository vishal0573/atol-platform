import type { Channel, EnquiryDuration, EnquiryType, Priority } from '@prisma/client';

export type RequirementType = EnquiryType | 'PLACEMENT';

/**
 * R-06..R-09, product 04 section 2: vendors (brokers and owners) only ever receive placements and immediate
 * SINGLE/MULTIPLE enquiries. RFQ and CONTRACT never do, and non-immediate durations behave as CONTRACT.
 */
export function vendorsAllowed(type: RequirementType, duration: EnquiryDuration): boolean {
  if (type === 'PLACEMENT') return true;
  return (type === 'SINGLE' || type === 'MULTIPLE') && duration === 'IMMEDIATE';
}

/** Internal-only enquiries (branches, RMs, Zonal Heads); the complement of `vendorsAllowed` for enquiries. */
export function isInternalOnly(type: EnquiryType, duration: EnquiryDuration): boolean {
  return !vendorsAllowed(type, duration);
}

/** CONTRACT (and any non-immediate enquiry) also goes to Regional Managers and Zonal Heads. */
export function reachesRmAndZh(type: EnquiryType, duration: EnquiryDuration): boolean {
  return type === 'CONTRACT' || duration !== 'IMMEDIATE';
}

/** Timer family of an enquiry (settings `timers.enquiry*`, `timers.rateNotUpdated.*`). */
export function enquiryTimerKind(
  type: EnquiryType,
  duration: EnquiryDuration,
): 'enquiry' | 'enquiryLarge' {
  return vendorsAllowed(type, duration) ? 'enquiry' : 'enquiryLarge';
}

export function rateLimitKind(type: EnquiryType, duration: EnquiryDuration): 'immediate' | 'large' {
  return vendorsAllowed(type, duration) ? 'immediate' : 'large';
}

/** Channel of a branch/employee recipient row. */
export function internalChannel(type: RequirementType, duration: EnquiryDuration): Channel {
  return type !== 'PLACEMENT' && isInternalOnly(type, duration) ? 'EMAIL' : 'DESKTOP';
}

export function includeRmCopy(priority: Priority): boolean {
  return priority !== 'NORMAL';
}
