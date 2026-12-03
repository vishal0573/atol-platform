import { defaultWorkingCalendar } from '../../org/domain/working-hours';
import { buildEmailPolicy, ladderOffsets, slaMinutesFor } from './sla';

const cfg = { reminderPct: 75, gmAfterMin: 240, minStepMin: 15, respectWorkingHours: true };
const table = {
  ENQUIRY: 60,
  RATE_REQUEST: 60,
  VENDOR_RATE: 120,
  CLIENT_FOLLOWUP: 120,
  COMPLAINT: 60,
  PAYMENT: 240,
  OTHER: 480,
};

describe('email reply timer', () => {
  it('uses the category length and falls back to the mailbox default before classification', () => {
    expect(slaMinutesFor('COMPLAINT', table, 240)).toBe(60);
    expect(slaMinutesFor(null, table, 240)).toBe(240);
  });

  it('spaces the ladder: reminder at 75 percent, manager at 100, GM at the configured minute, steps of 15 or more', () => {
    const o = ladderOffsets(60, cfg);
    expect(o[0]).toBe(45);
    expect(o[1]).toBe(60);
    expect(o[4]).toBe(240);
    for (let i = 1; i < o.length; i++)
      expect((o[i] as number) - (o[i - 1] as number)).toBeGreaterThanOrEqual(15);
  });

  it('stretches the GM level when the timer is long', () => {
    const o = ladderOffsets(480, cfg);
    expect(o[1]).toBe(480);
    expect(o[4]).toBeGreaterThanOrEqual(480 + 3 * 15);
  });

  it('counts only working hours: a Saturday evening mail is due on Monday', () => {
    // Saturday 5 Dec 2026 17:30 IST; 240 working minutes: 60 on Saturday, Sunday closed, 180 on Monday from 09:30
    const from = new Date('2026-12-05T12:00:00Z');
    const { dueAt, policy } = buildEmailPolicy({
      from,
      slaMin: 240,
      cfg,
      calendar: defaultWorkingCalendar(),
    });
    expect(dueAt.toISOString()).toBe('2026-12-07T07:00:00.000Z');
    expect(policy.clock).toBe('WORKING');
    expect(policy.levels).toHaveLength(5);
    // every level is a completion level so acknowledging never stops escalation
    expect(policy.levels.every((l) => l.phase === 'COMPLETION' && l.reason === 'EMAIL_SLA')).toBe(
      true,
    );
  });

  it('counts wall time when working hours are off', () => {
    const from = new Date('2026-12-05T12:00:00Z');
    const { dueAt, policy } = buildEmailPolicy({ from, slaMin: 240, cfg, calendar: null });
    expect(dueAt.toISOString()).toBe('2026-12-05T16:00:00.000Z');
    expect(policy.clock).toBe('WALL');
  });

  it('keeps firing times increasing', () => {
    const { policy } = buildEmailPolicy({
      from: new Date('2026-12-03T05:00:00Z'),
      slaMin: 120,
      cfg,
      calendar: defaultWorkingCalendar(),
    });
    const t = policy.levels.map((l) => new Date(l.fireAt).getTime());
    expect([...t].sort((a, b) => a - b)).toEqual(t);
  });
});
