export type FleetStatusName = 'AVAILABLE' | 'ON_TRIP' | 'MAINTENANCE';

export interface FleetLogWindow {
  status: FleetStatusName;
  fromAt: Date;
  /** null = open ended (until the next status change) */
  toAt: Date | null;
  createdAt?: Date;
}

/**
 * Own-fleet availability at an instant (ATOL-303 / ATOL-306).
 * The status log holds dated windows. Of all windows covering `at` the latest `fromAt` wins (ties: latest created),
 * so a later "available" window overrides an older open-ended "maintenance" one. With no covering window the vehicle's
 * current status applies (conservative: an unavailable vehicle stays out until someone marks it available again;
 * bounded windows never change the vehicle row, open-ended changes do).
 */
export function fleetStatusAt(
  currentStatus: FleetStatusName,
  logs: readonly FleetLogWindow[],
  at: Date,
  _now: Date = new Date(),
): FleetStatusName {
  const t = at.getTime();
  const covering = logs.filter(
    (l) => l.fromAt.getTime() <= t && (l.toAt === null || l.toAt.getTime() > t),
  );
  if (covering.length) {
    const latest = covering.reduce((a, b) => {
      const d = b.fromAt.getTime() - a.fromAt.getTime();
      if (d !== 0) return d > 0 ? b : a;
      return (b.createdAt?.getTime() ?? 0) > (a.createdAt?.getTime() ?? 0) ? b : a;
    });
    return latest.status;
  }
  return currentStatus;
}

export const isFleetAvailableAt = (
  currentStatus: FleetStatusName,
  logs: readonly FleetLogWindow[],
  at: Date,
  now?: Date,
): boolean => fleetStatusAt(currentStatus, logs, at, now) === 'AVAILABLE';
