import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';

export type MapKind = 'all' | 'vendors' | 'requirements';
export type MapVendorType = 'OWNER' | 'BROKER' | 'BROKER_OWNER';

export interface MapVendor {
  id: string;
  firm: string;
  type: MapVendorType;
  score: number | null;
  branchId: string | null;
  location?: string;
  lat: number;
  lng: number;
}

export interface MapRequirement {
  kind: 'ENQUIRY' | 'PLACEMENT';
  id: string;
  number: string;
  status: string;
  branchId: string;
  origin: { name: string; lat: number; lng: number };
  destination: { name: string; lat: number; lng: number };
}

export interface MapPoints {
  vendors: MapVendor[];
  requirements: MapRequirement[];
  notOnMap: { kind: string; id: string; label: string }[];
}

export interface MapFilters {
  kind: MapKind;
  vendorType?: MapVendorType;
  branchId?: string;
}

/**
 * Google Maps is chosen (docs/architecture/08) and stays off until ATOL provides a browser key (ATOL-637).
 * Without it the screen shows "maps not configured" and the same data as lists.
 */
export const mapsKey = (): string | undefined => {
  const k = import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
  return k && k.trim() ? k.trim() : undefined;
};

export const useMapPoints = (f: MapFilters) =>
  useQuery({
    queryKey: ['maps', 'points', f],
    queryFn: async () => (await api.get<MapPoints>('/geo/map-points', { params: f })).data,
    placeholderData: keepPreviousData,
  });

export const entityPath = (kind: string, id: string): string =>
  kind === 'PLACEMENT'
    ? `/placements/${id}`
    : kind === 'ENQUIRY'
      ? `/enquiries/${id}`
      : `/brokers/vendors/${id}`;
