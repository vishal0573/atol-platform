import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api } from '@/api/axios';
import { useIdempotencyKey } from '@/api/idempotency';
import { fetchPage, type ListParams, type Page, type PlaceRef } from '../masters/api';

export { fetchPage };
export type { Page, PlaceRef };

export const VENDOR_TYPES = ['OWNER', 'BROKER', 'BROKER_OWNER'] as const;
export type VendorType = (typeof VENDOR_TYPES)[number];
export const VENDOR_STATUSES = [
  'PENDING_APPROVAL',
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'BLACKLISTED',
] as const;
export type VendorStatus = (typeof VENDOR_STATUSES)[number];
export const APP_STATUSES = ['NOT_INVITED', 'INVITED', 'INSTALLED', 'ACTIVE'] as const;
export type AppStatus = (typeof APP_STATUSES)[number];
export const FLEET_STATUSES = ['AVAILABLE', 'ON_TRIP', 'MAINTENANCE'] as const;
export type FleetStatus = (typeof FLEET_STATUSES)[number];
export type VendorAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

export interface VendorContact {
  id: string;
  vendorId: string;
  name: string;
  /** Stored with the 91 prefix (919876543210). */
  mobile: string;
  whatsapp: string | null;
  isPrimary: boolean;
  isActive: boolean;
  waOptInAt: string | null;
  waOptOutAt: string | null;
  whatsappConsent: boolean;
}

/** Fill-rate stars of a broker / owner (last 180 days); `null` = fewer than 5 requirements sent. */
export interface VendorRating {
  stars: 1 | 2 | 3 | 4 | 5;
  sent: number;
  supplied: number;
  fillPct: number;
}

export interface VendorSummary {
  id: string;
  code: string | null;
  type: VendorType;
  firm: string;
  gstin: string | null;
  pan: string | null;
  status: VendorStatus;
  appStatus: AppStatus;
  language: 'EN' | 'HI';
  score: number | string | null;
  isActive: boolean;
  approvedAt: string | null;
  baseLocationId: string | null;
  baseLocation: PlaceRef | null;
  onboardingBranchId: string | null;
  contacts: VendorContact[];
  rating?: VendorRating | null;
}

export interface VendorLinkRef {
  id: string;
  firm: string;
  type: VendorType;
  status: VendorStatus;
  blacklisted?: boolean;
  /** Staff confirmation of a partner-added vehicle; null = still pending (undefined on older servers). */
  verifiedAt?: string | null;
  verifiedById?: string | null;
}

export interface VendorDetail extends VendorSummary {
  /** User id who added the vendor; the same person cannot approve it. */
  createdBy?: string | null;
  onboardingBranch: { id: string; code: string; name: string } | null;
  owners: VendorLinkRef[];
  brokers: VendorLinkRef[];
  blacklisted: boolean;
  linkedBrokerBlacklisted: boolean;
}

export interface VendorRouteRow {
  id: string;
  routeId: string | null;
  originRegionId: string | null;
  destRegionId: string | null;
  vehicleTypeIds: string[];
  approvedBranchId: string | null;
  isPreferred: boolean;
  route: {
    id: string;
    origin: { id: string; name: string };
    destination: { id: string; name: string };
  } | null;
  originRegion: { id: string; name: string } | null;
  destRegion: { id: string; name: string } | null;
}

export interface VehicleRow {
  id: string;
  regNo: string;
  vehicleTypeId: string;
  ownerVendorId: string | null;
  isOwnFleet: boolean;
  homeBranchId: string | null;
  currentLocationId: string | null;
  status: FleetStatus;
  rcExpiry: string | null;
  isActive: boolean;
  vehicleType: { id: string; category: string; name: string };
  ownerVendor: { id: string; firm: string; type: VendorType } | null;
  homeBranch: { id: string; code: string; name: string } | null;
  currentLocation: { id: string; name: string } | null;
  /** What the partner declared in the Partner app (US-M21-04); null = never said. */
  availability?: {
    state: 'AVAILABLE' | 'NOT_AVAILABLE';
    availableFrom: string | null;
    pin: string | null;
    placeName: string | null;
    updatedAt: string;
  } | null;
  /** Staff confirmation of a partner-added vehicle; null = still pending (undefined on older servers). */
  verifiedAt?: string | null;
  verifiedById?: string | null;
  blacklisted?: boolean;
}

export interface DriverRow {
  id: string;
  name: string;
  mobile: string;
  licenceNo: string | null;
  licenceExpiry: string | null;
  licenceExpiringSoon: boolean;
  vendorId: string | null;
  /** Owning vendor firm, resolved by the API. */
  vendor?: { id: string; firm: string } | null;
  isOwnFleet: boolean;
  homeBranchId: string | null;
  homeBranch?: { id: string; name: string } | null;
  isActive: boolean;
}

export interface VehicleTypeOption {
  id: string;
  category: string;
  name: string;
  isActive: boolean;
}
export interface BranchOption {
  id: string;
  code: string;
  name: string;
}
export interface RouteOption {
  id: string;
  origin: PlaceRef;
  destination: PlaceRef;
  returnRouteId: string | null;
  isActive: boolean;
}

export const routeLabel = (r: { origin: { name: string }; destination: { name: string } }) =>
  `${r.origin.name} → ${r.destination.name}`;

export { formatMobile } from '@/lib/phone';

export const primaryContact = (v: { contacts: VendorContact[] }) =>
  v.contacts.find((c) => c.isPrimary) ?? v.contacts[0];

// ------------------------------------------------------------------ queries

export const supplyKey = (...parts: unknown[]) => ['supply', ...parts] as const;

export function useSupplyList<T>(path: string, params: ListParams) {
  return useQuery({
    queryKey: supplyKey(path, params),
    queryFn: () => fetchPage<T>(path, params),
    placeholderData: keepPreviousData,
  });
}

/** Master option lists for selects. Quiet on failure: the select shows its own message. */
export function useVehicleTypes() {
  return useQuery({
    queryKey: ['masters', 'vehicle-type-options'],
    queryFn: () =>
      fetchPage<VehicleTypeOption>('/lookups/vehicle-types', { pageSize: 100, isActive: true }),
    staleTime: 10 * 60_000,
    meta: { silent: true },
  });
}
export function useBranches() {
  return useQuery({
    queryKey: ['org', 'branch-options'],
    queryFn: () => fetchPage<BranchOption>('/lookups/branches', { pageSize: 100 }),
    staleTime: 10 * 60_000,
    meta: { silent: true },
  });
}

/** POST / PATCH / PUT / DELETE with a stable Idempotency-Key per payload; refreshes every supply list. */
export function useSupplySave() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useCallback(
    async <R>(
      method: 'post' | 'patch' | 'put' | 'delete',
      url: string,
      body?: unknown,
    ): Promise<R> => {
      const res = await api.request<R>({
        method,
        url,
        data: body,
        headers: { 'Idempotency-Key': idem.keyFor({ method, url, body }) },
      });
      idem.done();
      await qc.invalidateQueries({ queryKey: ['supply'] });
      return res.data;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc],
  );
}
