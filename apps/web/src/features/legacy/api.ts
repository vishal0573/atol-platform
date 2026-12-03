import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';

export const SYNC_STATUSES = ['OK', 'PARTIAL', 'FAILED', 'RUNNING', 'RETRYING'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];
export type LegacyMode = 'off' | 'api' | 'file';

export interface SyncLog {
  id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  mode: 'API' | 'FILE';
  entity: string;
  status: SyncStatus;
  recordsTotal: number;
  recordsOk: number;
  recordsFailed: number;
  fileName: string | null;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  trigger: string;
  attempt: number;
  maxAttempts: number;
  retryOfId: string | null;
  nextRetryAt: string | null;
  errors: { ref: string; code: string; message: string }[] | null;
}

export interface AccessLog {
  id: string;
  at: string;
  kind: string;
  outcome: 'OK' | 'REJECTED';
  reason: string | null;
  ip: string | null;
  tokenHint: string | null;
}

export interface EntityStatus {
  entity: string;
  direction: 'INBOUND' | 'OUTBOUND';
  lastStatus: SyncStatus | null;
  lastRunAt: string | null;
  lastError: string | null;
  lastOkAt: string | null;
  failed24h: number;
}

export interface LegacyStatus {
  mode: LegacyMode;
  enabled: boolean;
  apiConfigured: boolean;
  balanceSync: { lastSyncAt: string | null; stale: boolean; staleAfterHours: number };
  entities: EntityStatus[];
  tokens: { issued: number; consumed: number; closed: number; rejected24h: number };
}

export interface OutstandingRow {
  id: string;
  name: string;
  code: string | null;
  available: boolean;
  outstandingPaise: number | null;
  syncedAt: string | null;
  stale: boolean;
}
export type OutstandingPage = Paged<OutstandingRow> & { staleAfterHours: number };

export const legacyKeys = {
  all: ['legacy'] as const,
  status: ['legacy', 'status'] as const,
  logs: (p: object) => ['legacy', 'sync-logs', p] as const,
  access: (p: object) => ['legacy', 'access-logs', p] as const,
  outstanding: (p: object) => ['legacy', 'outstanding', p] as const,
};

export const useLegacyStatus = () =>
  useQuery({
    queryKey: legacyKeys.status,
    queryFn: async () => (await api.get<LegacyStatus>('/integration/legacy/status')).data,
    refetchInterval: 60_000,
  });

export const useSyncLogs = (p: {
  page: number;
  pageSize: number;
  status?: string;
  entity?: string;
}) =>
  useQuery({
    queryKey: legacyKeys.logs(p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<Paged<SyncLog>>('/integration/legacy/sync-logs', { params: p })).data,
  });

export const useAccessLogs = (p: { page: number; pageSize: number; outcome?: string }) =>
  useQuery({
    queryKey: legacyKeys.access(p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<Paged<AccessLog>>('/integration/legacy/access-logs', { params: p })).data,
  });

export const useOutstanding = (
  p: { page: number; pageSize: number; q?: string; stale?: boolean },
  enabled: boolean,
) =>
  useQuery({
    queryKey: legacyKeys.outstanding(p),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<OutstandingPage>('/integration/legacy/outstanding', { params: p })).data,
  });
