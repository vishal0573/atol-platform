import { describe, expect, it } from 'vitest';
import {
  TIMER_KINDS,
  localFieldName,
  maxRecipientsSchema,
  semverSchema,
  timerSchema,
  workingHoursSchema,
} from './registry';

const placement = TIMER_KINDS[0]!;
const msgs = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.success ? [] : r.error!.issues.map((i) => i.message);

describe('settings range validation (mirrors the API registry)', () => {
  it('accepts the placement defaults', () => {
    const ok = timerSchema(placement).safeParse({
      ackMin: 10,
      firstQuoteMin: 30,
      quoteDeadlineMin: 45,
      respectWorkingHours: false,
    });
    expect(ok.success).toBe(true);
  });

  it('rejects values outside the allowed range', () => {
    const r = timerSchema(placement).safeParse({
      ackMin: 90,
      firstQuoteMin: 300,
      quoteDeadlineMin: 10,
      respectWorkingHours: true,
    });
    expect(r.success).toBe(false);
    expect(msgs(r).join('|')).toContain('val.max');
    expect(msgs(r).join('|')).toContain('val.min');
  });

  it('requires ack < first quote < deadline', () => {
    const r = timerSchema(placement).safeParse({
      ackMin: 30,
      firstQuoteMin: 30,
      quoteDeadlineMin: 30,
      respectWorkingHours: false,
    });
    expect(msgs(r)).toEqual(
      expect.arrayContaining([
        'settings.err.ack_before_first',
        'settings.err.first_before_deadline',
      ]),
    );
  });

  it('max vendor recipients: at least 5, or no limit', () => {
    expect(maxRecipientsSchema.safeParse({ unlimited: false, value: 4 }).success).toBe(false);
    expect(maxRecipientsSchema.safeParse({ unlimited: false, value: 50 }).success).toBe(true);
    expect(maxRecipientsSchema.safeParse({ unlimited: true, value: null }).success).toBe(true);
  });

  it('working hours: end after start, at least one day', () => {
    expect(workingHoursSchema.safeParse({ days: [1], start: '18:00', end: '09:00' }).success).toBe(
      false,
    );
    expect(workingHoursSchema.safeParse({ days: [], start: '09:00', end: '18:00' }).success).toBe(
      false,
    );
    expect(
      workingHoursSchema.safeParse({ days: [1, 2], start: '09:30', end: '18:30' }).success,
    ).toBe(true);
  });

  it('min app version must be x.y.z', () => {
    expect(semverSchema.safeParse({ version: '1.2' }).success).toBe(false);
    expect(semverSchema.safeParse({ version: '1.2.0' }).success).toBe(true);
  });

  it('maps server field names back to form fields', () => {
    expect(localFieldName('timers.placement.NORMAL', 'timers.placement.NORMAL.ackMin', 'x')).toBe(
      'ackMin',
    );
    expect(localFieldName('app.minVersion.web', 'app.minVersion.web', 'version')).toBe('version');
  });
});
