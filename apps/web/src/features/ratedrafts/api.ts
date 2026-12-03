import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { PageMeta } from '@/components/AdminTable';

export type DraftStatus = 'DRAFT' | 'CONFIRMED' | 'DISMISSED';
export type OutlierLevel = 'NONE' | 'WARN' | 'STRONG' | 'LOW_SAMPLE' | 'NO_BENCHMARK';

export interface Outlier {
  level: OutlierLevel;
  direction: 'HIGH' | 'LOW' | null;
  variancePct: number | null;
  referencePaise: number | null;
  sampleSize: number;
}

export interface DraftCandidate {
  kind: 'enquiry' | 'placement';
  id: string;
  number: string;
  route: string;
  vehicle: string;
  qty: number;
}

export interface RateDraft {
  id: string;
  status: DraftStatus;
  vendorId: string;
  vendor: string | null;
  messageText: string | null;
  waMessageId: string;
  conversationId: string;
  placementId: string | null;
  enquiryId: string | null;
  ratePaise: number;
  qtyAvailable: number | null;
  remarks: string | null;
  method: string;
  confidence: number;
  candidates: DraftCandidate[] | null;
  outlier: Outlier | null;
  isOutlier: boolean;
  quoteId: string | null;
  createdAt: string;
}

export const draftKeys = {
  all: ['ratedrafts'] as const,
  list: (p: object) => ['ratedrafts', 'list', p] as const,
  count: ['ratedrafts', 'count'] as const,
};

export const useDrafts = (
  p: { status: DraftStatus; flagged?: boolean; page: number; pageSize: number },
  enabled = true,
) =>
  useQuery({
    queryKey: draftKeys.list(p),
    enabled,
    queryFn: async () =>
      (await api.get<{ data: RateDraft[]; meta: PageMeta }>('/wa/rate-drafts', { params: p })).data,
    placeholderData: keepPreviousData,
  });

/** Pending drafts waiting for a person, for the badge on the inbox. */
export const usePendingCount = (enabled: boolean) =>
  useQuery({
    queryKey: draftKeys.count,
    enabled,
    meta: { silent: true },
    refetchInterval: 60_000,
    queryFn: async () =>
      (
        await api.get<{ meta: PageMeta }>('/wa/rate-drafts', {
          params: { status: 'DRAFT', page: 1, pageSize: 1 },
        })
      ).data.meta.total,
  });

/** Where to send the draft: its own target, else the single candidate; null when a person must choose. */
export function targetOf(d: RateDraft): { kind: 'placement' | 'enquiry'; id: string } | null {
  if (d.placementId) return { kind: 'placement', id: d.placementId };
  if (d.enquiryId) return { kind: 'enquiry', id: d.enquiryId };
  const c = d.candidates ?? [];
  return c.length === 1 ? { kind: c[0]!.kind, id: c[0]!.id } : null;
}
