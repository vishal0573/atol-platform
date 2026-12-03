import { round1 } from '../../analytics/domain/kpi';

/**
 * Pure rate statistics (M09, ATOL-605 / M20 ATOL-610). Rates are paise; everything is rounded only at the edge.
 */
export const mean = (xs: readonly number[]): number =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

/** Sample standard deviation (n - 1); 0 for fewer than two values. */
export function sampleStd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

export interface RateRow {
  id: string;
  /** Grouping key, e.g. `routeId:vehicleTypeId`. */
  group: string;
  ratePaise: number;
}

export interface RateException<T extends RateRow = RateRow> {
  row: T;
  meanPaise: number;
  stdPaise: number;
  /** Signed number of standard deviations from the group mean. */
  z: number;
  direction: 'ABOVE' | 'BELOW';
  sample: number;
}

/**
 * Exceptions (ATOL-605): within each group of at least `minSample` rates, a rate is an exception when it lies further
 * than `sigma` sample standard deviations from the group mean (the mean and deviation include the rate itself). A group
 * with no spread (std 0) has no exceptions.
 */
export function findExceptions<T extends RateRow>(
  rows: readonly T[],
  sigma: number,
  minSample: number,
): RateException<T>[] {
  const groups = new Map<string, T[]>();
  for (const r of rows) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  const out: RateException<T>[] = [];
  for (const list of groups.values()) {
    if (list.length < minSample) continue;
    const rates = list.map((r) => r.ratePaise);
    const m = mean(rates);
    const sd = sampleStd(rates);
    if (sd === 0) continue;
    for (const row of list) {
      const z = (row.ratePaise - m) / sd;
      if (Math.abs(z) > sigma)
        out.push({
          row,
          meanPaise: Math.round(m),
          stdPaise: Math.round(sd),
          z: Math.round(z * 100) / 100,
          direction: z > 0 ? 'ABOVE' : 'BELOW',
          sample: list.length,
        });
    }
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
}

export interface MonthAvg {
  /** `YYYY-MM` */
  month: string;
  avgPaise: number;
  n: number;
}

export interface SeasonalMonth {
  /** 1 to 12 */
  month: number;
  avgPaise: number | null;
  n: number;
  /** Month average as percent of the overall average (100 = typical month). */
  index: number | null;
  years: { year: number; avgPaise: number; n: number }[];
}

/**
 * Seasonal view: groups monthly averages by calendar month across years. A calendar month's average is the mean of its
 * lines (weighted by n), the index is that average over the average of all lines in the window x 100.
 */
export function seasonal(months: readonly MonthAvg[]): SeasonalMonth[] {
  const totalN = months.reduce((a, m) => a + m.n, 0);
  const overall = totalN ? months.reduce((a, m) => a + m.avgPaise * m.n, 0) / totalN : 0;
  const out: SeasonalMonth[] = [];
  for (let cal = 1; cal <= 12; cal++) {
    const rows = months.filter((m) => Number(m.month.slice(5, 7)) === cal);
    const n = rows.reduce((a, m) => a + m.n, 0);
    const avg = n ? rows.reduce((a, m) => a + m.avgPaise * m.n, 0) / n : null;
    out.push({
      month: cal,
      avgPaise: avg === null ? null : Math.round(avg),
      n,
      index: avg === null || !overall ? null : round1((avg / overall) * 100),
      years: rows
        .map((m) => ({
          year: Number(m.month.slice(0, 4)),
          avgPaise: Math.round(m.avgPaise),
          n: m.n,
        }))
        .sort((a, b) => a.year - b.year),
    });
  }
  return out;
}

export interface TrendWindow {
  avgPaise: number;
  n: number;
}

export interface TrendRule {
  thresholdPct: number;
  minSamples: number;
}

export interface TrendResult {
  changePct: number;
  direction: 'UP' | 'DOWN';
}

/**
 * A route average moved beyond the threshold (ATOL-610): the recent window against the baseline window before it.
 * Both windows need `minSamples` lines; the change is (recent - baseline) / baseline in percent, one decimal, and the
 * alert fires when its absolute value is at least the threshold.
 */
export function trendAlert(
  recent: TrendWindow | undefined,
  baseline: TrendWindow | undefined,
  rule: TrendRule,
): TrendResult | null {
  if (!recent || !baseline) return null;
  if (recent.n < rule.minSamples || baseline.n < rule.minSamples || baseline.avgPaise <= 0)
    return null;
  const changePct = round1(((recent.avgPaise - baseline.avgPaise) / baseline.avgPaise) * 100);
  if (Math.abs(changePct) < rule.thresholdPct) return null;
  return { changePct, direction: changePct > 0 ? 'UP' : 'DOWN' };
}

/** Period comparison: absolute and percent change; percent is null when the earlier value is 0 or missing. */
export function delta(
  current: number | null,
  previous: number | null,
): { abs: number | null; pct: number | null } {
  if (current === null || previous === null) return { abs: null, pct: null };
  return {
    abs: current - previous,
    pct: previous === 0 ? null : round1(((current - previous) / previous) * 100),
  };
}
