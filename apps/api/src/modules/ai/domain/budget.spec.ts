import { checkBudget, costPaise, estimateTokens } from './budget';

const prices = { m: { inPaisePerM: 10_000, outPaisePerM: 40_000 } };

describe('AI budget guard', () => {
  it('prices a call in paise, at least 1 paisa for a real call', () => {
    expect(costPaise(prices, 'm', 1_000_000, 0)).toBe(10_000);
    expect(costPaise(prices, 'm', 10, 10)).toBe(1);
    expect(costPaise(prices, 'unknown', 1000, 1000)).toBe(0);
    expect(costPaise(prices, 'm', 0, 0)).toBe(0);
  });

  it('estimates tokens from characters', () => {
    expect(estimateTokens(300)).toBe(100);
  });

  it('allows below the alert level, warns above it and blocks at the cap', () => {
    expect(checkBudget(100, 1000, 5, 80)).toMatchObject({ allowed: true, state: 'OK' });
    expect(checkBudget(850, 1000, 5, 80)).toMatchObject({ allowed: true, state: 'ALERT' });
    expect(checkBudget(1000, 1000, 0, 80)).toMatchObject({ allowed: false, state: 'EXHAUSTED' });
  });

  it('blocks a call whose estimate would cross the cap', () => {
    expect(checkBudget(990, 1000, 20, 80).allowed).toBe(false);
  });
});
