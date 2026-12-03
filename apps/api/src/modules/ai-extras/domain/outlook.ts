/**
 * Rate trend outlook (ATOL-621, M19 US-M19-12): a seasonal estimate for the coming months from monthly average
 * placed rates. It is a statistic, not a forecast promise: at least 12 months of history are required, the result is
 * labelled indicative and carries a range. No AI is involved.
 */
export interface MonthAvg {
  /** 'YYYY-MM' */
  month: string;
  avgPaise: number;
  n: number;
}

export interface OutlookMonth {
  month: string;
  expectedPaise: number;
  lowPaise: number;
  highPaise: number;
  /** vs the latest 12-month average, percent */
  changePct: number;
}

export type Outlook =
  | {
      available: false;
      reason: 'INSUFFICIENT_HISTORY';
      monthsAvailable: number;
      monthsNeeded: number;
    }
  | {
      available: true;
      label: 'INDICATIVE';
      basis: { months: number; placements: number; latestAvgPaise: number };
      next: OutlookMonth[];
    };

export const MIN_MONTHS = 12;

const addMonth = (ym: string, k: number): string => {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + k;
  return `${y + Math.floor(m / 12)}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}`;
};

/**
 * Seasonal index per calendar month = mean of that month's averages / mean of all months; the expected rate for a
 * future month = recent level (average of the last 3 months, de-seasonalised) x that month's index. The range is
 * one standard deviation of the de-seasonalised monthly values.
 */
export function seasonalOutlook(history: MonthAvg[], horizon = 3): Outlook {
  const months = [...history]
    .sort((a, b) => a.month.localeCompare(b.month))
    .filter((h) => h.n > 0 && h.avgPaise > 0);
  if (months.length < MIN_MONTHS)
    return {
      available: false,
      reason: 'INSUFFICIENT_HISTORY',
      monthsAvailable: months.length,
      monthsNeeded: MIN_MONTHS,
    };
  const mean = months.reduce((a, b) => a + b.avgPaise, 0) / months.length;
  const byCal = new Map<number, number[]>();
  for (const h of months) {
    const c = Number(h.month.slice(5, 7));
    byCal.set(c, [...(byCal.get(c) ?? []), h.avgPaise]);
  }
  const idx = (c: number): number => {
    const v = byCal.get(c);
    return v?.length ? v.reduce((a, b) => a + b, 0) / v.length / mean : 1;
  };
  const deseason = months.map((h) => h.avgPaise / idx(Number(h.month.slice(5, 7))));
  const level = deseason.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, deseason.length);
  const sd = Math.sqrt(deseason.reduce((a, b) => a + (b - level) ** 2, 0) / deseason.length);
  const last12 = months.slice(-12);
  const latestAvg = last12.reduce((a, b) => a + b.avgPaise, 0) / last12.length;
  const lastMonth = (months[months.length - 1] as MonthAvg).month;
  const next: OutlookMonth[] = [];
  for (let k = 1; k <= horizon; k++) {
    const month = addMonth(lastMonth, k);
    const expected = level * idx(Number(month.slice(5, 7)));
    next.push({
      month,
      expectedPaise: Math.round(expected),
      lowPaise: Math.max(0, Math.round(expected - sd)),
      highPaise: Math.round(expected + sd),
      changePct: Math.round(((expected - latestAvg) / latestAvg) * 1000) / 10,
    });
  }
  return {
    available: true,
    label: 'INDICATIVE',
    basis: {
      months: months.length,
      placements: months.reduce((a, b) => a + b.n, 0),
      latestAvgPaise: Math.round(latestAvg),
    },
    next,
  };
}
