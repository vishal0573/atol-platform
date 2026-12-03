import { addMonths, startOfMonth, subMonths } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

/** Benchmark rules of M09 / doc 04 section 6. All money is integer paise; months are Asia/Kolkata calendar months. */
export const BENCHMARK_TZ = 'Asia/Kolkata';
/** Fewer completed placements than this in a period shows the "low sample" badge (doc 04 s6, Assumed). */
export const LOW_SAMPLE_MIN = 5;
/** Month-to-date uses a lower bar (M09 US-M09-02, Assumed). */
export const LOW_SAMPLE_MIN_MTD = 3;
/** The last placed rate older than this is flagged "old data" (M09 US-M09-01, Assumed). */
export const OLD_DATA_MONTHS = 12;
/** Variance colours: at or below the benchmark green, up to this much above amber, beyond that red (Assumed). */
export const BAND_AMBER_MAX_PCT = 10;

export interface RateSample {
  ratePaise: number;
  placedAt: Date;
}

export interface PeriodStats {
  n: number;
  avgPaise: number;
  minPaise: number;
  maxPaise: number;
  medianPaise: number;
  lowSample: boolean;
}

export interface LastPlaced {
  ratePaise: number;
  placedAt: Date;
  old: boolean;
}

export interface Benchmark {
  routeId: string;
  vehicleTypeId: string;
  basis: 'COMPLETED_PLACEMENTS';
  includesInternal: boolean;
  /** No completed placement exists at all for this route and vehicle type: show "No history". */
  empty: boolean;
  last: LastPlaced | null;
  /** Placements since the 1st of this month (IST); `null` = none yet ("No placements this month"). */
  mtd: PeriodStats | null;
  previousMonth: PeriodStats | null;
  /** MTD average against the full previous month, percent (2 decimals). */
  mtdVsPreviousMonthPct: number | null;
  m1: PeriodStats | null;
  m3: PeriodStats | null;
  m6: PeriodStats | null;
  m12: PeriodStats | null;
  sameMonthLastYear: PeriodStats | null;
  /** Placements behind the 12-month figure. */
  sampleSize: number;
  lowSample: boolean;
  computedAt: Date;
}

export type VarianceBand = 'GREEN' | 'AMBER' | 'RED' | 'NONE';

export interface Variance {
  last: number | null;
  m1: number | null;
  m3: number | null;
  m6: number | null;
  m12: number | null;
  /** Colour against the first reference that exists: last placed, else 3, 1, 6, 12-month average. */
  band: VarianceBand;
  basis: 'last' | 'm3' | 'm1' | 'm6' | 'm12' | null;
}

/** Integer division rounded half up (all inputs are non-negative paise). */
const roundDiv = (sum: number, n: number): number => Math.floor((sum * 2 + n) / (n * 2));

/** Average, min, max and median of the sample; `null` for an empty sample (a dash, never zero). */
export function periodStats(
  samples: readonly RateSample[],
  minSample = LOW_SAMPLE_MIN,
): PeriodStats | null {
  if (!samples.length) return null;
  const sorted = samples.map((s) => s.ratePaise).sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mid = Math.floor(n / 2);
  const median = n % 2 ? (sorted[mid] as number) : roundDiv(sorted[mid - 1]! + sorted[mid]!, 2);
  return {
    n,
    avgPaise: roundDiv(sum, n),
    minPaise: sorted[0] as number,
    maxPaise: sorted[n - 1] as number,
    medianPaise: median,
    lowSample: n < minSample,
  };
}

/** First instant of the IST calendar month containing `at`. */
export function istMonthStart(at: Date): Date {
  const zoned = toZonedTime(at, BENCHMARK_TZ);
  return fromZonedTime(startOfMonth(zoned), BENCHMARK_TZ);
}

/** Instant `n` calendar months before `at` (clock time kept in IST). */
export function istMonthsAgo(at: Date, n: number): Date {
  return fromZonedTime(subMonths(toZonedTime(at, BENCHMARK_TZ), n), BENCHMARK_TZ);
}

/** How far back samples must be loaded so every period (incl. same month last year) can be computed. */
export const historyFloor = (now: Date): Date => istMonthStart(istMonthsAgo(now, 13));

/**
 * Pure benchmark from completed-placement samples (`samples` must cover `historyFloor(now)` onwards) and the single
 * most recent placement of any age. `now` is injected so tests are deterministic.
 */
export function computeBenchmark(
  key: { routeId: string; vehicleTypeId: string; includesInternal: boolean },
  samples: readonly RateSample[],
  lastEver: RateSample | null,
  now: Date,
): Benchmark {
  const within = (from: Date, to: Date = now) =>
    samples.filter((s) => s.placedAt >= from && s.placedAt < to);
  const thisMonth = istMonthStart(now);
  const prevMonthStart = istMonthStart(istMonthsAgo(now, 1));
  const lastYearStart = istMonthStart(istMonthsAgo(now, 12));
  const lastYearEnd = fromZonedTime(
    addMonths(startOfMonth(toZonedTime(lastYearStart, BENCHMARK_TZ)), 1),
    BENCHMARK_TZ,
  );
  // `now` itself is included: a placement completed this very instant counts
  const upTo = new Date(now.getTime() + 1);

  const mtd = periodStats(within(thisMonth, upTo), LOW_SAMPLE_MIN_MTD);
  const previousMonth = periodStats(within(prevMonthStart, thisMonth));
  const m12 = periodStats(within(istMonthsAgo(now, 12), upTo));
  const last: LastPlaced | null = lastEver
    ? {
        ratePaise: lastEver.ratePaise,
        placedAt: lastEver.placedAt,
        old: lastEver.placedAt < istMonthsAgo(now, OLD_DATA_MONTHS),
      }
    : null;
  return {
    ...key,
    basis: 'COMPLETED_PLACEMENTS',
    empty: !last,
    last,
    mtd,
    previousMonth,
    mtdVsPreviousMonthPct:
      mtd && previousMonth ? variancePct(mtd.avgPaise, previousMonth.avgPaise) : null,
    m1: periodStats(within(istMonthsAgo(now, 1), upTo)),
    m3: periodStats(within(istMonthsAgo(now, 3), upTo)),
    m6: periodStats(within(istMonthsAgo(now, 6), upTo)),
    m12,
    sameMonthLastYear: periodStats(within(lastYearStart, lastYearEnd)),
    sampleSize: m12?.n ?? 0,
    lowSample: !m12 || m12.lowSample,
    computedAt: now,
  };
}

/** Percent difference of `rate` over `reference`, two decimals (12,000 against 10,000 = 20). */
export function variancePct(rate: number, reference: number): number | null {
  if (!reference) return null;
  return Math.round(((rate - reference) / reference) * 10000) / 100;
}

export const bandOf = (pct: number | null): VarianceBand =>
  pct === null ? 'NONE' : pct <= 0 ? 'GREEN' : pct <= BAND_AMBER_MAX_PCT ? 'AMBER' : 'RED';

/** Variance of a quoted rate against every benchmark reference (all paise). Empty benchmark = no variance, no colour. */
export function varianceAgainst(ratePaise: number, b: Benchmark | null): Variance {
  const pct = (ref: number | undefined) => (ref ? variancePct(ratePaise, ref) : null);
  const v: Variance = {
    last: pct(b?.last?.ratePaise),
    m1: pct(b?.m1?.avgPaise),
    m3: pct(b?.m3?.avgPaise),
    m6: pct(b?.m6?.avgPaise),
    m12: pct(b?.m12?.avgPaise),
    band: 'NONE',
    basis: null,
  };
  for (const basis of ['last', 'm3', 'm1', 'm6', 'm12'] as const) {
    if (v[basis] !== null) {
      v.basis = basis;
      v.band = bandOf(v[basis]);
      break;
    }
  }
  return v;
}

/** Lowest, average and median of the live quotes (grid summary, M06 US-07). Never picks a winner. */
export function quoteSummary(rates: readonly number[]) {
  if (!rates.length) return { count: 0, lowestPaise: null, averagePaise: null, medianPaise: null };
  const s = periodStats(rates.map((r) => ({ ratePaise: r, placedAt: new Date(0) }))) as PeriodStats;
  return {
    count: s.n,
    lowestPaise: s.minPaise,
    averagePaise: s.avgPaise,
    medianPaise: s.medianPaise,
  };
}
