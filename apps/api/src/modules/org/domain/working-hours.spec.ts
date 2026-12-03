import {
  addWorkingMinutes,
  calendar24x7,
  defaultWorkingCalendar,
  isValidWindow,
  isWorkingTime,
  nextWorkingStart,
  workingMinutesBetween,
} from './working-hours';

// IST = UTC+5:30. 2026-12-07 is a Monday; 2026-12-06 a Sunday.
const ist = (s: string) => new Date(`${s}+05:30`);
const cal = defaultWorkingCalendar(); // 09:30-18:30 Mon-Sat

describe('isWorkingTime', () => {
  it('is true inside the window and false at close', () => {
    expect(isWorkingTime(cal, ist('2026-12-07T09:30:00'))).toBe(true);
    expect(isWorkingTime(cal, ist('2026-12-07T18:29:59'))).toBe(true);
    expect(isWorkingTime(cal, ist('2026-12-07T18:30:00'))).toBe(false);
    expect(isWorkingTime(cal, ist('2026-12-07T09:29:59'))).toBe(false);
  });
  it('is false on Sunday (day off)', () => {
    expect(isWorkingTime(cal, ist('2026-12-06T11:00:00'))).toBe(false);
  });
  it('is false on a holiday', () => {
    const withHoliday = defaultWorkingCalendar(new Set(['2026-12-07']));
    expect(isWorkingTime(withHoliday, ist('2026-12-07T11:00:00'))).toBe(false);
  });
  it('uses the local date, not UTC (Monday 00:30 IST is still Sunday in UTC)', () => {
    expect(isWorkingTime(cal, new Date('2026-12-06T19:00:00Z'))).toBe(false); // Mon 00:30 IST, before opening
    expect(isWorkingTime(cal, new Date('2026-12-07T04:30:00Z'))).toBe(true); // Mon 10:00 IST
  });
  it('is always true for the 24x7 calendar', () => {
    expect(isWorkingTime(calendar24x7(), ist('2026-12-06T03:00:00'))).toBe(true);
  });
});

describe('addWorkingMinutes', () => {
  it('adds inside one day', () => {
    expect(addWorkingMinutes(cal, ist('2026-12-07T10:00:00'), 90)?.toISOString()).toBe(
      ist('2026-12-07T11:30:00').toISOString(),
    );
  });
  it('rolls over to the next working day', () => {
    // 17:30 + 120 min: 60 min today, 60 min tomorrow from 09:30 -> 10:30
    expect(addWorkingMinutes(cal, ist('2026-12-07T17:30:00'), 120)?.toISOString()).toBe(
      ist('2026-12-08T10:30:00').toISOString(),
    );
  });
  it('starts counting at opening when the start is before hours', () => {
    expect(addWorkingMinutes(cal, ist('2026-12-07T06:00:00'), 30)?.toISOString()).toBe(
      ist('2026-12-07T10:00:00').toISOString(),
    );
  });
  it('skips Sunday and holidays', () => {
    // Saturday 2026-12-05 18:00 + 60: 30 min Sat, then Sunday off, Monday 09:30 + 30 = 10:00
    expect(addWorkingMinutes(cal, ist('2026-12-05T18:00:00'), 60)?.toISOString()).toBe(
      ist('2026-12-07T10:00:00').toISOString(),
    );
    const holiday = defaultWorkingCalendar(new Set(['2026-12-07']));
    expect(addWorkingMinutes(holiday, ist('2026-12-05T18:00:00'), 60)?.toISOString()).toBe(
      ist('2026-12-08T10:00:00').toISOString(),
    );
  });
  it('returns the closing time when the work ends exactly at close', () => {
    expect(addWorkingMinutes(cal, ist('2026-12-07T17:30:00'), 60)?.toISOString()).toBe(
      ist('2026-12-07T18:30:00').toISOString(),
    );
  });
  it('returns null for a calendar with no working day (misconfigured)', () => {
    const closed = { ...cal, windows: Array(7).fill(null) };
    expect(addWorkingMinutes(closed, ist('2026-12-07T10:00:00'), 10)).toBeNull();
  });
  it('is plain addition on the 24x7 calendar', () => {
    expect(addWorkingMinutes(calendar24x7(), ist('2026-12-06T23:30:00'), 60)?.toISOString()).toBe(
      ist('2026-12-07T00:30:00').toISOString(),
    );
  });
});

describe('workingMinutesBetween / nextWorkingStart', () => {
  it('counts only working time across days', () => {
    // Mon 17:30 -> Tue 10:30 = 60 + 60
    expect(workingMinutesBetween(cal, ist('2026-12-07T17:30:00'), ist('2026-12-08T10:30:00'))).toBe(
      120,
    );
    expect(workingMinutesBetween(cal, ist('2026-12-08T10:30:00'), ist('2026-12-07T17:30:00'))).toBe(
      120,
    );
  });
  it('is zero across a Sunday-only span', () => {
    expect(workingMinutesBetween(cal, ist('2026-12-06T08:00:00'), ist('2026-12-06T20:00:00'))).toBe(
      0,
    );
  });
  it('finds the next opening', () => {
    expect(nextWorkingStart(cal, ist('2026-12-06T12:00:00'))?.toISOString()).toBe(
      ist('2026-12-07T09:30:00').toISOString(),
    );
    const inside = ist('2026-12-07T12:00:00');
    expect(nextWorkingStart(cal, inside)?.toISOString()).toBe(inside.toISOString());
  });
});

describe('isValidWindow', () => {
  it('requires close after open and HH:mm format', () => {
    expect(isValidWindow('09:00', '19:00')).toBe(true);
    expect(isValidWindow('00:00', '24:00')).toBe(true);
    expect(isValidWindow('19:00', '09:00')).toBe(false);
    expect(isValidWindow('9:00', '19:00')).toBe(false);
    expect(isValidWindow('09:00', '09:00')).toBe(false);
  });
});
