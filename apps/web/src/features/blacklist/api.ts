import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { fetchPage, type ListParams } from '@/features/masters/api';

export const ENTITY_TYPES = ['VENDOR', 'OWNER', 'VEHICLE', 'DRIVER'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];
/** Types a request can be raised for (an owner is a vendor record). */
export const REQUEST_ENTITY_TYPES = ['VENDOR', 'VEHICLE', 'DRIVER'] as const;
export const KINDS = ['BLACKLIST', 'SUSPENSION'] as const;
export type Kind = (typeof KINDS)[number];
export const STATUSES = [
  'REQUESTED',
  'APPROVED_SCHEDULED',
  'ACTIVE',
  'REINSTATEMENT_REQUESTED',
  'REINSTATED',
  'REJECTED',
  'EXPIRED',
] as const;
export type BlacklistStatus = (typeof STATUSES)[number];

/** Longest suspension the API accepts (M11 US-M11-07). */
export const MAX_SUSPENSION_DAYS = 180;

export interface BlacklistEntry {
  id: string;
  entityType: EntityType;
  entityId: string;
  entityLabel: string | null;
  kind: Kind;
  status: BlacklistStatus;
  reason: { id: string; code: string; label: string; labelHi: string | null };
  remarks: string | null;
  effectiveFrom: string;
  until: string | null;
  reviewOn: string | null;
  active: boolean;
  requestedBy: { id: string; name: string };
  approvedBy: { id: string; name: string } | null;
  createdAt: string;
}

export interface ApprovalRow {
  id: string;
  type: 'BLACKLIST' | 'BLACKLIST_LIFT' | string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  requestedBy: { id: string; name: string };
  approver: { id: string; name: string } | null;
}

export interface BlacklistDetail extends BlacklistEntry {
  approvals: ApprovalRow[];
}

/** Key of the master status table (`status.blacklist_entry.<key>`). Active splits by kind. */
export function entryStatusKey(e: Pick<BlacklistEntry, 'status' | 'kind'>): string {
  if (e.status === 'ACTIVE')
    return e.kind === 'SUSPENSION' ? 'active_suspension' : 'active_blacklist';
  return e.status.toLowerCase();
}

export const blKeys = {
  all: ['blacklist'] as const,
  list: (p: ListParams) => ['blacklist', 'list', p] as const,
  detail: (id: string) => ['blacklist', 'detail', id] as const,
  check: (type: string, id: string) => ['blacklist', 'check', type, id] as const,
};

export const useBlacklistList = (p: ListParams) =>
  useQuery({
    queryKey: blKeys.list(p),
    placeholderData: keepPreviousData,
    queryFn: () => fetchPage<BlacklistEntry>('/blacklist', p),
  });

export const useBlacklistEntry = (id: string | null) =>
  useQuery({
    queryKey: blKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await api.get<BlacklistDetail>(`/blacklist/${id}`)).data,
  });

export const useBlacklistCheck = (entityType: EntityType, entityId: string | undefined) =>
  useQuery({
    queryKey: blKeys.check(entityType, entityId ?? ''),
    enabled: !!entityId,
    staleTime: 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (
        await api.get<{ blocked: boolean; entryId?: string }>('/blacklist/check', {
          params: { entityType, entityId },
        })
      ).data,
  });
