import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { api } from '@/api/axios';
import { toAppError, type AppError } from '@/api/problem';
import type { Paged } from '@/components/AdminTable';

export const REGISTER_NAMES = [
  'enquiries',
  'placements',
  'failed-placements',
  'lost-business',
  'quotes',
] as const;
export type RegisterName = (typeof REGISTER_NAMES)[number];
export const isRegisterName = (v: string | undefined): v is RegisterName =>
  (REGISTER_NAMES as readonly string[]).includes(v ?? '');

export type ColType = 'text' | 'int' | 'money' | 'datetime' | 'bool';
export interface RegisterColumnDef {
  key: string;
  type: ColType;
}
export type RegisterRow = Record<string, unknown>;
export interface RegisterPage extends Paged<RegisterRow> {
  columns: RegisterColumnDef[];
}

/** URL / API filter names (the same for the dashboard drill-downs). */
export const FILTER_KEYS = [
  'from',
  'to',
  'branchId',
  'regionId',
  'zoneId',
  'ownerId',
  'creatorId',
  'clientId',
  'routeId',
  'vehicleTypeId',
  'vendorId',
  'reasonId',
  'reasonCode',
  'status',
  'type',
  'excludeTypes',
  'outcome',
  'stage',
  'q',
  'flagged',
  'overdue',
  'source',
] as const;

export function filtersFromUrl(v: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of FILTER_KEYS) if (v[k]) out[k] = v[k] as string;
  return out;
}

export const registerKeys = { list: (name: string, p: object) => ['registers', name, p] as const };

export const useRegister = (
  name: RegisterName,
  filters: Record<string, string>,
  page: number,
  pageSize = 25,
) =>
  useQuery({
    queryKey: registerKeys.list(name, { ...filters, page, pageSize }),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<RegisterPage>(`/registers/${name}`, {
          params: { ...filters, page, pageSize },
        })
      ).data,
  });

/** Problem body of a failed blob download (the server answers JSON even when we asked for a file). */
export async function readProblem(e: unknown): Promise<AppError> {
  if (e instanceof AxiosError && e.response?.data instanceof Blob) {
    try {
      e.response.data = JSON.parse(await e.response.data.text());
    } catch {
      /* not JSON: falls through to the generic mapping */
    }
  }
  return toAppError(e);
}

function fileName(h: unknown, fallback: string): string {
  const m = /filename="?([^";]+)"?/i.exec(typeof h === 'string' ? h : '');
  return m?.[1] ?? fallback;
}

/** Downloads the filtered register (xlsx / csv). Reports progress 0-100 when the server sends a length. */
export async function downloadRegister(
  name: RegisterName,
  filters: Record<string, string>,
  format: 'xlsx' | 'csv',
  onProgress?: (pct: number | null) => void,
): Promise<{ rows: number | null; file: string }> {
  try {
    const res = await api.get<Blob>(`/registers/${name}/export`, {
      params: { ...filters, format },
      responseType: 'blob',
      timeout: 120_000,
      onDownloadProgress: (e) =>
        onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : null),
    });
    const file = fileName(res.headers['content-disposition'], `${name}.${format}`);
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
