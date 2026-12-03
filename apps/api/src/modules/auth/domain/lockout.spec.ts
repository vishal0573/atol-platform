import { isLocked, minutesRemaining, onLoginFailure, onLoginSuccess } from './lockout';

const policy = { maxFailures: 5, lockMinutes: 15 };
const t0 = new Date('2026-12-03T10:00:00.000Z');

describe('lockout', () => {
  it('counts failures without locking below the threshold', () => {
    let s = onLoginSuccess();
    for (let i = 1; i <= 4; i++) {
      s = onLoginFailure(s, t0, policy);
      expect(s.failedLogins).toBe(i);
      expect(s.lockedUntil).toBeNull();
    }
  });

  it('locks for 15 minutes on the 5th consecutive failure', () => {
    let s = onLoginSuccess();
    for (let i = 0; i < 5; i++) s = onLoginFailure(s, t0, policy);
    expect(s.failedLogins).toBe(5);
    expect(s.lockedUntil?.toISOString()).toBe('2026-12-03T10:15:00.000Z');
    expect(isLocked(s, new Date('2026-12-03T10:14:59.000Z'))).toBe(true);
    expect(isLocked(s, new Date('2026-12-03T10:15:00.000Z'))).toBe(false);
  });

  it('starts a fresh count after an expired lock', () => {
    const expired = { failedLogins: 5, lockedUntil: new Date('2026-12-03T09:00:00.000Z') };
    expect(onLoginFailure(expired, t0, policy)).toEqual({ failedLogins: 1, lockedUntil: null });
  });

  it('success clears the counter and the lock', () => {
    expect(onLoginSuccess()).toEqual({ failedLogins: 0, lockedUntil: null });
  });

  it('reports remaining minutes, rounded up, minimum 1', () => {
    expect(minutesRemaining(new Date('2026-12-03T10:15:00.000Z'), t0)).toBe(15);
    expect(minutesRemaining(new Date('2026-12-03T10:00:10.000Z'), t0)).toBe(1);
  });
});
