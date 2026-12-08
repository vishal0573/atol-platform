import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { orgWrite } from '@/features/org/orgWrite';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import type { PeriodParams } from '@/features/dashboards/api';

export type DrillLevel = 'zone' | 'branch' | 'executive';
export type CompareMode = 'none' | 'previous' | 'yearAgo' | 'custom';
export const COMPARE_MODES: CompareMode[] = ['none', 'previous', 'yearAgo', 'custom'];

export interface Delta {
  abs: number | null;
  pct: number | null;
}
export interface DrillFigures {
  enquiries: {
    received: number;
    converted: number;
    lost?: number;
    conversionPct: number | null;
  } & Record<string, number | null>;
  placements: {
    requested: number;
    placed: number;
    failed: number;
    successPct: number | null;
  } & Record<string, number | null>;
}
export interface DrillComparison extends DrillFigures {
  delta: {
    enquiriesReceived: Delta;
    conversionPct: Delta;
    placementsRequested: Delta;
    placementsPlaced: Delta;
    successPct: Delta;
  };
}
export interface DrillRow extends DrillFigures {
  key: string;
  label: string;
  comparison?: DrillComparison;
  drill: {
    level?: DrillLevel;
    params?: Record<string, string>;
    register?: string;
  };
}
export interface Reconciliation {
  total: number;
  children: number;
  ok: boolean;
}
export interface DrillResponse {
  level: DrillLevel;
  parent: { level: string; id: string | null; label: string | null };
  period: { preset: string; from: string; to: string };
  compare?: { from: string; to: string; mode: string };
  total: DrillFigures & { comparison?: DrillComparison };
  rows: DrillRow[];
  reconciliation: Record<string, Reconciliation | boolean> & { ok: boolean };
  freshness: { name: string; refreshedAt: string | null; ageSec: number | null }[];
}

export interface HeatmapResponse {
  kind: 'volume' | 'rate';
  unit: 'lines' | 'paise';
  months: string[];
  routes: { id: string; label: string; lines: number }[];
  /** [monthIndex, routeIndex, value] */
  data: [number, number, number][];
  cells: { route: string; month: string; value: number; n: number }[];
  min: number | null;
  max: number | null;
}

export interface TrendAlert {
  id: string;
  day: string;
  route: { id: string; label: string | null };
  vehicleType: { id: string; name: string | null };
  direction: 'UP' | 'DOWN';
  changePct: number;
  thresholdPct: number;
  sample: { recent: number; baseline: number };
  recentAvgPaise?: number;
  baselineAvgPaise?: number;
}

export interface TrendConfig {
  enabled: boolean;
  thresholdPct: number;
  windowDays: number;
  baselineDays: number;
  minSamples: number;
  roles: string[];
}

const clean = (p: object) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));

export interface DrillParams extends Omit<PeriodParams, 'branchId'> {
  level?: DrillLevel;
  zoneId?: string;
  branchId?: string;
  compare?: CompareMode;
  compareFrom?: string;
  compareTo?: string;
}

export const useDrill = (p: DrillParams) =>
  useQuery({
    queryKey: ['drill', p],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<DrillResponse>('/analytics/drill', { params: clean(p) })).data,
  });

export interface HeatmapParams {
  kind: 'volume' | 'rate';
  months?: number;
  routes?: number;
  vehicleTypeId?: string;
  branchId?: string;
}

export const useHeatmap = (p: HeatmapParams, enabled = true) =>
  useQuery({
    queryKey: ['heatmap', p],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const t0 = performance.now();
      const res = (await api.get<HeatmapResponse>('/analytics/heatmap', { params: clean(p) })).data;
      (window as unknown as { __heatmapFetchMs?: number }).__heatmapFetchMs = Math.round(
        performance.now() - t0,
      );
      return res;
    },
  });

export const useTrendAlerts = (days: number) =>
  useQuery({
    queryKey: ['trend-alerts', days],
    queryFn: async () =>
      (await api.get<{ data: TrendAlert[] }>('/analytics/trend-alerts', { params: { days } })).data,
  });

export const useTrendConfig = () =>
  useQuery({
    queryKey: ['trend-alerts', 'config'],
    queryFn: async () => (await api.get<TrendConfig>('/analytics/trend-alerts/config')).data,
  });

/** Resolves to the saved settings; `undefined` when an MD / Director sent them for approval (or closed the dialog), D-95. */
export const useSaveTrendConfig = () =>
  useIdempotentMutation<TrendConfig, { saved?: TrendConfig; sent?: boolean }>({
    mutationFn: async (v, config) => {
      const { data, sent } = await orgWrite<TrendConfig>(
        'put',
        '/analytics/trend-alerts/config',
        v,
        config,
      );
      return { saved: data, ...(sent !== undefined ? { sent } : {}) };
    },
    invalidate: [['trend-alerts']],
  });
