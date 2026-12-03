import type { EmailCategory } from '../../config/ai-email-settings';
import type { TaskPolicy, LadderLevel } from '../../tasks/domain/ladder';
import type { BranchCalendar } from '../../org/domain/working-hours';
import { dueAfter } from '../../requirements/domain/timer-math';

export interface EscalationConfig {
  reminderPct: number;
  gmAfterMin: number;
  minStepMin: number;
  respectWorkingHours: boolean;
}

/** First-reply minutes for a category; before classification the mailbox default applies (US-M18-05). */
export function slaMinutesFor(
  category: EmailCategory | null | undefined,
  table: Record<EmailCategory, number>,
  mailboxDefault: number,
): number {
  return category ? table[category] : mailboxDefault;
}

/**
 * Minute offsets (from arrival or reassignment) of the six email ladder points, in working time:
 * level 0 reminder at `reminderPct` of the timer, level 1 (Branch Manager) at the timer, level 4 (GM) at
 * `gmAfterMin`, levels 2 and 3 evenly between, never closer than `minStepMin` apart (M18 US-M18-07, "same offsets
 * scaled to the email timer", Assumed).
 */
export function ladderOffsets(slaMin: number, cfg: EscalationConfig): number[] {
  const reminder = Math.max(1, Math.round((slaMin * cfg.reminderPct) / 100));
  const l1 = Math.max(slaMin, reminder + 1);
  const step = cfg.minStepMin;
  const l4 = Math.max(cfg.gmAfterMin, l1 + 3 * step);
  const span = (l4 - l1) / 3;
  const l2 = Math.max(l1 + step, Math.round(l1 + span));
  const l3 = Math.max(l2 + step, Math.round(l1 + 2 * span));
  return [reminder, l1, l2, l3, Math.max(l4, l3 + step)];
}

/**
 * The task policy for an email thread. Every level is a COMPLETION-phase level: acknowledging the task does not stop
 * escalation, only a reply (or closing the thread) does. Fire times respect branch working hours when a calendar is given.
 */
export function buildEmailPolicy(i: {
  from: Date;
  slaMin: number;
  cfg: EscalationConfig;
  calendar: BranchCalendar | null;
}): { policy: TaskPolicy; dueAt: Date; offsets: number[] } {
  const offsets = ladderOffsets(i.slaMin, i.cfg);
  const at = offsets.map((m) => dueAfter(i.calendar, i.from, m));
  const levels: LadderLevel[] = at.map((d, level) => ({
    level,
    fireAt: d.toISOString(),
    targetRank: level === 0 ? null : ([null, 8, 7, 6, 5][level] as number),
    phase: 'COMPLETION',
    reason: 'EMAIL_SLA',
  }));
  const dueAt = dueAfter(i.calendar, i.from, i.slaMin);
  return {
    policy: {
      v: 1,
      kind: 'enquiry',
      clock: i.calendar ? 'WORKING' : 'WALL',
      ackMin: offsets[0] as number,
      ackDueAt: (at[0] as Date).toISOString(),
      levels,
    },
    dueAt,
    offsets,
  };
}
