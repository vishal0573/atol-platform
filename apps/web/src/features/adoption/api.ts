import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { downloadXlsx } from '@/features/waresp/api';

export interface AdoptionCounts {
  brokers: number;
  withApp: number;
  active30: number;
  phoneOnly: number;
  noApp: number;
  inactive30: number;
}
export interface AdoptionBranch extends AdoptionCounts {
  branchId: string | null;
  name: string | null;
}
export interface AdoptionReport {
  activeDays: number;
  totals: AdoptionCounts;
  byBranch: AdoptionBranch[];
}
export type PhoneOnlyState = 'NO_APP' | 'INACTIVE_30D';
export interface PhoneOnlyRow {
  vendorId: string;
  firm: string;
  code: string | null;
  type: string;
  branch: { id: string; name: string } | null;
  state: PhoneOnlyState;
  lastAppActiveAt: string | null;
  phoneQuotes: number;
  lastPhoneQuoteAt: string | null;
  contactName: string | null;
  phone: string | null;
  phoneMasked: boolean;
}
export interface PhoneOnlyPage {
  data: PhoneOnlyRow[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

/** Drill-down selection, kept in the URL. */
export interface AdoptionFilters {
  list: boolean;
  branch?: string;
  state?: PhoneOnlyState;
  q?: string;
  page: number;
}

const listParams = (f: AdoptionFilters) => ({ branch: f.branch, state: f.state, q: f.q });

export const useAdoption = () =>
  useQuery({
    queryKey: ['app-adoption'],
    queryFn: async () => (await api.get<AdoptionReport>('/reports/app-adoption')).data,
  });

export const usePhoneOnly = (f: AdoptionFilters) =>
  useQuery({
    queryKey: ['app-adoption-phone-only', listParams(f), f.page],
    enabled: f.list,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<PhoneOnlyPage>('/reports/app-adoption/phone-only', {
          params: { ...listParams(f), page: f.page, pageSize: 25 },
        })
      ).data,
  });

export const downloadPhoneOnly = (f: AdoptionFilters, onProgress?: (pct: number | null) => void) =>
  downloadXlsx(
    '/reports/app-adoption/phone-only/export',
    listParams(f),
    'atol-phone-only-brokers.xlsx',
    onProgress,
  );
