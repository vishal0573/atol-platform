import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { readProblem } from '@/features/registers/api';

/** One row of the report: fired ladder levels of one branch at one level (`GET /escalations/sla-report`). */
export interface SlaGroup {
  branchId: string;
  branchName: string;
  zoneId: string;
  level: number;
  count: number;
  avgDelayMin: number;
  pausedMin: number;
}

export interface SlaItem {
  escalationId: string;
  level: number;
  reason: string;
  firedAt: string;
  taskId: string;
  taskType: string;
  branchId: string;
  enquiryId: string | null;
  placementId: string | null;
  delayMin: number;
}

export interface SlaReport {
  period: { from: string; to: string };
  /** OWN = only tasks assigned to or backed up by the caller (Ops, Marketing). */
  scope: 'OWN' | 'SCOPE';
  totals: { count: number; branches: number };
  data: SlaGroup[];
  items: SlaItem[];
}

export interface SlaFilters {
  from: string;
  to: string;
  zoneId?: string;
  branchId?: string;
  level?: number;
}

export const SLA_LEVELS = [1, 2, 3, 4] as const;

const params = (f: SlaFilters) => ({
  from: f.from,
  to: f.to,
  zoneId: f.zoneId,
  branchId: f.branchId,
  level: f.level,
});

export const slaKeys = { report: (f: SlaFilters) => ['sla-report', f] as const };

export const useSlaReport = (f: SlaFilters) =>
  useQuery({
    queryKey: slaKeys.report(f),
    queryFn: async () =>
      (await api.get<SlaReport>('/escalations/sla-report', { params: params(f) })).data,
  });

const fileName = (header: unknown, fallback: string) => {
  const m = /filename="?([^";]+)"?/i.exec(String(header ?? ''));
  return m?.[1] ?? fallback;
};

/** Downloads the Excel file through the report export route (`reports.export`, audited by the server). */
export async function downloadSlaReport(
  f: SlaFilters,
  onProgress?: (pct: number | null) => void,
): Promise<{ rows: number | null; file: string }> {
  try {
    const res = await api.get<Blob>('/reports/sla/export', {
      params: params(f),
      responseType: 'blob',
      timeout: 120_000,
      onDownloadProgress: (e) =>
        onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : null),
    });
    const file = fileName(res.headers['content-disposition'], 'atol-sla-report.xlsx');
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
