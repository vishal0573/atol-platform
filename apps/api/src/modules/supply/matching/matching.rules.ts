import { isFleetAvailableAt } from '../domain/fleet-availability';
import type {
  MatchContext,
  MatchReason,
  MatchRecipient,
  MatchResult,
  MatchSource,
  MatchWarning,
  VendorRouteRow,
  VendorRow,
} from './matching.types';

/** Match strength (doc 04 section 5): exact route > return route > origin region > destination region > broker link. */
export const STRENGTH: Record<MatchReason, number> = {
  OWN_FLEET_AVAILABLE: 0,
  ROUTE: 5,
  RETURN_ROUTE: 4,
  ORIGIN_REGION: 3,
  DEST_REGION: 2,
  RETURN_REGION: 2,
  BROKER_LINK: 1,
};

const SOURCE_ORDER: Record<Exclude<MatchSource, 'OWN_FLEET'>, number> = {
  OWNER: 0,
  BROKER: 1,
  BROKER_CUM_OWNER: 2,
};

const DAY_MS = 86_400_000;

const sourceOf = (type: VendorRow['type']): Exclude<MatchSource, 'OWN_FLEET'> =>
  type === 'OWNER' ? 'OWNER' : type === 'BROKER' ? 'BROKER' : 'BROKER_CUM_OWNER';

/** ACTIVE vendors only; pending, inactive, suspended, blacklisted and soft-deleted never receive requirements. */
export function isVendorEligible(v: VendorRow): boolean {
  return v.status === 'ACTIVE' && v.isActive && v.deletedAt === null;
}

/**
 * A vendor can be reached when they use the app (push) or have an active contact who gave WhatsApp consent and has
 * not opted out afterwards (ATOL-301: consent before messaging; M05-05: opted-out vendors are excluded).
 */
export function isVendorReachable(v: VendorRow): boolean {
  if (v.appStatus === 'ACTIVE') return true;
  return v.contacts.some(
    (c) =>
      c.isActive &&
      c.waOptInAt !== null &&
      (c.waOptOutAt === null || c.waOptOutAt.getTime() < c.waOptInAt.getTime()),
  );
}

function recencyBonus(last: Date | null, now: Date): number {
  if (!last) return 0;
  const age = now.getTime() - last.getTime();
  return age <= 30 * DAY_MS ? 10 : age <= 90 * DAY_MS ? 5 : 0;
}

interface Candidate {
  vendor: VendorRow;
  reasons: Set<MatchReason>;
  approved: boolean;
  preferred: boolean;
}

/** Which tags does one vendor_routes row earn for this requirement? Vehicle type is checked by the caller. */
export function reasonsForRow(row: VendorRouteRow, ctx: MatchContext): MatchReason[] {
  const out: MatchReason[] = [];
  const { includeReturnRoute, regionFallback } = ctx.settings;
  if (row.routeId) {
    if (ctx.routeId && row.routeId === ctx.routeId) out.push('ROUTE');
    if (includeReturnRoute && ctx.returnRouteId && row.routeId === ctx.returnRouteId)
      out.push('RETURN_ROUTE');
    return out;
  }
  if (!regionFallback) return out;
  if (row.originRegionId && ctx.originRegionIds.has(row.originRegionId)) out.push('ORIGIN_REGION');
  if (row.destRegionId && ctx.destRegionIds.has(row.destRegionId)) out.push('DEST_REGION');
  if (
    includeReturnRoute &&
    ((row.originRegionId && ctx.destRegionIds.has(row.originRegionId)) ||
      (row.destRegionId && ctx.originRegionIds.has(row.destRegionId)))
  )
    out.push('RETURN_REGION');
  return out;
}

const strongest = (reasons: Iterable<MatchReason>): MatchReason =>
  [...reasons].sort((a, b) => STRENGTH[b] - STRENGTH[a])[0] as MatchReason;

function vendorScore(c: Candidate, ctx: MatchContext): number {
  const approvedTerm = ctx.settings.preferApprovedFirst
    ? (c.approved ? 1000 : 0) + (c.preferred ? 500 : 0)
    : 0;
  return (
    approvedTerm +
    STRENGTH[strongest(c.reasons)] * 100 +
    Number(c.vendor.score ?? 0) +
    recencyBonus(c.vendor.lastActivityAt, ctx.now)
  );
}

/** Own fleet: AVAILABLE on the date, right type, near the origin (home branch or at the origin), not blacklisted. */
export function matchOwnFleet(ctx: MatchContext): MatchRecipient[] {
  if (!ctx.settings.ownFleetFirst) return [];
  const { input } = ctx;
  const rows = ctx.ownVehicles.filter(
    (v) =>
      v.isOwnFleet &&
      v.isActive &&
      v.deletedAt === null &&
      v.vehicleTypeId === input.vehicleTypeId &&
      !ctx.blockedVehicleIds.has(v.id) &&
      (v.homeBranchId === input.branchId ||
        v.currentLocationId === input.fromLocationId ||
        v.homeBranchLocationId === input.fromLocationId) &&
      isFleetAvailableAt(v.status, v.logs, input.date, ctx.now),
  );
  const rank = (v: (typeof rows)[number]) =>
    (v.currentLocationId === input.fromLocationId ? 2 : 0) +
    (v.homeBranchId === input.branchId ? 1 : 0);
  rows.sort(
    (a, b) =>
      rank(b) - rank(a) ||
      (a.statusSince?.getTime() ?? 0) - (b.statusSince?.getTime() ?? 0) ||
      a.id.localeCompare(b.id),
  );
  return rows.map((v) => ({
    source: 'OWN_FLEET' as const,
    vehicleId: v.id,
    reason: 'OWN_FLEET_AVAILABLE' as const,
    reasons: ['OWN_FLEET_AVAILABLE' as const],
    approved: false,
    preferred: false,
    score: 0,
  }));
}

/** Vendors by route, return route and regions, with every filter of M05-05. */
export function matchVendors(ctx: MatchContext): {
  ranked: MatchRecipient[];
  warnings: MatchWarning[];
} {
  const { input } = ctx;
  const excluded = new Set(input.excludeVendorIds ?? []);
  const usable = (v: VendorRow) =>
    isVendorEligible(v) &&
    isVendorReachable(v) &&
    !ctx.blockedVendorIds.has(v.id) &&
    !excluded.has(v.id);

  const byVendor = new Map<string, Candidate>();
  for (const row of ctx.vendorRoutes) {
    if (!row.isActive || !usable(row.vendor)) continue;
    if (row.vehicleTypeIds.length && !row.vehicleTypeIds.includes(input.vehicleTypeId)) continue;
    const reasons = reasonsForRow(row, ctx);
    if (!reasons.length) continue;
    const approved =
      row.approvedBranchId === input.branchId || (row.approvedBranchId === null && row.isPreferred);
    const c = byVendor.get(row.vendor.id) ?? {
      vendor: row.vendor,
      reasons: new Set<MatchReason>(),
      approved: false,
      preferred: false,
    };
    for (const r of reasons) c.reasons.add(r);
    c.approved ||= approved;
    c.preferred ||= row.isPreferred;
    byVendor.set(row.vendor.id, c);
  }

  // Owners linked under a matched broker are reachable too (US-M05-02).
  const matchedBrokers = new Set(
    [...byVendor.values()].filter((c) => c.vendor.type !== 'OWNER').map((c) => c.vendor.id),
  );
  const linkedOwnerIds = new Set(
    ctx.links.filter((l) => matchedBrokers.has(l.brokerId)).map((l) => l.ownerId),
  );
  for (const owner of ctx.linkedOwners) {
    if (!linkedOwnerIds.has(owner.id) || byVendor.has(owner.id) || !usable(owner)) continue;
    if (!ctx.settings.includeLinkedOwners) continue;
    byVendor.set(owner.id, {
      vendor: owner,
      reasons: new Set<MatchReason>(['BROKER_LINK']),
      approved: false,
      preferred: false,
    });
  }

  let candidates = [...byVendor.values()];
  if (input.approvedListOnly) candidates = candidates.filter((c) => c.approved);

  const toRecipient = (c: Candidate): MatchRecipient => ({
    source: sourceOf(c.vendor.type),
    vendorId: c.vendor.id,
    reason: strongest(c.reasons),
    reasons: [...c.reasons].sort((a, b) => STRENGTH[b] - STRENGTH[a]),
    approved: c.approved,
    preferred: c.preferred,
    score: vendorScore(c, ctx),
  });
  const ranked = candidates
    .map(toRecipient)
    .sort(
      (a, b) => b.score - a.score || (a.vendorId as string).localeCompare(b.vendorId as string),
    );

  const warnings: MatchWarning[] = [];
  if (!ranked.length) warnings.push('NO_VENDOR_MATCH');
  return { ranked, warnings };
}

/** Whole pipeline: own fleet, then vendors grouped OWNER, BROKER, BROKER_CUM_OWNER; deterministic for equal inputs. */
export function computeMatch(ctx: MatchContext): MatchResult {
  const own = matchOwnFleet(ctx);
  const { ranked, warnings } = matchVendors(ctx);
  const cap = ctx.settings.maxVendorRecipients;
  const kept = cap === null ? ranked : ranked.slice(0, cap);
  const notIncluded = cap === null ? [] : ranked.slice(cap);
  if (notIncluded.length) warnings.push('RECIPIENT_LIMIT');
  const grouped = kept
    .map((r, i) => ({ r, i }))
    .sort(
      (a, b) =>
        SOURCE_ORDER[a.r.source as keyof typeof SOURCE_ORDER] -
          SOURCE_ORDER[b.r.source as keyof typeof SOURCE_ORDER] || a.i - b.i,
    )
    .map((x) => x.r);
  return { recipients: [...own, ...grouped], notIncluded, warnings };
}
