import type { AllocationStatus, PlacementStatus } from '@prisma/client';
import { StateMachine } from '../../requirements/domain/transitions';

export type PlacementAction = 'post' | 'first_quote' | 'derive' | 'complete' | 'fail' | 'cancel';

const BACK_TO_OPEN: PlacementStatus[] = ['QUOTES_RECEIVED', 'POSTED'];

/**
 * Placement status machine (docs/product/04 section 1.2). `derive` is the system action that follows allocation line
 * changes (selected / confirmed / backed out); its target comes from `derivePlacementStatus`. Additions beyond the
 * diagram, needed so a placement never shows a stale status: derive back to QUOTES_RECEIVED/POSTED when every
 * selection is released, and FULLY_PLACED back to VENDOR_SELECTED/open when all confirmed lines back out.
 */
export const PLACEMENT_MACHINE = new StateMachine<PlacementStatus, PlacementAction>('Placement', {
  DRAFT: { post: 'POSTED', cancel: 'CANCELLED' },
  POSTED: {
    first_quote: 'QUOTES_RECEIVED',
    derive: ['VENDOR_SELECTED'],
    fail: 'FAILED',
    cancel: 'CANCELLED',
  },
  QUOTES_RECEIVED: { derive: ['VENDOR_SELECTED'], fail: 'FAILED', cancel: 'CANCELLED' },
  VENDOR_SELECTED: {
    derive: ['PARTIALLY_PLACED', 'FULLY_PLACED', ...BACK_TO_OPEN],
    fail: 'FAILED',
    cancel: 'CANCELLED',
  },
  PARTIALLY_PLACED: {
    derive: ['FULLY_PLACED', 'VENDOR_SELECTED', ...BACK_TO_OPEN],
    complete: 'COMPLETED',
    fail: 'FAILED',
    cancel: 'CANCELLED',
  },
  FULLY_PLACED: {
    derive: ['PARTIALLY_PLACED', 'VENDOR_SELECTED', ...BACK_TO_OPEN],
    complete: 'COMPLETED',
    cancel: 'CANCELLED',
  },
  COMPLETED: {},
  FAILED: {},
  CANCELLED: {},
});

export type AllocationAction =
  'select' | 'confirm' | 'decline' | 'complete' | 'back_out' | 'cancel';

/** Allocation line machine (docs/product/04 section 1.3). BACKED_OUT is final; a new PENDING line replaces it. */
export const ALLOCATION_MACHINE = new StateMachine<AllocationStatus, AllocationAction>(
  'Allocation',
  {
    PENDING: { select: 'SELECTED', cancel: 'CANCELLED' },
    SELECTED: {
      confirm: 'CONFIRMED',
      decline: 'PENDING',
      back_out: 'BACKED_OUT',
      cancel: 'CANCELLED',
    },
    CONFIRMED: { complete: 'COMPLETED', back_out: 'BACKED_OUT', cancel: 'CANCELLED' },
    BACKED_OUT: {},
    COMPLETED: {},
    CANCELLED: {},
  },
);

/** Lines that count against the required quantity. PENDING is a placeholder for a missing vehicle. */
export const LIVE_ALLOCATION: readonly AllocationStatus[] = ['SELECTED', 'CONFIRMED', 'COMPLETED'];
export const ACTIVE_PLACEMENT: readonly PlacementStatus[] = [
  'POSTED',
  'QUOTES_RECEIVED',
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
  'FULLY_PLACED',
];
