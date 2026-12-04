import type { EnquiryStatus } from '@prisma/client';
import { DUPLICATE_EXCLUDED } from './enquiry.machine';

const DAY = 86_400_000;

export interface DupLine {
  routeId: string;
  vehicleTypeId: string;
  loadingAt: Date | null;
}

export interface DupCandidate {
  clientId: string;
  status: EnquiryStatus;
  lines: DupLine[];
}

/** "Same date": loading within 12 hours either side of the probe (M03 US-09). */
export function duplicateWindow(day: Date): { gte: Date; lte: Date } {
  return { gte: new Date(day.getTime() - DAY / 2), lte: new Date(day.getTime() + DAY / 2) };
}

/**
 * The lines of an enquiry that can be matched: a line with no loading date (RFQ / contract lanes) has no "date" to
 * collide on, so it is never a duplicate probe. Identical route + vehicle + time probes are collapsed.
 */
export function duplicateProbes(lines: DupLine[]): Array<DupLine & { loadingAt: Date }> {
  const seen = new Set<string>();
  const out: Array<DupLine & { loadingAt: Date }> = [];
  for (const l of lines) {
    if (!l.loadingAt) continue;
    const k = `${l.routeId}|${l.vehicleTypeId}|${l.loadingAt.getTime()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ ...l, loadingAt: l.loadingAt });
  }
  return out;
}

/** True when `other` is an open enquiry of the same client with a line on the same route, vehicle type and date. */
export function isDuplicate(
  probe: { clientId: string; lines: DupLine[] },
  other: DupCandidate,
): boolean {
  if (other.clientId !== probe.clientId) return false;
  if ((DUPLICATE_EXCLUDED as readonly string[]).includes(other.status)) return false;
  return duplicateProbes(probe.lines).some((p) => {
    const w = duplicateWindow(p.loadingAt);
    return other.lines.some(
      (l) =>
        l.routeId === p.routeId &&
        l.vehicleTypeId === p.vehicleTypeId &&
        !!l.loadingAt &&
        l.loadingAt >= w.gte &&
        l.loadingAt <= w.lte,
    );
  });
}
