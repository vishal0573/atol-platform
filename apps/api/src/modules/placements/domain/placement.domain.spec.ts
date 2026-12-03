import { AppException } from '../../../common/exceptions/app.exception';
import {
  derivePlacementStatus,
  deriveSteps,
  placementOutcome,
  reconcile,
} from './placement.derive';
import { ALLOCATION_MACHINE, PLACEMENT_MACHINE } from './placement.machine';
import {
  defaultPlacementDeadline,
  reportingBeforeQuoteDeadline,
  validatePlacementTimes,
} from './placement.rules';

const lines = (...s: string[]) => s.map((status) => ({ status })) as never[];

describe('reconcile', () => {
  it('5 required, 3 confirmed, 1 selected leaves 1 pending', () => {
    const r = reconcile(5, lines('CONFIRMED', 'CONFIRMED', 'CONFIRMED', 'SELECTED', 'BACKED_OUT'));
    expect(r).toMatchObject({
      required: 5,
      confirmed: 3,
      selected: 1,
      pending: 1,
      consistent: true,
    });
  });
  it('completed lines count as confirmed', () => {
    expect(reconcile(2, lines('COMPLETED', 'CONFIRMED')).confirmed).toBe(2);
  });
  it('flags over-allocation', () => {
    expect(reconcile(1, lines('CONFIRMED', 'SELECTED')).consistent).toBe(false);
  });
});

describe('derivePlacementStatus', () => {
  const d = (cur: never, req: number, ls: string[], quotes = false) =>
    derivePlacementStatus(cur, reconcile(req, lines(...ls)), quotes);
  it('derives partial and full fulfilment', () => {
    expect(
      d('VENDOR_SELECTED' as never, 5, ['CONFIRMED', 'CONFIRMED', 'CONFIRMED', 'SELECTED']),
    ).toBe('PARTIALLY_PLACED');
    expect(d('PARTIALLY_PLACED' as never, 2, ['CONFIRMED', 'CONFIRMED'])).toBe('FULLY_PLACED');
    expect(d('POSTED' as never, 2, ['SELECTED'])).toBe('VENDOR_SELECTED');
  });
  it('falls back when everything is released', () => {
    expect(d('VENDOR_SELECTED' as never, 2, ['BACKED_OUT'], true)).toBe('QUOTES_RECEIVED');
    expect(d('FULLY_PLACED' as never, 2, [], false)).toBe('POSTED');
  });
  it('never derives out of final or draft statuses', () => {
    for (const s of ['DRAFT', 'COMPLETED', 'FAILED', 'CANCELLED']) {
      expect(d(s as never, 1, ['CONFIRMED'])).toBe(s);
    }
  });
  it('walks through VENDOR_SELECTED when own fleet is confirmed straight away', () => {
    expect(deriveSteps('POSTED', 'FULLY_PLACED')).toEqual(['VENDOR_SELECTED', 'FULLY_PLACED']);
    expect(deriveSteps('POSTED', 'POSTED')).toEqual([]);
  });
});

describe('placementOutcome', () => {
  it('reports partial, failed and lost', () => {
    expect(placementOutcome('COMPLETED', reconcile(2, lines('COMPLETED')), null)).toBe('PARTIAL');
    expect(placementOutcome('COMPLETED', reconcile(1, lines('COMPLETED')), null)).toBe('COMPLETED');
    expect(placementOutcome('FAILED', reconcile(2, lines('CONFIRMED')), null)).toBe('PARTIAL');
    expect(placementOutcome('FAILED', reconcile(2, []), null)).toBe('FAILED');
    expect(placementOutcome('CANCELLED', reconcile(2, []), 'LOST')).toBe('LOST');
    expect(placementOutcome('POSTED', reconcile(2, []), null)).toBeNull();
  });
});

describe('machines', () => {
  it('placement final statuses accept nothing', () => {
    for (const s of ['COMPLETED', 'FAILED', 'CANCELLED'] as const) {
      expect(PLACEMENT_MACHINE.actionsFrom(s)).toEqual([]);
    }
  });
  it('fail is illegal once fully placed (cancel or complete instead)', () => {
    expect(() => PLACEMENT_MACHINE.next('FULLY_PLACED', 'fail')).toThrow(AppException);
    expect(PLACEMENT_MACHINE.next('PARTIALLY_PLACED', 'fail')).toBe('FAILED');
  });
  it('allocation line lifecycle, BACKED_OUT is final', () => {
    expect(ALLOCATION_MACHINE.next('PENDING', 'select')).toBe('SELECTED');
    expect(ALLOCATION_MACHINE.next('SELECTED', 'confirm')).toBe('CONFIRMED');
    expect(ALLOCATION_MACHINE.next('CONFIRMED', 'back_out')).toBe('BACKED_OUT');
    expect(ALLOCATION_MACHINE.next('SELECTED', 'decline')).toBe('PENDING');
    expect(() => ALLOCATION_MACHINE.next('BACKED_OUT', 'confirm')).toThrow(AppException);
    expect(() => ALLOCATION_MACHINE.next('PENDING', 'confirm')).toThrow(AppException);
  });
});

describe('placement times', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  it('default deadline is one hour before reporting', () => {
    const l = new Date('2026-12-07T20:00:00Z');
    expect(defaultPlacementDeadline(l).toISOString()).toBe('2026-12-07T19:00:00.000Z');
  });
  it('quote deadline must not pass the placement deadline or the past', () => {
    const codes = validatePlacementTimes(
      {
        loadingAt: new Date('2026-12-07T20:00:00Z'),
        quoteDeadlineAt: new Date('2026-12-07T09:00:00Z'),
        deadlineAt: new Date('2026-12-07T08:00:00Z'),
      },
      now,
      true,
    ).map((e) => e.code);
    expect(codes).toEqual(['QUOTE_AFTER_DEADLINE', 'DEADLINE_IN_PAST']);
  });
  it('warns when vehicles are due before quotes close', () => {
    expect(reportingBeforeQuoteDeadline(new Date(1), new Date(2))).toBe(true);
  });
});
