import type { AllocationStatus, PlacementStatus } from '@prisma/client';
import { PLACEMENT_MACHINE } from './placement.machine';

export interface LineLike {
  status: AllocationStatus;
}

export interface Reconciliation {
  required: number;
  confirmed: number;
  selected: number;
  completed: number;
  /** required - confirmed - selected (never negative) */
  pending: number;
  /** confirmed + selected + pending === required, and selected + confirmed never exceed required */
  consistent: boolean;
}

/** Quantities of a placement from its allocation lines (one line = one vehicle). COMPLETED lines count as confirmed. */
export function reconcile(required: number, lines: readonly LineLike[]): Reconciliation {
  const completed = lines.filter((l) => l.status === 'COMPLETED').length;
  const confirmed = lines.filter((l) => l.status === 'CONFIRMED').length + completed;
  const selected = lines.filter((l) => l.status === 'SELECTED').length;
  const pending = Math.max(0, required - confirmed - selected);
  return {
    required,
    confirmed,
    selected,
    completed,
    pending,
    consistent: confirmed + selected <= required && confirmed + selected + pending === required,
  };
}

/**
 * The status a placement should have given its lines (M04 US-03): all confirmed = FULLY_PLACED, some confirmed =
 * PARTIALLY_PLACED, only selected = VENDOR_SELECTED, otherwise it falls back to QUOTES_RECEIVED or POSTED.
 * Returns the current status for DRAFT and final statuses (they are never derived).
 */
export function derivePlacementStatus(
  current: PlacementStatus,
  qty: Reconciliation,
  hasQuotes: boolean,
): PlacementStatus {
  if (['DRAFT', 'COMPLETED', 'FAILED', 'CANCELLED'].includes(current)) return current;
  if (qty.confirmed >= qty.required && qty.required > 0) return 'FULLY_PLACED';
  if (qty.confirmed > 0) return 'PARTIALLY_PLACED';
  if (qty.selected > 0) return 'VENDOR_SELECTED';
  return hasQuotes ? 'QUOTES_RECEIVED' : 'POSTED';
}

/**
 * Status changes to walk from `from` to `to` through legal `derive` steps (the diagram goes POSTED -> VENDOR_SELECTED
 * -> FULLY_PLACED when own fleet is confirmed straight away). Empty when nothing changes.
 */
export function deriveSteps(from: PlacementStatus, to: PlacementStatus): PlacementStatus[] {
  if (from === to) return [];
  if (
    PLACEMENT_MACHINE.can(from, 'derive') &&
    PLACEMENT_MACHINE.targets(from, 'derive').includes(to)
  ) {
    return [to];
  }
  const via: PlacementStatus = 'VENDOR_SELECTED';
  if (
    PLACEMENT_MACHINE.targets(from, 'derive').includes(via) &&
    PLACEMENT_MACHINE.targets(via, 'derive').includes(to)
  ) {
    return [via, to];
  }
  return [];
}

/** Overall result for reports: PARTIAL = completed or failed with some vehicles placed (M04 US-08.4). */
export function placementOutcome(
  status: PlacementStatus,
  qty: Reconciliation,
  reasonType: string | null,
): 'COMPLETED' | 'PARTIAL' | 'FAILED' | 'LOST' | 'CANCELLED' | null {
  if (status === 'COMPLETED') return qty.completed < qty.required ? 'PARTIAL' : 'COMPLETED';
  if (status === 'FAILED') return qty.confirmed > 0 ? 'PARTIAL' : 'FAILED';
  if (status === 'CANCELLED') return reasonType === 'LOST' ? 'LOST' : 'CANCELLED';
  return null;
}
