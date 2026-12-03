import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { PageMeta } from '@/components/AdminTable';

export const FOLLOWUP_KINDS = ['CALLBACK', 'PROMISED_RATE', 'CONTRACT_RENEWAL', 'OTHER'] as const;
export type FollowUpKind = (typeof FOLLOWUP_KINDS)[number];
export const FOLLOWUP_STATUSES = ['OPEN', 'DONE', 'MISSED', 'CANCELLED'] as const;
export type FollowUpStatus = (typeof FOLLOWUP_STATUSES)[number];

export interface FollowUp {
  id: string;
  kind: FollowUpKind;
  status: FollowUpStatus;
  dueAt: string;
  note: string | null;
  source: string;
  owner: { id: string; name: string };
  client: { id: string; name: string } | null;
  enquiry: { id: string; number: string } | null;
  completedAt: string | null;
}

export interface FollowUpParams {
  from: string;
  to: string;
  mine?: boolean;
  status?: FollowUpStatus;
  kind?: FollowUpKind;
  page: number;
  pageSize: number;
}

export const fuKeys = {
  all: ['followups'] as const,
  list: (p: FollowUpParams) => ['followups', 'list', p] as const,
  one: (id: string) => ['followups', 'one', id] as const,
};

export const useFollowUps = (p: FollowUpParams) =>
  useQuery({
    queryKey: fuKeys.list(p),
    queryFn: async () =>
      (await api.get<{ data: FollowUp[]; meta: PageMeta }>('/follow-ups', { params: p })).data,
    placeholderData: keepPreviousData,
  });

export const useFollowUp = (id: string | undefined) =>
  useQuery({
    queryKey: fuKeys.one(id ?? ''),
    enabled: !!id,
    meta: { silent: true },
    queryFn: async () => (await api.get<FollowUp>(`/follow-ups/${id}`)).data,
  });
