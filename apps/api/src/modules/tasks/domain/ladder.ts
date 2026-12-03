import type { EscalationReason } from '@prisma/client';
import type { BranchCalendar } from '../../org/domain/working-hours';
import { dueAfter, shiftDueForPause } from '../../requirements/domain/timer-math';

/**
 * Escalation ladder (docs/architecture/04 sections 4.1 and 4.3, docs/product/04 section 3). The ladder is computed once
 * at task creation, snapshotted into `tasks.policy` and re-timed on resume; every fire time already respects the
 * branch working hours and holidays when the clock is WORKING.
 *
 *   level 0 reminder (assignee + backup) | 1 Branch Manager | 2 Regional Manager (branch turns red)
 *   level 3 Zonal Head                   | 4 critical at the deadline: GM / VP, overdue, never auto-closed
 */
export type LadderPhase = 'ACK' | 'COMPLETION';
export type LadderKind = 'placement' | 'enquiry';

export interface LadderLevel {
  level: number;
  /** ISO instant the level fires. */
  fireAt: string;
  /** Level rank (Level.rank) the escalation first tries; null for level 0 (assignee and backup). */
  targetRank: number | null;
  /** ACK levels stop when the task is acknowledged; COMPLETION levels run until it is completed. */
  phase: LadderPhase;
  reason: EscalationReason;
}

export interface TaskPolicy {
  v: 1;
  kind: LadderKind;
  clock: 'WALL' | 'WORKING';
  ackMin: number;
  /** When the acknowledgement is due (not the reminder: enquiry reminders come earlier). */
  ackDueAt: string;
  levels: LadderLevel[];
}

/** Level 1 = Branch Manager (rank 8), 2 = RM (7), 3 = Zonal Head (6), 4 = GM / VP (5, then 4). */
export const LEVEL_TARGET_RANK: Readonly<Record<number, number>> = { 1: 8, 2: 7, 3: 6, 4: 5 };
export const MAX_LEVEL = 4;
/** Enquiry ladders are stretched to 25 %, 50 %, 75 % and 100 % of the acknowledgement window (product 04 section 3). */
export const ENQUIRY_FRACTIONS: readonly number[] = [0.25, 0.5, 0.75, 1];

export interface BuildLadderInput {
  kind: LadderKind;
  createdAt: Date;
  ackMin: number;
  /** Minutes between levels 0..3 for placements. */
  stepMin: number;
  /** Quote / placement deadline: level 4 fires then (never earlier than level 3). */
  dueAt: Date;
  /** null = wall clock (24x7). */
  calendar: BranchCalendar | null;
}

export function buildLadder(i: BuildLadderInput): TaskPolicy {
  const at: Date[] = [];
  const ackDue = dueAfter(i.calendar, i.createdAt, i.ackMin);
  if (i.kind === 'placement') {
    for (let k = 0; k <= 3; k++) at.push(dueAfter(i.calendar, ackDue, k * i.stepMin));
  } else {
    for (const f of ENQUIRY_FRACTIONS) at.push(dueAfter(i.calendar, i.createdAt, i.ackMin * f));
  }
  const last = at[3] as Date;
  at.push(i.dueAt.getTime() > last.getTime() ? i.dueAt : last);
  const levels: LadderLevel[] = at.map((d, level) => ({
    level,
    fireAt: d.toISOString(),
    targetRank: level === 0 ? null : (LEVEL_TARGET_RANK[level] as number),
    phase: level === MAX_LEVEL ? 'COMPLETION' : 'ACK',
    reason:
      level === MAX_LEVEL
        ? i.kind === 'placement'
          ? 'CONFIRM_OVERDUE'
          : 'QUOTE_OVERDUE'
        : 'ACK_OVERDUE',
  }));
  return {
    v: 1,
    kind: i.kind,
    clock: i.calendar ? 'WORKING' : 'WALL',
    ackMin: i.ackMin,
    ackDueAt: ackDue.toISOString(),
    levels,
  };
}

/** Acknowledgement time (level 0 reminder = when the acknowledgement is due). */
export const ackDueOf = (p: TaskPolicy): Date => new Date(p.ackDueAt);

export interface LadderState {
  /** Highest level fired so far (0 = none); it never decreases. */
  escalationLevel: number;
  acknowledged: boolean;
  /** Levels that already have a `task_escalations` row (level 0 = the reminder). */
  fired: ReadonlySet<number>;
}

/** Levels still to be scheduled: not yet fired, above the current level and, once acknowledged, completion phase only. */
export function pendingLevels(policy: TaskPolicy, state: LadderState): LadderLevel[] {
  return policy.levels.filter(
    (l) =>
      !state.fired.has(l.level) &&
      !(l.level > 0 && l.level <= state.escalationLevel) &&
      !(state.acknowledged && l.phase === 'ACK'),
  );
}

/**
 * Pause support: every level that has not fired moves out by the working time (or wall time) the clock was stopped,
 * as documented in docs/architecture/04 section 4.4.
 */
export function shiftPolicy(
  policy: TaskPolicy,
  calendar: BranchCalendar | null,
  pausedAt: Date,
  resumedAt: Date,
  fired: ReadonlySet<number>,
): TaskPolicy {
  return {
    ...policy,
    ackDueAt: shiftDueForPause(
      calendar,
      new Date(policy.ackDueAt),
      pausedAt,
      resumedAt,
    ).toISOString(),
    levels: policy.levels.map((l) =>
      fired.has(l.level)
        ? l
        : {
            ...l,
            fireAt: shiftDueForPause(
              calendar,
              new Date(l.fireAt),
              pausedAt,
              resumedAt,
            ).toISOString(),
          },
    ),
  };
}

/** Deterministic BullMQ ids (`:` is not allowed): doc 04 section 1. */
export const taskJobIds = {
  ack: (taskId: string, version: number) => `ack_${taskId}_v${version}`,
  escalate: (taskId: string, level: number, version: number) =>
    `esc_${taskId}_${level}_v${version}`,
  pause: (taskId: string, version: number) => `pause_${taskId}_v${version}`,
  level: (taskId: string, level: number, version: number) =>
    level === 0 ? taskJobIds.ack(taskId, version) : taskJobIds.escalate(taskId, level, version),
};

/** Names of the BullMQ jobs for a level. */
export const jobNameOf = (level: number): 'task-ack-due' | 'escalate' =>
  level === 0 ? 'task-ack-due' : 'escalate';
