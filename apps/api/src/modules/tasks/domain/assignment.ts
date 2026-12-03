/**
 * Branch assignment rule (US-M07-01, US-M07-08): the least-loaded available executive of the branch gets the task, the
 * executive's own backup (else the next least-loaded colleague) is the backup. Someone on leave is replaced by the
 * active delegate, else skipped; when the whole branch is unavailable the Branch Manager takes it and a configuration
 * warning is raised. Pure, unit tested.
 */
export interface Candidate {
  id: string;
  /** Open tasks (OPEN / ACKNOWLEDGED / PAUSED) the person already holds. */
  load: number;
  /** Tie-break: stable order (employee code or name). */
  order: string;
  backupId?: string | null;
}

export interface Assignment {
  assigneeId: string | null;
  backupId: string | null;
  warnings: ('NO_ASSIGNEE_CONFIGURED' | 'NO_BRANCH_MANAGER')[];
}

const byLoad = (a: Candidate, b: Candidate) => a.load - b.load || a.order.localeCompare(b.order);

export function chooseAssignment(
  candidates: readonly Candidate[],
  /** ids that are active (usable as a backup or delegate) */
  activeIds: ReadonlySet<string>,
  branchManagerId: string | null,
): Assignment {
  const sorted = [...candidates].sort(byLoad);
  const first = sorted[0];
  if (!first) {
    return {
      assigneeId: branchManagerId,
      backupId: null,
      warnings: branchManagerId
        ? ['NO_ASSIGNEE_CONFIGURED']
        : ['NO_ASSIGNEE_CONFIGURED', 'NO_BRANCH_MANAGER'],
    };
  }
  const own =
    first.backupId && activeIds.has(first.backupId) && first.backupId !== first.id
      ? first.backupId
      : null;
  const colleague = sorted.find((c) => c.id !== first.id)?.id ?? null;
  return { assigneeId: first.id, backupId: own ?? colleague, warnings: [] };
}
