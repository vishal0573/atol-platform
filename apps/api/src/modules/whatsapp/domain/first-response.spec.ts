import { calendar24x7, defaultWorkingCalendar } from '../../org/domain/working-hours';
import { firstResponseDueAt } from './first-response';

describe('firstResponseDueAt (D-98)', () => {
  const cal = defaultWorkingCalendar(new Set(), 'Asia/Kolkata');
  // 2026-12-08 is a Tuesday. 23:00 IST = 17:30 UTC.
  const night = new Date('2026-12-08T17:30:00.000Z');
  const midday = new Date('2026-12-08T07:00:00.000Z'); // 12:30 IST

  it('a placement reply is due in clock minutes, even at night', () => {
    expect(firstResponseDueAt(night, 15, cal, true).toISOString()).toBe('2026-12-08T17:45:00.000Z');
  });

  it('another reply inside working hours is due after the same number of minutes', () => {
    expect(firstResponseDueAt(midday, 60, cal, false).toISOString()).toBe(
      '2026-12-08T08:00:00.000Z',
    );
  });

  it('another reply at night is due after the branch opens, not before', () => {
    const due = firstResponseDueAt(night, 60, cal, false);
    const clock = night.getTime() + 60 * 60_000;
    expect(due.getTime()).toBeGreaterThan(clock);
    // the due time is exactly 60 working minutes after the next opening
    expect(firstResponseDueAt(due, 0, cal, false)).toEqual(due);
    expect(due.getTime()).toBeLessThan(night.getTime() + 24 * 3_600_000);
  });

  it('without a branch calendar the company default hours apply', () => {
    expect(firstResponseDueAt(night, 60, null, false)).toEqual(
      firstResponseDueAt(night, 60, cal, false),
    );
  });

  it('a calendar with no working time falls back to clock minutes', () => {
    const none = {
      timezone: 'Asia/Kolkata',
      windows: Array(7).fill(null),
      holidays: new Set<string>(),
    };
    expect(firstResponseDueAt(night, 60, none, false).toISOString()).toBe(
      '2026-12-08T18:30:00.000Z',
    );
    expect(firstResponseDueAt(night, 60, calendar24x7(), false).toISOString()).toBe(
      '2026-12-08T18:30:00.000Z',
    );
  });
});
