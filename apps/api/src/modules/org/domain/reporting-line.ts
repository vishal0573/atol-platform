/** Reporting-line rules (M01): loop detection, depth limit and the escalation-chain resolver. Pure functions. */

/** Doc M01 section 4: maximum reporting depth. */
export const MAX_REPORTING_DEPTH = 9;

export type ManagerLookup = (employeeId: string) => string | null | undefined;

/**
 * True when making `managerId` the manager of `employeeId` would create a loop
 * (the employee is the manager, or is already somewhere above the manager).
 */
export function wouldCreateLoop(
  employeeId: string,
  managerId: string | null | undefined,
  managerOf: ManagerLookup,
): boolean {
  if (!managerId) return false;
  const seen = new Set<string>();
  let cursor: string | null | undefined = managerId;
  while (cursor) {
    if (cursor === employeeId) return true;
    if (seen.has(cursor)) return true; // an existing loop above the manager: never extend it
    seen.add(cursor);
    cursor = managerOf(cursor);
  }
  return false;
}

/** Number of managers above the employee (0 for the top person). Stops at `limit + 1` to bound loops. */
export function reportingDepth(
  employeeId: string,
  managerOf: ManagerLookup,
  limit = MAX_REPORTING_DEPTH + 1,
): number {
  let depth = 0;
  let cursor = managerOf(employeeId);
  while (cursor && depth <= limit) {
    depth++;
    cursor = managerOf(cursor);
  }
  return depth;
}

/**
 * Finds a reporting loop in a whole graph (used by bulk imports). Returns the ids on the first loop found,
 * or null when the graph is acyclic.
 */
export function findReportingLoop(managerById: Map<string, string | null>): string[] | null {
  const state = new Map<string, 1 | 2>(); // 1 = on the current path, 2 = done
  for (const start of managerById.keys()) {
    if (state.get(start) === 2) continue;
    const path: string[] = [];
    let cursor: string | null | undefined = start;
    while (cursor && state.get(cursor) !== 2) {
      if (state.get(cursor) === 1) return path.slice(path.indexOf(cursor));
      state.set(cursor, 1);
      path.push(cursor);
      cursor = managerById.get(cursor);
    }
    for (const id of path) state.set(id, 2);
  }
  return null;
}

// ---------------------------------------------------------------- escalation chain resolver (US-M01-07/08)

export interface ChainEmployee {
  id: string;
  name: string;
  managerId: string | null;
  levelRank: number;
  /** false for EXITED / INACTIVE people (their post is vacant). */
  isActive: boolean;
  onLeave: boolean;
}

export type SkipReason = 'LEVEL_OFF' | 'VACANT';

export interface ChainStep {
  employeeId: string;
  name: string;
  levelRank: number;
  /** Set when a leave delegate stands in for the person who would normally be next. */
  delegateOf?: string;
  onLeave: boolean;
}

export interface SkippedStep {
  employeeId: string;
  name: string;
  levelRank: number;
  reason: SkipReason;
}

export interface ResolvedChain {
  steps: ChainStep[];
  skipped: SkippedStep[];
}

export interface ResolveInput {
  startId: string;
  employees: ReadonlyMap<string, ChainEmployee>;
  /** Level ranks switched on for the start employee's vertical (R-43). */
  enabledRanks: ReadonlySet<number>;
  /** Id of the delegate standing in at this moment, if the person has an active delegation. */
  activeDelegateOf?: (employeeId: string) => string | null | undefined;
  /** Active people at Director / MD level, nearest first, appended if the chain ends below them. */
  topFallback?: readonly ChainEmployee[];
}

/**
 * Returns the superiors of `startId` in escalation order, skipping switched-off levels and vacant posts.
 * A manager on leave is replaced by the active delegate when one exists. The chain is never empty if
 * `topFallback` has anyone: it always ends at Director / MD level.
 */
export function resolveEscalationChain(input: ResolveInput): ResolvedChain {
  const { startId, employees, enabledRanks, activeDelegateOf, topFallback = [] } = input;
  const steps: ChainStep[] = [];
  const skipped: SkippedStep[] = [];
  const seen = new Set<string>([startId]);
  let cursor = employees.get(startId)?.managerId ?? null;

  while (cursor && !seen.has(cursor) && seen.size <= MAX_REPORTING_DEPTH + 1) {
    seen.add(cursor);
    const person = employees.get(cursor);
    if (!person) break;
    if (!person.isActive) {
      skipped.push({
        employeeId: person.id,
        name: person.name,
        levelRank: person.levelRank,
        reason: 'VACANT',
      });
    } else if (!enabledRanks.has(person.levelRank)) {
      skipped.push({
        employeeId: person.id,
        name: person.name,
        levelRank: person.levelRank,
        reason: 'LEVEL_OFF',
      });
    } else {
      const delegate = person.onLeave
        ? employees.get(activeDelegateOf?.(person.id) ?? '')
        : undefined;
      if (delegate?.isActive) {
        steps.push({
          employeeId: delegate.id,
          name: delegate.name,
          levelRank: person.levelRank,
          delegateOf: person.id,
          onLeave: false,
        });
      } else {
        steps.push({
          employeeId: person.id,
          name: person.name,
          levelRank: person.levelRank,
          onLeave: person.onLeave,
        });
      }
    }
    cursor = person.managerId;
  }

  if (!steps.some((s) => s.levelRank <= 2)) {
    for (const top of topFallback) {
      if (top.id === startId || steps.some((s) => s.employeeId === top.id)) continue;
      steps.push({
        employeeId: top.id,
        name: top.name,
        levelRank: top.levelRank,
        onLeave: top.onLeave,
      });
    }
  }
  return { steps, skipped };
}
