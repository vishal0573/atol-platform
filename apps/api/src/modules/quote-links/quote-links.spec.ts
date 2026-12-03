import { hashToken, linkState, newToken } from './quote-links.service';

describe('quote link token', () => {
  it('is high entropy and stored only as a sha256 hash', () => {
    const a = newToken();
    const b = newToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43); // 32 random bytes, base64url
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).not.toContain(a);
  });
});

describe('linkState: works once, expires at the deadline', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const future = new Date('2026-12-04T12:00:00Z');
  it('is OK before expiry and before use', () =>
    expect(linkState({ usedAt: null, expiresAt: future }, now)).toBe('OK'));
  it('is USED after the single use, even before expiry', () =>
    expect(linkState({ usedAt: now, expiresAt: future }, now)).toBe('USED'));
  it('is EXPIRED at and after the deadline', () => {
    expect(linkState({ usedAt: null, expiresAt: now }, now)).toBe('EXPIRED');
    expect(linkState({ usedAt: null, expiresAt: new Date('2026-12-04T09:00:00Z') }, now)).toBe(
      'EXPIRED',
    );
  });
});
