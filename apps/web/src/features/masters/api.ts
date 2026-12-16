import { api } from '@/api/axios';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

export interface Location {
  id: string;
  name: string;
  state: string;
  district: string | null;
  pin: string | null;
  lat: number | string | null;
  lng: number | string | null;
  aliases: string[];
  isActive: boolean;
  /** Present on `?q=` searches when an alias (not the name) matched. */
  matchedAlias?: string | null;
  score?: number;
}

export interface PlaceRef {
  id: string;
  name: string;
  state: string;
}

export interface Route {
  id: string;
  origin: PlaceRef;
  destination: PlaceRef;
  returnRouteId: string | null;
  /** Prisma Decimal arrives as a string. */
  distanceKm: number | string | null;
  distanceSource: string | null;
  transitDays?: number | null;
  notifyReturnVendors?: boolean;
  isActive: boolean;
  routeStops: { seq: number; location: PlaceRef }[];
}

/** Code of the admin-managed VEHICLE_CATEGORY list (Administration > Masters > Lists). */
export type VehicleCategory = string;

export interface VehicleType {
  id: string;
  category: VehicleCategory;
  name: string;
  lengthFt: number | string | null;
  body: string | null;
  axle: string | null;
  capacityT: number | string | null;
  widthFt: number | string | null;
  heightFt: number | string | null;
  /** Heaviest load class this vehicle type carries. */
  cargoClass: 'STANDARD' | 'ODC' | 'OVERWEIGHT';
  isActive: boolean;
}

export const REASON_TYPES = [
  'CANCEL',
  'FAIL',
  'LOST',
  'BLACKLIST',
  'LATE_QUOTE',
  'CLOSE',
  'BACKOUT',
  'PAUSE',
] as const;
export type ReasonType = (typeof REASON_TYPES)[number];

export interface ReasonCode {
  id: string;
  type: ReasonType;
  code: string;
  label: string;
  labelHi: string | null;
  isActive: boolean;
}

export interface Client {
  id: string;
  name: string;
  code: string | null;
  gstin: string | null;
  cityId: string | null;
  city: PlaceRef | null;
  accountOwnerId: string | null;
  accountOwner: { id: string; name: string } | null;
  defaultLanguage: 'EN' | 'HI';
  /** Confidential: removed by the API for roles without the margin/outstanding group. */
  outstandingPaise?: number | null;
  isActive: boolean;
}

export interface ClientContact {
  id: string;
  clientId: string;
  name: string;
  mobile: string | null;
  email: string | null;
  isPrimary: boolean;
}

export interface EmployeeLite {
  id: string;
  name: string;
  code?: string;
}

export type ListParams = Record<string, string | number | boolean | undefined>;

/** Drops empty values so the API never sees `?q=&isActive=`. */
export function cleanParams(p: ListParams): ListParams {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));
}

export async function fetchPage<T>(path: string, params: ListParams): Promise<Page<T>> {
  return (await api.get<Page<T>>(path, { params: cleanParams(params) })).data;
}

export const toNumber = (v: number | string | null | undefined): number | null =>
  v === null || v === undefined || v === '' ? null : Number(v);

export type OptionListKind = 'fixed' | 'open';

/** One row of Administration > Masters > Lists (GET /list-options). */
export interface ListOption {
  id: string;
  listKey: string;
  code: string;
  label: string;
  labelHi: string | null;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
  kind: OptionListKind;
}

export interface OptionListInfo {
  key: string;
  kind: OptionListKind;
  active: number;
  inactive: number;
  total: number;
}
