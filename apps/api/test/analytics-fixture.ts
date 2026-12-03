import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { TEST_PASSWORD } from './helpers';

/**
 * Hand-countable data set for the Sprint 5 e2e specs (also the KPI reconciliation of ATOL-539). Two fresh branches
 * (A, B) so the cumulative e2e database cannot disturb any figure: every query filters on the fixture branch.
 *
 * Branch A, October 2026 (IST), enquiries (D = draft, excluded):
 *   E1 E2 CONVERTED (quoted, rate in time) | E3 CLOSED_LOST other reason (quoted, in time) | E4 RATE_NOT_UPDATED (quoted)
 *   E5 CLOSED_LOST reason RATE_NOT_UPDATED (quoted) | E6 CLOSED_WON (quoted, rate late) | E7 CLOSED_NO_RESPONSE
 *   E8 CANCELLED | E9 DRAFT | E10 POSTED | E11 POSTED at 31 Oct 23:30 IST (in) | E12 POSTED at 1 Nov 00:10 IST (out)
 *   received 10, goodRate 6, inTime 3, late 1, rateNotUpdated 2, converted 2, won 1, lost 2, noResponse 1, cancelled 1.
 * Branch A placements: P1 COMPLETED 2/2, P2 FULLY_PLACED 1/1, P3 PARTIALLY_PLACED 2 of 4, P4 FAILED 3, P5 FAILED 1,
 *   P6 CANCELLED 2, P7 POSTED 1, P8 DRAFT.
 *   requested 6 (12 vehicles), placed 2 (3), partial 1 (2 of 4), failed 2 (4 vehicles), cancelled 1, open 1.
 *   success 2 / 5 = 40 %; in vehicles (3 + 2) / (3 + 4 + 4) = 45.5 %.
 * Branch B October: 3 POSTED enquiries, 2 POSTED placements.
 * Allocations in October: P1 BROKER + OWN_FLEET, P2 OWNER, P3 BROKER x2  ->  BROKER 3, OWN_FLEET 1, OWNER 1.
 * Messages in October: A 3 (100 + 200 + 300 paise), B 1 (500 paise).
 * Vendor history (finder), recent months, route R x vehicle type T on branch A:
 *   V1 rates 100000 and 120000 (last), V2 90000, V3 50000 but blacklisted, one own-fleet row that must not count.
 */
export interface AnalyticsFixture {
  branchA: string;
  branchB: string;
  branchAName: string;
  ownerA: string;
  ownerB: string;
  clientId: string;
  hostileClientId: string;
  routeId: string;
  vehicleTypeId: string;
  vendors: { v1: string; v2: string; v3: string };
  reasons: { rnu: string; otherLost: string; fail: string };
  from: string;
  to: string;
  sfx: string;
  userIds: string[];
  roleCodes: string[];
  enquiryNumbers: string[];
}

const at = (iso: string) => new Date(iso);

export async function buildAnalyticsFixture(app: INestApplication): Promise<AnalyticsFixture> {
  const prisma = app.get(PrismaService);
  const sfx = randomBytes(3).toString('hex');
  const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
  const exe = await prisma.employee.findUniqueOrThrow({
    where: { email: 'exec.mumbai@atol.local' },
  });
  const mkBranch = (code: string) =>
    prisma.branch.create({
      data: {
        code: `${code}${sfx}`,
        name: `Analytics ${code} ${sfx}`,
        regionId: mum.regionId,
        zoneId: mum.zoneId,
      },
    });
  const [a, b] = [await mkBranch('AA'), await mkBranch('AB')];
  const mkEmp = (branchId: string, tag: string) =>
    prisma.employee.create({
      data: {
        code: `AN-${tag}-${sfx}`,
        name: `Analytics ${tag}`,
        mobile: `917${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `an-${tag.toLowerCase()}-${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: branchId,
        homeBranchId: branchId,
      },
    });
  const [ea, eb] = [await mkEmp(a.id, 'OA'), await mkEmp(b.id, 'OB')];
  const client = await prisma.client.create({
    data: { name: `Analytics Client ${sfx}`, code: `AC${sfx}` },
  });
  const hostile = await prisma.client.create({
    data: { name: `=HYPERLINK("http://x.invalid")`, code: `AH${sfx}` },
  });

  const reason = async (type: 'LOST' | 'FAIL', code?: string) =>
    (
      await prisma.reasonCode.findFirstOrThrow({
        where: { type, ...(code ? { code } : { code: { not: 'RATE_NOT_UPDATED' } }) },
      })
    ).id;
  const reasons = {
    rnu: await reason('LOST', 'RATE_NOT_UPDATED'),
    otherLost: await reason('LOST'),
    fail: await reason('FAIL'),
  };

  const vt = await prisma.vehicleType.findFirstOrThrow();
  const o = await prisma.location.create({
    data: { name: `AnOrigin ${sfx}`, state: 'Maharashtra' },
  });
  const d = await prisma.location.create({ data: { name: `AnDest ${sfx}`, state: 'Gujarat' } });
  const route = await prisma.route.create({ data: { originId: o.id, destinationId: d.id } });

  let n = 0;
  const num = (p: string) => `${p}${sfx}${String(++n).padStart(3, '0')}`.slice(0, 20);
  const enquiryNumbers: string[] = [];
  const enq = async (
    branchId: string,
    ownerId: string,
    status: string,
    createdAtIso: string,
    x: Record<string, unknown> = {},
    clientId = client.id,
  ) => {
    const number = num('ANE');
    enquiryNumbers.push(number);
    const created = at(createdAtIso);
    return prisma.enquiry.create({
      data: {
        number,
        type: 'SINGLE',
        clientId,
        branchId,
        ownerId,
        status: status as never,
        createdAt: created,
        postedAt: created,
        ...x,
      },
    });
  };
  const t = '2026-10-10T06:30:00Z'; // 12:00 IST
  const q = { firstQuoteAt: at('2026-10-10T08:00:00Z') };
  const sent = { rateSentAt: at('2026-10-10T09:00:00Z'), rateSentLate: false };
  await enq(a.id, ea.id, 'CONVERTED', t, { ...q, ...sent, outcome: 'WON' }, hostile.id);
  await enq(a.id, ea.id, 'CONVERTED', t, { ...q, ...sent, outcome: 'WON' });
  await enq(a.id, ea.id, 'CLOSED_LOST', t, {
    ...q,
    ...sent,
    outcome: 'LOST',
    reasonId: reasons.otherLost,
  });
  await enq(a.id, ea.id, 'RATE_NOT_UPDATED', t, { ...q });
  await enq(a.id, ea.id, 'CLOSED_LOST', t, { ...q, outcome: 'LOST', reasonId: reasons.rnu });
  await enq(a.id, ea.id, 'CLOSED_WON', t, {
    ...q,
    rateSentAt: at('2026-10-10T09:00:00Z'),
    rateSentLate: true,
    outcome: 'WON',
  });
  await enq(a.id, ea.id, 'CLOSED_NO_RESPONSE', t, { outcome: 'NO_RESPONSE' });
  await enq(a.id, ea.id, 'CANCELLED', t);
  await enq(a.id, ea.id, 'DRAFT', t);
  await enq(a.id, ea.id, 'POSTED', t);
  await enq(a.id, ea.id, 'POSTED', '2026-10-31T18:00:00Z');
  await enq(a.id, ea.id, 'POSTED', '2026-10-31T18:40:00Z');
  for (let i = 0; i < 3; i++) await enq(b.id, eb.id, 'POSTED', t);

  const plc = async (
    branchId: string,
    ownerId: string,
    status: string,
    qty: number,
    confirmed: number,
    createdAtIso = t,
    x: Record<string, unknown> = {},
  ) =>
    prisma.placement.create({
      data: {
        number: num('ANP'),
        clientId: client.id,
        branchId,
        ownerId,
        routeId: route.id,
        vehicleTypeId: vt.id,
        qtyRequired: qty,
        qtyConfirmed: confirmed,
        status: status as never,
        loadingAt: at('2026-10-12T06:00:00Z'),
        deadlineAt: at('2026-10-11T06:00:00Z'),
        createdAt: at(createdAtIso),
        clientRatePaise: 5_000_000n,
        ...x,
      },
    });
  const p1 = await plc(a.id, ea.id, 'COMPLETED', 2, 2);
  const p2 = await plc(a.id, ea.id, 'FULLY_PLACED', 1, 1);
  const p3 = await plc(a.id, ea.id, 'PARTIALLY_PLACED', 4, 2);
  await plc(a.id, ea.id, 'FAILED', 3, 0, t, { reasonId: reasons.fail });
  await plc(a.id, ea.id, 'FAILED', 1, 0, t, { reasonId: reasons.fail });
  await plc(a.id, ea.id, 'CANCELLED', 2, 0);
  await plc(a.id, ea.id, 'POSTED', 1, 0);
  await plc(a.id, ea.id, 'DRAFT', 1, 0);
  await plc(b.id, eb.id, 'POSTED', 1, 0);
  await plc(b.id, eb.id, 'POSTED', 1, 0);

  // vendors: two clean, one blacklisted
  const mkVendor = async (tag: string, i: number) => {
    const v = await prisma.vendor.create({
      data: {
        code: `AV${tag}${sfx}`.slice(0, 20),
        type: 'BROKER',
        firm: `Analytics Vendor ${tag} ${sfx}`,
        status: 'ACTIVE',
        score: 60 + i,
      },
    });
    await prisma.vendorContact.create({
      data: {
        vendorId: v.id,
        name: `Contact ${tag}`,
        mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
        whatsapp: null,
        isPrimary: true,
      },
    });
    return v.id;
  };
  const v1 = await mkVendor('1', 1);
  const v2 = await mkVendor('2', 2);
  const v3 = await mkVendor('3', 3);

  const alloc = (
    placementId: string,
    lineNo: number,
    source: string,
    vendorId: string | null,
    rate: bigint | null,
  ) =>
    prisma.placementAllocation.create({
      data: {
        placementId,
        lineNo,
        source: source as never,
        vendorId,
        ratePaise: rate,
        isInternalRate: source === 'OWN_FLEET',
        status: 'COMPLETED',
        confirmedAt: at('2026-10-12T06:00:00Z'),
        completedAt: at('2026-10-13T06:00:00Z'),
      },
    });
  await alloc(p1.id, 1, 'BROKER', v1, 4_000_000n);
  await alloc(p1.id, 2, 'OWN_FLEET', null, null);
  await alloc(p2.id, 1, 'OWNER', v2, 4_100_000n);
  await prisma.placementAllocation.create({
    data: {
      placementId: p3.id,
      lineNo: 1,
      source: 'BROKER',
      vendorId: v1,
      ratePaise: 4_000_000n,
      status: 'CONFIRMED',
      confirmedAt: at('2026-10-12T06:00:00Z'),
    },
  });
  await prisma.placementAllocation.create({
    data: {
      placementId: p3.id,
      lineNo: 2,
      source: 'BROKER',
      vendorId: v2,
      ratePaise: 4_000_000n,
      status: 'CONFIRMED',
      confirmedAt: at('2026-10-12T07:00:00Z'),
    },
  });

  // messages
  const msg = (branchId: string, cost: number, i: number) =>
    prisma.message.create({
      data: {
        channel: 'WHATSAPP',
        recipientAddress: '919000000000',
        idempotencyKey: `an-${sfx}-${branchId.slice(0, 4)}-${i}`,
        status: 'DELIVERED',
        billable: true,
        costCategory: 'utility',
        costPaise: BigInt(cost),
        branchId,
        createdAt: at(`2026-10-15T06:3${i}:00Z`),
      },
    });
  await msg(a.id, 100, 0);
  await msg(a.id, 200, 1);
  await msg(a.id, 300, 2);
  await msg(b.id, 500, 3);

  // vendor rate history on recent completed placements (days back from now, so the months window always contains them)
  const day = (back: number) => new Date(Date.now() - back * 86_400_000);
  const rh = async (vendorId: string | null, rate: bigint, back: number, internal = false) => {
    const when = day(back);
    const p = await plc(a.id, ea.id, 'COMPLETED', 1, 1, when.toISOString());
    await prisma.rateHistory.create({
      data: {
        placedAt: when,
        placementId: p.id,
        routeId: route.id,
        vehicleTypeId: vt.id,
        vendorId,
        branchId: a.id,
        clientId: client.id,
        ratePaise: rate,
        qty: 1,
        sourceVehicle: internal ? 'OWN' : 'BROKER',
        isInternal: internal,
      },
    });
  };
  await rh(v1, 100_000n, 30);
  await rh(v1, 120_000n, 5);
  await rh(v2, 90_000n, 10);
  await rh(v3, 50_000n, 15);
  await rh(null, 10_000n, 12, true);
  await prisma.blacklistEntry.create({
    data: {
      entityType: 'VENDOR',
      entityId: v3,
      kind: 'BLACKLIST',
      status: 'ACTIVE',
      active: true,
      reasonId: (await prisma.reasonCode.findFirstOrThrow({ where: { type: 'BLACKLIST' } })).id,
      requestedById: ea.id,
      effectiveFrom: at('2026-01-01T00:00:00Z'),
    },
  });

  return {
    branchA: a.id,
    branchB: b.id,
    branchAName: a.name,
    ownerA: ea.id,
    ownerB: eb.id,
    clientId: client.id,
    hostileClientId: hostile.id,
    routeId: route.id,
    vehicleTypeId: vt.id,
    vendors: { v1, v2, v3 },
    reasons,
    from: '2026-10-01',
    to: '2026-10-31',
    sfx,
    userIds: [],
    roleCodes: [],
    enquiryNumbers,
  };
}

/** A user bound to an employee of `branchId` holding the role (data scope comes from the role and the employee). */
export async function userAt(
  app: INestApplication,
  fx: AnalyticsFixture,
  branchId: string,
  roleCode: string,
): Promise<{ identifier: string; password: string }> {
  const prisma = app.get(PrismaService);
  const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
  const exe = await prisma.employee.findUniqueOrThrow({
    where: { email: 'exec.mumbai@atol.local' },
  });
  const sfx = randomBytes(4).toString('hex');
  const emp = await prisma.employee.create({
    data: {
      code: `AU-${sfx}`,
      name: 'Analytics Viewer',
      mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
      email: `au-${sfx}@atol.test`,
      verticalId: exe.verticalId,
      designationId: exe.designationId,
      scopeType: roleCode === 'MD' ? 'COMPANY' : 'BRANCH',
      scopeId: roleCode === 'MD' ? null : branchId,
      homeBranchId: branchId,
    },
  });
  const u = await prisma.user.create({
    data: {
      type: 'STAFF',
      employeeId: emp.id,
      email: emp.email,
      mobile: emp.mobile,
      passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
      userRoles: {
        create: [
          roleCode === 'MD'
            ? { roleId: role.id, scopeType: 'COMPANY' as const }
            : { roleId: role.id },
        ],
      },
    },
  });
  fx.userIds.push(u.id);
  return { identifier: emp.email as string, password: TEST_PASSWORD };
}

/** A custom BRANCH-scope role with exactly the given permission codes. */
export async function customRole(
  app: INestApplication,
  fx: AnalyticsFixture,
  tag: string,
  permissions: string[],
): Promise<string> {
  const prisma = app.get(PrismaService);
  const code = `T_AN_${tag}_${fx.sfx}`.toUpperCase().slice(0, 40);
  const perms = await prisma.permission.findMany({ where: { code: { in: permissions } } });
  if (perms.length !== permissions.length)
    throw new Error(`Unknown permission in ${permissions.join(',')}`);
  await prisma.role.create({
    data: {
      code,
      name: code,
      dataScope: 'BRANCH',
      rolePermissions: { create: perms.map((p) => ({ permissionId: p.id })) },
    },
  });
  fx.roleCodes.push(code);
  return code;
}

export async function cleanupFixtureUsers(
  app: INestApplication,
  fx: AnalyticsFixture,
): Promise<void> {
  const prisma = app.get(PrismaService);
  await prisma.user.deleteMany({ where: { id: { in: fx.userIds } } }).catch(() => undefined);
  await prisma.role.deleteMany({ where: { code: { in: fx.roleCodes } } }).catch(() => undefined);
}
