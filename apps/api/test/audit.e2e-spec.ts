import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { ADMIN, BM, EXEC, Session, TEST_PASSWORD, bearer, createApp, login } from './helpers';

describe('Audit log query (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Session;
  let bm: Session;
  const entityId = randomUUID();
  const entity = `E2eAudit${Date.now().toString(36)}`.slice(0, 40);
  const get = (s: Session, p: string) =>
    request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s));

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    bm = await login(app, BM);
    const actor = (await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } })).id;
    for (let i = 0; i < 3; i++)
      await prisma.auditLog.create({
        data: {
          at: new Date(Date.now() - i * 60_000),
          actorId: actor,
          action: i === 0 ? 'UPDATE' : 'CREATE',
          entity,
          entityId,
          before:
            i === 0 ? { status: 'OPEN', clientRatePaise: 100, outstandingPaise: 7 } : undefined,
          after: {
            status: i === 0 ? 'QUOTING' : 'OPEN',
            clientRatePaise: 120,
            outstandingPaise: 9,
          },
        },
      });
  });

  const made = { users: [] as string[], employees: [] as string[], roles: [] as string[] };
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await prisma.role.deleteMany({ where: { id: { in: made.roles } } }).catch(() => undefined);
    await app.close();
  });

  const staffAt = async (branchCode: string, name: string, roleId?: string) => {
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const br = await prisma.branch.findFirstOrThrow({ where: { code: branchCode } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `aud-${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: br.id,
        homeBranchId: br.id,
      },
    });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        ...(roleId ? { userRoles: { create: [{ roleId }] } } : {}),
      },
    });
    made.users.push(u.id);
    made.employees.push(emp.id);
    return { identifier: emp.email as string, password: TEST_PASSWORD };
  };

  it('is admin only: a user without audit.view gets 403, anonymous 401', async () => {
    await get(bm, '/audit').expect(403);
    await get(bm, `/audit/${randomUUID()}`).expect(403);
    await request(app.getHttpServer()).get('/api/v1/audit').expect(401);
  });

  it('filters by entity, entityId, actor, action and date range, newest first', async () => {
    const all = await get(admin, `/audit?entity=${entity}&entityId=${entityId}`).expect(200);
    expect(all.body.data).toHaveLength(3);
    expect(all.body.data[0].action).toBe('UPDATE');
    const ats = all.body.data.map((r: { at: string }) => Date.parse(r.at));
    expect(ats).toEqual([...ats].sort((a, b) => b - a));
    const actorId = all.body.data[0].actorId;
    expect(
      (await get(admin, `/audit?entity=${entity}&actorId=${actorId}`).expect(200)).body.data,
    ).toHaveLength(3);
    expect(
      (await get(admin, `/audit?entity=${entity}&actorId=${randomUUID()}`).expect(200)).body.data,
    ).toHaveLength(0);
    expect(
      (await get(admin, `/audit?entity=${entity}&action=CREATE`).expect(200)).body.data,
    ).toHaveLength(2);
    const from = new Date(Date.now() - 30_000).toISOString();
    expect(
      (await get(admin, `/audit?entity=${entity}&from=${encodeURIComponent(from)}`).expect(200))
        .body.data,
    ).toHaveLength(1);
  });

  it('pages with an opaque cursor', async () => {
    const p1 = await get(admin, `/audit?entity=${entity}&limit=2&withTotal=true`).expect(200);
    expect(p1.body.data).toHaveLength(2);
    expect(p1.body.meta).toMatchObject({ limit: 2, total: 3 });
    const p2 = await get(
      admin,
      `/audit?entity=${entity}&limit=2&cursor=${p1.body.meta.nextCursor}`,
    ).expect(200);
    expect(p2.body.data).toHaveLength(1);
    expect(p2.body.meta.nextCursor).toBeNull();
  });

  it('masks confidential before/after values for callers without the field group', async () => {
    const res = await get(admin, `/audit?entity=${entity}&action=UPDATE`).expect(200);
    const row = res.body.data[0];
    expect(row.after).toEqual({ status: 'QUOTING', outstandingPaise: 9 }); // admin holds `outstanding` only
    expect(row.before).toEqual({ status: 'OPEN', outstandingPaise: 7 });
    expect(JSON.stringify(row.diff)).not.toContain('120');
    expect(row.diff).toEqual(
      expect.arrayContaining([
        { field: 'clientRatePaise', masked: true },
        { field: 'status', before: 'OPEN', after: 'QUOTING' },
      ]),
    );
    const one = await get(admin, `/audit/${row.id}`).expect(200);
    expect(one.body.after.clientRatePaise).toBeUndefined();
  });

  it('limits the range to 12 months and validates ids and dates', async () => {
    const r = await get(admin, `/audit?from=2020-01-01T00:00:00Z&to=2026-01-01T00:00:00Z`).expect(
      422,
    );
    expect(r.body.errors[0].code).toBe('RANGE_TOO_LONG');
    await get(admin, '/audit?entityId=nope').expect(422);
    await get(admin, '/audit?action=EXPLODE').expect(422);
  });

  it('hides the vendor rate and nested confidential keys in the feed, the placement timeline shape and the xlsx export', async () => {
    const id = randomUUID();
    await prisma.auditLog.create({
      data: {
        actorId: (await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } })).id,
        action: 'UPDATE',
        entity,
        entityId: id,
        before: { lines: [{ qty: 1, targetRatePaise: 55501 }] },
        after: {
          lineNo: 1,
          ratePaise: 77701,
          data: { ratePaise: 77702 },
          lines: [{ qty: 2, targetRatePaise: 55502 }],
        },
      },
    });
    // the seeded administrator holds neither rates.view nor placements.allocate
    const feed = await get(admin, `/audit?entityId=${id}`).expect(200);
    expect(JSON.stringify(feed.body)).not.toMatch(/7770|5550|targetRatePaise/);
    const res = await get(admin, `/audit/export?entityId=${id}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body as never);
    const cells: string[] = [];
    wb.worksheets[0]?.eachRow((row) => row.eachCell((c) => cells.push(String(c.value))));
    const dump = cells.join('|');
    expect(dump).not.toMatch(/7770|5550|targetRatePaise/);
    expect(dump).toContain('lines'); // the non-confidential field is still listed
  });

  it('the actor picker follows the viewer data scope', async () => {
    const role = await prisma.role.create({
      data: {
        code: `T_AUD_${randomBytes(3).toString('hex').toUpperCase()}`,
        name: 'e2e audit viewer',
        dataScope: 'BRANCH',
        isSystem: false,
        rolePermissions: { create: [{ permission: { connect: { code: 'audit.view' } } }] },
      },
    });
    made.roles.push(role.id);
    const tag = `Zzscope${randomBytes(3).toString('hex')}`;
    await staffAt('PUN', `${tag} Pune`);
    const viewer = await login(app, await staffAt('MUM', `${tag} Mumbai`, role.id));
    const mine = await get(viewer, `/audit/actors?q=${tag}`).expect(200);
    expect(mine.body.data.map((a: { name: string }) => a.name)).toEqual([`${tag} Mumbai`]);
    const all = await get(admin, `/audit/actors?q=${tag}`).expect(200);
    expect(all.body.data).toHaveLength(2);
  });

  describe('record history (US-M14-06, audit.record_history)', () => {
    const vendorIds: string[] = [];
    const mkVendor = async (branchCode: string) => {
      const branch = await prisma.branch.findFirstOrThrow({ where: { code: branchCode } });
      const v = await prisma.vendor.create({
        data: {
          type: 'BROKER',
          firm: `E2E hist ${randomBytes(3).toString('hex')}`,
          status: 'ACTIVE',
          appStatus: 'ACTIVE',
          onboardingBranchId: branch.id,
        },
      });
      vendorIds.push(v.id);
      const actor = (await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } })).id;
      await prisma.auditLog.createMany({
        data: [
          {
            actorId: actor,
            at: new Date(Date.now() - 60_000),
            action: 'CREATE',
            entity: 'Vendor',
            entityId: v.id,
            branchId: branch.id,
            after: { firm: v.firm, status: 'ACTIVE' },
          },
          {
            actorId: actor,
            action: 'UPDATE',
            entity: 'Vendor',
            entityId: v.id,
            branchId: branch.id,
            before: { status: 'ACTIVE', clientRatePaise: 5 },
            after: { status: 'BLOCKED', clientRatePaise: 9 },
          },
        ],
      });
      return v.id;
    };
    afterAll(async () => {
      await prisma.auditLog
        .deleteMany({ where: { entityId: { in: vendorIds } } })
        .catch(() => undefined);
      await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } }).catch(() => undefined);
    });

    it('lists one vendor history for the Branch Manager of its branch, newest first, masked like the log', async () => {
      const id = await mkVendor('MUM');
      const res = await get(bm, `/audit/records/vendor/${id}`).expect(200);
      expect(res.body.data.map((r: { action: string }) => r.action)).toEqual(['UPDATE', 'CREATE']);
      expect(res.body.data.every((r: { entityId: string }) => r.entityId === id)).toBe(true);
      const upd = res.body.data[0];
      expect(upd.diff).toEqual(
        expect.arrayContaining([{ field: 'status', before: 'ACTIVE', after: 'BLOCKED' }]),
      );
      // the administrator holds no client_rate group: only "changed" is shown
      const adm = await get(admin, `/audit/records/Vendor/${id}`).expect(200);
      expect(adm.body.data[0].diff).toEqual(
        expect.arrayContaining([{ field: 'clientRatePaise', masked: true }]),
      );
      expect(JSON.stringify(adm.body)).not.toMatch(/clientRatePaise":\s*[59]/);
      const p1 = await get(bm, `/audit/records/Vendor/${id}?limit=1`).expect(200);
      expect(p1.body.data).toHaveLength(1);
      const p2 = await get(
        bm,
        `/audit/records/Vendor/${id}?limit=1&cursor=${p1.body.meta.nextCursor}`,
      ).expect(200);
      expect(p2.body.data[0].action).toBe('CREATE');
    });

    it('answers 404 for a record of another branch, and for a missing record', async () => {
      const other = await mkVendor('PUN');
      await get(bm, `/audit/records/Vendor/${other}`).expect(404);
      await get(bm, `/audit/records/Vendor/${randomUUID()}`).expect(404);
      await get(bm, `/audit/records/Quote/${randomUUID()}`).expect(404);
      await get(bm, `/audit/records/Enquiry/${randomUUID()}`).expect(404);
      await get(bm, `/audit/records/Vendor/not-a-uuid`).expect(404);
      await get(admin, `/audit/records/Vendor/${other}`).expect(200);
    });

    it('rejects unsupported entities (422), callers without the code (403) and anonymous (401)', async () => {
      const id = await mkVendor('MUM');
      const bad = await get(bm, `/audit/records/Setting/${id}`).expect(422);
      expect(bad.body.errors[0].code).toBe('UNSUPPORTED_ENTITY');
      const exec = await login(app, EXEC);
      await get(exec, `/audit/records/Vendor/${id}`).expect(403);
      await request(app.getHttpServer()).get(`/api/v1/audit/records/Vendor/${id}`).expect(401);
    });
  });
});
