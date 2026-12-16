const DAY_MS = 86_400_000;

export interface ReturnLoadTarget {
  originLocationId: string;
  loadingAt: Date;
  vehicleTypeId: string;
}

export interface ReturnLoadCandidate {
  vehicleId: string;
  vehicleTypeId: string;
  /** Destination location of the placement the vehicle is serving. */
  destinationLocationId: string;
  /** Loading time of the placement the vehicle is serving. */
  loadingAt: Date;
  /** Route transit time in days; null = unknown (candidate is skipped). */
  transitDays: number | null;
}

export type ReturnLoadMatch<C extends ReturnLoadCandidate> = C & {
  expectedArrival: Date;
  sameVehicleType: boolean;
  /** Absolute distance between expected arrival and the target loading time, in whole hours. */
  gapHours: number;
};

/**
 * Running vehicles expected at the target's origin within `windowDays` either side of its loading time.
 * Sorted by closeness of the expected arrival to the loading time, then same vehicle type first.
 */
export function suggestReturnVehicles<C extends ReturnLoadCandidate>(
  target: ReturnLoadTarget,
  candidates: readonly C[],
  windowDays: number,
): ReturnLoadMatch<C>[] {
  const loading = target.loadingAt.getTime();
  const window = windowDays * DAY_MS;
  const out: ReturnLoadMatch<C>[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (c.transitDays === null || c.transitDays === undefined) continue;
    if (c.destinationLocationId !== target.originLocationId) continue;
    const arrival = c.loadingAt.getTime() + c.transitDays * DAY_MS;
    const gap = Math.abs(arrival - loading);
    if (gap > window) continue;
    out.push({
      ...c,
      expectedArrival: new Date(arrival),
      sameVehicleType: c.vehicleTypeId === target.vehicleTypeId,
      gapHours: Math.round(gap / 3_600_000),
    });
  }
  out.sort(
    (a, b) =>
      a.gapHours - b.gapHours ||
      Number(b.sameVehicleType) - Number(a.sameVehicleType) ||
      a.expectedArrival.getTime() - b.expectedArrival.getTime(),
  );
  // one row per vehicle: keep the closest
  return out.filter((m) => (seen.has(m.vehicleId) ? false : (seen.add(m.vehicleId), true)));
}
