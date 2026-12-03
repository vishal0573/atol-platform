import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';

// ---------------------------------------------------------------------------- types
export interface Ref {
  id: string;
  code?: string;
  name: string;
}
export interface EmployeeRef {
  id: string;
  name: string;
}
export interface Zone {
  id: string;
  code: string;
  name: string;
  headEmployeeId: string | null;
  isActive: boolean;
  headEmployee: EmployeeRef | null;
  _count?: { regions: number; branches: number };
}
export interface Region {
  id: string;
  code: string;
  name: string;
  zoneId: string;
  managerEmployeeId: string | null;
  isActive: boolean;
  zone: Ref;
  managerEmployee: EmployeeRef | null;
  _count?: { branches: number };
}
export interface Branch {
  id: string;
  code: string;
  name: string;
  regionId: string;
  zoneId: string;
  locationId: string | null;
  address: string | null;
  phones: string[];
  managerEmployeeId: string | null;
  timezone: string;
  isActive: boolean;
  zone: Ref;
  region: Ref;
  managerEmployee: EmployeeRef | null;
  location: { id: string; name: string } | null;
  warnings?: string[];
}
export interface WorkingDay {
  weekday: number;
  isOff: boolean;
  opensAt: string;
  closesAt: string;
}
export type CoverageRole = 'SERVICE' | 'RETURN_HUB';
export interface CoverageRow {
  locationId: string;
  role: CoverageRole;
  location?: { id: string; name: string; state: string | null; pin: string | null };
}
export interface Holiday {
  id: string;
  date: string;
  name: string;
  zoneId: string | null;
  branchId: string | null;
  isActive: boolean;
  zone: Ref | null;
  branch: Ref | null;
}
export interface Vertical {
  id: string;
  code: string;
  name: string;
}
export interface Level {
  id: string;
  rank: number;
  name: string;
}
export interface LevelRow extends Level {
  verticals: {
    verticalId: string;
    verticalCode: string;
    isEnabled: boolean;
    displayName: string | null;
  }[];
}
export interface VerticalLevel {
  verticalId: string;
  levelId: string;
  isEnabled: boolean;
  displayName: string | null;
  level: { rank: number; name: string };
}
export interface Designation {
  id: string;
  name: string;
  levelId: string;
  verticalId: string;
  isActive: boolean;
  level: Level;
  vertical: Vertical;
  _count?: { employees: number };
}
export type EmployeeStatus = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'EXITED';
export type ScopeType = 'COMPANY' | 'ZONE' | 'REGION' | 'BRANCH';
export interface Employee {
  id: string;
  code: string | null;
  name: string;
  mobile: string;
  email: string | null;
  verticalId: string;
  designationId: string;
  scopeType: ScopeType;
  scopeId: string | null;
  homeBranchId: string | null;
  managerId: string | null;
  backupId: string | null;
  delegateId: string | null;
  language: 'EN' | 'HI';
  status: EmployeeStatus;
  joinedOn: string | null;
  vertical: Vertical;
  designation: { id: string; name: string; level: Level };
  homeBranch: Ref | null;
  manager: EmployeeRef | null;
  backup: EmployeeRef | null;
  employeeBranches: { branchId: string; isPrimary: boolean }[];
  level: Level;
  effectiveStatus?: EmployeeStatus;
  currentDelegation?: { id: string; delegateId: string; fromAt: string; toAt: string } | null;
  /** Not returned by the API today; used when it exposes the linked login user. */
  userId?: string | null;
}
export interface Delegation {
  id: string;
  delegateId: string;
  fromAt: string;
  toAt: string;
  reason: string | null;
  isActive: boolean;
  inForce?: boolean;
  delegate?: EmployeeRef;
}
export interface TreeBranch {
  id: string;
  code: string;
  name: string;
  manager: EmployeeRef | null;
  vacant: boolean;
  employees?: {
    id: string;
    name: string;
    designation: string;
    levelRank: number;
    status: string;
  }[];
}
export interface TreeRegion {
  id: string;
  code: string;
  name: string;
  manager: EmployeeRef | null;
  vacant: boolean;
  branches: TreeBranch[];
}
export interface TreeZone {
  id: string;
  code: string;
  name: string;
  head: EmployeeRef | null;
  vacant: boolean;
  regions: TreeRegion[];
}
export interface OrgTree {
  name: string;
  zones: TreeZone[];
}
export interface ReportingNode {
  id: string;
  name: string;
  designation: string;
  levelRank: number;
  vertical: string;
  branch: string | null;
  status: string;
  reports: ReportingNode[];
}

// ---------------------------------------------------------------------------- query keys
export const orgKeys = {
  all: ['org'] as const,
  zones: (p?: object) => ['org', 'zones', p ?? {}] as const,
  regions: (p?: object) => ['org', 'regions', p ?? {}] as const,
  branches: (p?: object) => ['org', 'branches', p ?? {}] as const,
  branch: (id: string) => ['org', 'branch', id] as const,
  hours: (id: string) => ['org', 'branch', id, 'hours'] as const,
  coverage: (id: string) => ['org', 'branch', id, 'coverage'] as const,
  holidays: (p?: object) => ['org', 'holidays', p ?? {}] as const,
  verticals: ['org', 'verticals'] as const,
  levels: ['org', 'levels'] as const,
  verticalLevels: ['org', 'vertical-levels'] as const,
  designations: (p?: object) => ['org', 'designations', p ?? {}] as const,
  employees: (p?: object) => ['org', 'employees', p ?? {}] as const,
  employee: (id: string) => ['org', 'employee', id] as const,
  delegations: (id: string) => ['org', 'employee', id, 'delegations'] as const,
  tree: ['org', 'tree'] as const,
  reportingTree: ['org', 'reporting-tree'] as const,
};

/** Drop empty filter values so they are not sent as `?q=`. */
export function cleanParams(p: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );
}

// ---------------------------------------------------------------------------- reads
export interface ListParams {
  page?: number;
  pageSize?: number;
  q?: string;
  isActive?: boolean | string;
  [k: string]: unknown;
}

const paged =
  <T>(path: string) =>
  async (params: Record<string, unknown>): Promise<Paged<T>> =>
    (await api.get<Paged<T>>(path, { params: cleanParams(params) })).data;

export const useZones = (p: ListParams = {}) =>
  useQuery({ queryKey: orgKeys.zones(p), queryFn: () => paged<Zone>('/zones')(p) });
export const useRegions = (p: ListParams = {}) =>
  useQuery({ queryKey: orgKeys.regions(p), queryFn: () => paged<Region>('/regions')(p) });
export const useBranches = (p: ListParams = {}) =>
  useQuery({ queryKey: orgKeys.branches(p), queryFn: () => paged<Branch>('/branches')(p) });
export const useHolidays = (p: ListParams = {}) =>
  useQuery({ queryKey: orgKeys.holidays(p), queryFn: () => paged<Holiday>('/holidays')(p) });
export const useDesignations = (p: ListParams = {}) =>
  useQuery({
    queryKey: orgKeys.designations(p),
    queryFn: () => paged<Designation>('/designations')(p),
  });
export const useEmployees = (p: ListParams = {}) =>
  useQuery({ queryKey: orgKeys.employees(p), queryFn: () => paged<Employee>('/employees')(p) });

export const useBranch = (id: string) =>
  useQuery({
    queryKey: orgKeys.branch(id),
    queryFn: async () => (await api.get<Branch>(`/branches/${id}`)).data,
  });
export const useWorkingHours = (id: string) =>
  useQuery({
    queryKey: orgKeys.hours(id),
    queryFn: async () => (await api.get<WorkingDay[]>(`/branches/${id}/working-hours`)).data,
  });
export const useCoverage = (id: string) =>
  useQuery({
    queryKey: orgKeys.coverage(id),
    queryFn: async () => (await api.get<CoverageRow[]>(`/branches/${id}/coverage`)).data,
  });
export const useVerticals = () =>
  useQuery({
    queryKey: orgKeys.verticals,
    queryFn: async () => (await api.get<Vertical[]>('/verticals')).data,
    staleTime: 5 * 60_000,
  });
export const useLevels = () =>
  useQuery({
    queryKey: orgKeys.levels,
    queryFn: async () => (await api.get<LevelRow[]>('/levels')).data,
  });
export const useVerticalLevels = () =>
  useQuery({
    queryKey: orgKeys.verticalLevels,
    queryFn: async () => (await api.get<VerticalLevel[]>('/vertical-levels')).data,
  });
export const useEmployee = (id: string | undefined) =>
  useQuery({
    queryKey: orgKeys.employee(id ?? ''),
    queryFn: async () => (await api.get<Employee>(`/employees/${id}`)).data,
    enabled: !!id,
  });
export const useDelegations = (id: string | undefined) =>
  useQuery({
    queryKey: orgKeys.delegations(id ?? ''),
    queryFn: async () => (await api.get<Delegation[]>(`/employees/${id}/delegations`)).data,
    enabled: !!id,
  });
export const useOrgTree = (includeEmployees: boolean) =>
  useQuery({
    queryKey: [...orgKeys.tree, includeEmployees],
    queryFn: async () =>
      (await api.get<OrgTree>('/org/tree', { params: { includeEmployees } })).data,
  });
export const useReportingTree = () =>
  useQuery({
    queryKey: orgKeys.reportingTree,
    queryFn: async () =>
      (await api.get<{ roots: ReportingNode[] }>('/org/reporting-tree', { params: { depth: 9 } }))
        .data,
  });
