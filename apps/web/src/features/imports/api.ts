import { isProblemDetails } from '@atol/shared';
import { api } from '@/api/axios';
import { AppError } from '@/api/problem';

export const IMPORT_STATUSES = [
  'UPLOADED',
  'VALIDATED',
  'APPROVED',
  'COMMITTED',
  'FAILED',
  'REJECTED',
] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/** Same limits as the API (M15 US-M15-01). */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_EXTENSIONS = ['.xlsx', '.csv'] as const;

export interface ImportColumn {
  key: string;
  required: boolean;
  example: string;
  allowed?: string[];
}

export interface ImportType {
  type: string;
  loadOrder: number;
  permission: string;
  columns: ImportColumn[];
  ready: boolean;
  /** Slugs of the masters that must be loaded first. */
  missingPrerequisites: string[];
  lastCommitted: { id: string; committedAt: string | null; validRows: number } | null;
}

export interface RowIssue {
  row: number;
  column?: string;
  code: string;
  params?: Record<string, unknown>;
  /** Localised by the API with the user's profile language; the UI prefers its own text per code. */
  message: string;
  hint: string;
}

export interface PreviewRow {
  row: number;
  status: 'VALID' | 'DUPLICATE' | 'ERROR';
  values: Record<string, string>;
  duplicateOf?: { id: string; label: string };
}

export interface ImportBatch {
  id: string;
  type: string;
  status: ImportStatus;
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  warningCount: number;
  errorFileId: string | null;
  canApprove: boolean;
  committedAt: string | null;
  createdAt: string;
  sameFileCommittedBefore: { batchId: string; committedAt: string | null } | null;
  prerequisitesSkipped: string | null;
  result: { created: number; updated: number; skipped: number; onDuplicate: string } | null;
  failure: string | null;
  columns: string[];
  preview: PreviewRow[];
  errors: RowIssue[];
  warnings: RowIssue[];
}

export interface ImportHistoryItem {
  id: string;
  type: string;
  status: ImportStatus;
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  errorFileId: string | null;
  committedAt: string | null;
  createdAt: string;
}

export const fetchImportTypes = async (): Promise<ImportType[]> =>
  (await api.get<ImportType[]>('/imports/types')).data;

export const fetchImport = async (id: string): Promise<ImportBatch> =>
  (await api.get<ImportBatch>(`/imports/${id}`)).data;

export async function uploadImport(
  type: string,
  file: File,
  skipPrerequisiteReason: string | undefined,
  onProgress?: (percent: number) => void,
): Promise<ImportBatch> {
  const body = new FormData();
  body.append('file', file);
  if (skipPrerequisiteReason) body.append('skipPrerequisiteReason', skipPrerequisiteReason);
  const res = await api.post<ImportBatch>(`/imports/${type}`, body, {
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    timeout: 120_000,
    onUploadProgress: (e) => {
      if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100));
    },
  });
  return res.data;
}

export const approveImport = async (
  id: string,
  onDuplicate: 'skip' | 'update',
): Promise<ImportBatch> =>
  (
    await api.post<ImportBatch>(
      `/imports/${id}/approve`,
      { onDuplicate },
      { headers: { 'Idempotency-Key': crypto.randomUUID() }, timeout: 300_000 },
    )
  ).data;

export const rejectImport = async (id: string): Promise<ImportBatch> =>
  (
    await api.post<ImportBatch>(
      `/imports/${id}/reject`,
      {},
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )
  ).data;

/** Download a binary endpoint (template, error workbook). Problem bodies come back as blobs: decode them. */
export async function downloadFile(
  url: string,
  fallbackName: string,
  params?: Record<string, unknown>,
): Promise<{ rows: number; capped: boolean }> {
  const res = await api.get<Blob>(url, {
    params,
    responseType: 'blob',
    validateStatus: () => true,
  });
  if (res.status >= 400) {
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(await res.data.text());
    } catch {
      /* not a problem body */
    }
    if (isProblemDetails(parsed))
      throw new AppError({
        status: parsed.status,
        code: parsed.code,
        detail: parsed.detail,
        requestId: parsed.requestId,
        fieldErrors: parsed.errors,
      });
    throw new AppError({
      status: res.status,
      code: res.status >= 500 ? 'INTERNAL_ERROR' : 'UNKNOWN',
    });
  }
  const cd = String(res.headers['content-disposition'] ?? '');
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallbackName;
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return {
    rows: Number(res.headers['x-export-rows'] ?? 0),
    capped: res.headers['x-export-capped'] === 'true',
  };
}
