import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

/** Reports run on Asia/Kolkata calendar days (M20: "period is in IST"). */
export const REPORT_TZ = 'Asia/Kolkata';
/** M13 / M20: a query spans at most 24 months. */
export const MAX_RANGE_DAYS = 24 * 31;
const DAY_MS = 86_400_000;

export const PERIOD_PRESETS = [
  'today',
  'week',
  'mtd',
  'last7',
  'last30',
  'lastMonth',
  'ytd',
  'custom',
] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export interface Period {
  preset: PeriodPreset;
  /** First and last IST day, `YYYY-MM-DD`, both included. */
  from: string;
  to: string;
  /** `[fromTs, toTs)`: start of the first IST day and the start of the day after the last one. */
  fromTs: Date;
  toTs: Date;
  days: number;
}

export type PeriodProblem = { field: 'from' | 'to' | 'period'; code: string };

/** IST calendar day of an instant, `YYYY-MM-DD`. */
export const istDay = (at: Date): string => formatInTimeZone(at, REPORT_TZ, 'yyyy-MM-dd');

/** Start (00:00 IST) of an IST day. */
export const dayStart = (day: string): Date => fromZonedTime(`${day}T00:00:00`, REPORT_TZ);

/** `day` shifted by whole days (calendar arithmetic on the `YYYY-MM-DD` label, no timezone involved). */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** First day of the month of an IST day label. */
export const monthStart = (day: string): string => `${day.slice(0, 7)}-01`;

/** First day of the month after the one `day` is in. */
export function nextMonthStart(day: string): string {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

export function previousMonthRange(day: string): { from: string; to: string } {
  const to = addDays(monthStart(day), -1);
  return { from: monthStart(to), to };
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d: string): boolean =>
  DAY_RE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && istDay(dayStart(d)) === d;

/**
 * Resolves a period preset (default month to date) or a custom range. Returns `problems` instead of throwing so the
 * caller can map them to RFC 7807 field errors (start after end, more than 24 months).
 */
export function resolvePeriod(
  input: { period?: PeriodPreset; from?: string; to?: string },
  now: Date = new Date(),
): { period: Period; problems: PeriodProblem[] } {
  const today = istDay(now);
  const problems: PeriodProblem[] = [];
  let preset: PeriodPreset = input.period ?? (input.from || input.to ? 'custom' : 'mtd');
  let from = today;
  let to = today;
  switch (preset) {
    case 'today':
      break;
    case 'week': {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
      from = addDays(today, -((dow + 6) % 7)); // Monday
      break;
    }
    case 'mtd':
      from = monthStart(today);
      break;
    case 'last7':
      from = addDays(today, -6);
      break;
    case 'last30':
      from = addDays(today, -29);
      break;
    case 'lastMonth': {
      const r = previousMonthRange(today);
      from = r.from;
      to = r.to;
      break;
    }
    case 'ytd':
      from = `${today.slice(0, 4)}-01-01`;
      break;
    case 'custom':
      from = input.from ?? '';
      to = input.to ?? today;
      if (!input.from) problems.push({ field: 'from', code: 'REQUIRED' });
      break;
  }
  if (preset !== 'custom' && (input.from || input.to)) preset = 'custom';
  if (preset === 'custom' && !input.period) {
    from = input.from ?? from;
    to = input.to ?? to;
  }
  if (!validDay(from)) {
    if (!problems.length) problems.push({ field: 'from', code: 'INVALID_FORMAT' });
    from = today;
  }
  if (!validDay(to)) {
    problems.push({ field: 'to', code: 'INVALID_FORMAT' });
    to = today;
  }
  if (from > to) problems.push({ field: 'to', code: 'INVALID_DATE_RANGE' });
  const days =
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
  if (days > MAX_RANGE_DAYS) problems.push({ field: 'to', code: 'RANGE_TOO_LONG' });
  return {
    period: {
      preset,
      from,
      to,
      fromTs: dayStart(from),
      toTs: dayStart(addDays(to, 1)),
      days: Math.max(days, 0),
    },
    problems,
  };
}
