import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import type { Paged } from '@/components/AdminTable';

export type SubjectType = 'EMPLOYEE' | 'BRANCH' | 'VENDOR';
export type SnapshotPeriod = 'DAY' | 'WEEK' | 'MONTH';
export type LeagueLevel = 'branch' | 'region' | 'zone' | 'employee';
export type Trend = 'up' | 'down' | 'flat' | 'none';

export interface PeriodRef {
  type: string;
  start: string;
  end: string;
}

export interface LeagueRow {
  rank: number | null;
  id: string;
  name: string;
  score: number | null;
  sampleSize: number;
  noActivity: boolean;
  trend: Trend;
  previousScore: number | null;
  branches?: number;
  drill: {
    level?: string;
    filter?: Record<string, string>;
    scorecard?: { subjectType: SubjectType; subjectId: string };
  };
}
export interface LeagueResponse extends Paged<LeagueRow> {
  level: LeagueLevel;
  period: PeriodRef;
  asOf: string | null;
  source: 'SNAPSHOT' | 'LIVE';
}

export interface ScoreMetrics {
  values?: Record<string, number | null>;
  weights?: Record<string, number>;
  effectiveWeights?: Record<string, number>;
  noActivity?: boolean;
  lowVolume?: boolean;
  tasks?: {
    handled: number;
    ackEligible: number;
    ackOnTime: number;
    breaches: number;
    medianAckSec: number | null;
    escalations: number;
    pausedSec: number;
  };
  requirements?: {
    total?: number;
    quoted3Plus?: number;
    received?: number;
    quoted?: number;
    ignored?: number;
  };
  placements?: {
    placed?: number;
    partial?: number;
    failed?: number;
    trips?: number;
    completed?: number;
    backedOut?: number;
  };
  enquiries?: { received: number; withFirstQuote: number; rateSentInTime: number };
  rating?: { n: number; avg: number | null };
  responseTime?: { medianSec: number | null };
  price?: { comparable: number; competitive: number };
}

export interface ScoreRow {
  subjectType: SubjectType;
  subjectId: string;
  name: string | null;
  code: string | null;
  branchId: string | null;
  status: string | null;
  score: number | null;
  rank: number | null;
  sampleSize: number;
  noActivity: boolean;
  lowVolume: boolean;
  metrics: ScoreMetrics;
}
export interface ScoreList extends Paged<ScoreRow> {
  period: PeriodRef;
  asOf: string | null;
  source: 'SNAPSHOT' | 'LIVE';
}

export interface ScoreDetail extends ScoreRow {
  period: PeriodRef;
  asOf: string | null;
  source: 'SNAPSHOT' | 'LIVE';
  trend: { periodStart: string; score: number | null; rank: number | null; sampleSize: number }[];
  footnote: { pausedSecExcluded: number };
  vendor?: {
    type: string;
    status: string;
    appOrPhoneOnly: 'APP' | 'PHONE_ONLY';
    lastActivityAt: string | null;
    blacklisted: boolean;
    blacklistReason: string | null;
  };
}

export interface InactiveBroker {
  vendorId: string;
  firm: string;
  code: string | null;
  type: string;
  status: string;
  appOrPhoneOnly: 'APP' | 'PHONE_ONLY';
  onboardingBranch: { id: string; name: string | null } | null;
  lastQuoteAt: string | null;
  lastAllocationAt: string | null;
  lastActivityAt: string;
  inactiveDays: number;
  quotes: number;
  trips: number;
  score: number | null;
}
export interface InactiveResponse extends Paged<InactiveBroker> {
  thresholdDays: number;
}

export interface PeriodParams {
  periodType?: SnapshotPeriod;
  periodStart?: string;
}

const clean = (p: object) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));

export const scoreKeys = {
  all: ['scorecards'] as const,
  league: (p: object) => ['scorecards', 'league', p] as const,
  list: (p: object) => ['scorecards', 'list', p] as const,
  detail: (type: string, id: string, p: object) => ['scorecards', 'detail', type, id, p] as const,
  inactive: (p: object) => ['scorecards', 'inactive', p] as const,
};

export const useLeague = (p: PeriodParams & { level: LeagueLevel }, enabled = true) =>
  useQuery({
    queryKey: scoreKeys.league(p),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<LeagueResponse>('/scorecards/league', { params: clean(p) })).data,
  });

export const useScoreList = (
  p: PeriodParams & { subjectType: SubjectType; q?: string; page?: number; pageSize?: number },
  enabled = true,
) =>
  useQuery({
    queryKey: scoreKeys.list(p),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => (await api.get<ScoreList>('/scorecards', { params: clean(p) })).data,
  });

export const useScoreDetail = (type: SubjectType, id: string, p: PeriodParams, enabled = true) =>
  useQuery({
    queryKey: scoreKeys.detail(type, id, p),
    enabled,
    queryFn: async () =>
      (
        await api.get<ScoreDetail>(`/scorecards/${type}/${id}`, {
          params: clean({ ...p, history: 12 }),
        })
      ).data,
  });

export const useInactiveBrokers = (
  p: { days?: number; q?: string; page?: number; pageSize?: number },
  enabled = true,
) =>
  useQuery({
    queryKey: scoreKeys.inactive(p),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<InactiveResponse>('/scorecards/inactive-brokers', { params: clean(p) })).data,
  });

/** Recompute one scorecard now (the API allows it once a minute per user). */
export const useRefreshScore = (type: SubjectType, id: string, p: PeriodParams) =>
  useIdempotentMutation<void, ScoreDetail>({
    mutationFn: async (_v, config) =>
      (
        await api.post<ScoreDetail>(`/scorecards/${type}/${id}/refresh`, null, {
          ...config,
          params: clean(p),
        })
      ).data,
    invalidate: [scoreKeys.all],
  });

/** Recompute every snapshot now (scores.config). */
export const useRefreshAllScores = () =>
  useIdempotentMutation<void, unknown>({
    mutationFn: async (_v, config) => (await api.post('/scorecards/refresh', null, config)).data,
    invalidate: [scoreKeys.all],
  });

export const MEASURE_ORDER: Record<SubjectType, string[]> = {
  EMPLOYEE: [
    'ackOnTime',
    'slaCompliance',
    'quoteCollection',
    'placementSuccess',
    'rateSentInTime',
    'clientRating',
  ],
  BRANCH: [
    'ackOnTime',
    'slaCompliance',
    'quoteCollection',
    'placementSuccess',
    'rateSentInTime',
    'clientRating',
  ],
  VENDOR: ['quotedRate', 'responseSpeed', 'reliability', 'priceCompetitiveness', 'clientRating'],
};

export type MeasureCount =
  | { kind: 'ratio'; part: number; whole: number }
  | { kind: 'rating'; avg: number | null; n: number }
  | { kind: 'seconds'; sec: number | null };

/** The counts that sit beside each percentage (M10: counts beside percentages). */
export function measureCount(key: string, m: ScoreMetrics): MeasureCount {
  const ratio = (part = 0, whole = 0): MeasureCount => ({ kind: 'ratio', part, whole });
  switch (key) {
    case 'ackOnTime':
      return ratio(m.tasks?.ackOnTime, m.tasks?.ackEligible);
    case 'slaCompliance':
      return ratio((m.tasks?.handled ?? 0) - (m.tasks?.breaches ?? 0), m.tasks?.handled);
    case 'quoteCollection':
      return ratio(m.requirements?.quoted3Plus, m.requirements?.total);
    case 'placementSuccess':
      return ratio(
        m.placements?.placed,
        (m.placements?.placed ?? 0) + (m.placements?.partial ?? 0) + (m.placements?.failed ?? 0),
      );
    case 'rateSentInTime':
      return ratio(m.enquiries?.rateSentInTime, m.enquiries?.withFirstQuote);
    case 'quotedRate':
      return ratio(m.requirements?.quoted, m.requirements?.received);
    case 'reliability':
      return ratio(
        m.placements?.trips,
        (m.placements?.trips ?? 0) + (m.placements?.backedOut ?? 0),
      );
    case 'priceCompetitiveness':
      return ratio(m.price?.competitive, m.price?.comparable);
    case 'responseSpeed':
      return { kind: 'seconds', sec: m.responseTime?.medianSec ?? null };
    default:
      return { kind: 'rating', avg: m.rating?.avg ?? null, n: m.rating?.n ?? 0 };
  }
}
