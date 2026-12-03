import {
  canonicalToken,
  checkTokenShape,
  formatToken,
  generateToken,
  hashToken,
  TOKEN_SHAPE,
  tokenHint,
} from './placement-token';

const KEY = 'unit-test-hmac-key-0123456789';

describe('placement token', () => {
  it('is high entropy, well formed and unique', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const t = generateToken(KEY);
      expect(t).toMatch(TOKEN_SHAPE);
      expect(canonicalToken(t)).toHaveLength(28);
      seen.add(t);
    }
    expect(seen.size).toBe(500);
  });

  it('accepts typing variants and rejects a typo through the check characters', () => {
    const t = generateToken(KEY);
    expect(checkTokenShape(t, KEY)).toBe(true);
    expect(checkTokenShape(t.toLowerCase().replace(/-/g, ' '), KEY)).toBe(true);
    const c = canonicalToken(t)!;
    const typo = c.slice(0, 5) + (c[5] === 'A' ? 'B' : 'A') + c.slice(6);
    expect(checkTokenShape(formatToken(typo), KEY)).toBe(false);
    expect(checkTokenShape('ATOL-1234', KEY)).toBe(false);
    expect(checkTokenShape(t, 'another-key-another-key')).toBe(false);
  });

  it('hashes to the same value for every spelling and differently per key', () => {
    const t = generateToken(KEY);
    expect(hashToken(t, KEY)).toBe(hashToken(t.toLowerCase(), KEY));
    expect(hashToken(t, KEY)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t, KEY)).not.toBe(hashToken(t, 'other-other-other-other'));
    expect(hashToken('nope', KEY)).toBeNull();
    expect(tokenHint(t)).toHaveLength(4);
  });
});
