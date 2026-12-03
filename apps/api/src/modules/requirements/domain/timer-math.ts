import {
  addWorkingMinutes,
  BranchCalendar,
  workingMinutesBetween,
} from '../../org/domain/working-hours';

/**
 * Due date `minutes` after `from`. With a calendar the clock only runs in branch working hours (docs/architecture/04
 * section 4.2); without one (or when the calendar has no working time at all) it is wall-clock.
 */
export function dueAfter(cal: BranchCalendar | null, from: Date, minutes: number): Date {
  if (cal) {
    const d = addWorkingMinutes(cal, from, minutes);
    if (d) return d;
  }
  return new Date(from.getTime() + minutes * 60_000);
}

/** Milliseconds a delayed BullMQ job must wait for `due` (never negative). */
export function delayUntil(due: Date, now: Date = new Date()): number {
  return Math.max(0, due.getTime() - now.getTime());
}

/**
 * Pause support: a due date moves out by the time the clock was stopped. With a calendar only working minutes inside
 * the pause count (a pause over a night costs nothing), otherwise the wall-clock duration.
 */
export function shiftDueForPause(
  cal: BranchCalendar | null,
  due: Date,
  pausedAt: Date,
  resumedAt: Date,
): Date {
  if (resumedAt <= pausedAt) return due;
  if (!cal) return new Date(due.getTime() + (resumedAt.getTime() - pausedAt.getTime()));
  const working = workingMinutesBetween(cal, pausedAt, resumedAt);
  return dueAfter(cal, due, working);
}

/** Deterministic, BullMQ-safe job ids (`:` is not allowed): `rnu_{enquiryId}_{dueEpochMs}`. */
export const jobIds = {
  rateNotUpdated: (enquiryId: string, due: Date) => `rnu_${enquiryId}_${due.getTime()}`,
  quoteDeadline: (kind: string, id: string, due: Date) => `qdl_${kind}_${id}_${due.getTime()}`,
  enquiryExpire: (id: string, due: Date) => `exp_${id}_${due.getTime()}`,
  scheduledPost: (id: string, at: Date) => `spost_${id}_${at.getTime()}`,
  placementDeadline: (id: string, due: Date) => `pdl_${id}_${due.getTime()}`,
};
