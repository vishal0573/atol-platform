import { generateTempPassword } from './temp-password';

describe('generateTempPassword', () => {
  it('always meets the password policy and has no look-alike characters', () => {
    for (let i = 0; i < 200; i++) {
      const p = generateTempPassword();
      expect(p).toHaveLength(14);
      expect(p).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).+$/);
      expect(p).not.toMatch(/[01OIl]/);
    }
  });

  it('does not repeat', () => {
    const seen = new Set(Array.from({ length: 500 }, () => generateTempPassword()));
    expect(seen.size).toBe(500);
  });
});
