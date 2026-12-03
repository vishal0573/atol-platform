import { activeDelegation, isDelegationActive, rangesOverlap } from './delegation';

const d = (from: string, to: string, isActive = true) => ({
  fromAt: new Date(from),
  toAt: new Date(to),
  isActive,
});

describe('delegation window', () => {
  const w = d('2026-12-03T00:00:00Z', '2026-12-06T23:59:59Z');
  it('is active only inside the date range', () => {
    expect(isDelegationActive(w, new Date('2026-12-02T23:59:59Z'))).toBe(false);
    expect(isDelegationActive(w, new Date('2026-12-03T00:00:00Z'))).toBe(true);
    expect(isDelegationActive(w, new Date('2026-12-06T23:59:59Z'))).toBe(true);
    expect(isDelegationActive(w, new Date('2026-12-07T00:00:00Z'))).toBe(false);
  });
  it('is never active when deactivated', () => {
    expect(isDelegationActive({ ...w, isActive: false }, new Date('2026-12-04T00:00:00Z'))).toBe(
      false,
    );
  });
  it('detects overlapping ranges', () => {
    expect(rangesOverlap(w, d('2026-12-06T00:00:00Z', '2026-12-09T00:00:00Z'))).toBe(true);
    expect(rangesOverlap(w, d('2026-12-07T00:00:00Z', '2026-12-09T00:00:00Z'))).toBe(false);
  });
  it('picks the delegation in force', () => {
    const a = d('2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z');
    expect(activeDelegation([a, w], new Date('2026-12-04T00:00:00Z'))).toBe(w);
    expect(activeDelegation([a, w], new Date('2026-12-10T00:00:00Z'))).toBeUndefined();
  });
});
