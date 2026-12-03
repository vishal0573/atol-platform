import { keepPreviousData, useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { api, API_BASE_URL } from '@/api/axios';
import type { PageMeta } from '@/components/AdminTable';

export const DOC_TYPES = [
  'RC',
  'INSURANCE',
  'PUC',
  'FITNESS',
  'PERMIT',
  'DL',
  'PAN',
  'GST',
  'AGREEMENT',
  'KYC',
  'OTHER',
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface DocumentRow {
  id: string;
  title: string;
  docType: DocType;
  vendorId: string | null;
  clientId: string | null;
  branchId: string | null;
  expiresOn: string | null;
  archivedAt: string | null;
  createdAt: string;
  file: { fileName: string; mime: string; sizeBytes: number };
}

export interface SignedLink {
  url: string;
  expiresAt: string;
  expiresInSec: number;
}

export interface DocFilters {
  docType?: DocType;
  vendorId?: string;
  clientId?: string;
  expiringInDays?: number;
  includeArchived?: boolean;
}

export const docKeys = {
  all: ['documents'] as const,
  list: (p: object) => ['documents', 'list', p] as const,
  detail: (id: string) => ['documents', 'detail', id] as const,
};

/** Mirror of the API limits (docs.limits maxMb default 10; types sniffed by content on the server). */
export const DOC_MAX_MB = 10;
export const DOC_EXT = ['.pdf', '.jpg', '.jpeg', '.png', '.xlsx'] as const;

export const useDocuments = (p: DocFilters & { page: number; pageSize: number }) =>
  useQuery({
    queryKey: docKeys.list(p),
    queryFn: async () =>
      (await api.get<{ data: DocumentRow[]; meta: PageMeta }>('/documents', { params: p })).data,
    placeholderData: keepPreviousData,
  });

export const useDocument = (id: string | undefined) =>
  useQuery({
    queryKey: docKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await api.get<DocumentRow>(`/documents/${id}`)).data,
  });

/** The API sends a path (`/api/v1/files/signed/<token>`); make it absolute against the API origin. */
export function absoluteLink(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const origin = /^https?:\/\//i.test(API_BASE_URL)
    ? new URL(API_BASE_URL).origin
    : window.location.origin;
  return new URL(path, origin).toString();
}

/** Days until expiry: negative = expired; null = no expiry date. */
export function daysToExpiry(expiresOn: string | null): number | null {
  if (!expiresOn) return null;
  return dayjs(expiresOn).startOf('day').diff(dayjs().startOf('day'), 'day');
}
