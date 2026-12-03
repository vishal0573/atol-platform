/**
 * Pure KPI arithmetic for funnels and dashboards (M20 US-M20-01/02, M13). Zero division is `null` (shown as "-", never
 * 0 %), percentages are rounded to one decimal.
 */
export const round1 = (n: number): number => Math.round(n * 10) / 10;

/** `part / whole` in percent, one decimal; `null` when `whole` is 0. */
export function pct(part: number, whole: number): number | null {
  return whole > 0 ? round1((part / whole) * 100) : null;
}

export interface EnquiryCounts {
  received: number;
  goodRate: number;
  rateSentInTime: number;
  rateSentLate: number;
  rateNotUpdated: number;
  converted: number;
  closedWon: number;
  closedLost: number;
  noResponse: number;
  cancelled: number;
}

export const EMPTY_ENQUIRY_COUNTS: EnquiryCounts = {
  received: 0,
  goodRate: 0,
  rateSentInTime: 0,
  rateSentLate: 0,
  rateNotUpdated: 0,
  converted: 0,
  closedWon: 0,
  closedLost: 0,
  noResponse: 0,
  cancelled: 0,
};

export interface PlacementCounts {
  requested: number;
  requestedVehicles: number;
  placed: number;
  placedVehicles: number;
  placedRequired: number;
  partial: number;
  partialVehicles: number;
  partialRequired: number;
  failed: number;
  failedVehicles: number;
  cancelled: number;
  open: number;
}

export const EMPTY_PLACEMENT_COUNTS: PlacementCounts = {
  requested: 0,
  requestedVehicles: 0,
  placed: 0,
  placedVehicles: 0,
  placedRequired: 0,
  partial: 0,
  partialVehicles: 0,
  partialRequired: 0,
  failed: 0,
  failedVehicles: 0,
  cancelled: 0,
  open: 0,
};

export function addCounts<T extends object>(a: T, b: T): T {
  const out = { ...a } as Record<string, number>;
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + (v as number);
  return out as unknown as T;
}

export type TargetStatus = 'GREEN' | 'RED' | 'NONE';

export interface TargetMarker {
  targetPct: number | null;
  actualPct: number | null;
  status: TargetStatus;
  /** actual - target, in percentage points; null when either is missing. */
  gapPct: number | null;
}

/** No target set (or no data) = no marker (US-M20-02.3); at or above the target is green, below is red. */
export function targetMarker(actualPct: number | null, targetPct: number | null): TargetMarker {
  if (targetPct === null || actualPct === null)
    return { targetPct, actualPct, status: 'NONE', gapPct: null };
  return {
    targetPct,
    actualPct,
    status: actualPct >= targetPct ? 'GREEN' : 'RED',
    gapPct: round1(actualPct - targetPct),
  };
}

export interface FunnelStage {
  key: 'received' | 'goodRate' | 'rateSentInTime' | 'rateNotUpdated' | 'converted';
  count: number;
  /** The stage this one is measured against (`null` for the first). */
  parent: FunnelStage['key'] | null;
  pctOfParent: number | null;
  pctOfTotal: number | null;
}

/**
 * Enquiry funnel stages in M20 order. `rateNotUpdated` is the loss branch of `goodRate`; `converted` is measured against
 * all received enquiries (that ratio is the conversion rate the target applies to).
 */
export function enquiryStages(c: EnquiryCounts): FunnelStage[] {
  const defs: [FunnelStage['key'], number, FunnelStage['key'] | null][] = [
    ['received', c.received, null],
    ['goodRate', c.goodRate, 'received'],
    ['rateSentInTime', c.rateSentInTime, 'goodRate'],
    ['rateNotUpdated', c.rateNotUpdated, 'goodRate'],
    ['converted', c.converted, 'received'],
  ];
  const counts = new Map(defs.map(([k, n]) => [k, n]));
  return defs.map(([key, count, parent]) => ({
    key,
    count,
    parent,
    pctOfParent: parent ? pct(count, counts.get(parent) ?? 0) : null,
    pctOfTotal: pct(count, c.received),
  }));
}

export interface EnquiryRates {
  conversionPct: number | null;
  rateSentInTimePct: number | null;
  rateNotUpdatedPct: number | null;
}

export function enquiryRates(c: EnquiryCounts): EnquiryRates {
  return {
    conversionPct: pct(c.converted, c.received),
    rateSentInTimePct: pct(c.rateSentInTime, c.goodRate),
    rateNotUpdatedPct: pct(c.rateNotUpdated, c.goodRate),
  };
}

export type SuccessUnit = 'placements' | 'vehicles';

/**
 * Placement success rate over decided placements (placed, partly placed, failed; cancelled and still open ones are not
 * decided). In `placements` unit only fully placed ones count as success (800 requested, 500 placed, 300 failed = 62.5 %);
 * in `vehicles` unit a partly placed placement counts the vehicles it placed (M20 US-M20-02, unit shown to the user).
 */
export function placementSuccess(
  c: PlacementCounts,
  unit: SuccessUnit,
): { unit: SuccessUnit; success: number; decided: number; ratePct: number | null } {
  if (unit === 'vehicles') {
    const success = c.placedVehicles + c.partialVehicles;
    const decided = c.placedRequired + c.partialRequired + c.failedVehicles;
    return { unit, success, decided, ratePct: pct(success, decided) };
  }
  const decided = c.placed + c.partial + c.failed;
  return { unit, success: c.placed, decided, ratePct: pct(c.placed, decided) };
}

export interface ShareRow {
  key: string;
  count: number;
  pct: number | null;
}

/** Share of each key in the total, largest first; an empty set stays empty (never a row of zero percent). */
export function shares(counts: Record<string, number>): ShareRow[] {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, count]) => ({ key, count, pct: pct(count, total) }));
}

export type RedLevel = 'RED' | 'AMBER' | 'GREEN';

/** Branch heat on the area dashboard: any level-2 (or higher) escalation makes a branch red (M13 US-M13-06.3). */
export function branchHeat(x: {
  escalationsL2: number;
  overdue: number;
  rateNotUpdated: number;
}): RedLevel {
  if (x.escalationsL2 > 0) return 'RED';
  if (x.overdue > 0 || x.rateNotUpdated > 0) return 'AMBER';
  return 'GREEN';
}
