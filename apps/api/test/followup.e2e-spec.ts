import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import {
  ADMIN,
  BM,
  EXEC,
  Session,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

describe('Sprint 3 follow-ups (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Session;
  let exec: Session;
  let bm: Session;
  let cfo: Session;
  let cfoId: string;
  const locs: string[] = [];
  const sfx = Date.now().toString(36).toUpperCase().slice(-5);
  const api = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) => request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s)),
  });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    // leftovers of an aborted earlier run
    const old = await prisma.location.findMany({
      where: { name: { startsWith: 'Resolve' } },
      select: { id: true },
    });
    const oldIds = old.map((l) => l.id);
    await prisma.route.updateMany({
      where: { OR: [{ originId: { in: oldIds } }, { destinationId: { in: oldIds } }] },
      data: { returnRouteId: null },
    });
    await prisma.route.deleteMany({
      where: { OR: [{ originId: { in: oldIds } }, { destinationId: { in: oldIds } }] },
    });
    await prisma.location.deleteMany({ where: { id: { in: oldIds } } });
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    const u = await createStaffUser(app, ['CFO']);
    cfoId = u.id;
    cfo = await login(app, u);
    for (const n of ['Zorbaville', 'Quentopur']) {
      const r = await api(admin)
        .post('/locations')
        .send({ name: `${n}${sfx}`, state: 'Maharashtra', confirmSimilar: true })
        .expect(201);
      locs.push(r.body.id);
    }
  });

  afterAll(async () => {
    await prisma.route.updateMany({
      where: { OR: [{ originId: { in: locs } }, { destinationId: { in: locs } }] },
      data: { returnRouteId: null },
    });
    await prisma.route.deleteMany({
      where: { OR: [{ originId: { in: locs } }, { destinationId: { in: locs } }] },
    });
    await prisma.location.deleteMany({ where: { id: { in: locs } } });
    await deleteUsers(app, [cfoId]);
    await app.close();
  });

  it('routes/resolve creates a missing route with its return route, then finds it', async () => {
    const [a, b] = locs;
    const first = await api(exec).post('/routes/resolve').send({ originId: a, destinationId: b });
    expect(first.status).toBe(200);
    expect(first.body.created).toBe(true);
    expect(first.body.returnRoute).toBeTruthy();
    const again = await api(exec).post('/routes/resolve').send({ originId: a, destinationId: b });
    expect(again.body.created).toBe(false);
    expect(again.body.id).toBe(first.body.id);
    const audit = await prisma.auditLog.count({
      where: { entity: 'Route', entityId: first.body.id, action: 'CREATE' },
    });
    expect(audit).toBe(1);
  });

  it('routes/resolve is refused without a create permission and validates the places', async () => {
    const [a, b] = locs;
    await api(cfo).post('/routes/resolve').send({ originId: a, destinationId: b }).expect(403);
    const same = await api(exec).post('/routes/resolve').send({ originId: a, destinationId: a });
    expect(same.status).toBe(422);
  });

  it('lookups give light rows to a user without masters.view or org.view', async () => {
    const vt = await api(exec).get('/lookups/vehicle-types?pageSize=5').expect(200);
    expect(vt.body.data[0]).toEqual(
      expect.objectContaining({ id: expect.any(String), name: expect.any(String) }),
    );
    const rc = await api(exec).get('/lookups/reason-codes?type=CANCEL').expect(200);
    expect(rc.body.data.length).toBeGreaterThan(0);
    expect(rc.body.data[0]).toHaveProperty('nameHi');
    const rt = await api(exec).get(`/lookups/routes?originId=${locs[0]}`).expect(200);
    expect(rt.body.data[0].name).toContain('→');
    const loc = await api(exec).get(`/lookups/locations?q=Zorbaville${sfx}`).expect(200);
    expect(loc.body.data.map((l: { id: string }) => l.id)).toContain(locs[0]);
    await api(exec).get('/lookups/regions').expect(200);
  });

  it('lookup branches follow the data scope', async () => {
    const all = await api(admin).get('/lookups/branches?pageSize=100').expect(200);
    const mine = await api(bm).get('/lookups/branches?pageSize=100').expect(200);
    expect(mine.body.data.length).toBeGreaterThan(0);
    expect(mine.body.data.length).toBeLessThan(all.body.data.length);
  });

  it('audit rows carry actorName; actors can be searched by name', async () => {
    const emp = await prisma.employee.findFirst({
      where: { users: { email: ADMIN.identifier } },
      select: { name: true },
    });
    const list = await api(admin).get('/audit?limit=50').expect(200);
    expect(list.body.data[0]).toHaveProperty('actorName');
    expect(list.body.data[0]).toHaveProperty('branchName');
    if (emp) {
      const res = await api(admin)
        .get(`/audit/actors?q=${encodeURIComponent(emp.name.slice(0, 4))}`)
        .expect(200);
      expect(res.body.data.map((a: { name: string }) => a.name)).toContain(emp.name);
    }
    await api(admin).get('/audit/actors?q=a').expect(422);
  });

  it('audit export needs audit.view and export.run, returns xlsx and writes an EXPORT row', async () => {
    await api(bm).get('/audit/export').expect(403);
    const before = await prisma.auditLog.count({ where: { action: 'EXPORT', entity: 'AuditLog' } });
    const res = await api(admin)
      .get('/audit/export')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body as never);
    const ws = wb.worksheets[0]!;
    expect(ws.rowCount).toBeGreaterThan(1);
    expect(ws.getRow(1).getCell(1).value).toBe('When');
    const after = await prisma.auditLog.count({ where: { action: 'EXPORT', entity: 'AuditLog' } });
    expect(after).toBe(before + 1);
  });

  it('matching preview names the vendor and vehicle; drivers list names the vendor', async () => {
    const [a, b] = locs;
    const vt = await prisma.vehicleType.findFirstOrThrow({ where: { isActive: true } });
    const branch = await prisma.branch.findFirstOrThrow({ where: { isActive: true } });
    const res = await api(exec)
      .get(
        `/matching/preview?fromLocationId=${a}&toLocationId=${b}&vehicleTypeId=${vt.id}&branchId=${branch.id}`,
      )
      .expect(200);
    for (const r of [...res.body.recipients, ...res.body.notIncluded]) {
      expect(r).toHaveProperty('vendorName');
      expect(r).toHaveProperty('vehicleRegNo');
    }
    const drivers = await api(admin).get('/drivers?pageSize=5').expect(200);
    for (const d of drivers.body.data) expect(d).toHaveProperty('vendor');
  });

  it('MD sees eligible vendors (docs 03 s4.3) and zone heads manage own fleet', async () => {
    const roles = await prisma.role.findMany({
      where: { code: { in: ['MD', 'ZONAL_HEAD', 'RM'] } },
      include: { rolePermissions: { include: { permission: true } } },
    });
    const has = (code: string, perm: string) =>
      roles.find((r) => r.code === code)?.rolePermissions.some((p) => p.permission.code === perm);
    expect(has('MD', 'supply.view_eligible_vendors')).toBe(true);
    expect(has('ZONAL_HEAD', 'ownfleet.update')).toBe(true);
    expect(has('RM', 'ownfleet.update')).toBe(true);
  });
});
