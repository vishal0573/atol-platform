import { BranchCalendar, defaultWorkingCalendar } from '../../org/domain/working-hours';
import { delayUntil } from '../../requirements/domain/timer-math';
import { defaultLadderConfig } from '@atol/shared';
import {
  ackDueOf,
  buildConfiguredLadder,
  buildLadder,
  jobNameOf,
  pendingLevels,
  shiftPolicy,
  taskJobIds,
} from './ladder';

// 09:00-18:00 IST, Monday to Saturday, Sunday off (a branch override of the 09:30-18:30 default)
const cal = (holidays: string[] = []): BranchCalendar => {
  const d = { open: '09:00', close: '18:00' };
  return { ...defaultWorkingCalendar(new Set(holidays)), windows: [null, d, d, d, d, d, d] };
};
// the company default calendar, 09:30-18:30
const dflt = () => defaultWorkingCalendar();
const ist = (s: string) => new Date(`${s}+05:30`);

describe('escalation ladder timing', () => {
  afterEach(() => jest.useRealTimers());

  it('a 30-minute enquiry acknowledgement set at 17:50 runs into the next working day (fake clock)', () => {
    jest.useFakeTimers().setSystemTime(ist('2026-12-04T17:50:00'));
    const p = buildLadder({
      kind: 'enquiry',
      createdAt: new Date(),
      ackMin: 30,
      stepMin: 10,
      dueAt: ist('2026-12-08T12:00:00'),
      calendar: cal(),
    });
    // 10 minutes left today (18:00 close), 20 minutes on Saturday morning
    expect(ackDueOf(p).toISOString()).toBe(ist('2026-12-05T09:20:00').toISOString());
    expect(delayUntil(ackDueOf(p))).toBe(ackDueOf(p).getTime() - Date.now());
    expect(p.clock).toBe('WORKING');
  });

  it('skips Sunday and a holiday', () => {
    const sat = buildLadder({
      kind: 'enquiry',
      createdAt: ist('2026-12-05T17:50:00'),
      ackMin: 30,
      stepMin: 10,
      dueAt: ist('2026-12-20T12:00:00'),
      calendar: cal(),
    });
    expect(ackDueOf(sat).toISOString()).toBe(ist('2026-12-07T09:20:00').toISOString());
    const hol = buildLadder({
      kind: 'enquiry',
      createdAt: ist('2026-12-04T17:50:00'),
      ackMin: 30,
      stepMin: 10,
      dueAt: ist('2026-12-20T12:00:00'),
      calendar: cal(['2026-12-05']),
    });
    expect(ackDueOf(hol).toISOString()).toBe(ist('2026-12-07T09:20:00').toISOString());
  });

  it('placement ladder is wall clock: 10, 20, 30, 40 minutes then critical at the deadline', () => {
    const t0 = ist('2026-12-06T23:50:00'); // a Sunday night: still runs
    const p = buildLadder({
      kind: 'placement',
      createdAt: t0,
      ackMin: 10,
      stepMin: 10,
      dueAt: new Date(t0.getTime() + 45 * 60_000),
      calendar: null,
    });
    expect(p.clock).toBe('WALL');
    expect(p.levels.map((l) => (new Date(l.fireAt).getTime() - t0.getTime()) / 60_000)).toEqual([
      10, 20, 30, 40, 45,
    ]);
    expect(p.levels.map((l) => l.targetRank)).toEqual([null, 8, 7, 6, 5]);
    expect(p.levels[4]).toMatchObject({ phase: 'COMPLETION', reason: 'CONFIRM_OVERDUE' });
  });

  it('enquiry ladder is stretched to 25, 50, 75 and 100 percent of the window', () => {
    const t0 = ist('2026-12-02T10:00:00');
    const p = buildLadder({
      kind: 'enquiry',
      createdAt: t0,
      ackMin: 120,
      stepMin: 10,
      dueAt: ist('2026-12-02T16:00:00'),
      calendar: dflt(),
    });
    expect(
      p.levels.slice(0, 4).map((l) => (new Date(l.fireAt).getTime() - t0.getTime()) / 60_000),
    ).toEqual([30, 60, 90, 120]);
    expect(new Date(p.levels[4]!.fireAt).toISOString()).toBe(
      ist('2026-12-02T16:00:00').toISOString(),
    );
  });

  it('the critical level never fires before level 3', () => {
    const t0 = ist('2026-12-02T10:00:00');
    const p = buildLadder({
      kind: 'placement',
      createdAt: t0,
      ackMin: 10,
      stepMin: 10,
      dueAt: new Date(t0.getTime() + 15 * 60_000),
      calendar: null,
    });
    expect(p.levels[4]!.fireAt).toBe(p.levels[3]!.fireAt);
  });
});

describe('pending levels and pause', () => {
  const t0 = ist('2026-12-02T10:00:00');
  const policy = buildLadder({
    kind: 'placement',
    createdAt: t0,
    ackMin: 10,
    stepMin: 10,
    dueAt: new Date(t0.getTime() + 45 * 60_000),
    calendar: null,
  });

  it('acknowledgement stops the ack levels but keeps the critical one', () => {
    const left = pendingLevels(policy, {
      escalationLevel: 0,
      acknowledged: true,
      fired: new Set(),
    });
    expect(left.map((l) => l.level)).toEqual([4]);
  });

  it('levels already fired are not scheduled again', () => {
    const left = pendingLevels(policy, {
      escalationLevel: 2,
      acknowledged: false,
      fired: new Set([0, 1, 2]),
    });
    expect(left.map((l) => l.level)).toEqual([3, 4]);
  });

  it('resume moves unfired levels out by the paused time (wall clock)', () => {
    const shifted = shiftPolicy(
      policy,
      null,
      ist('2026-12-02T10:05:00'),
      ist('2026-12-02T10:35:00'),
      new Set([0]),
    );
    expect(shifted.levels[0]!.fireAt).toBe(policy.levels[0]!.fireAt);
    expect(
      new Date(shifted.levels[1]!.fireAt).getTime() - new Date(policy.levels[1]!.fireAt).getTime(),
    ).toBe(30 * 60_000);
  });

  it('a pause over a closed night costs only the working minutes inside it (working clock)', () => {
    const wp = buildLadder({
      kind: 'enquiry',
      createdAt: ist('2026-12-02T17:00:00'),
      ackMin: 120,
      stepMin: 10,
      dueAt: ist('2026-12-09T12:00:00'),
      calendar: cal(),
    });
    // paused 17:30 -> 09:30 next day: only 60 working minutes (17:30-18:30) are paused time
    const shifted = shiftPolicy(
      wp,
      cal(),
      ist('2026-12-02T17:30:00'),
      ist('2026-12-03T09:30:00'),
      new Set(),
    );
    const before = new Date(wp.levels[3]!.fireAt);
    const after = new Date(shifted.levels[3]!.fireAt);
    expect(after.getTime()).toBeGreaterThan(before.getTime());
  });
});

describe('job ids', () => {
  it('are deterministic and BullMQ safe (no colon)', () => {
    expect(taskJobIds.level('t1', 0, 2)).toBe('ack_t1_v2');
    expect(taskJobIds.level('t1', 3, 2)).toBe('esc_t1_3_v2');
    expect(taskJobIds.level('t1', 3, 2)).not.toContain(':');
    expect(jobNameOf(0)).toBe('task-ack-due');
    expect(jobNameOf(2)).toBe('escalate');
  });
});

describe('configured ladder', () => {
  const profile = () => defaultLadderConfig().profiles[0]!;
  const input = (over: Partial<Parameters<typeof buildConfiguredLadder>[0]> = {}) => ({
    kind: 'placement' as const,
    createdAt: ist('2026-12-02T10:00:00'),
    ackMin: 10,
    dueAt: ist('2026-12-02T12:00:00'),
    calendar: null,
    profile: profile(),
    version: 3,
    ...over,
  });

  it('the seed gives the documented T+10 / 20 / 30 / 40 and Critical at the deadline', () => {
    const p = buildConfiguredLadder(input());
    const at = p.levels.map(
      (l) => (new Date(l.fireAt).getTime() - ist('2026-12-02T10:00:00').getTime()) / 60000,
    );
    expect(at).toEqual([10, 20, 30, 40, 120]);
    expect(p.ladderVersion).toBe(3);
    expect(p.clock).toBe('WALL');
    expect(ackDueOf(p).toISOString()).toBe(p.levels[0]!.fireAt);
    expect(p.levels[4]!.recipients!.map((r) => r.rank)).toEqual([5, 4]);
    expect(p.levels[0]!.recipients).toBeUndefined();
  });

  it('matches the built-in rule for the same numbers (seed = current default)', () => {
    const a = buildConfiguredLadder(input());
    const b = buildLadder({
      kind: 'placement',
      createdAt: ist('2026-12-02T10:00:00'),
      ackMin: 10,
      stepMin: 10,
      dueAt: ist('2026-12-02T12:00:00'),
      calendar: null,
    });
    expect(a.levels.map((l) => l.fireAt)).toEqual(b.levels.map((l) => l.fireAt));
    const e = buildConfiguredLadder(input({ kind: 'enquiry', ackMin: 40 }));
    const f = buildLadder({
      kind: 'enquiry',
      createdAt: ist('2026-12-02T10:00:00'),
      ackMin: 40,
      stepMin: 10,
      dueAt: ist('2026-12-02T12:00:00'),
      calendar: null,
    });
    expect(e.levels.map((l) => l.fireAt)).toEqual(f.levels.map((l) => l.fireAt));
  });

  it('counts offsets in working minutes when a calendar is given', () => {
    // 17:50 on a Wednesday, 09:00-18:00: 10 minutes left today, so T+20 is 09:10 next morning
    const p = buildConfiguredLadder(
      input({
        createdAt: ist('2026-12-02T17:50:00'),
        dueAt: ist('2026-12-04T12:00:00'),
        calendar: cal(),
      }),
    );
    expect(p.clock).toBe('WORKING');
    expect(p.levels[1]!.fireAt).toBe(ist('2026-12-03T09:10:00').toISOString());
    expect(p.levels[4]!.fireAt).toBe(ist('2026-12-04T12:00:00').toISOString());
  });

  it('Critical never fires before Level 3 and an added Director is kept with channels', () => {
    const pr = profile();
    pr.steps[4]!.recipients.push({ rank: 2, channels: ['PUSH', 'WHATSAPP'] });
    const p = buildConfiguredLadder(input({ profile: pr, dueAt: ist('2026-12-02T10:05:00') }));
    expect(p.levels[4]!.fireAt).toBe(p.levels[3]!.fireAt);
    expect(p.levels[4]!.recipients).toContainEqual({ rank: 2, channels: ['PUSH', 'WHATSAPP'] });
  });

  it('version rule: a pause shift keeps the snapshot (version, recipients) and only moves unfired levels', () => {
    const p = buildConfiguredLadder(input());
    const s = shiftPolicy(
      p,
      null,
      ist('2026-12-02T10:12:00'),
      ist('2026-12-02T10:32:00'),
      new Set([0]),
    );
    expect(s.ladderVersion).toBe(3);
    expect(s.levels[0]!.fireAt).toBe(p.levels[0]!.fireAt);
    expect(s.levels[1]!.fireAt).not.toBe(p.levels[1]!.fireAt);
    expect(s.levels[1]!.recipients).toEqual(p.levels[1]!.recipients);
  });
});
