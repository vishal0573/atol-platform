import { Prisma } from '@prisma/client';

/**
 * WhatsApp inbox response report (US-M17-10). One row of the report is one conversation whose reply clock started inside
 * the period. The clock is the one the inbox already runs (`wa.firstResponseMin`): it starts at the first inbound message
 * staff must answer (reactions and flow answers do not count) after the last reply, and the reply is on time when
 * `first_responded_at <= first_response_due_at`. That timer is plain minutes, it does not pause outside working hours, so
 * there is no paused time to exclude.
 */
export const WA_RESPONSE_METRICS = ['all', 'replied', 'within', 'late', 'unanswered'] as const;
export type WaResponseMetric = (typeof WA_RESPONSE_METRICS)[number];

/** Same "waiting" rule as the inbox row: not replied and still NEW or ASSIGNED (a resolved conversation is not waiting). */
export const WAITING_STATUSES = ['NEW', 'ASSIGNED'] as const;

/** SQL condition on the cohort columns for a drill-down metric (static text, no user input). */
export function metricCondition(metric: WaResponseMetric): Prisma.Sql {
  switch (metric) {
    case 'replied':
      return Prisma.sql`first_responded_at IS NOT NULL`;
    case 'within':
      return Prisma.sql`first_responded_at IS NOT NULL AND first_responded_at <= first_response_due_at`;
    case 'late':
      return Prisma.sql`first_responded_at IS NOT NULL AND first_responded_at > first_response_due_at`;
    case 'unanswered':
      return Prisma.sql`first_responded_at IS NULL AND status IN ('NEW', 'ASSIGNED')`;
    default:
      return Prisma.sql`TRUE`;
  }
}

export type ResponseOutcome = 'WITHIN' | 'LATE' | 'UNANSWERED' | 'CLOSED';

/** Outcome of one conversation (the same rules as the SQL above, for the drill-down rows). */
export function outcomeOf(c: {
  firstRespondedAt: Date | null;
  firstResponseDueAt: Date;
  status: string;
}): ResponseOutcome {
  if (c.firstRespondedAt)
    return c.firstRespondedAt.getTime() <= c.firstResponseDueAt.getTime() ? 'WITHIN' : 'LATE';
  return (WAITING_STATUSES as readonly string[]).includes(c.status) ? 'UNANSWERED' : 'CLOSED';
}

/**
 * Percent replied within the timer, out of the conversations whose timer has ended: the replied ones plus the waiting ones
 * already past their due time. A conversation still inside its timer is in neither side. Null when none is due yet.
 */
export function pctWithinTimer(
  within: number,
  replied: number,
  overdueUnanswered: number,
): number | null {
  const due = replied + overdueUnanswered;
  return due === 0 ? null : Math.round((within / due) * 1000) / 10;
}

/** Median minutes rounded to one decimal; null stays null. */
export function roundMinutes(v: number | null | undefined): number | null {
  return v === null || v === undefined || Number.isNaN(Number(v))
    ? null
    : Math.round(Number(v) * 10) / 10;
}

export interface ResponseRow {
  conversations: number;
  replied: number;
  withinTimer: number;
  unanswered: number;
  medianFirstReplyMin: number | null;
  pctWithinTimer: number | null;
}

export interface AggSqlRow {
  g_person: number;
  g_branch: number;
  person_id: string | null;
  branch_id: string | null;
  conversations: number;
  replied: number;
  within_timer: number;
  unanswered: number;
  overdue_unanswered: number;
  median_min: number | null;
}

export function toResponseRow(r: AggSqlRow): ResponseRow {
  return {
    conversations: Number(r.conversations),
    replied: Number(r.replied),
    withinTimer: Number(r.within_timer),
    unanswered: Number(r.unanswered),
    medianFirstReplyMin: roundMinutes(r.median_min),
    pctWithinTimer: pctWithinTimer(
      Number(r.within_timer),
      Number(r.replied),
      Number(r.overdue_unanswered),
    ),
  };
}
