import { describe, expect, it } from 'vitest';
import { defaultLadderConfig, selectProfile, validateLadder } from './ladder';

describe('escalation ladder rules', () => {
  it('the seed ladder is valid and matches the documented default', () => {
    const c = defaultLadderConfig();
    expect(validateLadder(c)).toEqual([]);
    const steps = c.profiles[0]!.steps;
    expect(steps.map((s) => s.offsetMin)).toEqual([10, 20, 30, 40, null]);
    expect(steps.map((s) => s.recipients.map((r) => r.rank))).toEqual([[], [8], [7], [6], [5, 4]]);
  });

  it('blocks Level 2 before Level 1 and equal offsets', () => {
    const c = defaultLadderConfig();
    c.profiles[0]!.steps[2]!.offsetMin = 15;
    expect(validateLadder(c)).toEqual([
      { path: 'profiles.0.steps.2.offsetMin', code: 'OFFSET_ORDER', params: { after: 20 } },
    ]);
    c.profiles[0]!.steps[2]!.offsetMin = 20;
    expect(validateLadder(c)[0]?.code).toBe('OFFSET_ORDER');
  });

  it('needs recipients, unique ranks, channels and a default profile', () => {
    const c = defaultLadderConfig();
    c.profiles[0]!.steps[1]!.recipients = [];
    c.profiles[0]!.steps[4]!.recipients = [
      { rank: 2, channels: ['PUSH'] },
      { rank: 2, channels: [] },
    ];
    c.profiles[0]!.vertical = 'FINANCE';
    const codes = validateLadder(c).map((i) => i.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'RECIPIENTS_REQUIRED',
        'DUPLICATE_RECIPIENT',
        'CHANNEL_REQUIRED',
        'DEFAULT_PROFILE_REQUIRED',
      ]),
    );
  });

  it('rejects a duplicate vertical + priority profile', () => {
    const c = defaultLadderConfig();
    c.profiles.push({ ...structuredClone(c.profiles[0]!), priority: 'CRITICAL' });
    c.profiles.push({ ...structuredClone(c.profiles[0]!), priority: 'CRITICAL' });
    expect(validateLadder(c).map((i) => i.code)).toEqual(['DUPLICATE_PROFILE']);
  });

  it('picks the most specific profile', () => {
    const c = defaultLadderConfig();
    const mk = (vertical: 'FINANCE' | null, priority: 'CRITICAL' | null) => ({
      ...structuredClone(c.profiles[0]!),
      vertical,
      priority,
    });
    c.profiles.push(mk('FINANCE', null), mk(null, 'CRITICAL'), mk('FINANCE', 'CRITICAL'));
    expect(selectProfile(c, 'FINANCE', 'CRITICAL')).toBe(c.profiles[3]);
    expect(selectProfile(c, 'FINANCE', 'NORMAL')).toBe(c.profiles[1]);
    expect(selectProfile(c, 'OPERATIONS', 'CRITICAL')).toBe(c.profiles[2]);
    expect(selectProfile(c, 'OPERATIONS', 'NORMAL')).toBe(c.profiles[0]);
  });
});
