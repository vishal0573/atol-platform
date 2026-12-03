import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/axios';

export const DASHBOARD_KINDS = [
  'md',
  'cmo',
  'cfo',
  'marketing',
  'branch',
  'ops',
  'zonal',
  'management-app',
] as const;
export type DashboardKind = (typeof DASHBOARD_KINDS)[number];

export const PERIOD_PRESETS = [
  'today',
  'week',
  'mtd',
  'last7',
  'last30',
  'lastMonth',
  'ytd',
  'custom',
] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export interface PeriodParams {
  period?: PeriodPreset;
  from?: string;
  to?: string;
  branchId?: string;
}

export interface Drill {
  register?: string;
  path?: string;
  params: Record<string, string | number | boolean>;
}

export interface TargetMarker {
  targetPct: number | null;
  actualPct?: number | null;
  status: 'GREEN' | 'RED' | 'NONE' | string;
  gapPct: number | null;
}

export interface Tile {
  id: string;
  value: number | null;
  unit: 'count' | 'paise' | 'pct';
  status?: 'RED' | 'AMBER' | 'GREEN';
  target?: TargetMarker;
  drill?: Drill;
}

export interface RedItem {
  id: string;
  count: number;
  oldestAt: string | null;
  drill: Drill;
  items: {
    id: string;
    number: string | null;
    branch: string | null;
    owner: string | null;
    since: string | null;
    taskType?: string;
    entity?: 'ENQUIRY' | 'PLACEMENT' | 'EMAIL' | null;
  }[];
}

export interface EnquiryStage {
  key: string;
  count: number;
  parent: string | null;
  pctOfParent: number | null;
  pctOfTotal: number | null;
  drill: Drill;
}
export interface EnquiryRow {
  counts: Record<string, number>;
  stages: EnquiryStage[];
  rates: {
    conversionPct: number | null;
    rateSentInTimePct: number | null;
    rateNotUpdatedPct: number | null;
  };
  targets: Record<string, TargetMarker>;
}
export interface PlacementStage {
  key: string;
  count: number;
  drill: Drill;
}
export interface PlacementRow {
  counts: Record<string, number>;
  stages: PlacementStage[];
  success: {
    unit: 'placements' | 'vehicles';
    success: number;
    decided: number;
    ratePct: number | null;
  };
  target: TargetMarker;
}
export interface Freshness {
  name: string;
  refreshedAt: string | null;
  ageSec: number | null;
}
export interface FunnelResponse<R> {
  period: { preset: string; from: string; to: string };
  groupBy: string;
  unit: string;
  note: string;
  total: R;
  data: (R & { key: string | null; label: string | null })[];
  freshness: Freshness[];
}
export interface ShareSource {
  key: string;
  count: number;
  pct: number | null;
  drill: Drill;
}
export interface ShareRow {
  key: string | null;
  label: string | null;
  total: number;
  sources: ShareSource[];
}
export interface VehicleShareResponse {
  period: { from: string; to: string };
  groupBy: string;
  total: ShareRow;
  data: ShareRow[];
}
export interface LostRow {
  key: string | null;
  label: string | null;
  code: string | null;
  count: number;
  pct: number | null;
  drill: Drill;
}
export interface LostResponse {
  by: string;
  kind: string;
  total: number;
  data: LostRow[];
}

export interface DashboardResponse {
  kind: DashboardKind;
  generatedAt: string;
  period: { preset: string; from: string; to: string };
  scope: { level: string; company: boolean; branches: number };
  tiles: Tile[];
  sections: Record<string, unknown>;
  redItems: RedItem[];
  notes: string[];
}

const clean = (p: object) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));

export const dashKeys = {
  all: ['dashboards'] as const,
  one: (kind: string | undefined, p: PeriodParams) => ['dashboards', kind ?? 'mine', p] as const,
  funnel: (kind: 'enquiries' | 'placements', p: object) =>
    ['analytics', 'funnel', kind, p] as const,
  share: (p: object) => ['analytics', 'vehicle-share', p] as const,
  lost: (p: object) => ['analytics', 'lost-business', p] as const,
};

export const useDashboard = (kind: DashboardKind | undefined, p: PeriodParams) =>
  useQuery({
    queryKey: dashKeys.one(kind, p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<DashboardResponse>(kind ? `/dashboards/${kind}` : '/dashboards', {
          params: clean(p),
        })
      ).data,
  });

export type GroupBy = 'none' | 'branch' | 'region' | 'zone' | 'employee' | 'month' | 'day' | 'type';

export const useEnquiryFunnel = (p: PeriodParams & { groupBy?: GroupBy }) =>
  useQuery({
    queryKey: dashKeys.funnel('enquiries', p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<FunnelResponse<EnquiryRow>>('/analytics/funnel/enquiries', {
          params: clean(p),
        })
      ).data,
  });

export const usePlacementFunnel = (
  p: PeriodParams & { groupBy?: GroupBy; unit?: 'placements' | 'vehicles' },
) =>
  useQuery({
    queryKey: dashKeys.funnel('placements', p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<FunnelResponse<PlacementRow>>('/analytics/funnel/placements', {
          params: clean(p),
        })
      ).data,
  });

export const useVehicleShare = (p: PeriodParams & { groupBy?: 'none' | 'month' | 'branch' }) =>
  useQuery({
    queryKey: dashKeys.share(p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<VehicleShareResponse>('/analytics/vehicle-share', { params: clean(p) })).data,
  });

export const useLostBusiness = (
  p: PeriodParams & {
    by?: 'reason' | 'client' | 'month';
    kind?: 'ENQUIRY_LOST' | 'PLACEMENT_FAILED';
  },
) =>
  useQuery({
    queryKey: dashKeys.lost(p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<LostResponse>('/analytics/lost-business', { params: clean(p) })).data,
  });

/** POST /analytics/refresh (analytics.config): rebuild the analytics views now, then reload every figure. */
export const useRefreshAnalytics = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.post('/analytics/refresh')).data,
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['dashboards'] }),
        qc.invalidateQueries({ queryKey: ['analytics'] }),
      ]);
    },
  });
};
