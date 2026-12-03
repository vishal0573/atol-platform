import {
  BranchCalendar,
  DayWindow,
  defaultWorkingCalendar,
  workingMinutesBetween,
} from '../../org/domain/working-hours';
import { delayUntil, dueAfter, shiftDueForPause } from '../../requirements/domain/timer-math';
import { buildLadder, pendingLevels, shiftPolicy } from './ladder';

/**
 * ATOL-434: timer scenarios of docs/process/04-test-strategy.md section 5 ("17:50 start, holiday, Saturday half day") and
 * UAT-M7-03 / UAT-M7-06, driven by fake clocks. 2026-12-07 is a Monday, 2026-12-06 a Sunday, 2026-12-05 a Saturday.
 */
const ist = (s: string) => new Date(`${s}+05:30`);
const day = (open: string, close: string): DayWindow => ({ open, close });

/** The company default calendar (09:30-18:30, Monday to Saturday). */
const dflt = (holidays: string[] = []) => defaultWorkingCalendar(new Set(holidays));
/** A Saturday half day: 09:30-13:30, other days 09:30-18:30. */
const halfSaturday = (holidays: string[] = []): BranchCalendar => {
  const d = day('09:30', '18:30');
  return { ...dflt(holidays), windows: [null, d, d, d, d, d, day('09:30', '13:30')] };
};
const minutes = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60_000;

describe('30-minute timer around closing time (fake clock)', () => {
  afterEach(() => jest.useRealTimers());

  it('at 17:50 with 18:30 closing, the 30 minutes still end the same evening (no roll-over)', () => {
    expect(dueAfter(dflt(), ist('2026-12-07T17:50:00'), 30).toISOString()).toBe(
      ist('2026-12-07T18:20:00').toISOString(),
    );
  });

  it('at 18:10 only 20 minutes are left today, the other 10 run from the next opening', () => {
    expect(dueAfter(dflt(), ist('2026-12-07T18:10:00'), 30).toISOString()).toBe(
      ist('2026-12-08T09:40:00').toISOString(),
    );
  });

  it('after closing, the timer starts at the next opening (not overnight)', () => {
    expect(dueAfter(dflt(), ist('2026-12-07T19:30:00'), 30).toISOString()).toBe(
      ist('2026-12-08T10:00:00').toISOString(),
    );
  });

  it('before opening, the timer starts at opening', () => {
    expect(dueAfter(dflt(), ist('2026-12-07T07:00:00'), 30).toISOString()).toBe(
      ist('2026-12-07T10:00:00').toISOString(),
    );
  });

  it('a 30-minute timer started on a Sunday starts on Monday morning', () => {
    expect(dueAfter(dflt(), ist('2026-12-06T11:00:00'), 30).toISOString()).toBe(
      ist('2026-12-07T10:00:00').toISOString(),
    );
  });

  it('a timer started on a holiday moves to the next working day', () => {
    expect(dueAfter(dflt(['2026-12-07']), ist('2026-12-07T11:00:00'), 30).toISOString()).toBe(
      ist('2026-12-08T10:00:00').toISOString(),
    );
  });

  it('a timer that runs into a holiday skips it', () => {
    // Tuesday is a holiday: Monday 18:10 + 30 -> 20 minutes Monday, 10 minutes Wednesday
    expect(dueAfter(dflt(['2026-12-08']), ist('2026-12-07T18:10:00'), 30).toISOString()).toBe(
      ist('2026-12-09T09:40:00').toISOString(),
    );
  });

  it('consecutive holidays and the Sunday between them are all skipped', () => {
    // Sat 18:20 + 30: 10 minutes Saturday; Sunday off; Monday and Tuesday are holidays; Wednesday 09:30 + 20
    const cal = dflt(['2026-12-07', '2026-12-08']);
    expect(dueAfter(cal, ist('2026-12-05T18:20:00'), 30).toISOString()).toBe(
      ist('2026-12-09T09:50:00').toISOString(),
    );
  });

  it('Saturday half day: work stops at 13:30 and continues on Monday', () => {
    expect(dueAfter(halfSaturday(), ist('2026-12-05T13:10:00'), 30).toISOString()).toBe(
      ist('2026-12-07T09:40:00').toISOString(),
    );
    // after the half day closed
    expect(dueAfter(halfSaturday(), ist('2026-12-05T15:00:00'), 30).toISOString()).toBe(
      ist('2026-12-07T10:00:00').toISOString(),
    );
    // the same instant on a full Saturday still has working time
    expect(dueAfter(dflt(), ist('2026-12-05T15:00:00'), 30).toISOString()).toBe(
      ist('2026-12-05T15:30:00').toISOString(),
    );
  });

  it('a whole day of 540 working minutes lands on the next opening plus the rest', () => {
    expect(dueAfter(dflt(), ist('2026-12-07T09:30:00'), 540).toISOString()).toBe(
      ist('2026-12-07T18:30:00').toISOString(),
    );
    expect(dueAfter(dflt(), ist('2026-12-07T09:30:00'), 541).toISOString()).toBe(
      ist('2026-12-08T09:31:00').toISOString(),
    );
  });

  it('is evaluated in branch local time, not UTC (Monday 00:30 IST is still Sunday in UTC)', () => {
    expect(dueAfter(dflt(), new Date('2026-12-06T19:00:00Z'), 30).toISOString()).toBe(
      ist('2026-12-07T10:00:00').toISOString(),
    );
  });

  it('a delayed job built from the due date fires only when the fake clock reaches it', () => {
    jest.useFakeTimers().setSystemTime(ist('2026-12-07T18:10:00'));
    const due = dueAfter(dflt(), new Date(), 30);
    const fired = jest.fn();
    setTimeout(fired, delayUntil(due));
    jest.advanceTimersByTime(14 * 3_600_000); // until 08:10 next morning: still before opening
    expect(fired).not.toHaveBeenCalled();
    jest.advanceTimersByTime(90 * 60_000); // 09:40
    expect(new Date().toISOString()).toBe(due.toISOString());
    expect(fired).toHaveBeenCalledTimes(1);
  });
});

describe('ladder timing on a working calendar', () => {
  const base = { stepMin: 10, dueAt: ist('2026-12-20T12:00:00') };
  const fire = (p: ReturnType<typeof buildLadder>) => p.levels.map((l) => new Date(l.fireAt));

  it('enquiry levels (25/50/75/100 percent of 30 minutes) at 17:50 stay inside the evening', () => {
    const p = buildLadder({
      ...base,
      kind: 'enquiry',
      ackMin: 30,
      createdAt: ist('2026-12-07T17:50:00'),
      calendar: dflt(),
    });
    expect(
      fire(p)
        .slice(0, 4)
        .map((d) => d.toISOString()),
    ).toEqual([
      ist('2026-12-07T17:57:30').toISOString(),
      ist('2026-12-07T18:05:00').toISOString(),
      ist('2026-12-07T18:12:30').toISOString(),
      ist('2026-12-07T18:20:00').toISOString(),
    ]);
  });

  it('enquiry levels at 18:20 split at closing time and continue next morning', () => {
    const p = buildLadder({
      ...base,
      kind: 'enquiry',
      ackMin: 30,
      createdAt: ist('2026-12-07T18:20:00'),
      calendar: dflt(),
    });
    expect(
      fire(p)
        .slice(0, 4)
        .map((d) => d.toISOString()),
    ).toEqual([
      ist('2026-12-07T18:27:30').toISOString(),
      ist('2026-12-08T09:35:00').toISOString(),
      ist('2026-12-08T09:42:30').toISOString(),
      ist('2026-12-08T09:50:00').toISOString(),
    ]);
  });

  it('levels never go backwards and never land outside working time, whatever the start', () => {
    const cal = halfSaturday(['2026-12-08']);
    const starts = [
      '2026-12-04T17:50:00',
      '2026-12-05T13:20:00',
      '2026-12-05T20:00:00',
      '2026-12-06T10:00:00',
      '2026-12-07T08:00:00',
      '2026-12-07T18:29:00',
    ];
    for (const s of starts) {
      for (const kind of ['enquiry', 'placement'] as const) {
        const p = buildLadder({
          ...base,
          kind,
          ackMin: 30,
          createdAt: ist(s),
          calendar: cal,
          dueAt: ist('2026-12-30T12:00:00'),
        });
        const at = fire(p);
        for (let i = 1; i < at.length; i++)
          expect(at[i]!.getTime()).toBeGreaterThanOrEqual(at[i - 1]!.getTime());
        for (const d of at.slice(0, 4)) {
          // nothing fires on Sunday or the holiday
          const local = d.toLocaleString('en-CA', { timeZone: 'Asia/Kolkata' });
          expect(local).not.toMatch(/^2026-12-0(6|8)/);
        }
      }
    }
  });

  it('a placement ladder on a branch that respects working hours rolls over like an enquiry one', () => {
    const p = buildLadder({
      ...base,
      kind: 'placement',
      ackMin: 10,
      stepMin: 10,
      createdAt: ist('2026-12-07T18:25:00'),
      calendar: dflt(),
    });
    // ack due: 5 minutes tonight + 5 tomorrow; then +10 working minutes per level
    expect(p.clock).toBe('WORKING');
    expect(
      fire(p)
        .slice(0, 4)
        .map((d) => d.toISOString()),
    ).toEqual([
      ist('2026-12-08T09:35:00').toISOString(),
      ist('2026-12-08T09:45:00').toISOString(),
      ist('2026-12-08T09:55:00').toISOString(),
      ist('2026-12-08T10:05:00').toISOString(),
    ]);
  });
});

describe('pause and resume keep the remaining time', () => {
  const cal = dflt(['2026-12-10']);
  const remaining = (c: BranchCalendar | null, from: Date, due: Date) =>
    c
      ? workingMinutesBetween(c, from, due)
      : Math.max(0, (due.getTime() - from.getTime()) / 60_000);

  // [label, pausedAt, resumedAt] around a 30-minute acknowledgement started Monday 17:50 (due 18:20)
  const cases: [string, string, string][] = [
    ['the same working day', '2026-12-07T17:55:00', '2026-12-07T18:05:00'],
    ['overnight (the night costs nothing)', '2026-12-07T18:00:00', '2026-12-08T09:30:00'],
    ['over a Sunday', '2026-12-05T10:00:00', '2026-12-07T10:00:00'],
    ['over a holiday', '2026-12-09T17:00:00', '2026-12-11T10:00:00'],
    ['entirely outside working hours', '2026-12-07T19:00:00', '2026-12-07T21:00:00'],
  ];

  it.each(cases)(
    'working clock, paused for %s: remaining working minutes are unchanged',
    (_l, p, r) => {
      const pausedAt = ist(p);
      const resumedAt = ist(r);
      const due = dueAfter(cal, pausedAt, 30);
      const shifted = shiftDueForPause(cal, due, pausedAt, resumedAt);
      expect(remaining(cal, resumedAt, shifted)).toBe(remaining(cal, pausedAt, due));
      expect(shifted.getTime()).toBeGreaterThanOrEqual(due.getTime());
    },
  );

  it('a pause outside working hours does not move the due date at all', () => {
    const due = ist('2026-12-08T10:00:00');
    expect(
      shiftDueForPause(
        cal,
        due,
        ist('2026-12-07T19:00:00'),
        ist('2026-12-08T09:00:00'),
      ).toISOString(),
    ).toBe(due.toISOString());
  });

  it('wall clock: the due date moves by exactly the paused duration', () => {
    const due = ist('2026-12-07T10:30:00');
    expect(
      shiftDueForPause(
        null,
        due,
        ist('2026-12-07T10:05:00'),
        ist('2026-12-07T12:05:00'),
      ).toISOString(),
    ).toBe(ist('2026-12-07T12:30:00').toISOString());
  });

  it('a resume that is not after the pause changes nothing', () => {
    const due = ist('2026-12-07T10:30:00');
    expect(
      shiftDueForPause(null, due, ist('2026-12-07T11:00:00'), ist('2026-12-07T11:00:00')),
    ).toBe(due);
  });

  it('two pauses add up: remaining time after both equals the remaining time before', () => {
    const start = ist('2026-12-07T17:40:00');
    let due = dueAfter(cal, start, 60); // 50 minutes tonight, 10 tomorrow morning
    const before = remaining(cal, start, due);
    due = shiftDueForPause(cal, due, ist('2026-12-07T17:50:00'), ist('2026-12-08T09:50:00'));
    due = shiftDueForPause(cal, due, ist('2026-12-08T10:00:00'), ist('2026-12-08T10:45:00'));
    // 10 minutes ran before the first pause and 10 more (09:50-10:00) before the second
    expect(remaining(cal, ist('2026-12-08T10:45:00'), due)).toBe(before - 20);
  });

  describe('whole ladder', () => {
    const t0 = ist('2026-12-07T17:00:00');
    const policy = buildLadder({
      kind: 'enquiry',
      createdAt: t0,
      ackMin: 120,
      stepMin: 10,
      dueAt: ist('2026-12-20T12:00:00'),
      calendar: cal,
    });

    it('every unfired level keeps the same working time left; fired levels stay put', () => {
      const pausedAt = ist('2026-12-07T17:30:00');
      const resumedAt = ist('2026-12-08T11:30:00');
      const fired = new Set([0]);
      const shifted = shiftPolicy(policy, cal, pausedAt, resumedAt, fired);
      expect(shifted.levels[0]!.fireAt).toBe(policy.levels[0]!.fireAt);
      for (const l of policy.levels.slice(1, 4)) {
        const after = shifted.levels.find((x) => x.level === l.level)!;
        expect(remaining(cal, resumedAt, new Date(after.fireAt))).toBe(
          remaining(cal, pausedAt, new Date(l.fireAt)),
        );
      }
      expect(remaining(cal, resumedAt, new Date(shifted.ackDueAt))).toBe(
        remaining(cal, pausedAt, new Date(policy.ackDueAt)),
      );
    });

    it('after resume the levels already reached are not scheduled again, the rest keep their order', () => {
      const shifted = shiftPolicy(
        policy,
        cal,
        ist('2026-12-07T17:30:00'),
        ist('2026-12-08T11:30:00'),
        new Set([0, 1]),
      );
      const left = pendingLevels(shifted, {
        escalationLevel: 1,
        acknowledged: false,
        fired: new Set([0, 1]),
      });
      expect(left.map((l) => l.level)).toEqual([2, 3, 4]);
      const at = left.map((l) => new Date(l.fireAt).getTime());
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    });
  });
});

describe('manual escalation and the remaining ladder', () => {
  const t0 = ist('2026-12-07T10:00:00');
  const policy = buildLadder({
    kind: 'placement',
    createdAt: t0,
    ackMin: 10,
    stepMin: 10,
    dueAt: new Date(t0.getTime() + 60 * 60_000),
    calendar: null,
  });

  it('a manual escalation to level 2 drops the lower ack levels that never fired', () => {
    const left = pendingLevels(policy, {
      escalationLevel: 2,
      acknowledged: false,
      fired: new Set([2]),
    });
    expect(left.map((l) => l.level)).toEqual([0, 3, 4]);
  });

  it('once critical (level 4) has fired nothing is left to schedule', () => {
    const left = pendingLevels(policy, {
      escalationLevel: 4,
      acknowledged: true,
      fired: new Set([0, 1, 2, 3, 4]),
    });
    expect(left).toEqual([]);
  });

  it('the deadline is wall time apart from the last ack level: level 4 is exactly at the due date', () => {
    expect(minutes(t0, new Date(policy.levels[4]!.fireAt))).toBe(60);
  });
});
