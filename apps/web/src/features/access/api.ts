import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';
import { cleanParams, type ListParams } from '@/features/org/api';

export type DataScope = 'COMPANY' | 'VERTICAL' | 'ZONE' | 'REGION' | 'BRANCH' | 'TEAM' | 'OWN';
export const DATA_SCOPES: DataScope[] = [
  'COMPANY',
  'VERTICAL',
  'ZONE',
  'REGION',
  'BRANCH',
  'TEAM',
  'OWN',
];

export interface Permission {
  code: string;
  module: string;
  action: string;
  description: string | null;
}
export interface FieldGroup {
  code: string;
  name: string;
  description: string | null;
}
export interface RoleSummary {
  id: string;
  code: string;
  name: string;
  description: string | null;
  dataScope: DataScope;
  isSystem: boolean;
  isActive: boolean;
  permissionCount: number;
  fieldGroupCount: number;
  userCount: number;
}
export interface RoleDetail extends RoleSummary {
  permissions: string[];
  fieldGroups: string[];
}
export interface SetResult {
  roleId: string;
  codes: string[];
  added: string[];
  removed: string[];
  affectedUsers: number;
}
export interface UserRoleRow {
  roleId: string;
  code: string;
  name: string;
  dataScope: DataScope;
  isActive: boolean;
  scopeType: 'COMPANY' | 'ZONE' | 'REGION' | 'BRANCH' | null;
  scopeId: string | null;
}
export interface Device {
  id: string;
  deviceId: string;
  platform: string;
  appFlavor: string;
  appVersion: string | null;
  name: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  current: boolean;
}

export const accessKeys = {
  all: ['access'] as const,
  permissions: ['access', 'permissions'] as const,
  fieldGroups: ['access', 'field-groups'] as const,
  roles: (p?: object) => ['access', 'roles', p ?? {}] as const,
  role: (id: string) => ['access', 'role', id] as const,
  userRoles: (id: string) => ['access', 'user-roles', id] as const,
  userDevices: (id: string) => ['access', 'user-devices', id] as const,
};

export const usePermissions = () =>
  useQuery({
    queryKey: accessKeys.permissions,
    queryFn: async () => (await api.get<{ data: Permission[] }>('/permissions')).data.data,
    staleTime: 10 * 60_000,
  });
export const useFieldGroups = () =>
  useQuery({
    queryKey: accessKeys.fieldGroups,
    queryFn: async () => (await api.get<{ data: FieldGroup[] }>('/field-groups')).data.data,
    staleTime: 10 * 60_000,
  });
export const useRoles = (p: ListParams & { includeInactive?: boolean } = {}) =>
  useQuery({
    queryKey: accessKeys.roles(p),
    queryFn: async () =>
      (await api.get<Paged<RoleSummary>>('/roles', { params: cleanParams(p) })).data,
  });
export const useRole = (id: string) =>
  useQuery({
    queryKey: accessKeys.role(id),
    queryFn: async () => (await api.get<RoleDetail>(`/roles/${id}`)).data,
  });
export const useUserRoles = (userId: string) =>
  useQuery({
    queryKey: accessKeys.userRoles(userId),
    queryFn: async () =>
      (await api.get<{ data: UserRoleRow[] }>(`/users/${userId}/roles`)).data.data,
  });
