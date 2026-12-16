import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';

export const APPROVAL_TYPES = [
  'VENDOR_ONBOARD',
  'BLACKLIST',
  'BLACKLIST_LIFT',
  'DEADLINE_EXTENSION',
  'COSTLIER_SELECTION',
  'CHANGE_REQUEST',
] as const;
export type ApprovalType = (typeof APPROVAL_TYPES)[number];

/** One item of `GET /approvals/pending`: the decision endpoints come from the server (relative to /api/v1). */
export interface PendingApproval {
  key: string;
  type: ApprovalType;
  entityId: string;
  title: string;
  subtype: string | null;
  requestedByName: string | null;
  requestedAt: string;
  note: string | null;
  approvePath: string;
  rejectPath: string;
  reasonRequiredOnReject: boolean;
  detail?: {
    requirementNumber?: string;
    variancePct?: number;
    totalPaise?: number;
    lowestPaise?: number;
    /** Costlier selection: what it was compared with. Older requests have no basis (cheapest quote). */
    basis?: 'CHEAPEST_QUOTE' | 'LAST_PLACED' | 'BOTH';
    lastPlacedPaise?: number;
    lastPlacedAt?: string;
    lastPlacedVariancePct?: number;
    requestedDeadlineAt?: string;
    previousDeadlineAt?: string;
    extraMin?: number;
    /** Change requests: what is proposed against what is in force now (recomputed by the server). */
    kind?: string;
    diff?: { field: string; before?: unknown; after?: unknown }[];
    op?: string;
    stale?: string;
    /** Claimed by a decider and never applied; `stuck` once that is more than 10 minutes ago. */
    claimedSince?: string;
    stuck?: boolean;
  };
}

/** `meta.truncated`: the mixed list read only the newest `limit` rows of some source (a type filter pages all of one kind). */
export type PendingPage = Paged<PendingApproval> & {
  meta?: { truncated?: boolean; limit?: number };
};

export const approvalKeys = {
  all: ['approvals'] as const,
  pending: (page: number, type?: ApprovalType) => ['approvals', 'pending', page, type] as const,
};

export const usePendingApprovals = (page: number, type?: ApprovalType) =>
  useQuery({
    queryKey: approvalKeys.pending(page, type),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<PendingPage>('/approvals/pending', {
          params: { page, pageSize: 25, type },
        })
      ).data,
  });

/** One row of `GET /approvals/mine`: my own request and what became of it. */
export interface MyRequest {
  id: string;
  type: ApprovalType;
  entityType: string;
  entityId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string | null;
  decisionNote: string | null;
  requestedAt: string;
  decidedAt: string | null;
  /** Change requests: the record and the proposed change as sent. */
  title: string | null;
  detail: { kind: string; diff: { field: string; before?: unknown; after?: unknown }[] } | null;
}

export const useMyRequests = () =>
  useQuery({
    queryKey: [...approvalKeys.all, 'mine'],
    queryFn: async () => ({ data: (await api.get<MyRequest[]>('/approvals/mine')).data }),
  });
