import type { AuthUser } from '../../common/auth-user';

/** Room naming (doc 03 section 7). Use these builders everywhere an event is emitted. */
export const Rooms = {
  user: (userId: string) => `user:${userId}`,
  branch: (branchId: string) => `branch:${branchId}`,
  scope: (kind: 'zone' | 'region', id: string) => `scope:${kind}:${id}`,
  requirement: (kind: 'enquiry' | 'placement', id: string) => `requirement:${kind}:${id}`,
  mgmtCompany: () => 'mgmt:company',
  vendor: (vendorId: string) => `vendor:${vendorId}`,
} as const;

const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

export type ParsedRoom =
  | { type: 'user'; id: string }
  | { type: 'branch'; id: string }
  | { type: 'scope'; kind: 'zone' | 'region'; id: string }
  | { type: 'requirement'; kind: 'enquiry' | 'placement'; id: string }
  | { type: 'mgmt' }
  | { type: 'vendor'; id: string };

/** Strict parser: anything that is not one of the documented shapes is rejected (no free-form rooms). */
export function parseRoom(room: unknown): ParsedRoom | null {
  if (typeof room !== 'string' || room.length > 100) return null;
  if (room === 'mgmt:company') return { type: 'mgmt' };
  let m = new RegExp(`^(user|branch|vendor):(${UUID})$`).exec(room);
  if (m) return { type: m[1] as 'user' | 'branch' | 'vendor', id: (m[2] as string).toLowerCase() };
  m = new RegExp(`^scope:(zone|region):(${UUID})$`).exec(room);
  if (m)
    return { type: 'scope', kind: m[1] as 'zone' | 'region', id: (m[2] as string).toLowerCase() };
  m = new RegExp(`^requirement:(enquiry|placement):(${UUID})$`).exec(room);
  if (m) {
    return {
      type: 'requirement',
      kind: m[1] as 'enquiry' | 'placement',
      id: (m[2] as string).toLowerCase(),
    };
  }
  return null;
}

/** Roles that receive the company-wide critical feed. */
export const MGMT_ROLE_CODES: ReadonlySet<string> = new Set(['MD', 'DIRECTOR']);

/** Rooms joined automatically on connect (doc 03 section 7). Pure. */
export function autoRooms(user: AuthUser): string[] {
  const rooms = [Rooms.user(user.id)];
  if (user.type === 'VENDOR') {
    if (user.vendorId) rooms.push(Rooms.vendor(user.vendorId));
    return rooms;
  }
  for (const id of user.scope.branchIds) rooms.push(Rooms.branch(id));
  if (user.scope.scope === 'ZONE')
    for (const id of user.scope.zoneIds) rooms.push(Rooms.scope('zone', id));
  if (user.scope.scope === 'REGION') {
    for (const id of user.scope.regionIds) rooms.push(Rooms.scope('region', id));
  }
  if (user.scope.company && user.roles.some((r) => MGMT_ROLE_CODES.has(r))) {
    rooms.push(Rooms.mgmtCompany());
  }
  return rooms;
}
