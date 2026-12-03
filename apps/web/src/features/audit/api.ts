export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DEACTIVATE',
  'APPROVE',
  'REJECT',
  'READ_CONFIDENTIAL',
  'EXPORT',
  'LOGIN',
  'LOGOUT',
  'LOGIN_FAILED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Entities that write audit rows today (autocomplete suggestions; any model name is accepted). */
export const AUDIT_ENTITIES = [
  'Vendor',
  'VendorContact',
  'VendorRoute',
  'OwnerBrokerLink',
  'Vehicle',
  'Driver',
  'OwnFleetStatusLog',
  'Enquiry',
  'Placement',
  'Client',
  'Employee',
  'User',
  'Branch',
  'Route',
  'Location',
  'Setting',
  'Role',
] as const;

export interface AuditDiffEntry {
  field: string;
  before?: unknown;
  after?: unknown;
  /** Confidential and the viewer lacks the field group: only "changed" is known. */
  masked?: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string | null;
  /** Resolved by the API: employee or contact name; branch name. */
  actorName: string | null;
  actorRole: string | null;
  action: AuditAction;
  entity: string;
  entityId: string | null;
  branchId: string | null;
  branchName: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip: string | null;
  device: string | null;
  requestId: string | null;
  diff: AuditDiffEntry[];
}

export interface AuditFilters {
  entity?: string;
  entityId?: string;
  actorId?: string;
  action?: string;
  branchId?: string;
  /** ISO date-time bounds (server limit: 12 months). */
  from?: string;
  to?: string;
}

export interface AuditPageData {
  data: AuditEntry[];
  meta: { nextCursor: string | null; limit: number };
}

/** Human value for a diff cell: plain text, never JSON noise for scalars. */
export function formatValue(v: unknown, yes: string, no: string): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'boolean') return v ? yes : no;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
