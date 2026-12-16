import { aboveLastPlaced, costlierDetail, lastPlacedFigure } from './last-placed';

const last = { ratePaise: 2_000_000, placedAt: new Date('2026-12-12T10:00:00Z') };
const on = { enabled: true, thresholdPct: 0 };

describe('aboveLastPlaced', () => {
  it('20,500 against a last placed 20,000 raises a finding with both figures', () => {
    const f = aboveLastPlaced(2_050_000, last, on);
    expect(f).toMatchObject({
      lastPlacedPaise: 2_000_000,
      deltaPaise: 50_000,
      variancePct: 2.5,
    });
    expect(f?.lastPlacedAt).toEqual(last.placedAt);
  });

  it('lower or equal gives no alert', () => {
    expect(aboveLastPlaced(1_800_000, last, on)).toBeNull();
    expect(aboveLastPlaced(2_000_000, last, on)).toBeNull();
  });

  it('threshold: only above that many percent', () => {
    expect(aboveLastPlaced(2_050_000, last, { enabled: true, thresholdPct: 5 })).toBeNull();
    expect(aboveLastPlaced(2_100_000, last, { enabled: true, thresholdPct: 5 })).toBeNull();
    expect(aboveLastPlaced(2_100_100, last, { enabled: true, thresholdPct: 5 })).not.toBeNull();
  });

  it('a tiny increase still counts at threshold 0', () => {
    expect(aboveLastPlaced(2_000_001, last, on)).not.toBeNull();
  });

  it('off, no history or a zero history rate: no finding', () => {
    expect(aboveLastPlaced(2_050_000, last, { enabled: false, thresholdPct: 0 })).toBeNull();
    expect(aboveLastPlaced(2_050_000, null, on)).toBeNull();
    expect(aboveLastPlaced(2_050_000, { ...last, ratePaise: 0 }, on)).toBeNull();
  });
});

describe('costlierDetail', () => {
  const l = aboveLastPlaced(2_050_000, last, on)!;
  const c = { lowestPaise: 1_900_000, variancePct: 7.9, thresholdPct: 5 };

  it('nothing fired', () => expect(costlierDetail(null, null)).toBeNull());

  it('last placed only', () => {
    expect(costlierDetail(null, l)).toMatchObject({
      basis: 'LAST_PLACED',
      variancePct: 2.5,
      lastPlacedPaise: 2_000_000,
      lastPlacedAt: '2026-12-12T10:00:00.000Z',
    });
  });

  it('cheapest only keeps the old shape', () => {
    const d = costlierDetail(c, null) as Record<string, unknown>;
    expect(d).toMatchObject({ basis: 'CHEAPEST_QUOTE', lowestPaise: 1_900_000, variancePct: 7.9 });
    expect(d['lastPlacedPaise']).toBeUndefined();
  });

  it('both carry both figures', () => {
    expect(costlierDetail(c, l)).toMatchObject({
      basis: 'BOTH',
      lowestPaise: 1_900_000,
      variancePct: 7.9,
      lastPlacedPaise: 2_000_000,
      lastPlacedVariancePct: 2.5,
    });
  });
});

describe('lastPlacedFigure', () => {
  it('line level: just the rate and date', () => {
    expect(lastPlacedFigure(null, last, true, 0)).toEqual({
      ratePaise: 2_000_000,
      placedAt: last.placedAt,
    });
    expect(lastPlacedFigure(null, null, true, 0)).toBeNull();
  });

  it('quote level: delta, pct and whether a reason is needed', () => {
    expect(lastPlacedFigure(2_050_000, last, true, 0)).toMatchObject({
      deltaPaise: 50_000,
      variancePct: 2.5,
      needsReason: true,
    });
    expect(lastPlacedFigure(1_800_000, last, true, 0)).toMatchObject({
      deltaPaise: -200_000,
      variancePct: -10,
      needsReason: false,
    });
    expect(lastPlacedFigure(2_050_000, last, false, 0)?.needsReason).toBe(false);
  });
});
