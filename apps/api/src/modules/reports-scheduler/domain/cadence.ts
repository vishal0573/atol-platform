/**
 * Report cadence (ATOL-607). A schedule is stored as a cron pattern evaluated in Asia/Kolkata, always built from one of
 * three structured forms so users never type cron: daily at HH:mm, weekly on an ISO weekday (1 Monday to 7 Sunday),
 * monthly on a day 1 to 28 (so every month has it).
 */
export type Cadence =
  | { frequency: 'DAILY'; time: string }
  | { frequency: 'WEEKLY'; time: string; weekday: number }
  | { frequency: 'MONTHLY'; time: string; dayOfMonth: number };

export const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function cronOf(c: Cadence): string {
  const m = TIME_RE.exec(c.time);
  if (!m) throw new Error('INVALID_TIME');
  const min = Number(m[2]);
  const hour = Number(m[1]);
  if (c.frequency === 'DAILY') return `${min} ${hour} * * *`;
  if (c.frequency === 'WEEKLY') return `${min} ${hour} * * ${c.weekday % 7}`;
  return `${min} ${hour} ${c.dayOfMonth} * *`;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Reads back a pattern built by `cronOf`; undefined for anything else. */
export function cadenceOf(cron: string): Cadence | undefined {
  const m = /^(\d{1,2}) (\d{1,2}) (\*|\d{1,2}) \* (\*|\d)$/.exec(cron.trim());
  if (!m) return undefined;
  const time = `${pad(Number(m[2]))}:${pad(Number(m[1]))}`;
  if (m[3] === '*' && m[4] === '*') return { frequency: 'DAILY', time };
  if (m[3] === '*')
    return { frequency: 'WEEKLY', time, weekday: Number(m[4]) === 0 ? 7 : Number(m[4]) };
  if (m[4] === '*') return { frequency: 'MONTHLY', time, dayOfMonth: Number(m[3]) };
  return undefined;
}

/** The period a report covers when it runs at `today` (IST day): the days before the run, never the running day. */
export type ReportWindow = 'yesterday' | 'last7' | 'last30' | 'lastMonth';
export const REPORT_WINDOWS: readonly ReportWindow[] = [
  'yesterday',
  'last7',
  'last30',
  'lastMonth',
];

const shift = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function windowDays(w: ReportWindow, today: string): { from: string; to: string } {
  const yesterday = shift(today, -1);
  if (w === 'yesterday') return { from: yesterday, to: yesterday };
  if (w === 'last7') return { from: shift(today, -7), to: yesterday };
  if (w === 'last30') return { from: shift(today, -30), to: yesterday };
  const first = `${today.slice(0, 7)}-01`;
  const to = shift(first, -1);
  return { from: `${to.slice(0, 7)}-01`, to };
}
