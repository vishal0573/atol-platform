import { z } from 'zod';
import { vmsg } from '@/components/Form';

/**
 * Client mirror of the API settings registry (apps/api/src/modules/config/settings.registry.ts).
 * The ranges are the same so the form can reject a value before the round trip; the server stays
 * the authority and its 422 field errors are still shown (design 10 s5).
 */
export type SettingScope = 'GLOBAL' | 'BRANCH';

export const PRIORITIES = ['NORMAL', 'URGENT', 'CRITICAL'] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Range = readonly [min: number, max: number];

export interface TimerKind {
  kind: 'placement' | 'enquiry' | 'enquiryLarge';
  ack: Range;
  firstQuote: Range;
  deadline: Range;
}

export const TIMER_KINDS: readonly TimerKind[] = [
  { kind: 'placement', ack: [1, 60], firstQuote: [5, 240], deadline: [15, 120] },
  { kind: 'enquiry', ack: [5, 240], firstQuote: [15, 720], deadline: [60, 1440] },
  { kind: 'enquiryLarge', ack: [30, 1440], firstQuote: [60, 2880], deadline: [360, 10080] },
];

export const APP_FLAVORS = ['partner', 'team', 'management', 'desktop', 'web'] as const;
export const LATE_QUOTE_POLICIES = ['REJECT', 'ACCEPT_FLAGGED', 'ACCEPT_UNTIL_SELECTION'] as const;
export const MATCHING_FLAGS = [
  'matching.ownFleetFirst',
  'matching.includeReturnRoute',
  'matching.regionFallback',
  'matching.preferApprovedFirst',
  'push.firstForAppUsers',
] as const;

export const MAX_RECIPIENTS = { min: 5, max: 5000 } as const;
/** Paise: Rs 1 to Rs 10 crore (the registry stores paise). */
export const MAX_RATE_PAISE = { min: 100, max: 10_000_000_000 } as const;

export const timerKey = (kind: TimerKind['kind'], p: Priority) => `timers.${kind}.${p}`;

const whole = (r: Range) =>
  z
    .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
    .int('val.integer')
    .min(r[0], vmsg('val.min', { min: r[0] }))
    .max(r[1], vmsg('val.max', { max: r[1] }));

/** M16 US-M16-01: ack < first quote < quote deadline, each inside its allowed range. */
export function timerSchema(k: TimerKind) {
  return z
    .object({
      ackMin: whole(k.ack),
      firstQuoteMin: whole(k.firstQuote),
      quoteDeadlineMin: whole(k.deadline),
      respectWorkingHours: z.boolean(),
    })
    .superRefine((v, ctx) => {
      if (v.ackMin >= v.firstQuoteMin)
        ctx.addIssue({
          code: 'custom',
          path: ['ackMin'],
          message: 'settings.err.ack_before_first',
        });
      if (v.firstQuoteMin >= v.quoteDeadlineMin)
        ctx.addIssue({
          code: 'custom',
          path: ['firstQuoteMin'],
          message: 'settings.err.first_before_deadline',
        });
    });
}

export const maxRecipientsSchema = z
  .object({
    unlimited: z.boolean(),
    value: z.number().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.unlimited) return;
    if (v.value == null || !Number.isInteger(v.value))
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'val.required' });
    else if (v.value < MAX_RECIPIENTS.min)
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: vmsg('val.min', { min: MAX_RECIPIENTS.min }),
      });
    else if (v.value > MAX_RECIPIENTS.max)
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: vmsg('val.max', { max: MAX_RECIPIENTS.max }),
      });
  });

export const maxRateSchema = z.object({
  rupees: z
    .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
    .min(MAX_RATE_PAISE.min / 100, vmsg('val.min', { min: MAX_RATE_PAISE.min / 100 }))
    .max(MAX_RATE_PAISE.max / 100, vmsg('val.max', { max: MAX_RATE_PAISE.max / 100 })),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'val.invalid_format');

export const workingHoursSchema = z
  .object({
    days: z.array(z.number().int().min(1).max(7)).min(1, 'settings.err.days_required').max(7),
    start: hhmm,
    end: hhmm,
  })
  .superRefine((v, ctx) => {
    if (v.start >= v.end)
      ctx.addIssue({ code: 'custom', path: ['end'], message: 'settings.err.end_after_start' });
  });

export const semverSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^\d+\.\d+\.\d+$/, 'settings.err.semver'),
});

/** Whole-number settings edited with one number box (same ranges as the API registry). */
export const INT_SETTINGS = {
  'quote.costlierSelectionVariancePct': { min: 0, max: 500, unit: '%' },
  'quote.aboveLastPlacedPct': { min: 0, max: 500, unit: '%' },
  'matching.returnLoadWindowDays': { min: 0, max: 7, unit: 'days' },
} as const;
export type IntSettingKey = keyof typeof INT_SETTINGS;

export const intSettingSchema = (key: IntSettingKey) => {
  const { min, max } = INT_SETTINGS[key];
  return z.object({
    value: z
      .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
      .int(vmsg('val.integer'))
      .min(min, vmsg('val.min', { min }))
      .max(max, vmsg('val.max', { max })),
  });
};

export const latePolicySchema = z.object({ policy: z.enum(LATE_QUOTE_POLICIES) });

/** Server field `timers.placement.NORMAL.ackMin` -> form field `ackMin`; a bare key maps to `fallback`. */
export function localFieldName(settingKey: string, serverField: string, fallback: string): string {
  if (serverField === settingKey) return fallback;
  return serverField.startsWith(`${settingKey}.`)
    ? serverField.slice(settingKey.length + 1)
    : serverField;
}
