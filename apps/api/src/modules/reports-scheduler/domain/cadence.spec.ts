import { cadenceOf, cronOf, windowDays } from './cadence';

describe('report cadence', () => {
  it('builds and reads back cron patterns', () => {
    expect(cronOf({ frequency: 'DAILY', time: '07:30' })).toBe('30 7 * * *');
    expect(cronOf({ frequency: 'WEEKLY', time: '08:00', weekday: 1 })).toBe('0 8 * * 1');
    expect(cronOf({ frequency: 'WEEKLY', time: '08:00', weekday: 7 })).toBe('0 8 * * 0');
    expect(cronOf({ frequency: 'MONTHLY', time: '06:05', dayOfMonth: 1 })).toBe('5 6 1 * *');
    for (const c of [
      { frequency: 'DAILY', time: '07:30' },
      { frequency: 'WEEKLY', time: '08:00', weekday: 7 },
      { frequency: 'MONTHLY', time: '06:05', dayOfMonth: 28 },
    ] as const)
      expect(cadenceOf(cronOf(c))).toEqual(c);
    expect(cadenceOf('*/5 * * * *')).toBeUndefined();
    expect(() => cronOf({ frequency: 'DAILY', time: '25:00' })).toThrow();
  });

  it('resolves the report window from the run day', () => {
    // run on Monday 7 Dec 2026
    expect(windowDays('yesterday', '2026-12-07')).toEqual({ from: '2026-12-06', to: '2026-12-06' });
    expect(windowDays('last7', '2026-12-07')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(windowDays('last30', '2026-12-07')).toEqual({ from: '2026-11-07', to: '2026-12-06' });
    expect(windowDays('lastMonth', '2026-12-07')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(windowDays('lastMonth', '2027-01-01')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});
