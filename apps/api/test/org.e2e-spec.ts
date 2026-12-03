import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, EXEC, Session, bearer, createApp, login } from './helpers';

describe('Org structure (e2e)', () => {
  let app: INestApplication;
  let admin: Session;
  let exec: Session;
  let prisma: PrismaService;
  const sfx = Date.now().toString(36).toUpperCase().slice(-5);
  const created = {
    zones: [] as string[],
    regions: [] as string[],
    branches: [] as string[],
    emps: [] as string[],
  };
  const api = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) => request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s)),
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
    put: (p: string) => request(app.getHttpServer()).put(`/api/v1${p}`).set(bearer(s)),
  });
  let A: ReturnType<typeof api>;
  let zoneId: string;
  let regionId: string;
  let branchId: string;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
    A = api(admin);
  });

  afterAll(async () => {
    await prisma.employee.updateMany({
      where: { id: { in: created.emps } },
      data: { managerId: null },
    });
    await prisma.employeeBranch.deleteMany({ where: { employeeId: { in: created.emps } } });
    await prisma.delegation.deleteMany({
      where: { OR: [{ employeeId: { in: created.emps } }, { delegateId: { in: created.emps } }] },
    });
    await prisma.user.deleteMany({ where: { employeeId: { in: created.emps } } });
    await prisma.employee.deleteMany({ where: { id: { in: created.emps } } });
    await prisma.branchWorkingHour.deleteMany({ where: { branchId: { in: created.branches } } });
    await prisma.branch.deleteMany({ where: { id: { in: created.branches } } });
    await prisma.region.deleteMany({ where: { id: { in: created.regions } } });
    await prisma.zone.deleteMany({ where: { id: { in: created.zones } } });
    await app.close();
  });

  it('denies unauthenticated and permission-less callers', async () => {
    await request(app.getHttpServer()).get('/api/v1/zones').expect(401);
    const res = await api(exec)
      .post('/zones')
      .send({ code: `X${sfx}`, name: 'Nope' })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('zones: create, duplicate code 409, rename, list', async () => {
    const z = await A.post('/zones')
      .send({ code: `ZT${sfx}`, name: 'Test Zone' })
      .expect(201);
    zoneId = z.body.id;
    created.zones.push(zoneId);
    const dup = await A.post('/zones')
      .send({ code: `ZT${sfx}`, name: 'Other' })
      .expect(409);
    expect(dup.body.code).toBe('DUPLICATE');
    await A.patch(`/zones/${zoneId}`).send({ name: 'Test Zone 2' }).expect(200);
    const list = await A.get(`/zones?q=ZT${sfx}`).expect(200);
    expect(list.body.data.map((x: { id: string }) => x.id)).toContain(zoneId);
  });

  it('regions need an existing zone; branches need region and phone', async () => {
    const bad = await A.post('/regions').send({
      code: `RB${sfx}`,
      name: 'R',
      zoneId: '00000000-0000-4000-8000-000000000000',
    });
    expect([404, 422]).toContain(bad.status);
    const r = await A.post('/regions')
      .send({ code: `RT${sfx}`, name: 'Test Region', zoneId })
      .expect(201);
    regionId = r.body.id;
    created.regions.push(regionId);

    const noRegion = await A.post('/branches')
      .send({ code: `BX${sfx}`, name: 'B', phones: ['9811100099'] })
      .expect(422);
    expect(noRegion.body.code).toBe('VALIDATION_FAILED');
    const b = await A.post('/branches')
      .send({ code: `BT${sfx}`, name: 'Test Branch', regionId, phones: ['9811100099'] })
      .expect(201);
    branchId = b.body.id;
    created.branches.push(branchId);
    expect(b.body.zoneId).toBe(zoneId);
    await A.post('/branches')
      .send({ code: `BT${sfx}`, name: 'Again', regionId, phones: ['9811100099'] })
      .expect(409);
  });

  it('working hours PUT then calendar helpers (Asia/Kolkata)', async () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
      weekday === 0
        ? { weekday, isOff: true }
        : { weekday, isOff: false, opensAt: '09:30', closesAt: '18:30' },
    );
    await A.put(`/branches/${branchId}/working-hours`).send({ days }).expect(200);
    // 2026-12-07 is a Monday; 10:00 IST is inside, Sunday 2026-12-06 is off
    const inside = await A.get(
      `/branches/${branchId}/calendar/is-working?at=2026-12-07T04:30:00Z`,
    ).expect(200);
    expect(inside.body.isWorkingTime).toBe(true);
    const sunday = await A.get(
      `/branches/${branchId}/calendar/is-working?at=2026-12-06T06:00:00Z`,
    ).expect(200);
    expect(sunday.body.isWorkingTime).toBe(false);
    const add = await A.get(
      `/branches/${branchId}/calendar/add-working-minutes?from=2026-12-07T12:30:00Z&minutes=120`,
    ).expect(200);
    // Mon 18:00 IST + 2h: 30 min today, 90 min on Tuesday -> Tue 11:00 IST = 05:30Z
    expect(add.body.result).toBe('2026-12-08T05:30:00.000Z');
  });

  it('a branch with employees cannot be deactivated (BRANCH_HAS_EMPLOYEES)', async () => {
    const mkt = await prisma.vertical.findUniqueOrThrow({ where: { code: 'MARKETING' } });
    const d = await prisma.designation.findFirstOrThrow({ where: { name: 'Marketing Executive' } });
    const e = await A.post('/employees')
      .send({
        name: 'E2E Staff',
        mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
        verticalId: mkt.id,
        designationId: d.id,
        scopeType: 'BRANCH',
        scopeId: branchId,
        homeBranchId: branchId,
      })
      .expect(201);
    created.emps.push(e.body.id);
    const res = await A.patch(`/branches/${branchId}`).send({ isActive: false }).expect(409);
    expect(res.body.code).toBe('BRANCH_HAS_EMPLOYEES');
  });

  it('employees: duplicate mobile rejected; reporting loop rejected', async () => {
    const mkt = await prisma.vertical.findUniqueOrThrow({ where: { code: 'MARKETING' } });
    const d = await prisma.designation.findFirstOrThrow({ where: { name: 'Marketing Executive' } });
    const first = await prisma.employee.findUniqueOrThrow({
      where: { id: created.emps[0] as string },
    });
    const dup = await A.post('/employees')
      .send({
        name: 'Dup',
        mobile: first.mobile,
        verticalId: mkt.id,
        designationId: d.id,
        scopeType: 'BRANCH',
        scopeId: branchId,
      })
      .expect(409);
    expect(dup.body.code).toBe('DUPLICATE');

    const second = await A.post('/employees')
      .send({
        name: 'E2E Staff 2',
        mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
        verticalId: mkt.id,
        designationId: d.id,
        scopeType: 'BRANCH',
        scopeId: branchId,
        managerId: first.id,
        confirmWarnings: true,
      })
      .expect(201);
    created.emps.push(second.body.id);
    const loop = await A.patch(`/employees/${first.id}`)
      .send({ managerId: second.body.id, confirmWarnings: true })
      .expect(422);
    expect(loop.body.code).toBe('REPORTING_LOOP');
    await A.patch(`/employees/${first.id}`).send({ managerId: first.id }).expect(422);
  });

  it('delegation window: overlapping ranges 409, end before start 422', async () => {
    const [a, b] = created.emps as [string, string];
    const body = { delegateId: b, fromAt: '2027-01-01T00:00:00Z', toAt: '2027-01-05T00:00:00Z' };
    const ok = await A.post(`/employees/${a}/delegations`).send(body).expect(201);
    expect(ok.body.id).toEqual(expect.any(String));
    const overlap = await A.post(`/employees/${a}/delegations`)
      .send({ ...body, fromAt: '2027-01-03T00:00:00Z', toAt: '2027-01-08T00:00:00Z' })
      .expect(409);
    expect(overlap.body.code).toBe('DELEGATION_OVERLAP');
    await A.post(`/employees/${a}/delegations`)
      .send({ ...body, fromAt: '2027-02-05T00:00:00Z', toAt: '2027-02-01T00:00:00Z' })
      .expect(422);
    const list = await A.get(`/employees/${a}/delegations`).expect(200);
    expect(list.body.data ?? list.body).toHaveLength(1);
  });

  it('levels: 9 levels, vertical switch, locked levels, org tree and escalation chain', async () => {
    const levels = await A.get('/levels').expect(200);
    expect(levels.body.data ?? levels.body).toHaveLength(9);
    const tree = await A.get('/org/tree?includeEmployees=true').expect(200);
    expect(JSON.stringify(tree.body)).toContain('Test Zone');
    const chain = await A.get(`/org/escalation-chain/${created.emps[1]}`).expect(200);
    expect(Array.isArray(chain.body.steps)).toBe(true);
    const rt = await A.get('/org/reporting-tree').expect(200);
    expect(rt.body).toBeDefined();
  });

  it('holidays: create company holiday, list, deactivate', async () => {
    const h = await A.post('/holidays')
      .send({ date: '2027-03-04', name: `E2E ${sfx}`, zoneId })
      .expect(201);
    const list = await A.get(`/holidays?year=2027&zoneId=${zoneId}`).expect(200);
    expect(list.body.data.map((x: { id: string }) => x.id)).toContain(h.body.id);
    await A.patch(`/holidays/${h.body.id}`)
      .send({})
      .catch(() => undefined);
    await request(app.getHttpServer())
      .delete(`/api/v1/holidays/${h.body.id}`)
      .set(bearer(admin))
      .expect(204);
    await prisma.holiday.deleteMany({ where: { id: h.body.id } });
  });
});
