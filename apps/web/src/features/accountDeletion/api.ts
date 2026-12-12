import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/axios';

export type DeletionStatus = 'REQUESTED' | 'CANCELLED' | 'COMPLETED' | 'REJECTED';

export interface DeletionRequest {
  id: string;
  status: DeletionStatus;
  reason: string | null;
  requestedAt: string;
  processedAt: string | null;
  /** requestedAt + 30 days (D-112). */
  dueBy: string;
  note: string | null;
  user: {
    id: string;
    type: 'STAFF' | 'VENDOR';
    name: string;
    mobile: string | null;
    email: string | null;
    status: string;
  };
}

export interface DeletionPage {
  data: DeletionRequest[];
  meta?: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface DeletionListParams {
  status?: DeletionStatus;
  page: number;
  pageSize: number;
}

const KEY = ['account-deletion-requests'] as const;

/** GET /admin/account-deletion-requests (doc 03). */
export function useDeletionRequests(params: DeletionListParams) {
  return useQuery({
    queryKey: [...KEY, params],
    queryFn: async () =>
      (await api.get<DeletionPage>('/admin/account-deletion-requests', { params })).data,
    placeholderData: keepPreviousData,
  });
}

/** POST /admin/account-deletion-requests/:id/complete | /reject {note}. */
export function useProcessDeletion(action: 'complete' | 'reject') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, note }: { id: string; note?: string }) =>
      (await api.post(`/admin/account-deletion-requests/${id}/${action}`, { note })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
