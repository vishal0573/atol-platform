import {
  bandOf,
  computeBenchmark,
  periodStats,
  quoteSummary,
  variancePct,
  varianceAgainst,
} from './benchmark';

const DAY = 86_400_000;
const now = new Date('2026-12-03T06:00:00Z'); // 11:30 IST, 3 December
const key = { routeId: 'r', vehicleTypeId: 'v', includesInternal: false };
const p = (rupees: number) => rupees * 100;
const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);
// the same rates as prisma/seed-quotes.ts (days ago, rupees)
const SEED: [number, number][] = [
  [3, 17000],
  [10, 16500],
  [40, 18000],
  [70, 17500],
  [130, 16000],
  [260, 15500],
  [380, 15000],
  [500, 19000],
];
const samples = SEED.map(([d, r]) => ({ ratePaise: p(r), placedAt: at(d) }));
const last = samples[0] ?? null;

describe('benchmark math (to the paise)', () => {
  const b = computeBenchmark(key, samples, last, now);

  it('last placed rate and age flag', () => {
    expect(b.last).toMatchObject({ ratePaise: p(17000), old: false });
    expect(b.empty).toBe(false);
  });

  it('1, 3, 6 and 12 month averages with min, max, median and n', () => {
    expect(b.m1).toMatchObject({
      n: 2,
      avgPaise: p(16750),
      minPaise: p(16500),
      maxPaise: p(17000),
    });
    expect(b.m3).toMatchObject({
      n: 4,
      avgPaise: p(17250),
      minPaise: p(16500),
      maxPaise: p(18000),
      medianPaise: p(17250),
    });
    expect(b.m6).toMatchObject({
      n: 5,
      avgPaise: p(17000),
      medianPaise: p(17000),
      lowSample: false,
    });
    expect(b.m12).toMatchObject({ n: 6, avgPaise: p(16750) });
    expect(b.sampleSize).toBe(6);
  });

  it('month to date counts from the 1st (IST); empty is null, never zero', () => {
    expect(b.mtd).toBeNull();
    expect(b.previousMonth).toMatchObject({ n: 2, avgPaise: p(16750) });
    const withMtd = computeBenchmark(
      key,
      [
        { ratePaise: p(18000), placedAt: at(1) },
        { ratePaise: p(19000), placedAt: at(0.5) },
        ...samples,
      ],
      last,
      now,
    );
    expect(withMtd.mtd).toMatchObject({ n: 2, avgPaise: p(18500), lowSample: true });
    expect(withMtd.mtdVsPreviousMonthPct).toBe(10.45);
  });

  it('month boundaries are Asia/Kolkata: 20:00 UTC on 30 Nov is already 1 December in India', () => {
    const edge = computeBenchmark(
      key,
      [{ ratePaise: p(20000), placedAt: new Date('2026-11-30T20:00:00Z') }],
      null,
      now,
    );
    expect(edge.mtd?.n).toBe(1);
    expect(edge.previousMonth).toBeNull();
  });

  it('same month last year is a separate comparison point', () => {
    const s = [{ ratePaise: p(14000), placedAt: new Date('2025-12-10T06:00:00Z') }];
    expect(computeBenchmark(key, s, s[0] ?? null, now).sameMonthLastYear).toMatchObject({
      n: 1,
      avgPaise: p(14000),
    });
  });

  it('no data at all is an explicit empty state', () => {
    const e = computeBenchmark(key, [], null, now);
    expect(e).toMatchObject({
      empty: true,
      last: null,
      mtd: null,
      m1: null,
      m12: null,
      sampleSize: 0,
    });
    expect(varianceAgainst(p(12000), e)).toMatchObject({ band: 'NONE', last: null, basis: null });
  });

  it('a last rate older than 12 months is flagged old', () => {
    const old = { ratePaise: p(19000), placedAt: at(500) };
    expect(computeBenchmark(key, [], old, now).last?.old).toBe(true);
  });
});

describe('variance and summary', () => {
  it('12,000 against 10,000 is +20 percent and red', () => {
    expect(variancePct(p(12000), p(10000))).toBe(20);
    expect(bandOf(20)).toBe('RED');
    expect(bandOf(10)).toBe('AMBER');
    expect(bandOf(-5)).toBe('GREEN');
    expect(bandOf(null)).toBe('NONE');
  });

  it('variance uses the last placed rate first, then the 3-month average', () => {
    const b = computeBenchmark(key, samples, last, now);
    const v = varianceAgainst(p(17850), b);
    expect(v.basis).toBe('last');
    expect(v.last).toBe(5);
    expect(v.m3).toBe(3.48);
    expect(v.band).toBe('AMBER');
  });

  it('periodStats rounds half up and takes the mean of the middle pair for the median', () => {
    const s = periodStats([1, 2].map((r) => ({ ratePaise: r, placedAt: now })));
    expect(s).toMatchObject({ avgPaise: 2, medianPaise: 2, n: 2 });
    expect(periodStats([])).toBeNull();
  });

  it('quote summary: lowest, average, median; empty list has no figures', () => {
    expect(quoteSummary([p(18000), p(16000), p(17000)])).toEqual({
      count: 3,
      lowestPaise: p(16000),
      averagePaise: p(17000),
      medianPaise: p(17000),
    });
    expect(quoteSummary([])).toMatchObject({ count: 0, lowestPaise: null });
  });
});
