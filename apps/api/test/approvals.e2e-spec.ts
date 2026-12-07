import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import {
  BM,
  EXEC,
  Session,
  TEST_PASSWORD,
  bearer,
  createApp,
  drainMessaging,
  login,
} from './helpers';

describe('Approvals inbox (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let exec: Session;
  let bm: Session;
  let zh: Session;
  let outsiderBm: Session;
  let outsiderZh: Session;
  let reasonId: string;
  const made = {
    users: [] as string[],
    employees: [] as string[],
    designations: [] as string[],
    vendors: [] as string[],
    drivers: [] as string[],
    entries: [] as string[],
  };
  const http = () => request(app.getHttpServer());
  const get = (s: Session, p: string) => http().get(`/api/v1${p}`).set(bearer(s));
  const post = (s: Session, p: string) =>
    http().post(`/api/v1${p}`).set(bearer(s)).set('Idempotency-Key', randomUUID());

  const staff = async (
    name: string,
    rank: number,
    roleCode: string,
    scopeType: 'ZONE' | 'BRANCH',
    where: 'mum' | 'other',
  ) => {
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const branch =
      where === 'mum'
        ? mum
        : await prisma.branch.findFirstOrThrow({
            where: { zoneId: { not: mum.zoneId }, isActive: true },
          });
    const level = await prisma.level.findFirstOrThrow({ where: { rank } });
    const sfx = randomBytes(4).toString('hex');
    const d = await prisma.designation.create({
      data: { name: `E2E ${name} ${sfx}`, levelId: level.id, verticalId: exe.verticalId },
    });
    made.designations.push(d.id);
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: d.id,
        homeBranchId: branch.id,
        scopeType,
        scopeId: scopeType === 'ZONE' ? branch.zoneId : branch.id,
      },
    });
    made.employees.push(emp.id);
    const role = await prisma.role.findFirstOrThrow({ where: { code: roleCode } });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: [{ roleId: role.id }] },
      },
    });
    made.users.push(u.id);
    return login(app, { identifier: emp.email as string, password: TEST_PASSWORD });
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    zh = await staff('E2E ZH', 6, 'ZONAL_HEAD', 'ZONE', 'mum');
    outsiderBm = await staff('E2E Far BM', 8, 'BRANCH_MANAGER', 'BRANCH', 'other');
    outsiderZh = await staff('E2E Far ZH', 6, 'ZONAL_HEAD', 'ZONE', 'other');
    reasonId = (
      await prisma.reasonCode.findFirstOrThrow({ where: { type: 'BLACKLIST', isActive: true } })
    ).id;
  });

  afterAll(async () => {
    try {
      await prisma.approvalRequest.deleteMany({
        where: { entityType: 'BlacklistEntry', entityId: { in: made.entries } },
      });
      await prisma.blacklistEntry.deleteMany({ where: { id: { in: made.entries } } });
      await prisma.driver.deleteMany({ where: { id: { in: made.drivers } } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await prisma.designation
      .deleteMany({ where: { id: { in: made.designations } } })
      .catch(() => undefined);
    await drainMessaging(app).catch(() => undefined);
    await app.close();
  });

  let vendorId: string;
  let entryId: string;
  const sfx = randomBytes(3).toString('hex');

  it('is refused for people who cannot approve anything and without a token', async () => {
    await get(exec, '/approvals/pending').expect(403);
    await http().get('/api/v1/approvals/pending').expect(401);
  });

  it('tells the apps through /me who may decide any approval (menu flag)', async () => {
    expect((await get(zh, '/me').expect(200)).body.canDecideApprovals).toBe(true);
    expect((await get(exec, '/me').expect(200)).body.canDecideApprovals).toBe(false);
  });

  it('lists a pending new vendor and a blacklist request for the people who may decide, with decision paths', async () => {
    const v = await post(bm, '/vendors')
      .send({
        type: 'BROKER',
        firm: `E2E Approval Broker ${sfx}`,
        contacts: [
          {
            name: 'Test Contact',
            mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
            consent: true,
          },
        ],
      })
      .expect(201);
    vendorId = v.body.id;
    made.vendors.push(vendorId);
    const driver = await prisma.driver.create({
      data: {
        name: `E2E Driver ${sfx}`,
        mobile: `98${Math.floor(10000000 + Math.random() * 89999999)}`,
      },
    });
    made.drivers.push(driver.id);
    const req = await post(bm, '/blacklist')
      .send({
        entityType: 'DRIVER',
        entityId: driver.id,
        reasonCodeId: reasonId,
        remarks: 'Misconduct on trip',
      })
      .expect(201);
    entryId = req.body.id;
    made.entries.push(entryId);

    const zhList = await get(zh, '/approvals/pending').expect(200);
    const types = zhList.body.data.map((i: { key: string }) => i.key);
    expect(types).toEqual(
      expect.arrayContaining([`VENDOR_ONBOARD:${vendorId}`, `BLACKLIST:${entryId}`]),
    );
    const item = zhList.body.data.find((i: { key: string }) => i.key === `BLACKLIST:${entryId}`);
    expect(item).toMatchObject({
      title: driver.name,
      requestedByName: expect.any(String),
      approvePath: `/blacklist/${entryId}/approve`,
      rejectPath: `/blacklist/${entryId}/reject`,
      reasonRequiredOnReject: true,
    });
    expect(zhList.body.meta.total).toBeGreaterThanOrEqual(2);

    // type filter
    const only = await get(zh, '/approvals/pending?type=VENDOR_ONBOARD').expect(200);
    expect(only.body.data.every((i: { type: string }) => i.type === 'VENDOR_ONBOARD')).toBe(true);

    // nobody sees their own blacklist request in their queue
    const bmList = await get(bm, '/approvals/pending').expect(200);
    expect(bmList.body.data.map((i: { key: string }) => i.key)).not.toContain(
      `BLACKLIST:${entryId}`,
    );
  });

  it('hides approvals outside the approver scope', async () => {
    for (const s of [outsiderBm, outsiderZh]) {
      const res = await get(s, '/approvals/pending').expect(200);
      const keys = res.body.data.map((i: { key: string }) => i.key);
      expect(keys).not.toContain(`VENDOR_ONBOARD:${vendorId}`);
      expect(keys).not.toContain(`BLACKLIST:${entryId}`);
    }
  });

  it('a decision through the listed endpoints removes the item; reject needs a reason', async () => {
    await post(zh, `/blacklist/${entryId}/reject`).send({}).expect(422);
    await post(zh, `/vendors/${vendorId}/reject`).send({}).expect(422);
    await post(zh, `/blacklist/${entryId}/reject`)
      .send({ note: 'Not enough evidence' })
      .expect(200);
    await post(zh, `/vendors/${vendorId}/approve`).send({}).expect(200);
    const res = await get(zh, '/approvals/pending').expect(200);
    const keys = res.body.data.map((i: { key: string }) => i.key);
    expect(keys).not.toContain(`BLACKLIST:${entryId}`);
    expect(keys).not.toContain(`VENDOR_ONBOARD:${vendorId}`);
    const audit = await prisma.auditLog.findMany({
      where: { entity: 'Vendor', entityId: vendorId, action: 'APPROVE' },
    });
    expect(audit.length).toBe(1);
  });
});
