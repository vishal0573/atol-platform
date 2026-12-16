import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';
import { api } from '@/api/axios';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { absoluteLink } from '@/features/documents/api';
import { fetchPage, type ListParams, type Page } from '@/features/masters/api';
import type { CargoClass, LoadType } from './cargo';

export const ENQUIRY_TYPES = ['SINGLE', 'MULTIPLE', 'RFQ', 'CONTRACT'] as const;
export type EnquiryType = (typeof ENQUIRY_TYPES)[number];
export const PRIORITIES = ['NORMAL', 'URGENT', 'CRITICAL'] as const;
export type Priority = (typeof PRIORITIES)[number];
export const DURATIONS = ['IMMEDIATE', 'M3', 'M6', 'M12', 'CUSTOM'] as const;
export type Duration = (typeof DURATIONS)[number];

export const ENQUIRY_STATUSES = [
  'DRAFT',
  'SCHEDULED',
  'POSTED',
  'QUOTING',
  'PAUSED',
  'UNDER_EVALUATION',
  'RATE_SENT_TO_CLIENT',
  'RATE_NOT_UPDATED',
  'CONVERTED',
  'CLOSED_WON',
  'CLOSED_LOST',
  'CLOSED_NO_RESPONSE',
  'EXPIRED',
  'CANCELLED',
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

/** API status -> key of the master status table (`status.enquiry.<key>`). */
export function enquiryStatusKey(s: EnquiryStatus): string {
  return s === 'RATE_SENT_TO_CLIENT' ? 'rate_sent' : s.toLowerCase();
}

export interface Ref {
  id: string;
  name: string;
}

export interface EnquiryLine {
  id: string;
  lineNo: number;
  routeId: string;
  vehicleTypeId: string;
  qty: number;
  material: string | null;
  weightT: number | string | null;
  loadType: LoadType;
  cargoClass: CargoClass;
  cargoLengthFt: number | string | null;
  cargoWidthFt: number | string | null;
  cargoHeightFt: number | string | null;
  loadingAt: string | null;
  specialNeeds: string | null;
  /** Confidential (client_rate): absent when the server removed it. */
  targetRatePaise?: number | null;
  route: { id: string; origin: Ref; destination: Ref };
  vehicleType: { id: string; name: string; category: string };
  convertedQty: number;
  remainingQty: number;
}

export interface EnquiryAttachment {
  id: string;
  fileName: string;
  mime: string;
  sizeBytes: number;
}

export interface PlacementRef {
  id: string;
  number: string;
  status: string;
  qtyRequired: number;
  enquiryLineId: string | null;
}

export interface Enquiry {
  id: string;
  number: string;
  type: EnquiryType;
  duration: Duration;
  priority: Priority;
  status: EnquiryStatus;
  clientId: string;
  branchId: string;
  version: number;
  postedAt: string | null;
  scheduledFor: string | null;
  quoteDeadlineAt: string | null;
  rateDueAt: string | null;
  rateSentAt: string | null;
  rateSentChannel: string | null;
  rateSentLate: boolean;
  /** Confidential (client_rate). */
  clientRatePaise?: number | null;
  contractMonths: number | null;
  contractMonthlyQty: number | null;
  contractStartOn: string | null;
  remarks: string | null;
  internalRemarks: string | null;
  outcome: string | null;
  client: Ref;
  clientContact: { id: string; name: string; mobile: string | null } | null;
  branch: Ref;
  owner: Ref;
  rateSentBy: Ref | null;
  reason: { id: string; label: string; labelHi: string | null } | null;
  enquiryLines: EnquiryLine[];
  placements: PlacementRef[];
  totalQty: number;
  convertedQty: number;
  remainingQty: number;
  flags: { rateNotUpdated: boolean; rateSentLate: boolean };
  /** The customer email / RFQ files (the detail endpoint only). */
  attachments?: EnquiryAttachment[];
  /** State machine actions allowed now: the UI shows buttons from this list only. */
  actions: string[];
  createdAt: string;
}

export type Recipient = {
  key: string;
  kind: 'VENDOR' | 'BRANCH' | 'EMPLOYEE';
  label: string;
  channel: string;
  rank: number;
  source?: string;
  reason?: string;
  firm?: string;
  mobile?: string;
  matchTrace?: { reasons?: string[]; approved?: boolean; preferred?: boolean } | null;
};

export interface RecipientPreview {
  dryRun?: boolean;
  recipients: Recipient[];
  ownFleetOffers: { vehicleId: string; reason: string }[];
  warnings: string[];
  vendorsAllowed: boolean;
}

/** A stored recipient (after posting), with delivery status. */
export interface SentRecipient {
  id: string;
  kind: 'VENDOR' | 'BRANCH' | 'EMPLOYEE';
  deliveryStatus: string;
  channel?: string;
  source?: string | null;
  reason?: string | null;
  vendor?: { id: string; firm: string; type: string } | null;
  branch?: { id: string; name: string } | null;
  employee?: { id: string; name: string } | null;
}

export interface TimelineRow {
  id: string;
  action: string;
  reason: string | null;
  actorId: string | null;
  at: string;
  entity?: string;
  before?: unknown;
  after?: unknown;
}

export interface ReasonCode {
  id: string;
  type: string;
  code: string;
  label: string;
  labelHi: string | null;
}

export const demandKeys = {
  enquiries: ['enquiries'] as const,
  enquiryList: (p: ListParams) => ['enquiries', 'list', p] as const,
  enquiry: (id: string) => ['enquiries', 'detail', id] as const,
  timeline: (id: string) => ['enquiries', 'timeline', id] as const,
  recipients: (id: string) => ['enquiries', 'recipients', id] as const,
  placements: ['placements'] as const,
};

/** Poll as a fallback while the live socket is down (see live.ts). */
export const POLL_MS = 60_000;

export const useEnquiryList = (p: ListParams, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: demandKeys.enquiryList(p),
    queryFn: () => fetchPage<Enquiry>('/enquiries', p),
    placeholderData: keepPreviousData,
    refetchInterval,
  });

export const useEnquiry = (id: string, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: demandKeys.enquiry(id),
    enabled: !!id,
    queryFn: async () => (await api.get<Enquiry>(`/enquiries/${id}`)).data,
    refetchInterval,
  });

export const useEnquiryTimeline = (id: string, enabled = true) =>
  useQuery({
    queryKey: demandKeys.timeline(id),
    enabled,
    queryFn: async () => (await api.get<{ data: TimelineRow[] }>(`/enquiries/${id}/timeline`)).data,
  });

export const useEnquiryRecipients = (id: string, enabled = true) =>
  useQuery({
    queryKey: demandKeys.recipients(id),
    enabled,
    queryFn: async () =>
      (
        await api.get<
          { preview: false; data: SentRecipient[] } | ({ preview: true } & RecipientPreview)
        >(`/enquiries/${id}/recipients`)
      ).data,
  });

/** Row of GET /lookups/*: what a select needs, for any staff user (no masters / org permission). */
export interface LookupItem {
  id: string;
  code: string | null;
  name: string;
  nameHi: string | null;
}

/** Branches the caller may use (their data scope); for filters and pickers. */
export const useBranchLookup = () =>
  useQuery({
    queryKey: ['lookups', 'branches'],
    staleTime: 10 * 60_000,
    meta: { silent: true },
    queryFn: async () => (await fetchPage<LookupItem>('/lookups/branches', { pageSize: 100 })).data,
  });

export const useReasonCodes = (type: string, enabled = true) =>
  useQuery({
    queryKey: ['masters', 'reason-codes', type],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await fetchPage<LookupItem>('/lookups/reason-codes', { type, pageSize: 100 })).data.map(
        (r): ReasonCode => ({
          id: r.id,
          type,
          code: r.code ?? '',
          label: r.name,
          labelHi: r.nameHi,
        }),
      ),
  });

export interface ClientLite {
  id: string;
  name: string;
  code: string | null;
}

export const useClientSearch = (q: string) =>
  useQuery({
    queryKey: ['masters', 'client-options', q],
    staleTime: 60_000,
    queryFn: async () =>
      (await fetchPage<ClientLite>('/clients', {
        q,
        isActive: true,
        pageSize: 20,
      })) as Page<ClientLite>,
    placeholderData: keepPreviousData,
  });

export interface VehicleTypeLite {
  id: string;
  category: string;
  name: string;
  /** Heaviest load class the type carries (D-115). */
  cargoClass?: 'STANDARD' | 'ODC' | 'OVERWEIGHT';
}

export const useVehicleTypes = () =>
  useQuery({
    queryKey: ['masters', 'vehicle-type-options'],
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (await fetchPage<VehicleTypeLite>('/lookups/vehicle-types', { pageSize: 100 })).data,
  });

export interface RouteLite {
  id: string;
  distanceKm: number | string | null;
  origin: Ref & { state?: string };
  destination: Ref & { state?: string };
}

/** The route between two places (routes are a master; there is one per ordered pair). */
export const useRouteBetween = (originId?: string, destinationId?: string) =>
  useQuery({
    queryKey: ['masters', 'route-between', originId, destinationId],
    enabled: !!originId && !!destinationId,
    staleTime: 60_000,
    queryFn: async () =>
      (await fetchPage<RouteLite>('/lookups/routes', { originId, destinationId, pageSize: 1 }))
        .data[0] ?? null,
  });

/** Find or create the route for two places (staff with enquiries.create / placements.create). */
export const useResolveRoute = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { originId: string; destinationId: string }) =>
      (await api.post<RouteLite & { created: boolean }>('/routes/resolve', v)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['masters', 'route-between'] });
    },
  });
};

/** Same rules as the API: PDF, Excel, Word, Outlook mail, JPG, PNG up to 25 MB (the API still sniffs the content). */
export const ATTACHMENT_EXT = [
  '.pdf',
  '.xlsx',
  '.xls',
  '.docx',
  '.msg',
  '.eml',
  '.jpg',
  '.jpeg',
  '.png',
] as const;
export const ATTACHMENT_MAX_MB = 25;

export async function uploadEnquiryAttachment(
  file: File,
  onProgress?: (pct: number) => void,
): Promise<EnquiryAttachment> {
  const fd = new FormData();
  fd.append('file', file);
  return (
    await api.post<EnquiryAttachment>('/enquiries/attachments', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
      onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
    })
  ).data;
}

export async function removeEnquiryAttachment(enquiryId: string, fileId: string): Promise<void> {
  await api.delete(`/enquiries/${enquiryId}/attachments/${fileId}`);
}

/** Asks for a short-lived signed link (scope checked and audited on the server) and returns it as an absolute URL. */
export async function attachmentUrl(enquiryId: string, fileId: string): Promise<string> {
  const { data } = await api.get<{ url: string }>(
    `/enquiries/${enquiryId}/attachments/${fileId}/link`,
  );
  return absoluteLink(data.url);
}

/** Copy previous (US-M03-09): a new DRAFT with everything except dates, status and quotes. */
export const useCopyEnquiry = () =>
  useIdempotentMutation<string, Enquiry>({
    mutationFn: async (id, config) =>
      (await api.post<Enquiry>(`/enquiries/${id}/copy`, {}, config)).data,
    invalidate: [demandKeys.enquiries as unknown as string[]],
  });

export interface DuplicateHit {
  id: string;
  number: string;
  status: EnquiryStatus;
  owner: Ref;
}

export const useDuplicateCheck = (input: {
  clientId?: string;
  routeId?: string;
  vehicleTypeId?: string;
  date?: string;
}) => {
  const ready = !!(input.clientId && input.routeId && input.vehicleTypeId && input.date);
  return useQuery({
    queryKey: ['enquiries', 'duplicate-check', input],
    enabled: ready,
    staleTime: 30_000,
    queryFn: async () =>
      (await api.post<{ data: DuplicateHit[] }>('/enquiries/duplicate-check', input)).data.data,
  });
};

/** `If-Match` header for versioned writes (409 VERSION_CONFLICT otherwise). */
export const ifMatch = (version: number, config: AxiosRequestConfig = {}): AxiosRequestConfig => ({
  ...config,
  headers: { ...(config.headers ?? {}), 'If-Match': String(version) },
});

export const toPaise = (rupees: number | null | undefined): number | undefined =>
  rupees === null || rupees === undefined ? undefined : Math.round(rupees * 100);
