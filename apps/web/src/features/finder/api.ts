import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';
import type { Benchmark } from '@/features/quotes/api';
import type { VendorRating } from '@/features/supply/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';

export const FINDER_MONTHS = [0, 1, 3, 6, 12] as const;
export const FINDER_RANKS = ['lowest', 'average', 'last', 'trips', 'score', 'name'] as const;
export type FinderRank = (typeof FINDER_RANKS)[number];
export type FinderVendorType = 'OWNER' | 'BROKER' | 'BROKER_OWNER';

export interface FinderFilters {
  routeId?: string;
  vehicleTypeId?: string;
  months?: number;
  vendorType?: FinderVendorType;
  q?: string;
  nearby?: boolean;
  includeBlacklisted?: boolean;
  rank?: FinderRank;
}

export interface FinderRow {
  rank: number;
  vendorId: string;
  firm: string;
  code: string | null;
  type: FinderVendorType;
  status: string;
  baseCity: string | null;
  appUser: boolean;
  score: number | null;
  rating?: VendorRating | null;
  trips: number;
  sampleSize: number;
  lowSample: boolean;
  lastTripAt: string | null;
  quotes: number;
  wins: number;
  winRatePct: number | null;
  blacklisted: boolean;
  nearby: boolean;
  viaRoute: { id: string; label: string | null } | null;
  /** Present only with rates.view. */
  lowestPaise?: number | null;
  lowestAt?: string | null;
  averagePaise?: number | null;
  lastPaise?: number | null;
  /** Present only with finder.contact; the number itself is never in the list. */
  contact?: {
    phoneAvailable: boolean;
    whatsapp: { available: boolean; reason: 'NO_NUMBER' | 'OPTED_OUT' | null };
  };
}

export interface FinderResponse extends Paged<FinderRow> {
  period: { months: number; fromMonth: string; toMonth: string };
  ratesVisible: boolean;
  contactVisible: boolean;
  empty: boolean;
  fallback: { type: 'MATCHING'; routeId: string; vehicleTypeId: string } | null;
  nearbyRoutes: { id: string; label: string }[];
  benchmark?: Benchmark;
}

export const finderKeys = { list: (f: object, page: number) => ['finder', f, page] as const };

export const useVendorFinder = (f: FinderFilters, page: number, pageSize = 25) =>
  useQuery({
    queryKey: finderKeys.list(f, page),
    enabled: !!f.routeId && !!f.vehicleTypeId,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<FinderResponse>('/analytics/vendor-finder', {
          params: {
            ...f,
            nearby: f.nearby || undefined,
            includeBlacklisted: f.includeBlacklisted || undefined,
            page,
            pageSize,
          },
        })
      ).data,
  });

export interface ContactResult {
  vendorId: string;
  channel: 'CALL' | 'WHATSAPP';
  phone: string | null;
  whatsapp: string | null;
  blacklisted: boolean;
}

/** POST /analytics/vendor-finder/:id/contact: audited by the API; the only place the number is returned. */
export const useRevealContact = () =>
  useIdempotentMutation<
    { vendorId: string; channel: 'CALL' | 'WHATSAPP'; routeId?: string; vehicleTypeId?: string },
    ContactResult
  >({
    mutationFn: async ({ vendorId, ...body }, config) =>
      (await api.post<ContactResult>(`/analytics/vendor-finder/${vendorId}/contact`, body, config))
        .data,
  });

/** Digits with the India prefix: `98111 00001`, `+91 98111 00001` and `919811100001` all become `919811100001`. */
export function dialDigits(n: string): string {
  const d = n.replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
}
