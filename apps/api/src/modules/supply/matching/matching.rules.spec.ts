import { computeMatch, matchOwnFleet, reasonsForRow } from './matching.rules';
import type {
  ContactRow,
  MatchContext,
  OwnVehicleRow,
  VendorRouteRow,
  VendorRow,
} from './matching.types';

const NOW = new Date('2026-12-03T10:00:00Z');
const DATE = new Date('2026-12-05T08:00:00Z');
const consented: ContactRow = {
  isActive: true,
  waOptInAt: new Date('2026-01-01'),
  waOptOutAt: null,
};

const FROM = 'loc-mum';
const TO = 'loc-del';
const VT = 'vt-32';
const BRANCH = 'br-mum';
const ROUTE = 'route-mum-del';
const RETURN = 'route-del-mum';
const R_MUM = 'reg-mum';
const R_DEL = 'reg-del';

let seq = 0;
const vendor = (over: Partial<VendorRow> = {}): VendorRow => ({
  id: `v${++seq}`,
  type: 'BROKER',
  status: 'ACTIVE',
  isActive: true,
  deletedAt: null,
  appStatus: 'NOT_INVITED',
  score: 50,
  lastActivityAt: NOW,
  contacts: [consented],
  ...over,
});
const row = (v: VendorRow, over: Partial<VendorRouteRow> = {}): VendorRouteRow => ({
  routeId: ROUTE,
  originRegionId: null,
  destRegionId: null,
  vehicleTypeIds: [],
  approvedBranchId: null,
  isPreferred: false,
  isActive: true,
  vendor: v,
  ...over,
});
const vehicle = (over: Partial<OwnVehicleRow> = {}): OwnVehicleRow => ({
  id: `veh${++seq}`,
  vehicleTypeId: VT,
  isOwnFleet: true,
  isActive: true,
  deletedAt: null,
  status: 'AVAILABLE',
  homeBranchId: BRANCH,
  currentLocationId: FROM,
  homeBranchLocationId: FROM,
  statusSince: new Date('2026-12-01'),
  logs: [],
  ...over,
});
const ctx = (over: Partial<MatchContext> = {}): MatchContext => ({
  input: {
    fromLocationId: FROM,
    toLocationId: TO,
    vehicleTypeId: VT,
    branchId: BRANCH,
    date: DATE,
  },
  settings: {
    maxVendorRecipients: 50,
    ownFleetFirst: true,
    includeReturnRoute: true,
    regionFallback: true,
    preferApprovedFirst: true,
    includeLinkedOwners: false,
  },
  now: NOW,
  routeId: ROUTE,
  returnRouteId: RETURN,
  originRegionIds: new Set([R_MUM]),
  destRegionIds: new Set([R_DEL]),
  ownVehicles: [],
  vendorRoutes: [],
  links: [],
  linkedOwners: [],
  blockedVendorIds: new Set(),
  blockedVehicleIds: new Set(),
  ...over,
});
const ids = (c: MatchContext) => computeMatch(c).recipients.map((r) => r.vendorId ?? r.vehicleId);

describe('matching: ordering', () => {
  it('own fleet first, then owners, brokers, broker-cum-owners', () => {
    const bo = vendor({ type: 'BROKER_OWNER' });
    const br = vendor({ type: 'BROKER' });
    const ow = vendor({ type: 'OWNER' });
    const own = vehicle();
    const res = computeMatch(
      ctx({ ownVehicles: [own], vendorRoutes: [row(bo), row(br), row(ow)] }),
    );
    expect(res.recipients.map((r) => r.source)).toEqual([
      'OWN_FLEET',
      'OWNER',
      'BROKER',
      'BROKER_CUM_OWNER',
    ]);
    expect(res.recipients[0]?.vehicleId).toBe(own.id);
    expect(res.recipients[1]?.vendorId).toBe(ow.id);
  });

  it('own fleet stays first even when a vendor is approved and preferred', () => {
    const ow = vendor({ type: 'OWNER' });
    const own = vehicle();
    const res = computeMatch(
      ctx({
        ownVehicles: [own],
        vendorRoutes: [row(ow, { isPreferred: true, approvedBranchId: BRANCH })],
      }),
    );
    expect(res.recipients[0]?.source).toBe('OWN_FLEET');
  });

  it('is deterministic for equal inputs', () => {
    const vs = [vendor(), vendor(), vendor()];
    const c = ctx({ vendorRoutes: vs.map((v) => row(v)) });
    expect(ids(c)).toEqual(ids({ ...c, vendorRoutes: [...c.vendorRoutes].reverse() }));
  });
});

describe('matching: route ends, return route, regions', () => {
  it('matches the exact route with tag ROUTE', () => {
    const v = vendor();
    const r = computeMatch(ctx({ vendorRoutes: [row(v)] })).recipients[0];
    expect(r?.reason).toBe('ROUTE');
  });

  it('ignores vendors on an unrelated route', () => {
    expect(ids(ctx({ vendorRoutes: [row(vendor(), { routeId: 'other' })] }))).toEqual([]);
  });

  it('includes return-route vendors tagged RETURN_ROUTE, after direct vendors of equal rank', () => {
    const direct = vendor({ id: 'a-direct', score: 50 });
    const back = vendor({ id: 'b-back', score: 50 });
    const res = computeMatch(ctx({ vendorRoutes: [row(back, { routeId: RETURN }), row(direct)] }));
    expect(res.recipients.map((r) => [r.vendorId, r.reason])).toEqual([
      ['a-direct', 'ROUTE'],
      ['b-back', 'RETURN_ROUTE'],
    ]);
  });

  it('drops return-route vendors when matching.includeReturnRoute is off', () => {
    const c = ctx({ vendorRoutes: [row(vendor(), { routeId: RETURN })] });
    c.settings.includeReturnRoute = false;
    expect(ids(c)).toEqual([]);
  });

  it('a vendor reached by route and return route appears once with both tags', () => {
    const v = vendor();
    const res = computeMatch(ctx({ vendorRoutes: [row(v), row(v, { routeId: RETURN })] }));
    expect(res.recipients).toHaveLength(1);
    expect(res.recipients[0]?.reasons).toEqual(['ROUTE', 'RETURN_ROUTE']);
    expect(res.recipients[0]?.reason).toBe('ROUTE');
  });

  it('matches origin-region and destination-region mappings (both ends)', () => {
    const o = vendor();
    const d = vendor();
    const res = computeMatch(
      ctx({
        vendorRoutes: [
          row(o, { routeId: null, originRegionId: R_MUM }),
          row(d, { routeId: null, destRegionId: R_DEL }),
        ],
      }),
    );
    const tags = Object.fromEntries(res.recipients.map((r) => [r.vendorId, r.reason]));
    expect(tags[o.id]).toBe('ORIGIN_REGION');
    expect(tags[d.id]).toBe('DEST_REGION');
  });

  it('matches vendors based at the destination heading back (RETURN_REGION)', () => {
    const v = vendor();
    const c = ctx({ vendorRoutes: [row(v, { routeId: null, originRegionId: R_DEL })] });
    expect(computeMatch(c).recipients[0]?.reason).toBe('RETURN_REGION');
    c.settings.includeReturnRoute = false;
    expect(ids(c)).toEqual([]);
  });

  it('region mappings are skipped when matching.regionFallback is off', () => {
    const c = ctx({ vendorRoutes: [row(vendor(), { routeId: null, originRegionId: R_MUM })] });
    c.settings.regionFallback = false;
    expect(ids(c)).toEqual([]);
  });

  it('a region that does not touch either end does not match', () => {
    expect(
      ids(ctx({ vendorRoutes: [row(vendor(), { routeId: null, originRegionId: 'reg-other' })] })),
    ).toEqual([]);
  });

  it('exact route outranks a region match for the same vendor', () => {
    const v = vendor();
    const res = computeMatch(
      ctx({ vendorRoutes: [row(v, { routeId: null, originRegionId: R_MUM }), row(v)] }),
    );
    expect(res.recipients[0]?.reason).toBe('ROUTE');
  });

  it('reasonsForRow returns nothing for an inactive-style empty row', () => {
    expect(reasonsForRow(row(vendor(), { routeId: null }), ctx())).toEqual([]);
  });
});

describe('matching: vehicle type', () => {
  it('requires the vendor to serve the vehicle type when types are listed', () => {
    expect(ids(ctx({ vendorRoutes: [row(vendor(), { vehicleTypeIds: ['vt-other'] })] }))).toEqual(
      [],
    );
  });
  it('accepts a listed type', () => {
    expect(
      ids(ctx({ vendorRoutes: [row(vendor(), { vehicleTypeIds: [VT, 'vt-x'] })] })),
    ).toHaveLength(1);
  });
  it('an empty type list serves every type', () => {
    expect(ids(ctx({ vendorRoutes: [row(vendor(), { vehicleTypeIds: [] })] }))).toHaveLength(1);
  });
  it('own fleet must be of the requested type', () => {
    expect(ids(ctx({ ownVehicles: [vehicle({ vehicleTypeId: 'vt-other' })] }))).toEqual([]);
  });
});

describe('matching: vendor filters', () => {
  const statuses = ['PENDING_APPROVAL', 'INACTIVE', 'SUSPENDED', 'BLACKLISTED'] as const;
  it.each(statuses)('excludes %s vendors', (status) => {
    expect(ids(ctx({ vendorRoutes: [row(vendor({ status }))] }))).toEqual([]);
  });
  it('excludes vendors flagged inactive or soft-deleted', () => {
    expect(ids(ctx({ vendorRoutes: [row(vendor({ isActive: false }))] }))).toEqual([]);
    expect(ids(ctx({ vendorRoutes: [row(vendor({ deletedAt: NOW }))] }))).toEqual([]);
  });
  it('ignores inactive vendor_routes rows', () => {
    expect(ids(ctx({ vendorRoutes: [row(vendor(), { isActive: false })] }))).toEqual([]);
  });
  it('excludes vendors on the blacklist hook', () => {
    const v = vendor();
    expect(ids(ctx({ vendorRoutes: [row(v)], blockedVendorIds: new Set([v.id]) }))).toEqual([]);
  });
  it('excludes explicitly excluded vendors', () => {
    const v = vendor();
    const c = ctx({ vendorRoutes: [row(v)] });
    c.input.excludeVendorIds = [v.id];
    expect(ids(c)).toEqual([]);
  });
  it('excludes vendors with no consent and no app', () => {
    const noConsent = vendor({ contacts: [{ ...consented, waOptInAt: null }] });
    expect(ids(ctx({ vendorRoutes: [row(noConsent)] }))).toEqual([]);
  });
  it('excludes vendors who opted out after consenting', () => {
    const out = vendor({
      contacts: [
        { isActive: true, waOptInAt: new Date('2026-01-01'), waOptOutAt: new Date('2026-06-01') },
      ],
    });
    expect(ids(ctx({ vendorRoutes: [row(out)] }))).toEqual([]);
  });
  it('keeps an opted-out vendor who uses the app (push still reaches them)', () => {
    const app = vendor({
      appStatus: 'ACTIVE',
      contacts: [{ isActive: true, waOptInAt: null, waOptOutAt: new Date('2026-06-01') }],
    });
    expect(ids(ctx({ vendorRoutes: [row(app)] }))).toEqual([app.id]);
  });
  it('excludes vendors whose only consenting contact is inactive', () => {
    const v = vendor({ contacts: [{ ...consented, isActive: false }] });
    expect(ids(ctx({ vendorRoutes: [row(v)] }))).toEqual([]);
  });
});

describe('matching: approved list and ranking', () => {
  it('ranks approved-list vendors first within a source group', () => {
    const plain = vendor({ id: 'plain', score: 99 });
    const approved = vendor({ id: 'approved', score: 1 });
    const res = computeMatch(
      ctx({ vendorRoutes: [row(plain), row(approved, { approvedBranchId: BRANCH })] }),
    );
    expect(res.recipients.map((r) => r.vendorId)).toEqual(['approved', 'plain']);
    expect(res.recipients[0]?.approved).toBe(true);
  });
  it('treats an unscoped preferred row as approved for every branch', () => {
    const v = vendor();
    const r = computeMatch(ctx({ vendorRoutes: [row(v, { isPreferred: true })] })).recipients[0];
    expect(r?.approved).toBe(true);
    expect(r?.preferred).toBe(true);
  });
  it('an approval for another branch does not count', () => {
    const v = vendor();
    const r = computeMatch(ctx({ vendorRoutes: [row(v, { approvedBranchId: 'br-other' })] }))
      .recipients[0];
    expect(r?.approved).toBe(false);
  });
  it('approvedListOnly keeps only approved vendors', () => {
    const a = vendor();
    const b = vendor();
    const c = ctx({ vendorRoutes: [row(a, { approvedBranchId: BRANCH }), row(b)] });
    c.input.approvedListOnly = true;
    expect(ids(c)).toEqual([a.id]);
  });
  it('preferApprovedFirst=false drops the approval boost (score decides)', () => {
    const plain = vendor({ id: 'plain', score: 90 });
    const approved = vendor({ id: 'approved', score: 10 });
    const c = ctx({ vendorRoutes: [row(plain), row(approved, { approvedBranchId: BRANCH })] });
    c.settings.preferApprovedFirst = false;
    expect(computeMatch(c).recipients.map((r) => r.vendorId)).toEqual(['plain', 'approved']);
  });
  it('higher vendor score ranks first when otherwise equal', () => {
    const lo = vendor({ id: 'lo', score: 10 });
    const hi = vendor({ id: 'hi', score: 80 });
    expect(ids(ctx({ vendorRoutes: [row(lo), row(hi)] }))).toEqual(['hi', 'lo']);
  });
  it('recently active vendors outrank dormant ones', () => {
    const old = vendor({ id: 'old', lastActivityAt: new Date('2025-01-01') });
    const fresh = vendor({ id: 'fresh', lastActivityAt: NOW });
    expect(ids(ctx({ vendorRoutes: [row(old), row(fresh)] }))).toEqual(['fresh', 'old']);
  });
});

describe('matching: recipient limit', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => vendor({ id: `m${i}`, score: i }));
  it('keeps the top N by rank and reports the rest as not included', () => {
    const vs = many(8);
    const c = ctx({ vendorRoutes: vs.map((v) => row(v)) });
    c.settings.maxVendorRecipients = 5;
    const res = computeMatch(c);
    expect(res.recipients).toHaveLength(5);
    expect(res.notIncluded).toHaveLength(3);
    expect(res.warnings).toContain('RECIPIENT_LIMIT');
    expect(res.recipients.map((r) => r.vendorId)).toContain('m7');
    expect(res.notIncluded.map((r) => r.vendorId)).not.toContain('m7');
  });
  it('null limit means no cap', () => {
    const c = ctx({ vendorRoutes: many(8).map((v) => row(v)) });
    c.settings.maxVendorRecipients = null;
    expect(computeMatch(c).recipients).toHaveLength(8);
  });
  it('the limit never cuts own fleet', () => {
    const c = ctx({
      ownVehicles: [vehicle(), vehicle()],
      vendorRoutes: many(6).map((v) => row(v)),
    });
    c.settings.maxVendorRecipients = 5;
    const res = computeMatch(c);
    expect(res.recipients.filter((r) => r.source === 'OWN_FLEET')).toHaveLength(2);
    expect(res.recipients).toHaveLength(7);
  });
});

describe('matching: warnings', () => {
  it('warns NO_VENDOR_MATCH when no vendor qualifies', () => {
    expect(computeMatch(ctx()).warnings).toEqual(['NO_VENDOR_MATCH']);
  });
  it('does not warn when a vendor matches', () => {
    expect(computeMatch(ctx({ vendorRoutes: [row(vendor())] })).warnings).toEqual([]);
  });
});

describe('matching: linked owners', () => {
  it('reaches an owner linked under a matched broker only when includeLinkedOwners is on', () => {
    const broker = vendor({ type: 'BROKER' });
    const owner = vendor({ type: 'OWNER' });
    const c = ctx({
      vendorRoutes: [row(broker)],
      links: [{ ownerId: owner.id, brokerId: broker.id }],
      linkedOwners: [owner],
    });
    expect(ids(c)).toEqual([broker.id]);
    c.settings.includeLinkedOwners = true;
    const res = computeMatch(c);
    expect(res.recipients.map((r) => [r.source, r.reason])).toEqual([
      ['OWNER', 'BROKER_LINK'],
      ['BROKER', 'ROUTE'],
    ]);
  });
  it('does not add a linked owner whose broker did not match', () => {
    const broker = vendor({ type: 'BROKER' });
    const owner = vendor({ type: 'OWNER' });
    const c = ctx({ links: [{ ownerId: owner.id, brokerId: broker.id }], linkedOwners: [owner] });
    c.settings.includeLinkedOwners = true;
    expect(ids(c)).toEqual([]);
  });
  it('a blacklisted linked owner is excluded', () => {
    const broker = vendor({ type: 'BROKER' });
    const owner = vendor({ type: 'OWNER' });
    const c = ctx({
      vendorRoutes: [row(broker)],
      links: [{ ownerId: owner.id, brokerId: broker.id }],
      linkedOwners: [owner],
      blockedVendorIds: new Set([owner.id]),
    });
    c.settings.includeLinkedOwners = true;
    expect(ids(c)).toEqual([broker.id]);
  });
  it('an owner already matched by route is not duplicated', () => {
    const broker = vendor({ type: 'BROKER' });
    const owner = vendor({ type: 'OWNER' });
    const c = ctx({
      vendorRoutes: [row(broker), row(owner)],
      links: [{ ownerId: owner.id, brokerId: broker.id }],
      linkedOwners: [owner],
    });
    c.settings.includeLinkedOwners = true;
    expect(ids(c).filter((i) => i === owner.id)).toHaveLength(1);
  });
});

describe('matching: own fleet', () => {
  it('offers an available own vehicle of the right type at the origin', () => {
    const v = vehicle();
    expect(matchOwnFleet(ctx({ ownVehicles: [v] }))[0]?.vehicleId).toBe(v.id);
  });
  it('is skipped when matching.ownFleetFirst is off', () => {
    const c = ctx({ ownVehicles: [vehicle()] });
    c.settings.ownFleetFirst = false;
    expect(matchOwnFleet(c)).toEqual([]);
  });
  it.each(['ON_TRIP', 'MAINTENANCE'] as const)('excludes a %s vehicle', (status) => {
    expect(matchOwnFleet(ctx({ ownVehicles: [vehicle({ status })] }))).toEqual([]);
  });
  it('excludes a vehicle with an unavailable window covering the date', () => {
    const v = vehicle({
      logs: [
        { status: 'MAINTENANCE', fromAt: new Date('2026-12-04'), toAt: new Date('2026-12-08') },
      ],
    });
    expect(matchOwnFleet(ctx({ ownVehicles: [v] }))).toEqual([]);
  });
  it('includes the vehicle again once the window has ended', () => {
    const v = vehicle({
      logs: [
        { status: 'MAINTENANCE', fromAt: new Date('2026-12-01'), toAt: new Date('2026-12-04') },
      ],
    });
    expect(matchOwnFleet(ctx({ ownVehicles: [v] }))).toHaveLength(1);
  });
  it('a later available window overrides an open-ended maintenance', () => {
    const v = vehicle({
      status: 'MAINTENANCE',
      logs: [
        { status: 'MAINTENANCE', fromAt: new Date('2026-12-01'), toAt: null },
        { status: 'AVAILABLE', fromAt: new Date('2026-12-04'), toAt: null },
      ],
    });
    expect(matchOwnFleet(ctx({ ownVehicles: [v] }))).toHaveLength(1);
  });
  it('excludes blacklisted vehicles', () => {
    const v = vehicle();
    expect(matchOwnFleet(ctx({ ownVehicles: [v], blockedVehicleIds: new Set([v.id]) }))).toEqual(
      [],
    );
  });
  it('excludes inactive, deleted and non own-fleet vehicles', () => {
    const res = matchOwnFleet(
      ctx({
        ownVehicles: [
          vehicle({ isActive: false }),
          vehicle({ deletedAt: NOW }),
          vehicle({ isOwnFleet: false }),
        ],
      }),
    );
    expect(res).toEqual([]);
  });
  it('requires proximity: home branch, current location or branch city', () => {
    const far = vehicle({
      homeBranchId: 'br-x',
      currentLocationId: 'loc-x',
      homeBranchLocationId: 'loc-x',
    });
    const homeOnly = vehicle({ currentLocationId: 'loc-x', homeBranchLocationId: 'loc-x' });
    const atOrigin = vehicle({ homeBranchId: 'br-x', homeBranchLocationId: 'loc-x' });
    const cityOnly = vehicle({ homeBranchId: 'br-x', currentLocationId: 'loc-x' });
    const got = matchOwnFleet(ctx({ ownVehicles: [far, homeOnly, atOrigin, cityOnly] })).map(
      (r) => r.vehicleId,
    );
    expect(got).toHaveLength(3);
    expect(got).not.toContain(far.id);
  });
  it('ranks vehicles at the origin, then home branch, then longest idle', () => {
    const idleLong = vehicle({ currentLocationId: 'loc-x', statusSince: new Date('2026-11-01') });
    const idleShort = vehicle({ currentLocationId: 'loc-x', statusSince: new Date('2026-12-02') });
    const both = vehicle({ statusSince: new Date('2026-12-02') });
    expect(
      matchOwnFleet(ctx({ ownVehicles: [idleShort, idleLong, both] })).map((r) => r.vehicleId),
    ).toEqual([both.id, idleLong.id, idleShort.id]);
  });
});
