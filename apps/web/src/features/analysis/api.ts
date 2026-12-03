import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';

export interface AnalysisFilters {
  routeId?: string;
  vehicleTypeId?: string;
  branchId?: string;
  vendorId?: string;
}

export interface SeasonalResponse {
  routeId: string | null;
  vehicleTypeId: string | null;
  from: string;
  months: { month: string; avgPaise: number; minPaise: number; maxPaise: number; n: number }[];
  seasonal: {
    month: number;
    avgPaise: number | null;
    n: number;
    index: number | null;
    years: { year: number; avgPaise: number; n: number }[];
  }[];
}

export type SummaryBy = 'region' | 'zone' | 'branch' | 'broker' | 'route';
export const SUMMARY_BY: SummaryBy[] = ['region', 'zone', 'branch', 'broker', 'route'];

export interface SummaryRow {
  key: string;
  label: string | null;
  n: number;
  avgPaise: number;
  medianPaise: number;
  minPaise: number;
  maxPaise: number;
  stdPaise: number;
}
export interface SummaryResponse {
  by: SummaryBy;
  period: { from: string; to: string };
  data: SummaryRow[];
}

export interface ExceptionRow {
  id: string;
  placedAt: string;
  route: { id: string; label: string | null };
  vehicleType: { id: string; name: string | null };
  vendor: { id: string; firm: string | null } | null;
  branchId: string | null;
  imported: boolean;
  ratedPaise: number;
  meanPaise: number;
  stdPaise: number;
  z: number;
  direction: 'ABOVE' | 'BELOW';
  sample: number;
}
export interface ExceptionsResponse extends Paged<ExceptionRow> {
  period: { from: string; to: string };
  sigma: number;
  minSample: number;
  rule: string;
}

export interface UnresolvedResponse {
  batchId: string;
  status: string;
  totalRows: number;
  unresolvedRows: number;
  grouped: { code: string; value: string | null; rows: number }[];
  rows: {
    row: number;
    column: string | null;
    code: string;
    value: string | null;
    blocking: boolean;
  }[];
}

const clean = (p: object) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));

export const useSeasonal = (p: AnalysisFilters & { years?: number }) =>
  useQuery({
    queryKey: ['analysis', 'seasonal', p],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<SeasonalResponse>('/rates/analysis/seasonal', { params: clean(p) })).data,
  });

export const useSummary = (p: AnalysisFilters & { by: SummaryBy; from?: string; to?: string }) =>
  useQuery({
    queryKey: ['analysis', 'summary', p],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<SummaryResponse>('/rates/analysis/summary', { params: clean(p) })).data,
  });

export const useExceptions = (
  p: AnalysisFilters & {
    sigma?: number;
    page?: number;
    pageSize?: number;
    from?: string;
    to?: string;
  },
) =>
  useQuery({
    queryKey: ['analysis', 'exceptions', p],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<ExceptionsResponse>('/rates/analysis/exceptions', { params: clean(p) })).data,
  });

export const useUnresolved = (batchId: string) =>
  useQuery({
    queryKey: ['analysis', 'unresolved', batchId],
    queryFn: async () =>
      (await api.get<UnresolvedResponse>(`/rates/import/${batchId}/unresolved`)).data,
  });
