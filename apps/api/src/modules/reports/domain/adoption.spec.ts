import { countsOf, stateOf } from './adoption';

describe('app adoption counts (US-M13-13)', () => {
  it('phone-only is every broker not active in 30 days: no app plus inactive app', () => {
    expect(countsOf({ brokers: 10, with_app: 6, active30: 4 })).toEqual({
      brokers: 10,
      withApp: 6,
      active30: 4,
      phoneOnly: 6,
      noApp: 4,
      inactive30: 2,
    });
  });
  it('handles an empty branch', () => {
    expect(countsOf({ brokers: 0, with_app: 0, active30: 0 }).phoneOnly).toBe(0);
  });
  it('tells no app from an app that went quiet', () => {
    expect(stateOf(null)).toBe('NO_APP');
    expect(stateOf(new Date())).toBe('INACTIVE_30D');
  });
});
