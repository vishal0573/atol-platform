import {
  branchHeat,
  enquiryRates,
  enquiryStages,
  EMPTY_ENQUIRY_COUNTS,
  EMPTY_PLACEMENT_COUNTS,
  pct,
  placementSuccess,
  shares,
  targetMarker,
} from './kpi';

describe('kpi arithmetic', () => {
  it('rounds to one decimal and returns null on zero division', () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(2, 3)).toBe(66.7);
    expect(pct(5, 0)).toBeNull();
    expect(pct(0, 10)).toBe(0);
  });

  it('enquiry funnel: 1000 received, 500 good rate, 100 rate-not-updated, 400 in time, 100 converted', () => {
    const c = {
      ...EMPTY_ENQUIRY_COUNTS,
      received: 1000,
      goodRate: 500,
      rateSentInTime: 400,
      rateNotUpdated: 100,
      converted: 100,
    };
    const stages = enquiryStages(c);
    expect(stages.map((s) => s.key)).toEqual([
      'received',
      'goodRate',
      'rateSentInTime',
      'rateNotUpdated',
      'converted',
    ]);
    expect(stages[1]).toMatchObject({ pctOfParent: 50, pctOfTotal: 50 });
    expect(stages[2]).toMatchObject({ parent: 'goodRate', pctOfParent: 80, pctOfTotal: 40 });
    expect(stages[3]).toMatchObject({ pctOfParent: 20 });
    expect(stages[4]).toMatchObject({ parent: 'received', pctOfParent: 10 });
    expect(enquiryRates(c)).toEqual({
      conversionPct: 10,
      rateSentInTimePct: 80,
      rateNotUpdatedPct: 20,
    });
  });

  it('empty funnel gives null percentages, never 0', () => {
    const r = enquiryRates(EMPTY_ENQUIRY_COUNTS);
    expect(r).toEqual({ conversionPct: null, rateSentInTimePct: null, rateNotUpdatedPct: null });
    expect(enquiryStages(EMPTY_ENQUIRY_COUNTS).every((s) => s.pctOfTotal === null)).toBe(true);
  });

  it('placement success: 500 placed of 800 decided (300 failed) is 62.5 percent', () => {
    const c = { ...EMPTY_PLACEMENT_COUNTS, requested: 800, placed: 500, failed: 300 };
    expect(placementSuccess(c, 'placements')).toEqual({
      unit: 'placements',
      success: 500,
      decided: 800,
      ratePct: 62.5,
    });
  });

  it('placement success ignores open and cancelled; vehicle unit counts vehicles of partly placed lines', () => {
    const c = {
      ...EMPTY_PLACEMENT_COUNTS,
      requested: 10,
      placed: 4,
      placedVehicles: 6,
      placedRequired: 6,
      partial: 2,
      partialVehicles: 3,
      partialRequired: 5,
      failed: 1,
      failedVehicles: 2,
      open: 2,
      cancelled: 1,
    };
    expect(placementSuccess(c, 'placements')).toMatchObject({
      success: 4,
      decided: 7,
      ratePct: 57.1,
    });
    expect(placementSuccess(c, 'vehicles')).toMatchObject({
      success: 9,
      decided: 13,
      ratePct: 69.2,
    });
    expect(placementSuccess(EMPTY_PLACEMENT_COUNTS, 'vehicles').ratePct).toBeNull();
  });

  it('target marker: green at or above, red below, none without target or data', () => {
    expect(targetMarker(80, 80)).toEqual({
      targetPct: 80,
      actualPct: 80,
      status: 'GREEN',
      gapPct: 0,
    });
    expect(targetMarker(79.5, 80)).toMatchObject({ status: 'RED', gapPct: -0.5 });
    expect(targetMarker(50, null)).toMatchObject({ status: 'NONE', gapPct: null });
    expect(targetMarker(null, 80)).toMatchObject({ status: 'NONE' });
  });

  it('shares are ordered largest first, drop zero rows and sum to the total', () => {
    const s = shares({ OWN: 1, BROKER: 6, OWNER: 3, EMPTY: 0 });
    expect(s.map((x) => x.key)).toEqual(['BROKER', 'OWNER', 'OWN']);
    expect(s.map((x) => x.pct)).toEqual([60, 30, 10]);
    expect(shares({})).toEqual([]);
  });

  it('branch heat: L2 escalation is red, overdue or rate-not-updated amber', () => {
    expect(branchHeat({ escalationsL2: 1, overdue: 0, rateNotUpdated: 0 })).toBe('RED');
    expect(branchHeat({ escalationsL2: 0, overdue: 2, rateNotUpdated: 0 })).toBe('AMBER');
    expect(branchHeat({ escalationsL2: 0, overdue: 0, rateNotUpdated: 0 })).toBe('GREEN');
  });
});
