import { z } from 'zod';
import type { SettingDef } from './settings.registry';

/**
 * Email channel and AI settings (ATOL-524, M16 / M18 / M19). Everything defaults to the safe state: AI off, every
 * source unapproved (Q-26), no mailbox connected (Q-25). Admin changes apply within a minute without a release.
 */
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm');

export const AI_PROVIDERS = ['gemini', 'openai', 'grok'] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

/** Feature keys of the AI gateway (docs/architecture/05 section 4 feature table). */
export const AI_FEATURES = [
  'email.triage',
  'email.extract',
  'email.draft',
  'email.summarise',
  'enquiry.parse',
  'text.translate',
  'summary.daily',
  // Sprint 6 (ATOL-620, 621)
  'wa.rate',
  'vendor.suggest',
  'analytics.ask',
  'promise.detect',
] as const;
export type AiFeatureKey = (typeof AI_FEATURES)[number];

export const EMAIL_CATEGORIES = [
  'ENQUIRY',
  'RATE_REQUEST',
  'VENDOR_RATE',
  'CLIENT_FOLLOWUP',
  'COMPLAINT',
  'PAYMENT',
  'OTHER',
] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

const sla = int(5, 2880);
const priceEntry = z
  .object({ inPaisePerM: int(0, 100_000_000), outPaisePerM: int(0, 100_000_000) })
  .strict();

export const AI_EMAIL_DEFS: SettingDef[] = [
  {
    key: 'ai.enabled',
    group: 'ai',
    description:
      'Global AI switch (kill switch). Off by default until ATOL records consent (Q-26); the AI_ENABLED environment variable must also be true',
    schema: z.boolean(),
    default: false,
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.provider',
    group: 'ai',
    description: 'AI provider used for the next call (gemini is the default, ADR-006)',
    schema: z.enum(AI_PROVIDERS),
    default: 'gemini',
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.fallbackProvider',
    group: 'ai',
    description: 'Optional second provider tried once when the first fails; null = none',
    schema: z.enum(AI_PROVIDERS).nullable(),
    default: null,
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.models',
    group: 'ai',
    description: 'Model name per provider',
    schema: z
      .object({
        gemini: z.string().min(1).max(60),
        openai: z.string().min(1).max(60),
        grok: z.string().min(1).max(60),
      })
      .strict(),
    default: { gemini: 'gemini-2.5-flash', openai: 'gpt-4.1-mini', grok: 'grok-3-mini' },
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.features',
    group: 'ai',
    description: 'Per-feature kill switches (true = on). The global switch must be on as well',
    // a stored value written before a feature existed keeps working: missing keys default to on
    schema: z
      .object(Object.fromEntries(AI_FEATURES.map((f) => [f, z.boolean().default(true)])))
      .strict(),
    default: Object.fromEntries(AI_FEATURES.map((f) => [f, true])),
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.monthlyBudgetPaise',
    group: 'ai',
    description:
      'Monthly AI spend cap in paise (default Rs 5,000, M19 US-M19-07); at the cap every AI feature returns the manual fallback',
    schema: int(100, 100_000_000_000),
    default: 500_000,
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.alertPercent',
    group: 'ai',
    description:
      'Administrators are alerted when the month reaches this percent of the cap (and at 100)',
    schema: int(10, 99),
    default: 80,
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.dailyQuotaPerFeature',
    group: 'ai',
    description: 'Calls allowed per feature per day (0 = no daily quota)',
    schema: int(0, 1_000_000),
    default: 2000,
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.prices',
    group: 'ai',
    description:
      'Price table in paise per million tokens (input / output), by model name; used for the usage cost and the budget guard',
    schema: z.record(z.string().min(1).max(60), priceEntry),
    default: {
      'gemini-2.5-flash': { inPaisePerM: 2550, outPaisePerM: 21250 },
      'gpt-4.1-mini': { inPaisePerM: 3400, outPaisePerM: 13600 },
      'grok-3-mini': { inPaisePerM: 2550, outPaisePerM: 4250 },
    },
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.sources',
    group: 'ai',
    description:
      'Sources AI may read (M19 US-M19-08). All off until ATOL decides (Q-26). Email additionally needs the per-mailbox consent',
    schema: z.object({ email: z.boolean(), whatsapp: z.boolean() }).strict(),
    default: { email: false, whatsapp: false },
    scopes: ['GLOBAL'],
  },
  {
    key: 'ai.briefing',
    group: 'ai',
    description: 'Daily briefing job: on/off and the IST time it runs (ready before 08:00)',
    schema: z.object({ enabled: z.boolean(), time: hhmm }).strict(),
    default: { enabled: true, time: '07:30' },
    scopes: ['GLOBAL'],
  },
  {
    key: 'channel.email.enabled',
    group: 'email',
    description:
      'Email channel on/off: off stops mailbox sync and sending (history stays readable)',
    schema: z.boolean(),
    default: true,
    scopes: ['GLOBAL'],
  },
  {
    key: 'email.sla.minutes',
    group: 'email',
    description:
      'First-reply timer in working minutes by email category (M18 US-M18-05 defaults: enquiry 30, follow-up 120, complaint 60, vendor rate 30, other 240)',
    schema: z
      .object({
        ENQUIRY: sla,
        RATE_REQUEST: sla,
        VENDOR_RATE: sla,
        CLIENT_FOLLOWUP: sla,
        COMPLAINT: sla,
        PAYMENT: sla,
        OTHER: sla,
      })
      .strict(),
    default: {
      ENQUIRY: 30,
      RATE_REQUEST: 30,
      VENDOR_RATE: 30,
      CLIENT_FOLLOWUP: 120,
      COMPLAINT: 60,
      PAYMENT: 120,
      OTHER: 240,
    },
    scopes: ['GLOBAL', 'BRANCH'],
  },
  {
    key: 'email.escalation',
    group: 'email',
    description:
      'Email escalation: reminder at this percent of the timer, then Branch Manager at 100 percent, up to the General Manager gmAfterMin working minutes after arrival (never closer than minStepMin apart)',
    schema: z
      .object({
        reminderPct: int(10, 99),
        gmAfterMin: int(30, 10080),
        minStepMin: int(1, 240),
        respectWorkingHours: z.boolean(),
      })
      .strict(),
    default: { reminderPct: 75, gmAfterMin: 240, minStepMin: 15, respectWorkingHours: true },
    scopes: ['GLOBAL', 'BRANCH'],
  },
  {
    key: 'email.dailySummary',
    group: 'email',
    description:
      'Daily email summary for managers: IST time, whether an all-clear note is sent when nothing is pending, and the nightly scorecard run time',
    schema: z.object({ time: hhmm, sendWhenEmpty: z.boolean(), scorecardTime: hhmm }).strict(),
    default: { time: '08:30', sendWhenEmpty: false, scorecardTime: '00:30' },
    scopes: ['GLOBAL'],
  },
  {
    key: 'email.attachments',
    group: 'email',
    description:
      'Attachment limits in MB: stored from incoming mail, and allowed on outgoing mail (over the limit: share a link)',
    schema: z.object({ maxStoreMb: int(1, 100), maxSendMb: int(1, 25) }).strict(),
    default: { maxStoreMb: 15, maxSendMb: 25 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'email.initialSyncDays',
    group: 'email',
    description: 'How many days of history the first sync of a mailbox loads (M18 module rule: 90)',
    schema: int(1, 365),
    default: 90,
    scopes: ['GLOBAL'],
  },
  {
    key: 'email.autoAck.enabled',
    group: 'email',
    description:
      'Automatic acknowledgement of a first email from a new sender (M18 US-M18-12): sent only when this and the mailbox setting are both on',
    schema: z.boolean(),
    default: true,
    scopes: ['GLOBAL'],
  },
];

export interface AiEmailSettingValues {
  'ai.enabled': boolean;
  'ai.provider': (typeof AI_PROVIDERS)[number];
  'ai.fallbackProvider': (typeof AI_PROVIDERS)[number] | null;
  'ai.models': Record<(typeof AI_PROVIDERS)[number], string>;
  'ai.features': Record<AiFeatureKey, boolean>;
  'ai.monthlyBudgetPaise': number;
  'ai.alertPercent': number;
  'ai.dailyQuotaPerFeature': number;
  'ai.prices': Record<string, { inPaisePerM: number; outPaisePerM: number }>;
  'ai.sources': { email: boolean; whatsapp: boolean };
  'ai.briefing': { enabled: boolean; time: string };
  'channel.email.enabled': boolean;
  'email.sla.minutes': Record<EmailCategory, number>;
  'email.escalation': {
    reminderPct: number;
    gmAfterMin: number;
    minStepMin: number;
    respectWorkingHours: boolean;
  };
  'email.dailySummary': { time: string; sendWhenEmpty: boolean; scorecardTime: string };
  'email.attachments': { maxStoreMb: number; maxSendMb: number };
  'email.initialSyncDays': number;
  'email.autoAck.enabled': boolean;
}
