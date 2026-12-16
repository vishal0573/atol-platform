import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { CargoClass, LoadType } from '@/features/enquiries/cargo';
import { fetchPage, type ListParams } from '@/features/masters/api';
import {
  demandKeys,
  type Priority,
  type Recipient,
  type RecipientPreview,
  type Ref,
  type SentRecipient,
  type TimelineRow,
} from '@/features/enquiries/api';

export const PLACEMENT_STATUSES = [
  'DRAFT',
  'POSTED',
  'QUOTES_RECEIVED',
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
  'FULLY_PLACED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;
export type PlacementStatus = (typeof PLACEMENT_STATUSES)[number];

export const ALLOCATION_SOURCES = ['OWN_FLEET', 'OWNER', 'BROKER', 'BROKER_OWNER'] as const;
export type AllocationSource = (typeof ALLOCATION_SOURCES)[number];

export type AllocationStatus =
  'PENDING' | 'SELECTED' | 'CONFIRMED' | 'COMPLETED' | 'BACKED_OUT' | 'CANCELLED';

export interface Allocation {
  id: string;
  lineNo: number;
  source: AllocationSource;
  vendorId: string | null;
  vehicleId: string | null;
  status: AllocationStatus;
  vehicleRegNo: string | null;
  driverName: string | null;
  driverMobile: string | null;
  reportingAt: string | null;
  detailsReceived: boolean;
  vendor: { id: string; firm: string; type: string } | null;
  /** Vendor (buy) rate: absent when the user may not see rates. */
  ratePaise?: number | null;
}

export interface Quantities {
  required: number;
  confirmed: number;
  selected: number;
  completed: number;
  pending: number;
  consistent: boolean;
}

export interface Placement {
  id: string;
  number: string;
  status: PlacementStatus;
  priority: Priority;
  overdue: boolean;
  qtyRequired: number;
  loadingAt: string;
  loadingPoint: string | null;
  unloadingPoint: string | null;
  loadType: LoadType;
  cargoClass: CargoClass;
  cargoLengthFt: number | string | null;
  cargoWidthFt: number | string | null;
  cargoHeightFt: number | string | null;
  cargoWeightT: number | string | null;
  quoteDeadlineAt: string | null;
  deadlineAt: string;
  remarks: string | null;
  internalRemarks: string | null;
  version: number;
  clientId: string;
  routeId: string;
  vehicleTypeId: string;
  /** Confidential (client_rate): absent when removed by the server. */
  clientRatePaise?: number | null;
  client: Ref;
  branch: Ref;
  owner: Ref;
  route: { id: string; origin: Ref; destination: Ref };
  vehicleType: { id: string; name: string; category: string };
  reason: { id: string; label: string; labelHi: string | null; type: string } | null;
  enquiry: { id: string; number: string; type: string } | null;
  source: 'ENQUIRY' | 'DIRECT';
  quantities: Quantities;
  outcome: string | null;
  actions: string[];
  allocations: Allocation[];
}

export const placementStatusKey = (s: PlacementStatus): string => s.toLowerCase();

export const usePlacementList = (p: ListParams, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: ['placements', 'list', p],
    queryFn: () => fetchPage<Placement>('/placements', p),
    placeholderData: keepPreviousData,
    refetchInterval,
  });

export const usePlacement = (id: string, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: ['placements', 'detail', id],
    enabled: !!id,
    refetchInterval,
    queryFn: async () => (await api.get<Placement>(`/placements/${id}`)).data,
  });

export const usePlacementTimeline = (id: string) =>
  useQuery({
    queryKey: ['placements', 'timeline', id],
    queryFn: async () =>
      (await api.get<{ data: TimelineRow[] }>(`/placements/${id}/timeline`)).data,
  });

export const usePlacementRecipients = (id: string) =>
  useQuery({
    queryKey: ['placements', 'recipients', id],
    queryFn: async () =>
      (
        await api.get<
          { preview: false; data: SentRecipient[] } | ({ preview: true } & RecipientPreview)
        >(`/placements/${id}/recipients`)
      ).data,
  });

export interface VendorLite {
  id: string;
  firm: string;
  type: string;
  code: string | null;
}

export const useVendorSearch = (q: string, type?: string) =>
  useQuery({
    queryKey: ['supply', 'vendor-options', q, type],
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await fetchPage<VendorLite>('/vendors', { q, type, status: 'ACTIVE', pageSize: 20 })).data,
  });

export interface OwnVehicle {
  id: string;
  regNo: string;
  status: string;
  vehicleType: { name: string };
}

export const useOwnFleet = (enabled: boolean) =>
  useQuery({
    queryKey: ['fleet', 'own-options'],
    enabled,
    staleTime: 60_000,
    queryFn: async () =>
      (await fetchPage<OwnVehicle>('/fleet/own', { status: 'AVAILABLE', pageSize: 50 })).data,
  });

export { demandKeys };
export type { Recipient };
