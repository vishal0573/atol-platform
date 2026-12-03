import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { PageMeta } from '@/components/AdminTable';

export interface FeedbackRow {
  id: string;
  rating: number;
  comment: string | null;
  alertRaised: boolean;
  receivedAt: string;
  client: { id: string; name: string };
  placement: { id: string; number: string; branchId: string; ownerId: string };
}

export interface FeedbackList {
  data: FeedbackRow[];
  meta: PageMeta;
  summary: { count: number; average: number | null; byRating: Record<string, number> };
}

export interface FeedbackFilters {
  maxRating?: number;
  from?: string;
  to?: string;
  branchId?: string;
}

export interface LeaderRow {
  rank: number | null;
  vendorId: string;
  firm: string | null;
  score: number | null;
  trips: number;
  components: { response: number | null; price: number | null; reliability: number | null };
}

export interface Leaderboard {
  month: string;
  minTrips: number;
  asOf: string | null;
  source: string;
  top: LeaderRow[];
  notRankedCount: number;
}

export const useFeedback = (f: FeedbackFilters & { page: number; pageSize: number }) =>
  useQuery({
    queryKey: ['feedback', f],
    queryFn: async () => (await api.get<FeedbackList>('/feedback', { params: f })).data,
    placeholderData: keepPreviousData,
  });

export const useLeaderboard = (month?: string) =>
  useQuery({
    queryKey: ['leaderboard', month ?? null],
    queryFn: async () =>
      (
        await api.get<Leaderboard>('/leaderboard/vendors', {
          params: month ? { month } : undefined,
        })
      ).data,
  });
