import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { readProblem } from '@/features/registers/api';

/** One feature flag (`GET /feature-flags`). `locked` = Phase 2 or 3 and not licensed: shown greyed, never switchable. */
export interface FeatureFlag {
  id: string;
  settingKey: string;
  /** Field of an object setting that holds the switch; null when the setting itself is the switch. */
  field: string | null;
  phase: 1 | 2 | 3;
  story: string;
  enabled: boolean;
  default: boolean;
  overridden: boolean;
  locked: boolean;
}

export interface ScopeRequest {
  id: string;
  number: number;
  title: string;
  description: string;
  status: 'OPEN' | 'CLOSED';
  requesterName: string;
  createdAt: string;
  closedAt: string | null;
  closeNote: string | null;
}

export interface ScopeFilters {
  q?: string;
  status?: 'OPEN' | 'CLOSED';
}

export const flagKeys = {
  flags: ['feature-flags'] as const,
  scope: (p: object) => ['scope-requests', p] as const,
};

export const useFeatureFlags = () =>
  useQuery({
    queryKey: flagKeys.flags,
    queryFn: async () => (await api.get<{ data: FeatureFlag[] }>('/feature-flags')).data,
  });

export function useToggleFlag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; enabled: boolean }) =>
      (await api.patch<FeatureFlag>(`/feature-flags/${v.id}`, { enabled: v.enabled })).data,
    onSettled: () => void qc.invalidateQueries({ queryKey: flagKeys.flags }),
  });
}

export const useScopeRequests = (p: { page: number; pageSize: number } & ScopeFilters) =>
  useQuery({
    queryKey: flagKeys.scope(p),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<{
          data: ScopeRequest[];
          meta: { page: number; pageSize: number; total: number; totalPages: number };
        }>('/scope-requests', { params: p })
      ).data,
  });

export async function createScopeRequest(body: { title: string; description: string }) {
  return (await api.post<ScopeRequest>('/scope-requests', body)).data;
}

export async function closeScopeRequest(id: string, note?: string) {
  return (await api.post<ScopeRequest>(`/scope-requests/${id}/close`, { note })).data;
}

/** Downloads the Excel file for the project team (audited by the server). */
export async function downloadScopeRequests(
  f: ScopeFilters,
  onProgress?: (pct: number | null) => void,
): Promise<{ rows: number | null; file: string }> {
  try {
    const res = await api.get<Blob>('/scope-requests/export', {
      params: f,
      responseType: 'blob',
      timeout: 120_000,
      onDownloadProgress: (e) =>
        onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : null),
    });
    const m = /filename="?([^";]+)"?/i.exec(String(res.headers['content-disposition'] ?? ''));
    const file = m?.[1] ?? 'atol-scope-requests.xlsx';
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    const rows = Number(res.headers['x-export-rows']);
    return { rows: Number.isFinite(rows) ? rows : null, file };
  } catch (e) {
    throw await readProblem(e);
  }
}
