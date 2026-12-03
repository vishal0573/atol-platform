import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

/**
 * Working-time arithmetic (docs/architecture/04 section 4.2): branch hours in the branch's own time zone minus
 * holidays. Uses date-fns-tz for every zone conversion; weekday 0 = Sunday ... 6 = Saturday (data model).
 */

export interface DayWindow {
  /** 'HH:mm' local opening time. */
  open: string;
  /** 'HH:mm' local closing time; '24:00' means midnight at the end of the day. */
  close: string;
}

export interface BranchCalendar {
  timezone: string;
  /** Index 0 = Sunday ... 6 = Saturday; null = day off. */
  windows: readonly (DayWindow | null)[];
  /** Local dates ('YYYY-MM-DD') with zero capacity (company, zone and branch holidays merged). */
  holidays: ReadonlySet<string>;
}

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const MAX_SCAN_DAYS = 400;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Company default for enquiries/emails when a branch has no hours: 09:30-18:30 Monday to Saturday (Q-09, Assumed). */
export function defaultWorkingCalendar(
  holidays: ReadonlySet<string> = new Set(),
  timezone = DEFAULT_TIMEZONE,
): BranchCalendar {
  const day: DayWindow = { open: '09:30', close: '18:30' };
  return { timezone, windows: [null, day, day, day, day, day, day], holidays };
}

/** Placements run 24x7 unless configured otherwise. */
export function calendar24x7(timezone = DEFAULT_TIMEZONE): BranchCalendar {
  const day: DayWindow = { open: '00:00', close: '24:00' };
  return { timezone, windows: Array(7).fill(day), holidays: new Set() };
}

export function isValidHm(value: string): boolean {
  return HHMM.test(value);
}

function minutesOf(hm: string): number {
  const [h = '0', m = '0'] = hm.split(':');
  return Number(h) * 60 + Number(m);
}

/** True when `close` is strictly after `open` ('24:00' allowed as close). */
export function isValidWindow(open: string, close: string): boolean {
  return (
    isValidHm(open) && (isValidHm(close) || close === '24:00') && minutesOf(close) > minutesOf(open)
  );
}

const addDays = (key: string, days: number): string => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const weekdayOf = (key: string): number => new Date(`${key}T00:00:00Z`).getUTCDay();

export function localDateKey(instant: Date, timezone: string): string {
  return formatInTimeZone(instant, timezone, 'yyyy-MM-dd');
}

function instantAt(key: string, hm: string, timezone: string): Date {
  if (hm === '24:00') return fromZonedTime(`${addDays(key, 1)}T00:00:00`, timezone);
  return fromZonedTime(`${key}T${hm}:00`, timezone);
}

function windowFor(cal: BranchCalendar, key: string): { open: Date; close: Date } | null {
  if (cal.holidays.has(key)) return null;
  const w = cal.windows[weekdayOf(key)];
  if (!w) return null;
  return {
    open: instantAt(key, w.open, cal.timezone),
    close: instantAt(key, w.close, cal.timezone),
  };
}

export function isWorkingTime(cal: BranchCalendar, at: Date): boolean {
  const w = windowFor(cal, localDateKey(at, cal.timezone));
  return !!w && at >= w.open && at < w.close;
}

/** The start of the first working period at or after `at` (itself when already inside one). */
export function nextWorkingStart(cal: BranchCalendar, at: Date): Date | null {
  let key = localDateKey(at, cal.timezone);
  for (let i = 0; i < MAX_SCAN_DAYS; i++, key = addDays(key, 1)) {
    const w = windowFor(cal, key);
    if (!w || at >= w.close) continue;
    return at > w.open ? at : w.open;
  }
  return null;
}

/**
 * Adds `minutes` of working time to `start` and returns the resulting UTC instant. Time outside working
 * hours and on holidays is skipped. Returns null if the calendar has no working time within the scan limit
 * (a misconfigured branch).
 */
export function addWorkingMinutes(cal: BranchCalendar, start: Date, minutes: number): Date | null {
  if (minutes <= 0) return start;
  let remaining = minutes * 60_000;
  let cursor = start;
  let key = localDateKey(start, cal.timezone);
  for (let i = 0; i < MAX_SCAN_DAYS; i++, key = addDays(key, 1)) {
    const w = windowFor(cal, key);
    if (!w) continue;
    const from = cursor > w.open ? cursor : w.open;
    if (from >= w.close) continue;
    const room = w.close.getTime() - from.getTime();
    const use = Math.min(room, remaining);
    cursor = new Date(from.getTime() + use);
    remaining -= use;
    if (remaining <= 0) return cursor;
  }
  return null;
}

/** Working minutes between two instants (symmetric; used for SLA reports and paused-time exclusion). */
export function workingMinutesBetween(cal: BranchCalendar, a: Date, b: Date): number {
  const [from, to] = a <= b ? [a, b] : [b, a];
  let total = 0;
  let key = localDateKey(from, cal.timezone);
  const lastKey = localDateKey(to, cal.timezone);
  for (let i = 0; i < MAX_SCAN_DAYS && key <= lastKey; i++, key = addDays(key, 1)) {
    const w = windowFor(cal, key);
    if (!w) continue;
    const s = Math.max(from.getTime(), w.open.getTime());
    const e = Math.min(to.getTime(), w.close.getTime());
    if (e > s) total += e - s;
  }
  return total / 60_000;
}
