import { z } from 'zod';
import { AI_EMAIL_DEFS, AiEmailSettingValues } from './ai-email-settings';
import { S6_DEFS, S6SettingValues } from './s6-settings';
import { ANALYTICS_DEFS, AnalyticsSettingValues } from './analytics-settings';
import { PUSH_DEFS, PushSettingValues } from './push-settings';
import { LADDER_DEFS, LadderSettingValues } from './ladder-settings';
import { LEGACY_DEFS } from '../legacy/legacy-settings';

export type SettingScopeName = 'GLOBAL' | 'BRANCH';

export interface SettingDef<T = unknown> {
  key: string;
  group: 'timers' | 'matching' | 'quote' | 'workingHours' | 'app' | 'comms' | 'ai' | 'email';
  description: string;
  schema: z.ZodType<T>;
  default: T;
  /** Scopes an override may be stored at; GLOBAL is always allowed. Precedence: BRANCH, then GLOBAL, then default. */
  scopes: readonly SettingScopeName[];
  /** Server-side adjustment of a validated value before it is stored (for example a version counter). */
  normalize?(next: T, previous: T | undefined): T;
}

const PRIORITIES = ['NORMAL', 'URGENT', 'CRITICAL'] as const;
type Priority = (typeof PRIORITIES)[number];

const int = (min: number, max: number) => z.number().int().min(min).max(max);

// ---------------------------------------------------------------- timers (doc 04 section 3; ranges are Assumed until Q-09)

interface TimerKind {
  kind: 'placement' | 'enquiry' | 'enquiryLarge';
  label: string;
  ack: [number, number];
  firstQuote: [number, number];
  deadline: [number, number];
  defaults: {
    ackMin: number;
    firstQuoteMin: number;
    quoteDeadlineMin: number;
    respectWorkingHours: boolean;
  };
}

const TIMER_KINDS: TimerKind[] = [
  {
    kind: 'placement',
    label: 'Placement',
    ack: [1, 60],
    firstQuote: [5, 240],
    deadline: [15, 120],
    defaults: { ackMin: 10, firstQuoteMin: 30, quoteDeadlineMin: 45, respectWorkingHours: false },
  },
  {
    kind: 'enquiry',
    label: 'Immediate enquiry',
    ack: [5, 240],
    firstQuote: [15, 720],
    deadline: [60, 1440],
    defaults: { ackMin: 30, firstQuoteMin: 120, quoteDeadlineMin: 360, respectWorkingHours: true },
  },
  {
    kind: 'enquiryLarge',
    label: 'Large / contract enquiry',
    ack: [30, 1440],
    firstQuote: [60, 2880],
    deadline: [360, 10080],
    defaults: {
      ackMin: 240,
      firstQuoteMin: 720,
      quoteDeadlineMin: 1440,
      respectWorkingHours: true,
    },
  },
];

/** Priority factor for acknowledgement and first-quote timers (URGENT halves, CRITICAL quarters; Assumed). */
const PRIORITY_FACTOR: Record<Priority, number> = { NORMAL: 1, URGENT: 0.5, CRITICAL: 0.25 };

function timerDef(k: TimerKind, priority: Priority): SettingDef {
  const f = PRIORITY_FACTOR[priority];
  const schema = z
    .object({
      ackMin: int(...k.ack),
      firstQuoteMin: int(...k.firstQuote),
      quoteDeadlineMin: int(...k.deadline),
      respectWorkingHours: z.boolean(),
    })
    .strict()
    .superRefine((v, ctx) => {
      // M16 US-M16-01: ack < first quote < deadline
      if (v.ackMin >= v.firstQuoteMin) {
        ctx.addIssue({
          code: 'custom',
          path: ['ackMin'],
          message: 'ackMin must be below firstQuoteMin',
        });
      }
      if (v.firstQuoteMin >= v.quoteDeadlineMin) {
        ctx.addIssue({
          code: 'custom',
          path: ['firstQuoteMin'],
          message: 'firstQuoteMin must be below quoteDeadlineMin',
        });
      }
    });
  const d = k.defaults;
  return {
    key: `timers.${k.kind}.${priority}`,
    group: 'timers',
    description: `${k.label} timers (${priority.toLowerCase()} priority), minutes`,
    schema,
    default: {
      ackMin: Math.max(k.ack[0], Math.round(d.ackMin * f)),
      firstQuoteMin: Math.max(k.firstQuote[0], Math.round(d.firstQuoteMin * f)),
      quoteDeadlineMin: d.quoteDeadlineMin,
      respectWorkingHours: d.respectWorkingHours,
    },
    scopes: ['GLOBAL', 'BRANCH'],
  };
}

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm');

const workingHours: SettingDef<{ days: number[]; start: string; end: string }> = {
  key: 'workingHours.default',
  group: 'workingHours',
  description:
    'Default working week (ISO weekdays 1=Mon..7=Sun) and hours, IST. Branches may override.',
  schema: z
    .object({
      days: z
        .array(int(1, 7))
        .min(1)
        .max(7)
        .refine((d) => new Set(d).size === d.length, 'unique'),
      start: hhmm,
      end: hhmm,
    })
    .strict()
    .refine((v) => v.start < v.end, { path: ['end'], message: 'end must be after start' }),
  default: { days: [1, 2, 3, 4, 5, 6], start: '09:30', end: '18:30' },
  scopes: ['GLOBAL', 'BRANCH'],
};

/** Optional funnel target in percent (0-100); null = no target, so no target marker is shown (M20 US-M20-02.3). */
function targetDef(key: string, description: string): SettingDef<number | null> {
  return {
    key,
    group: 'app',
    description,
    schema: z.number().min(0).max(100).nullable(),
    default: null,
    scopes: ['GLOBAL', 'BRANCH'],
  };
}

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, 'semver x.y.z');

const bool = (
  key: string,
  description: string,
  group: SettingDef['group'],
  def = true,
): SettingDef<boolean> => ({
  key,
  group,
  description,
  schema: z.boolean(),
  default: def,
  scopes: ['GLOBAL'],
});

/** Rate-sent-to-client limit after the first quote (Q-24: 4 h immediate, 24 h large/contract). */
function rateNotUpdatedDef(kind: 'immediate' | 'large', limitMin: number): SettingDef {
  return {
    key: `timers.rateNotUpdated.${kind}`,
    group: 'timers',
    description: `Minutes after the first quote before an ${kind} enquiry without a rate sent to the client is flagged RATE_NOT_UPDATED`,
    schema: z.object({ limitMin: int(15, 20160), respectWorkingHours: z.boolean() }).strict(),
    default: { limitMin, respectWorkingHours: true },
    scopes: ['GLOBAL', 'BRANCH'],
  };
}

export const APP_MIN_VERSION_FLAVORS = ['partner', 'team', 'management', 'desktop', 'web'] as const;

const DEFS: SettingDef[] = [
  ...TIMER_KINDS.flatMap((k) => PRIORITIES.map((p) => timerDef(k, p))),
  workingHours as SettingDef,
  {
    key: 'matching.maxVendorRecipients',
    group: 'matching',
    description: 'Maximum vendors a requirement is sent to; null = no cap (R-35). At least 5.',
    schema: z.number().int().min(5).max(5000).nullable(),
    default: 50,
    scopes: ['GLOBAL'],
  },
  {
    key: 'matching.returnLoadWindowDays',
    group: 'matching',
    description:
      'Return-load suggestions: show running vehicles expected at the origin within this many days either side of the loading date (0-7)',
    schema: z.number().int().min(0).max(7),
    default: 1,
    scopes: ['GLOBAL'],
  },
  bool('matching.ownFleetFirst', 'Check own fleet before external vendors', 'matching'),
  bool('matching.includeReturnRoute', 'Include vendors with a matching return route', 'matching'),
  bool(
    'matching.regionFallback',
    'Fall back to region-level vendors when route matches are few',
    'matching',
  ),
  bool('matching.preferApprovedFirst', 'Rank approved vendors before others', 'matching'),
  bool(
    'matching.includeLinkedOwners',
    'Also reach owners linked to a matched broker, even when the owner has no route mapping of their own',
    'matching',
    false,
  ),
  bool('push.firstForAppUsers', 'Send push first to vendors using the app', 'matching'),
  {
    key: 'quote.lateQuotePolicy',
    group: 'quote',
    description: 'What happens to a quote that arrives after the deadline',
    schema: z.enum(['REJECT', 'ACCEPT_FLAGGED', 'ACCEPT_UNTIL_SELECTION']),
    default: 'ACCEPT_FLAGGED',
    scopes: ['GLOBAL'],
  },
  {
    key: 'quote.costlierSelectionVariancePct',
    group: 'quote',
    description:
      'Selecting a quote costlier than the cheapest live quote by more than this percent needs approval (0 = off, Q-06)',
    schema: int(0, 500),
    default: 0,
    scopes: ['GLOBAL'],
  },
  bool(
    'quote.lastPlacedCheck',
    'Selecting a quote above the last placed rate (same route, vehicle type and load type) needs a reason, or approval',
    'quote',
  ),
  {
    key: 'quote.aboveLastPlacedPct',
    group: 'quote',
    description:
      'How many percent above the last placed rate a quote may be before a reason is needed (0 = any increase)',
    schema: int(0, 500),
    default: 0,
    scopes: ['GLOBAL'],
  },
  {
    key: 'quote.maxRatePaise',
    group: 'quote',
    description: 'Highest quote accepted, in paise (default Rs 5,00,000)',
    schema: int(100, 10_000_000_000),
    default: 50_000_000,
    scopes: ['GLOBAL'],
  },
  rateNotUpdatedDef('immediate', 240),
  rateNotUpdatedDef('large', 1440),
  {
    key: 'timers.enquiry.expireGraceMin',
    group: 'timers',
    description:
      'Minutes after the quote deadline before an enquiry with no quote and no action expires',
    schema: int(0, 2880),
    default: 120,
    scopes: ['GLOBAL'],
  },
  {
    key: 'timers.enquiry.extensionLimitMin',
    group: 'timers',
    description: 'Deadline extension (minutes) an owner may grant alone; more needs a manager',
    schema: int(1, 10080),
    default: 1440,
    scopes: ['GLOBAL'],
  },
  {
    key: 'timers.placement.extensionLimitMin',
    group: 'timers',
    description:
      'Placement deadline extension (minutes) an owner may grant alone; more needs a manager',
    schema: int(1, 1440),
    default: 120,
    scopes: ['GLOBAL'],
  },
  {
    key: 'timers.escalation.placementStepMin',
    group: 'timers',
    description:
      'Minutes between the placement escalation levels after the acknowledgement time (10: reminder at 10, levels 1-3 at 20, 30, 40)',
    schema: int(1, 120),
    default: 10,
    scopes: ['GLOBAL', 'BRANCH'],
  },
  {
    key: 'tasks.pauseAlertMin',
    group: 'timers',
    description: 'A task paused longer than this many minutes alerts the Branch Manager',
    schema: int(15, 2880),
    default: 240,
    scopes: ['GLOBAL'],
  },
  {
    key: 'tasks.manualEscalationsPerHour',
    group: 'timers',
    description: 'Manual escalations ("need help") allowed per task per hour',
    schema: int(1, 20),
    default: 3,
    scopes: ['GLOBAL'],
  },
  bool(
    'placement.requireVehicleDetails',
    'Vehicle number and driver mobile are mandatory before an allocation line is CONFIRMED (Q-07)',
    'app',
  ),
  // ---- WhatsApp / communication (ATOL-421..425; doc 05 section 1.6)
  {
    key: 'wa.rateCardPaise',
    group: 'comms',
    description:
      'WhatsApp price per delivered message by category, in paise before GST (indicative India rates; re-confirm with Meta)',
    schema: z
      .object({
        utility: z.number().min(0).max(10000),
        authentication: z.number().min(0).max(10000),
        marketing: z.number().min(0).max(10000),
        service: z.number().min(0).max(10000),
      })
      .strict(),
    default: { utility: 11.5, authentication: 11.5, marketing: 86.31, service: 0 },
    scopes: ['GLOBAL'],
  },
  {
    key: 'wa.monthlyBudgetPaise',
    group: 'comms',
    description:
      'Monthly WhatsApp budget in paise (before GST); administrators are alerted at 80 and 100 percent. 0 = no budget',
    schema: int(0, 100_000_000_000),
    default: 0,
    scopes: ['GLOBAL'],
  },
  {
    key: 'wa.gstPercent',
    group: 'comms',
    description: 'GST percent shown separately on message cost reports',
    schema: int(0, 40),
    default: 18,
    scopes: ['GLOBAL'],
  },
  {
    key: 'wa.firstResponseMin',
    group: 'comms',
    description:
      'Minutes to the first reply to an inbound WhatsApp message: for vendors with an open placement (clock minutes), and otherwise (branch working minutes)',
    schema: z.object({ placement: int(1, 1440), other: int(1, 2880) }).strict(),
    default: { placement: 15, other: 60 },
    scopes: ['GLOBAL'],
  },
  bool(
    'wa.autoQuoteFromBareReply',
    'A vendor reply that is only a rate (for example 15000) on a requirement with exactly one open candidate is recorded as a quote (source WA_REPLY). Off (default, M17: quotes are never auto-created) = the reply waits in the inbox',
    'comms',
    false,
  ),
  // ---- analytics targets (M20 US-M20-13; doc 03 `analytics.config`). A branch value overrides the company value.
  targetDef(
    'analytics.target.enquiryConversionPct',
    'Enquiry conversion target in percent (converted / received); empty = no target',
  ),
  targetDef(
    'analytics.target.placementSuccessPct',
    'Placement success target in percent (placed / (placed + failed)); empty = no target',
  ),
  targetDef(
    'analytics.target.rateSentInTimePct',
    'Target share of enquiries with a rate sent to the client in time, percent of enquiries that had a good rate; empty = no target',
  ),
  ...AI_EMAIL_DEFS,
  ...S6_DEFS,
  ...PUSH_DEFS,
  ...LADDER_DEFS,
  ...ANALYTICS_DEFS,
  ...LEGACY_DEFS,
  ...APP_MIN_VERSION_FLAVORS.map((flavor): SettingDef => ({
    key: `app.minVersion.${flavor}`,
    group: 'app',
    description: `Lowest ${flavor} app version allowed to call the API (older gets 426)`,
    schema: semver,
    default: '0.0.0',
    scopes: ['GLOBAL'],
  })),
];

export const SETTING_DEFS: ReadonlyMap<string, SettingDef> = new Map(DEFS.map((d) => [d.key, d]));

type TimerValue = {
  ackMin: number;
  firstQuoteMin: number;
  quoteDeadlineMin: number;
  respectWorkingHours: boolean;
};
type TimerKey = `timers.${'placement' | 'enquiry' | 'enquiryLarge'}.${Priority}`;
type AppMinVersionKey = `app.minVersion.${(typeof APP_MIN_VERSION_FLAVORS)[number]}`;

/** Typed view of the registry for callers: `settings.get('quote.lateQuotePolicy')` is a union of strings. */
export type SettingValues = {
  'matching.maxVendorRecipients': number | null;
  'matching.returnLoadWindowDays': number;
  'matching.ownFleetFirst': boolean;
  'matching.includeReturnRoute': boolean;
  'matching.regionFallback': boolean;
  'matching.preferApprovedFirst': boolean;
  'matching.includeLinkedOwners': boolean;
  'push.firstForAppUsers': boolean;
  'quote.lateQuotePolicy': 'REJECT' | 'ACCEPT_FLAGGED' | 'ACCEPT_UNTIL_SELECTION';
  'quote.costlierSelectionVariancePct': number;
  'quote.lastPlacedCheck': boolean;
  'quote.aboveLastPlacedPct': number;
  'quote.maxRatePaise': number;
  'workingHours.default': { days: number[]; start: string; end: string };
  'timers.rateNotUpdated.immediate': { limitMin: number; respectWorkingHours: boolean };
  'timers.rateNotUpdated.large': { limitMin: number; respectWorkingHours: boolean };
  'timers.enquiry.expireGraceMin': number;
  'timers.enquiry.extensionLimitMin': number;
  'timers.placement.extensionLimitMin': number;
  'timers.escalation.placementStepMin': number;
  'tasks.pauseAlertMin': number;
  'tasks.manualEscalationsPerHour': number;
  'placement.requireVehicleDetails': boolean;
  'wa.rateCardPaise': {
    utility: number;
    authentication: number;
    marketing: number;
    service: number;
  };
  'wa.monthlyBudgetPaise': number;
  'wa.autoQuoteFromBareReply': boolean;
  'wa.gstPercent': number;
  'wa.firstResponseMin': { placement: number; other: number };
  'analytics.target.enquiryConversionPct': number | null;
  'analytics.target.placementSuccessPct': number | null;
  'analytics.target.rateSentInTimePct': number | null;
} & Record<TimerKey, TimerValue> &
  Record<AppMinVersionKey, string> &
  AiEmailSettingValues &
  S6SettingValues &
  PushSettingValues &
  AnalyticsSettingValues &
  LadderSettingValues;
export type SettingKey = keyof SettingValues;
