import { delta, findExceptions, mean, sampleStd, seasonal, trendAlert } from './stats';

describe('rate statistics', () => {
  it('computes mean and sample standard deviation (hand calculation)', () => {
    // 2, 4, 4, 4, 5, 5, 7, 9: mean 5, squared deviations 9+1+1+1+0+0+4+16 = 32, sample variance 32/7
    const xs = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(mean(xs)).toBe(5);
    expect(sampleStd(xs)).toBeCloseTo(Math.sqrt(32 / 7), 10);
    expect(sampleStd([5])).toBe(0);
  });

  it('flags rates beyond 2 standard deviations and only those', () => {
    // nine rates of 100000 and one of 130000 (rupees x 100): mean 103000, sd = 9486.8...
    // z(130000) = 27000 / 9486.83 = 2.846 > 2 ; z(100000) = -0.316
    const rows = [
      ...Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, group: 'A', ratePaise: 100_000 })),
      { id: 'big', group: 'A', ratePaise: 130_000 },
    ];
    const ex = findExceptions(rows, 2, 5);
    expect(ex).toHaveLength(1);
    expect(ex[0]?.row.id).toBe('big');
    expect(ex[0]?.direction).toBe('ABOVE');
    expect(ex[0]?.meanPaise).toBe(103_000);
    expect(ex[0]?.stdPaise).toBe(9_487);
    expect(ex[0]?.z).toBe(2.85);
    expect(ex[0]?.sample).toBe(10);
  });

  it('leaves out small groups, flat groups and values within the band', () => {
    const small = [1, 2, 3, 100].map((r, i) => ({ id: `s${i}`, group: 'S', ratePaise: r }));
    expect(findExceptions(small, 2, 5)).toHaveLength(0);
    const flat = Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, group: 'F', ratePaise: 5 }));
    expect(findExceptions(flat, 2, 5)).toHaveLength(0);
    // 100, 102, 98, 101, 99: mean 100, sd 1.58; nothing beyond 2 sd (max |z| = 1.26)
    const calm = [100, 102, 98, 101, 99].map((r, i) => ({ id: `c${i}`, group: 'C', ratePaise: r }));
    expect(findExceptions(calm, 2, 5)).toHaveLength(0);
  });

  it('groups seasonal data by calendar month across years', () => {
    const s = seasonal([
      { month: '2025-11', avgPaise: 90_000, n: 2 },
      { month: '2026-11', avgPaise: 110_000, n: 2 },
      { month: '2026-03', avgPaise: 100_000, n: 4 },
    ]);
    const nov = s.find((m) => m.month === 11);
    // overall = (90000*2 + 110000*2 + 100000*4) / 8 = 100000; november = 100000 -> index 100
    expect(nov?.avgPaise).toBe(100_000);
    expect(nov?.index).toBe(100);
    expect(nov?.years).toEqual([
      { year: 2025, avgPaise: 90_000, n: 2 },
      { year: 2026, avgPaise: 110_000, n: 2 },
    ]);
    expect(s.find((m) => m.month === 1)?.avgPaise).toBeNull();
    expect(s).toHaveLength(12);
  });

  it('fires a trend alert only beyond the threshold with enough samples', () => {
    const rule = { thresholdPct: 10, minSamples: 3 };
    // 112000 against 100000 = +12 percent
    expect(trendAlert({ avgPaise: 112_000, n: 4 }, { avgPaise: 100_000, n: 9 }, rule)).toEqual({
      changePct: 12,
      direction: 'UP',
    });
    // exactly 10 percent fires (at least the threshold), 9.9 does not
    expect(
      trendAlert({ avgPaise: 90_000, n: 3 }, { avgPaise: 100_000, n: 3 }, rule)?.direction,
    ).toBe('DOWN');
    expect(trendAlert({ avgPaise: 109_900, n: 3 }, { avgPaise: 100_000, n: 3 }, rule)).toBeNull();
    // too few samples in either window
    expect(trendAlert({ avgPaise: 150_000, n: 2 }, { avgPaise: 100_000, n: 9 }, rule)).toBeNull();
    expect(trendAlert({ avgPaise: 150_000, n: 9 }, { avgPaise: 100_000, n: 2 }, rule)).toBeNull();
    expect(trendAlert(undefined, { avgPaise: 1, n: 9 }, rule)).toBeNull();
  });

  it('compares periods', () => {
    expect(delta(120, 100)).toEqual({ abs: 20, pct: 20 });
    expect(delta(80, 100)).toEqual({ abs: -20, pct: -20 });
    expect(delta(5, 0)).toEqual({ abs: 5, pct: null });
    expect(delta(null, 3)).toEqual({ abs: null, pct: null });
  });
});
