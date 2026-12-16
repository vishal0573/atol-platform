import { SETTING_DEFS } from './settings.registry';
import { toFieldErrors } from './settings.service';
import { isVersionAllowed } from './app-version.middleware';

const parse = (key: string, value: unknown) => SETTING_DEFS.get(key)!.schema.safeParse(value);

describe('settings registry', () => {
  it('every default satisfies its own schema', () => {
    for (const def of SETTING_DEFS.values()) {
      expect({ key: def.key, ok: def.schema.safeParse(def.default).success }).toEqual({
        key: def.key,
        ok: true,
      });
    }
  });

  it('covers timers, matching limits, working hours and min versions', () => {
    for (const k of [
      'timers.placement.NORMAL',
      'timers.enquiry.URGENT',
      'timers.enquiryLarge.CRITICAL',
      'matching.maxVendorRecipients',
      'matching.returnLoadWindowDays',
      'workingHours.default',
      'app.minVersion.partner',
    ]) {
      expect(SETTING_DEFS.has(k)).toBe(true);
    }
  });

  it('return-load window is a whole number of days, 0-7, default 1', () => {
    expect(SETTING_DEFS.get('matching.returnLoadWindowDays')?.default).toBe(1);
    expect(parse('matching.returnLoadWindowDays', 0).success).toBe(true);
    expect(parse('matching.returnLoadWindowDays', 7).success).toBe(true);
    expect(parse('matching.returnLoadWindowDays', 8).success).toBe(false);
    expect(parse('matching.returnLoadWindowDays', 1.5).success).toBe(false);
  });

  it('placement timer range is enforced (15-120 min deadline)', () => {
    const ok = { ackMin: 10, firstQuoteMin: 30, quoteDeadlineMin: 45, respectWorkingHours: false };
    expect(parse('timers.placement.NORMAL', ok).success).toBe(true);
    expect(parse('timers.placement.NORMAL', { ...ok, quoteDeadlineMin: 10 }).success).toBe(false);
    expect(parse('timers.placement.NORMAL', { ...ok, quoteDeadlineMin: 121 }).success).toBe(false);
    expect(parse('timers.placement.NORMAL', { ...ok, extra: 1 }).success).toBe(false);
  });

  it('ack < first quote < deadline', () => {
    const bad = { ackMin: 40, firstQuoteMin: 30, quoteDeadlineMin: 45, respectWorkingHours: false };
    const res = parse('timers.placement.NORMAL', bad);
    expect(res.success).toBe(false);
    expect(
      parse('timers.placement.NORMAL', { ...bad, ackMin: 10, firstQuoteMin: 50 }).success,
    ).toBe(false);
  });

  it('recipient limit: at least 5 or null (no cap)', () => {
    expect(parse('matching.maxVendorRecipients', 50).success).toBe(true);
    expect(parse('matching.maxVendorRecipients', null).success).toBe(true);
    expect(parse('matching.maxVendorRecipients', 4).success).toBe(false);
    expect(parse('matching.maxVendorRecipients', 5.5).success).toBe(false);
  });

  it('working hours: valid times, end after start, unique days', () => {
    expect(
      parse('workingHours.default', { days: [1, 2], start: '09:30', end: '18:30' }).success,
    ).toBe(true);
    expect(
      parse('workingHours.default', { days: [1, 2], start: '18:30', end: '09:30' }).success,
    ).toBe(false);
    expect(
      parse('workingHours.default', { days: [1, 1], start: '09:00', end: '10:00' }).success,
    ).toBe(false);
    expect(parse('workingHours.default', { days: [8], start: '09:00', end: '10:00' }).success).toBe(
      false,
    );
    expect(parse('workingHours.default', { days: [1], start: '9:00', end: '10:00' }).success).toBe(
      false,
    );
  });

  it('late-quote policy and min version formats', () => {
    expect(parse('quote.lateQuotePolicy', 'REJECT').success).toBe(true);
    expect(parse('quote.lateQuotePolicy', 'MAYBE').success).toBe(false);
    expect(parse('app.minVersion.team', '2.1.0').success).toBe(true);
    expect(parse('app.minVersion.team', 'v2').success).toBe(false);
  });

  it('last-placed rate check settings', () => {
    expect(parse('quote.lastPlacedCheck', false).success).toBe(true);
    expect(parse('quote.lastPlacedCheck', 'yes').success).toBe(false);
    expect(parse('quote.aboveLastPlacedPct', 0).success).toBe(true);
    expect(parse('quote.aboveLastPlacedPct', 500).success).toBe(true);
    expect(parse('quote.aboveLastPlacedPct', 501).success).toBe(false);
    expect(parse('quote.aboveLastPlacedPct', -1).success).toBe(false);
  });

  it('maps zod issues to MIN / MAX / ENUM / INVALID_FORMAT field errors', () => {
    const errs = (key: string, v: unknown) => {
      const r = parse(key, v);
      return r.success ? [] : toFieldErrors(key, r.error.issues);
    };
    expect(errs('matching.maxVendorRecipients', 2)[0]).toMatchObject({
      code: 'MIN',
      params: { min: 5 },
    });
    expect(errs('quote.lateQuotePolicy', 'x')[0]).toMatchObject({ code: 'ENUM' });
    expect(errs('app.minVersion.team', 'x')[0]).toMatchObject({
      code: 'INVALID_FORMAT',
      field: 'app.minVersion.team',
    });
    expect(
      errs('timers.placement.NORMAL', {
        ackMin: 10,
        firstQuoteMin: 30,
        quoteDeadlineMin: 500,
        respectWorkingHours: true,
      })[0],
    ).toMatchObject({
      code: 'MAX',
      field: 'timers.placement.NORMAL.quoteDeadlineMin',
      params: { max: 120 },
    });
  });
});

describe('isVersionAllowed', () => {
  it('compares semver against the minimum', () => {
    expect(isVersionAllowed('1.2.0', '1.2.0')).toBe(true);
    expect(isVersionAllowed('1.10.0', '1.9.9')).toBe(true);
    expect(isVersionAllowed('1.1.9', '1.2.0')).toBe(false);
    expect(isVersionAllowed('2.0.0-beta.1', '1.2.0')).toBe(true);
  });
  it('missing or garbage versions are too old when a minimum is set, fine otherwise', () => {
    expect(isVersionAllowed(undefined, '1.0.0')).toBe(false);
    expect(isVersionAllowed('abc', '1.0.0')).toBe(false);
    expect(isVersionAllowed(undefined, '0.0.0')).toBe(true);
  });
});

describe('escalation ladder setting', () => {
  const def = () => SETTING_DEFS.get('escalation.ladder')!;
  const seed = () => structuredClone(def().default) as any;

  it('exists with the seed as default and raises the version on every save', () => {
    expect(def().schema.safeParse(def().default).success).toBe(true);
    const norm = (n: unknown, p?: unknown) => def().normalize!(n, p) as { version: number };
    expect(norm(seed(), undefined).version).toBe(1);
    expect(norm({ ...seed(), version: 1 }, { ...seed(), version: 4 }).version).toBe(5);
  });

  it('rejects out-of-order offsets with a field error code', () => {
    const v = seed();
    v.profiles[0].steps[2].offsetMin = 10;
    const r = def().schema.safeParse(v);
    expect(r.success).toBe(false);
    const errs = toFieldErrors('escalation.ladder', r.success ? [] : r.error.issues);
    expect(errs).toEqual([
      {
        field: 'escalation.ladder.profiles.0.steps.2.offsetMin',
        code: 'OFFSET_ORDER',
        params: { after: 20 },
      },
    ]);
  });
});
