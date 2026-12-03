import type { AuthUser } from '../../common/auth-user';
import { RoomPolicy } from './room-policy.service';
import { autoRooms, parseRoom, Rooms } from './rooms';

const U = '11111111-1111-4111-8111-111111111111';
const B1 = '22222222-2222-4222-8222-222222222222';
const B2 = '33333333-3333-4333-8333-333333333333';
const Z1 = '44444444-4444-4444-8444-444444444444';
const E1 = '55555555-5555-4555-8555-555555555555';

const staff = (over: Partial<AuthUser> = {}, scope: Partial<AuthUser['scope']> = {}): AuthUser => ({
  id: U,
  type: 'STAFF',
  deviceId: 'd',
  roles: ['BRANCH_MANAGER'],
  permissions: new Set(),
  fieldGroups: new Set(),
  language: 'en',
  scope: { scope: 'BRANCH', company: false, zoneIds: [], regionIds: [], branchIds: [B1], ...scope },
  ...over,
});

describe('room naming', () => {
  it('builds documented names and parses them back', () => {
    expect(Rooms.user(U)).toBe(`user:${U}`);
    expect(parseRoom(Rooms.branch(B1))).toEqual({ type: 'branch', id: B1 });
    expect(parseRoom(Rooms.requirement('placement', E1))).toEqual({
      type: 'requirement',
      kind: 'placement',
      id: E1,
    });
    expect(parseRoom(Rooms.scope('zone', Z1))).toEqual({ type: 'scope', kind: 'zone', id: Z1 });
    expect(parseRoom('mgmt:company')).toEqual({ type: 'mgmt' });
  });

  it.each([
    '',
    'admin',
    'branch:*',
    `branch:${B1}:x`,
    'requirement:other:' + E1,
    42,
    null,
    'x'.repeat(200),
  ])('rejects free-form room %p', (room) => expect(parseRoom(room)).toBeNull());
});

describe('autoRooms', () => {
  it('staff: user + each branch', () => {
    expect(autoRooms(staff({}, { branchIds: [B1, B2] }))).toEqual([
      `user:${U}`,
      `branch:${B1}`,
      `branch:${B2}`,
    ]);
  });
  it('zone head also gets the zone room; MD gets mgmt:company', () => {
    expect(autoRooms(staff({}, { scope: 'ZONE', zoneIds: [Z1], branchIds: [] }))).toContain(
      `scope:zone:${Z1}`,
    );
    const md = staff({ roles: ['MD'] }, { scope: 'COMPANY', company: true, branchIds: [] });
    expect(autoRooms(md)).toContain('mgmt:company');
    expect(
      autoRooms(staff({ roles: ['ADMIN'] }, { scope: 'COMPANY', company: true, branchIds: [] })),
    ).not.toContain('mgmt:company');
  });
  it('vendor: user + own vendor room only', () => {
    const v = staff({ type: 'VENDOR', vendorId: E1 }, { branchIds: [] });
    expect(autoRooms(v)).toEqual([`user:${U}`, `vendor:${E1}`]);
  });
});

describe('RoomPolicy.canJoin', () => {
  const prisma = {
    enquiry: { findFirst: jest.fn() },
    placement: { findFirst: jest.fn() },
    requirementRecipient: { findFirst: jest.fn() },
  };
  const scope = {
    canAccessBranch: (u: AuthUser, id: string) => u.scope.company || u.scope.branchIds.includes(id),
    scoped: jest.fn(async (_u: AuthUser, _m: string, w: object) => ({
      AND: [w, { scoped: true }],
    })),
  };
  const policy = new RoomPolicy(scope as never, prisma as never);

  it('only own user room, only own branches', async () => {
    expect(await policy.canJoin(staff(), Rooms.user(U))).toBe(true);
    expect(await policy.canJoin(staff(), Rooms.user(B1))).toBe(false);
    expect(await policy.canJoin(staff(), Rooms.branch(B1))).toBe(true);
    expect(await policy.canJoin(staff(), Rooms.branch(B2))).toBe(false);
    expect(await policy.canJoin(staff(), 'whatever')).toBe(false);
  });

  it('vendor room equals own vendor; staff cannot join vendor rooms', async () => {
    const v = staff({ type: 'VENDOR', vendorId: E1 });
    expect(await policy.canJoin(v, Rooms.vendor(E1))).toBe(true);
    expect(await policy.canJoin(v, Rooms.vendor(B1))).toBe(false);
    expect(await policy.canJoin(staff(), Rooms.vendor(E1))).toBe(false);
    expect(await policy.canJoin(v, Rooms.branch(B1))).toBe(false);
  });

  it('requirement room: staff via scope-filtered lookup, vendor via recipients', async () => {
    prisma.enquiry.findFirst.mockResolvedValueOnce({ id: E1 }).mockResolvedValueOnce(null);
    expect(await policy.canJoin(staff(), Rooms.requirement('enquiry', E1))).toBe(true);
    expect(await policy.canJoin(staff(), Rooms.requirement('enquiry', E1))).toBe(false);
    expect(prisma.enquiry.findFirst).toHaveBeenCalledWith({
      where: { AND: [{ id: E1 }, { scoped: true }] },
      select: { id: true },
    });
    prisma.requirementRecipient.findFirst.mockResolvedValueOnce({ id: 'r' });
    expect(
      await policy.canJoin(
        staff({ type: 'VENDOR', vendorId: E1 }),
        Rooms.requirement('placement', E1),
      ),
    ).toBe(true);
    expect(prisma.requirementRecipient.findFirst).toHaveBeenCalledWith({
      where: { vendorId: E1, deliveryStatus: { not: 'SUPPRESSED' }, placementId: E1 },
      select: { id: true },
    });
  });

  it('scope and mgmt rooms', async () => {
    const zh = staff({}, { scope: 'ZONE', zoneIds: [Z1], branchIds: [] });
    expect(await policy.canJoin(zh, Rooms.scope('zone', Z1))).toBe(true);
    expect(await policy.canJoin(staff(), Rooms.scope('zone', Z1))).toBe(false);
    expect(await policy.canJoin(staff(), Rooms.mgmtCompany())).toBe(false);
    expect(
      await policy.canJoin(
        staff({ roles: ['DIRECTOR'] }, { company: true, scope: 'COMPANY' }),
        Rooms.mgmtCompany(),
      ),
    ).toBe(true);
  });
});
