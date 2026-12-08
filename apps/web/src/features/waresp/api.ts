import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { readProblem } from '@/features/registers/api';

export interface ResponseRow {
  conversations: number;
  replied: number;
  withinTimer: number;
  unanswered: number;
  medianFirstReplyMin: number | null;
  pctWithinTimer: number | null;
}
export interface PersonRow extends ResponseRow {
  personId: string | null;
  name: string | null;
}
export interface BranchRow extends ResponseRow {
  branchId: string | null;
  name: string | null;
}
export interface WaResponseReport {
  period: { from: string; to: string };
  totals: ResponseRow;
  byPerson: PersonRow[];
  byBranch: BranchRow[];
}

export const METRICS = ['all', 'within', 'late', 'replied', 'unanswered'] as const;
export type Metric = (typeof METRICS)[number];
export type Outcome = 'WITHIN' | 'LATE' | 'UNANSWERED' | 'CLOSED';

export interface ConversationRow {
  id: string;
  vendorFirm: string | null;
  contactName: string | null;
  contactPhoneMasked: string;
  status: string;
  branch: { id: string; name: string } | null;
  assignedTo: { id: string; name: string } | null;
  startedAt: string;
  firstResponseDueAt: string;
  firstRespondedAt: string | null;
  replyMin: number | null;
  outcome: Outcome;
}
export interface ConversationPage {
  data: ConversationRow[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

/** Period (IST days), branch filter and the drill-down selection; all of it lives in the URL. */
export interface WaFilters {
  from: string;
  to: string;
  branchId?: string;
  metric?: Metric;
  person?: string;
  branch?: string;
  page: number;
}

const base = (f: WaFilters) => ({ from: f.from, to: f.to, branchId: f.branchId });
const drill = (f: WaFilters) => ({
  ...base(f),
  metric: f.metric,
  person: f.person,
  branch: f.branch,
});

export const waRespKeys = {
  report: (f: WaFilters) => ['wa-response', base(f)] as const,
  list: (f: WaFilters) => ['wa-response-list', drill(f), f.page] as const,
};

export const useWaResponse = (f: WaFilters) =>
  useQuery({
    queryKey: waRespKeys.report(f),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await api.get<WaResponseReport>('/reports/wa-response', { params: base(f) })).data,
  });

export const useWaConversations = (f: WaFilters) =>
  useQuery({
    queryKey: waRespKeys.list(f),
    enabled: !!f.metric,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<ConversationPage>('/reports/wa-response/conversations', {
          params: { ...drill(f), page: f.page, pageSize: 25 },
        })
      ).data,
  });

const fileName = (header: unknown, fallback: string) => {
  const m = /filename="?([^";]+)"?/i.exec(String(header ?? ''));
  return m?.[1] ?? fallback;
};

/** Downloads an Excel report through the audited export routes (`reports.export`). */
export async function downloadXlsx(
  path: string,
  params: Record<string, unknown>,
  fallback: string,
  onProgress?: (pct: number | null) => void,
): Promise<{ rows: number | null; file: string }> {
  try {
    const res = await api.get<Blob>(path, {
      params,
      responseType: 'blob',
      timeout: 120_000,
      onDownloadProgress: (e) =>
        onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : null),
    });
    const file = fileName(res.headers['content-disposition'], fallback);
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

export const downloadWaResponse = (f: WaFilters, onProgress?: (pct: number | null) => void) =>
  downloadXlsx('/reports/wa-response/export', drill(f), 'atol-whatsapp-response.xlsx', onProgress);
