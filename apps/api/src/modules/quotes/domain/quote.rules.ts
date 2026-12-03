import type { EnquiryStatus, PlacementStatus, QuoteStatus } from '@prisma/client';

/** Pure quote rules (M06, doc 04 sections 1.4 and 5). No I/O, so every branch is unit-tested. */

export type LatePolicy = 'REJECT' | 'ACCEPT_FLAGGED' | 'ACCEPT_UNTIL_SELECTION';

/** Enquiry statuses in which quotes are still taken (late ones follow the policy). */
export const QUOTABLE_ENQUIRY: readonly EnquiryStatus[] = [
  'POSTED',
  'QUOTING',
  'UNDER_EVALUATION',
  'RATE_NOT_UPDATED',
];
/** Placement statuses in which quotes are still taken. */
export const QUOTABLE_PLACEMENT: readonly PlacementStatus[] = [
  'POSTED',
  'QUOTES_RECEIVED',
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
];
/** Once a placement is here a selection exists: ACCEPT_UNTIL_SELECTION stops accepting late quotes. */
export const SELECTION_STARTED_PLACEMENT: readonly PlacementStatus[] = [
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
];

/** Quote statuses a vendor/staff may still change. */
export const EDITABLE_QUOTE: readonly QuoteStatus[] = ['SUBMITTED'];
/** Statuses a new entry may revive as a revision of the same quote (one live quote per vendor per line). */
export const REVIVABLE_QUOTE: readonly QuoteStatus[] = ['SUBMITTED', 'WITHDRAWN', 'DECLINED'];

export interface DeadlineInput {
  now: Date;
  deadline: Date | null;
  policy: LatePolicy;
  selectionStarted: boolean;
  /** Staff holding `quotes.late` may still enter a quote the policy would reject. */
  canOverride: boolean;
}

export interface DeadlineResult {
  allowed: boolean;
  late: boolean;
}

/** After the quote deadline the late-quote policy decides (doc 04 s5, M06 US-09). Server time decides lateness. */
export function evaluateDeadline(i: DeadlineInput): DeadlineResult {
  const late = !!i.deadline && i.now.getTime() > i.deadline.getTime();
  if (!late) return { allowed: true, late: false };
  if (i.canOverride) return { allowed: true, late: true };
  switch (i.policy) {
    case 'REJECT':
      return { allowed: false, late: true };
    case 'ACCEPT_UNTIL_SELECTION':
      return { allowed: !i.selectionStarted, late: true };
    default:
      return { allowed: true, late: true };
  }
}

export interface QuoteValues {
  ratePaise: number;
  rate2Paise: number | null;
  qtyAvailable: number;
  availability: 'NOW' | 'FROM_DATE' | 'NOT_AVAILABLE';
  availableAt: Date | null;
  validTill: Date | null;
  remarks: string | null;
  vehicleTypeId: string | null;
}

export const REVISION_FIELDS = [
  'ratePaise',
  'rate2Paise',
  'qtyAvailable',
  'availability',
  'availableAt',
  'validTill',
  'remarks',
  'vehicleTypeId',
] as const satisfies readonly (keyof QuoteValues)[];

const norm = (v: unknown): unknown => (v instanceof Date ? v.getTime() : (v ?? null));

/** Fields that differ between two versions of a quote; empty = nothing to revise (a repeat submit is a no-op). */
export function diffQuote(prev: QuoteValues, next: QuoteValues) {
  const out: { field: (typeof REVISION_FIELDS)[number]; from: unknown; to: unknown }[] = [];
  for (const field of REVISION_FIELDS) {
    if (norm(prev[field]) !== norm(next[field]))
      out.push({ field, from: prev[field], to: next[field] });
  }
  return out;
}

/** Total of a two-part rate (the figure used for the grid, benchmarks and the allocation). */
export const totalPaise = (rate: number, rate2: number | null | undefined): number =>
  rate + (rate2 ?? 0);

export interface SortableRow {
  status: string;
  isLate: boolean;
  totalPaise: number;
  receivedAt: Date | string;
  approved?: boolean;
}

const LIVE = new Set(['SUBMITTED', 'SELECTED']);

/**
 * Grid order (M06 US-07/15): live quotes first by total rate (lowest first, on-time before late, approved vendors
 * first on a tie of group), then selected-out/withdrawn/declined rows. The lowest is never auto-selected.
 */
export function compareRows(a: SortableRow, b: SortableRow): number {
  const la = LIVE.has(a.status) ? 0 : 1;
  const lb = LIVE.has(b.status) ? 0 : 1;
  if (la !== lb) return la - lb;
  if (a.isLate !== b.isLate) return a.isLate ? 1 : -1;
  if (la === 0 && a.totalPaise !== b.totalPaise) return a.totalPaise - b.totalPaise;
  return new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime();
}

/** Marketing summary over live quotes only (withdrawn and declined are excluded, M06 US-07). */
export const isLiveForSummary = (status: string): boolean =>
  status === 'SUBMITTED' || status === 'SELECTED';

/** Quantity a quote may offer: at most what the requirement needs (M06 US-02.4). */
export const capQty = (offered: number, required: number): { qty: number; capped: boolean } =>
  offered > required ? { qty: required, capped: true } : { qty: offered, capped: false };
