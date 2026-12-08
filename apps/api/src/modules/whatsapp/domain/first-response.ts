import {
  addWorkingMinutes,
  BranchCalendar,
  DEFAULT_TIMEZONE,
  defaultWorkingCalendar,
} from '../../org/domain/working-hours';

/**
 * When the first reply to an inbound WhatsApp message is due (D-98). A message about an open placement is due in
 * clock minutes, because placement timers run at all hours. Any other message is due in working time: the branch's
 * calendar, or the company default hours when the conversation has no branch yet. A calendar with no working time
 * (a misconfigured branch) falls back to clock minutes so that a due time is always set.
 */
export function firstResponseDueAt(
  receivedAt: Date,
  minutes: number,
  calendar: BranchCalendar | null,
  clockTime: boolean,
): Date {
  const clock = new Date(receivedAt.getTime() + minutes * 60_000);
  if (clockTime) return clock;
  const cal = calendar ?? defaultWorkingCalendar(new Set(), DEFAULT_TIMEZONE);
  return addWorkingMinutes(cal, receivedAt, minutes) ?? clock;
}
