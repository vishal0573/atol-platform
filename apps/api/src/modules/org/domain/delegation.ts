export interface DelegationWindow {
  fromAt: Date;
  toAt: Date;
  isActive: boolean;
}

/** A delegate acts only inside [fromAt, toAt] (inclusive) and only while the delegation is active (ATOL-203). */
export function isDelegationActive(d: DelegationWindow, at: Date): boolean {
  return d.isActive && d.fromAt.getTime() <= at.getTime() && at.getTime() <= d.toAt.getTime();
}

/** True when two date ranges share any instant. */
export function rangesOverlap(
  a: Pick<DelegationWindow, 'fromAt' | 'toAt'>,
  b: Pick<DelegationWindow, 'fromAt' | 'toAt'>,
): boolean {
  return a.fromAt.getTime() <= b.toAt.getTime() && b.fromAt.getTime() <= a.toAt.getTime();
}

/** The delegation in force at `at` (latest start wins if data overlaps), or undefined. */
export function activeDelegation<T extends DelegationWindow>(
  list: readonly T[],
  at: Date,
): T | undefined {
  return list
    .filter((d) => isDelegationActive(d, at))
    .sort((x, y) => y.fromAt.getTime() - x.fromAt.getTime())[0];
}
