import { calendar24x7, defaultWorkingCalendar } from '../../org/domain/working-hours';
import {
  enquiryTimerKind,
  includeRmCopy,
  internalChannel,
  isInternalOnly,
  rateLimitKind,
  reachesRmAndZh,
  vendorsAllowed,
} from './distribution-rules';
import { delayUntil, dueAfter, jobIds, shiftDueForPause } from './timer-math';

const ist = (s: string) => new Date(`${s}+05:30`);
const cal = defaultWorkingCalendar(); // 09:30-18:30 Mon-Sat; 2026-12-07 is a Monday, 12-06 a Sunday

describe('distribution rules (R-06..R-09)', () => {
  it('only placements and immediate single/multiple enquiries reach vendors', () => {
    expect(vendorsAllowed('PLACEMENT', 'IMMEDIATE')).toBe(true);
    expect(vendorsAllowed('SINGLE', 'IMMEDIATE')).toBe(true);
    expect(vendorsAllowed('MULTIPLE', 'IMMEDIATE')).toBe(true);
    expect(vendorsAllowed('RFQ', 'IMMEDIATE')).toBe(false);
    expect(vendorsAllowed('CONTRACT', 'M12')).toBe(false);
    expect(vendorsAllowed('SINGLE', 'M3')).toBe(false);
    expect(isInternalOnly('RFQ', 'M6')).toBe(true);
  });
  it('contract and long enquiries reach RMs and zonal heads', () => {
    expect(reachesRmAndZh('CONTRACT', 'M3')).toBe(true);
    expect(reachesRmAndZh('RFQ', 'M6')).toBe(true);
    expect(reachesRmAndZh('SINGLE', 'IMMEDIATE')).toBe(false);
  });
  it('picks timer families and channels', () => {
    expect(enquiryTimerKind('SINGLE', 'IMMEDIATE')).toBe('enquiry');
    expect(enquiryTimerKind('RFQ', 'M6')).toBe('enquiryLarge');
    expect(rateLimitKind('RFQ', 'M6')).toBe('large');
    expect(rateLimitKind('MULTIPLE', 'IMMEDIATE')).toBe('immediate');
    expect(internalChannel('RFQ', 'M6')).toBe('EMAIL');
    expect(internalChannel('PLACEMENT', 'IMMEDIATE')).toBe('DESKTOP');
    expect(includeRmCopy('NORMAL')).toBe(false);
    expect(includeRmCopy('URGENT')).toBe(true);
  });
});

describe('timer scheduling with working hours', () => {
  it('a 4 h limit started at 16:30 finishes next morning at 11:30 (2 h today, 2 h tomorrow)', () => {
    expect(dueAfter(cal, ist('2026-12-07T16:30:00'), 240).toISOString()).toBe(
      ist('2026-12-08T11:30:00').toISOString(),
    );
  });
  it('a limit started on Sunday starts counting Monday 09:30', () => {
    expect(dueAfter(cal, ist('2026-12-06T12:00:00'), 60).toISOString()).toBe(
      ist('2026-12-07T10:30:00').toISOString(),
    );
  });
  it('without a calendar (or respecting no hours) it is wall-clock', () => {
    expect(dueAfter(null, ist('2026-12-06T12:00:00'), 60).toISOString()).toBe(
      ist('2026-12-06T13:00:00').toISOString(),
    );
    expect(dueAfter(calendar24x7(), ist('2026-12-06T23:30:00'), 60).toISOString()).toBe(
      ist('2026-12-07T00:30:00').toISOString(),
    );
  });
  it('delay is never negative', () => {
    const now = new Date('2026-12-07T10:00:00Z');
    expect(delayUntil(new Date('2026-12-07T09:00:00Z'), now)).toBe(0);
    expect(delayUntil(new Date('2026-12-07T10:00:05Z'), now)).toBe(5000);
  });
  it('a pause over the night costs no working time', () => {
    const due = ist('2026-12-08T12:00:00');
    const shifted = shiftDueForPause(
      cal,
      due,
      ist('2026-12-07T18:00:00'),
      ist('2026-12-08T09:30:00'),
    );
    // 30 working minutes lost (18:00-18:30) -> 12:30
    expect(shifted.toISOString()).toBe(ist('2026-12-08T12:30:00').toISOString());
  });
  it('a wall-clock pause shifts the due date by the pause length', () => {
    const due = new Date('2026-12-08T12:00:00Z');
    expect(
      shiftDueForPause(
        null,
        due,
        new Date('2026-12-07T10:00:00Z'),
        new Date('2026-12-07T12:00:00Z'),
      ).toISOString(),
    ).toBe('2026-12-08T14:00:00.000Z');
  });
  it('job ids are deterministic and contain no colon', () => {
    const due = new Date('2026-12-07T10:00:00Z');
    expect(jobIds.rateNotUpdated('abc', due)).toBe(`rnu_abc_${due.getTime()}`);
    const ids = [
      jobIds.rateNotUpdated('a', due),
      jobIds.quoteDeadline('enquiry', 'a', due),
      jobIds.enquiryExpire('a', due),
      jobIds.scheduledPost('a', due),
      jobIds.placementDeadline('a', due),
    ];
    for (const id of ids) expect(id).not.toContain(':');
  });
});
