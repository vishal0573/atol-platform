import {
  addDays,
  dayStart,
  istDay,
  monthStart,
  nextMonthStart,
  previousMonthRange,
  resolvePeriod,
} from './period';

describe('report period (IST)', () => {
  // 2026-12-02 20:00 UTC = 2026-12-03 01:30 IST
  const now = new Date('2026-12-02T20:00:00Z');

  it('uses the IST day, not the UTC day', () => {
    expect(istDay(now)).toBe('2026-12-03');
    expect(dayStart('2026-12-03').toISOString()).toBe('2026-12-02T18:30:00.000Z');
  });

  it('resolves presets', () => {
    const p = (period: never) => resolvePeriod({ period }, now).period;
    expect(p('today' as never)).toMatchObject({ from: '2026-12-03', to: '2026-12-03', days: 1 });
    expect(p('mtd' as never)).toMatchObject({ from: '2026-12-01', to: '2026-12-03' });
    expect(p('last7' as never)).toMatchObject({ from: '2026-11-27', days: 7 });
    expect(p('last30' as never)).toMatchObject({ from: '2026-11-04', days: 30 });
    expect(p('lastMonth' as never)).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
    expect(p('ytd' as never)).toMatchObject({ from: '2026-01-01' });
    expect(p('week' as never)).toMatchObject({ from: '2026-11-30' }); // Monday
  });

  it('defaults to month to date and treats from/to as custom', () => {
    expect(resolvePeriod({}, now).period).toMatchObject({ preset: 'mtd', from: '2026-12-01' });
    expect(resolvePeriod({ from: '2026-10-01', to: '2026-10-31' }, now).period).toMatchObject({
      preset: 'custom',
      days: 31,
    });
  });

  it('the end timestamp is exclusive (start of the next IST day)', () => {
    const r = resolvePeriod({ from: '2026-10-01', to: '2026-10-31' }, now).period;
    expect(r.toTs.toISOString()).toBe('2026-10-31T18:30:00.000Z');
    expect(r.fromTs.toISOString()).toBe('2026-09-30T18:30:00.000Z');
  });

  it('reports problems instead of throwing', () => {
    expect(resolvePeriod({ from: '2026-10-05', to: '2026-10-01' }, now).problems).toEqual([
      { field: 'to', code: 'INVALID_DATE_RANGE' },
    ]);
    expect(resolvePeriod({ from: '2020-01-01', to: '2026-10-01' }, now).problems).toEqual([
      { field: 'to', code: 'RANGE_TOO_LONG' },
    ]);
    expect(resolvePeriod({ from: '2026-13-45', to: '2026-10-01' }, now).problems[0]).toEqual({
      field: 'from',
      code: 'INVALID_FORMAT',
    });
    expect(resolvePeriod({ period: 'custom' }, now).problems).toContainEqual({
      field: 'from',
      code: 'REQUIRED',
    });
  });

  it('calendar helpers', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(monthStart('2026-12-17')).toBe('2026-12-01');
    expect(nextMonthStart('2026-12-17')).toBe('2027-01-01');
    expect(previousMonthRange('2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});
