import { classifyRefresh, RefreshRecord } from './refresh-token.policy';

const now = new Date('2026-12-03T10:00:00.000Z');
const rec = (over: Partial<RefreshRecord> = {}): RefreshRecord => ({
  expiresAt: new Date('2027-01-01T00:00:00.000Z'),
  usedAt: null,
  revokedAt: null,
  deviceId: 'dev-1',
  ...over,
});

describe('classifyRefresh (rotation + reuse detection)', () => {
  it('accepts a fresh token on its own device', () => {
    expect(classifyRefresh(rec(), 'dev-1', now, 0)).toBe('OK');
  });

  it('unknown token', () => {
    expect(classifyRefresh(null, 'dev-1', now, 0)).toBe('UNKNOWN');
  });

  it('an already rotated token is REUSED (family must be revoked)', () => {
    expect(
      classifyRefresh(rec({ usedAt: new Date('2026-12-03T09:00:00.000Z') }), 'dev-1', now, 0),
    ).toBe('REUSED');
  });

  it('reuse inside the grace window is a benign RACE; outside it is REUSED', () => {
    const used = new Date(now.getTime() - 5_000);
    expect(classifyRefresh(rec({ usedAt: used }), 'dev-1', now, 10)).toBe('RACE');
    expect(classifyRefresh(rec({ usedAt: used }), 'dev-1', now, 3)).toBe('REUSED');
  });

  it('a token presented from another device is treated as stolen', () => {
    expect(classifyRefresh(rec(), 'dev-2', now, 0)).toBe('REUSED');
  });

  it('revoked and expired tokens', () => {
    expect(classifyRefresh(rec({ revokedAt: now }), 'dev-1', now, 0)).toBe('REVOKED');
    expect(
      classifyRefresh(rec({ expiresAt: new Date('2026-12-03T09:59:59.000Z') }), 'dev-1', now, 0),
    ).toBe('EXPIRED');
  });
});
