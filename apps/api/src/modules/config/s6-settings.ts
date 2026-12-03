import { z } from 'zod';
import type { SettingDef } from './settings.registry';

/**
 * Sprint 6 runtime settings (announcements, documents, follow-ups, WhatsApp rate reading, AI extras, SMS fallback,
 * quote links, maps). Every external provider defaults to off; the AI extras are separate feature flags (all false)
 * on top of the global AI switch, the budget guard and the source consent (docs/architecture/05 section 4).
 */
const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const S6_DEFS: SettingDef[] = [
  {
    key: 'wa.rateReading',
    group: 'comms',
    description:
      'WhatsApp rate reading (M17 US-M17-04): a vendor reply such as "rate 42000 loading extra" becomes a draft quote that a person confirms. `enabled` switches the rule-based reader; `useAi` lets the AI gateway read harder messages (it still needs ai.enabled, the WhatsApp source approval and budget)',
    schema: z
      .object({ enabled: z.boolean(), useAi: z.boolean(), minConfidence: z.number().min(0).max(1) })
      .strict(),
    default: { enabled: true, useAi: true, minConfidence: 0.5 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'quote.outlier',
    group: 'quote',
    description:
      'Quote check against the 3-month benchmark (M19 US-M19-05): warn and strong variance in percent, the number of completed placements needed for a flag, and below which count only "low sample" is shown. Never blocks a quote',
    schema: z
      .object({
        warnPct: int(1, 500),
        strongPct: int(1, 1000),
        minSample: int(1, 100),
        lowSampleBelow: int(1, 100),
      })
      .strict()
      .refine((v) => v.warnPct < v.strongPct, { message: 'warnPct must be below strongPct' }),
    default: { warnPct: 25, strongPct: 50, minSample: 5, lowSampleBelow: 3 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.extras',
    group: 'ai',
    description:
      'Feature flags of the Phase 2 AI extras (M19 US-M19-09 to 12). All off until ATOL enables them; each also needs ai.enabled, the budget guard and, for message text, the source approval',
    schema: z
      .object({
        vendorSuggest: z.boolean(),
        ask: z.boolean(),
        promises: z.boolean(),
        rateOutlook: z.boolean(),
      })
      .strict(),
    default: { vendorSuggest: false, ask: false, promises: false, rateOutlook: false },
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.askDailyLimit',
    group: 'ai',
    description: 'Plain-language questions allowed per user per day (design 06 section 8)',
    schema: int(1, 1000),
    default: 30,
    scopes: ['GLOBAL'],
  },
  {
    key: 'sms.fallback',
    group: 'comms',
    description:
      'SMS fallback (M08, ATOL-622): when a critical WhatsApp alert fails it is sent once by SMS through MSG91 with a DLT template. Needs SMS_ENABLED and the MSG91 credentials; the cost per SMS part is logged',
    schema: z.object({ enabled: z.boolean(), costPaisePerPart: int(0, 10_000) }).strict(),
    default: { enabled: true, costPaisePerPart: 20 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'help.helpdeskPhone',
    group: 'app',
    description:
      'Helpdesk number shown by "Call helpdesk" and used in SMS texts (US-M23-02); empty = none',
    schema: z.string().max(20),
    default: '',
    scopes: ['GLOBAL'],
  },
  {
    key: 'announce.limits',
    group: 'comms',
    description: 'Announcement limits: title length and attachment size in MB (M23 US-M23-01)',
    schema: z.object({ titleMax: int(20, 150), attachmentMaxMb: int(1, 25) }).strict(),
    default: { titleMax: 100, attachmentMaxMb: 5 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'docs.limits',
    group: 'app',
    description:
      'Document store: largest file in MB (M23 US-M23-06: 10), days before expiry when the owner and Branch Manager are notified (30), and the lifetime of a signed download link in seconds',
    schema: z
      .object({ maxMb: int(1, 50), expiryRemindDays: int(1, 180), signedUrlTtlSec: int(30, 3600) })
      .strict(),
    default: { maxMb: 10, expiryRemindDays: 30, signedUrlTtlSec: 300 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'followups.reminder',
    group: 'comms',
    description:
      'Follow-up calendar: minutes before due time for a promised-rate reminder (30, M19 US-M19-11), whether reminders wait for the owner branch working hours, and the days before a contract ends when a renewal follow-up is created (30)',
    schema: z
      .object({
        promiseLeadMin: int(0, 1440),
        respectWorkingHours: z.boolean(),
        renewalDays: int(1, 180),
      })
      .strict(),
    default: { promiseLeadMin: 30, respectWorkingHours: true, renewalDays: 30 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'quoteLink.ttl',
    group: 'quote',
    description:
      'One-time quote link (M17 US-M17-07): it expires at the quote deadline; when the requirement has none, it lives this many hours',
    schema: int(1, 168),
    default: 24,
    scopes: ['GLOBAL'],
  },
  {
    key: 'maps.limits',
    group: 'app',
    description:
      'Google Maps distance (M22, ATOL-629): lookups allowed per day (hard cap), cost per element in paise (Distance Matrix list price, indicative), and the monthly free credit in paise used for the cost alert',
    schema: z
      .object({
        dailyCap: int(0, 100_000),
        costPaisePerElement: int(0, 10_000),
        monthlyCreditPaise: int(0, 1_000_000_000),
      })
      .strict(),
    default: { dailyCap: 500, costPaisePerElement: 42, monthlyCreditPaise: 1_700_000 },
    scopes: ['GLOBAL'],
  },
];

export interface S6SettingValues {
  'wa.rateReading': { enabled: boolean; useAi: boolean; minConfidence: number };
  'quote.outlier': {
    warnPct: number;
    strongPct: number;
    minSample: number;
    lowSampleBelow: number;
  };
  'ai.extras': { vendorSuggest: boolean; ask: boolean; promises: boolean; rateOutlook: boolean };
  'ai.askDailyLimit': number;
  'sms.fallback': { enabled: boolean; costPaisePerPart: number };
  'help.helpdeskPhone': string;
  'announce.limits': { titleMax: number; attachmentMaxMb: number };
  'docs.limits': { maxMb: number; expiryRemindDays: number; signedUrlTtlSec: number };
  'followups.reminder': {
    promiseLeadMin: number;
    respectWorkingHours: boolean;
    renewalDays: number;
  };
  'quoteLink.ttl': number;
  'maps.limits': { dailyCap: number; costPaisePerElement: number; monthlyCreditPaise: number };
}
