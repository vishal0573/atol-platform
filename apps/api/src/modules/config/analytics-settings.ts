import { z } from 'zod';
import type { SettingDef } from './settings.registry';

/** Score measures per subject type (M10, ATOL-601). The weights of one subject type must total 100 (US-M10-09). */
export const SCORE_MEASURES = {
  employee: [
    'ackOnTime',
    'slaCompliance',
    'quoteCollection',
    'placementSuccess',
    'rateSentInTime',
    'clientRating',
  ],
  branch: [
    'ackOnTime',
    'slaCompliance',
    'quoteCollection',
    'placementSuccess',
    'rateSentInTime',
    'clientRating',
  ],
  vendor: ['quotedRate', 'responseSpeed', 'reliability', 'priceCompetitiveness', 'clientRating'],
} as const;

export type ScoreSubjectKey = keyof typeof SCORE_MEASURES;
export type ScoreWeights = Record<string, number>;

/** Defaults are Assumed (M10 US-M10-09: equal across the selected measures; unequal here because some matter more). */
export const DEFAULT_WEIGHTS: Record<ScoreSubjectKey, ScoreWeights> = {
  employee: {
    ackOnTime: 25,
    slaCompliance: 25,
    quoteCollection: 15,
    placementSuccess: 20,
    rateSentInTime: 10,
    clientRating: 5,
  },
  branch: {
    ackOnTime: 25,
    slaCompliance: 25,
    quoteCollection: 15,
    placementSuccess: 20,
    rateSentInTime: 10,
    clientRating: 5,
  },
  vendor: {
    quotedRate: 30,
    responseSpeed: 20,
    reliability: 30,
    priceCompetitiveness: 15,
    clientRating: 5,
  },
};

const weightsSchema = (subject: ScoreSubjectKey) =>
  z.record(z.string(), z.number().int().min(0).max(100)).superRefine((v, ctx) => {
    const allowed = new Set<string>(SCORE_MEASURES[subject]);
    for (const k of Object.keys(v))
      if (!allowed.has(k)) ctx.addIssue({ code: 'custom', message: `unknown measure ${k}` });
    for (const k of allowed)
      if (!(k in v)) ctx.addIssue({ code: 'custom', message: `missing measure ${k}` });
    const total = Object.values(v).reduce((a, b) => a + b, 0);
    if (total !== 100) ctx.addIssue({ code: 'custom', message: 'weights must total 100' });
  });

export interface TrendAlertSettings {
  enabled: boolean;
  /** Alert when the average moves by at least this many percent against the baseline. */
  thresholdPct: number;
  /** Days of the recent average. */
  windowDays: number;
  /** Days before the window that make the baseline average. */
  baselineDays: number;
  /** Minimum completed lines in each of the two windows. */
  minSamples: number;
  /** Role codes notified. */
  roles: string[];
}

export const DEFAULT_TREND_ALERTS: TrendAlertSettings = {
  enabled: true,
  thresholdPct: 10,
  windowDays: 30,
  baselineDays: 90,
  minSamples: 3,
  roles: ['MD', 'CMO', 'VP', 'GM', 'ZONAL_HEAD', 'RM'],
};

export interface AnalyticsSettingValues {
  'scores.weights.employee': ScoreWeights;
  'scores.weights.branch': ScoreWeights;
  'scores.weights.vendor': ScoreWeights;
  'scores.inactiveAfterDays': number;
  'scores.lowVolumeTasks': number;
  'scores.leaderboardMinTrips': number;
  'rates.exceptionSigma': number;
  'rates.exceptionMinSample': number;
  'analytics.trendAlerts': TrendAlertSettings;
}

const weightDef = (subject: ScoreSubjectKey): SettingDef =>
  ({
    key: `scores.weights.${subject}`,
    group: 'app',
    description: `Score weights (percent, total 100) for ${subject} scorecards. A change applies from the next recompute; stored snapshots are not rewritten`,
    schema: weightsSchema(subject),
    default: DEFAULT_WEIGHTS[subject],
    scopes: ['GLOBAL'],
  }) as SettingDef;

export const ANALYTICS_DEFS: SettingDef[] = [
  weightDef('employee'),
  weightDef('branch'),
  weightDef('vendor'),
  {
    key: 'scores.inactiveAfterDays',
    group: 'app',
    description:
      'A broker with no quote for this many days is listed for inactive review (default 6 months)',
    schema: z.number().int().min(30).max(1095),
    default: 180,
    scopes: ['GLOBAL'],
  },
  {
    key: 'scores.lowVolumeTasks',
    group: 'app',
    description: 'An employee with fewer tasks than this in the period is shown as low volume',
    schema: z.number().int().min(1).max(500),
    default: 10,
    scopes: ['GLOBAL'],
  },
  {
    key: 'scores.leaderboardMinTrips',
    group: 'app',
    description:
      'A vendor needs at least this many trips in the month to be ranked on the leaderboard',
    schema: z.number().int().min(1).max(100),
    default: 5,
    scopes: ['GLOBAL'],
  },
  {
    key: 'rates.exceptionSigma',
    group: 'app',
    description:
      'Rates further than this many standard deviations from the route mean are listed as exceptions',
    schema: z.number().min(1).max(5),
    default: 2,
    scopes: ['GLOBAL'],
  },
  {
    key: 'rates.exceptionMinSample',
    group: 'app',
    description:
      'Minimum completed lines on a route and vehicle type before exceptions are computed',
    schema: z.number().int().min(3).max(200),
    default: 5,
    scopes: ['GLOBAL'],
  },
  {
    key: 'analytics.trendAlerts',
    group: 'app',
    description:
      'Route average trend alerts: threshold, windows, minimum sample and the roles notified',
    schema: z
      .object({
        enabled: z.boolean(),
        thresholdPct: z.number().min(1).max(100),
        windowDays: z.number().int().min(7).max(90),
        baselineDays: z.number().int().min(30).max(365),
        minSamples: z.number().int().min(1).max(100),
        roles: z.array(z.string().min(1).max(40)).max(20),
      })
      .strict(),
    default: DEFAULT_TREND_ALERTS,
    scopes: ['GLOBAL'],
  } as SettingDef,
];
