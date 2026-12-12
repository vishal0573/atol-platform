import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PermStaff } from './perm-staff';
import { ADMIN, bearer, createApp, login } from './helpers';
import request from 'supertest';

/**
 * Scope review (audit P2): one proof per model that a user outside the data scope cannot reach another scope's
 * record. Rates (history rows), import batches, report schedules and the vendor finder. Out of scope reads are 404
 * (by id) or 403 (an explicit branch filter outside the scope); lists simply do not contain the row.
 */
describe('Scope review: rates, imports, report schedules, vendor finder (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const staff = () => new PermStaff(app, prisma);
  let ps: PermStaff;
  let other: { branchId: string; employeeId: string; userId: string };
  let mum: Awaited<ReturnType<PermStaff['make']>>;
  let routeId: string;
  let vehicleTypeId: string;
  let vendorId: string;
  const rateIds: string[] = [];
  const fileIds: string[] = [];
  const batchIds: string[] = [];
  const scheduleIds: string[] = [];

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    ps = staff();
    const otherBranch = await prisma.branch.findFirstOrThrow({ where: { code: { not: 'MUM' } } });
    const role = await ps.role(
      ['rates.view', 'import.run', 'reports.schedule', 'finder.view', 'analytics.advanced'],
      'BRANCH',
    );
    mum = await ps.make({ name: 'Scope MUM', roles: [role], branchCode: 'MUM' });
    const oth = await ps.make({ name: 'Scope OTH', roles: [role], branchCode: otherBranch.code });
    other = { branchId: oth.branchId, employeeId: oth.employeeId, userId: oth.userId };

    const route = await prisma.route.findFirstOrThrow({});
    routeId = route.id;
    vehicleTypeId = (await prisma.vehicleType.findFirstOrThrow({})).id;
    vendorId = (await prisma.vendor.findFirstOrThrow({ where: { deletedAt: null } })).id;

    const rate = await prisma.rateHistory.create({
      data: {
        placedAt: new Date(),
        routeId,
        vehicleTypeId,
        vendorId,
        branchId: other.branchId,
        ratePaise: 123_456n,
        qty: 1,
        sourceVehicle: 'BROKER',
        isInternal: false,
      },
    });
    rateIds.push(rate.id);

    const sfx = randomBytes(4).toString('hex');
    const file = await prisma.fileObject.create({
      data: {
        kind: 'IMPORT',
        storageKey: `scope-review/${sfx}.xlsx`,
        fileName: 'scope.xlsx',
        mime: 'application/octet-stream',
        sizeBytes: 1n,
        sha256: randomBytes(32).toString('hex'),
      },
    });
    fileIds.push(file.id);
    const batch = await prisma.importBatch.create({
      data: { type: 'CLIENTS', fileId: file.id, status: 'VALIDATED', uploadedById: other.userId },
    });
    batchIds.push(batch.id);

    const sched = await prisma.reportSchedule.create({
      data: {
        name: `scope ${sfx}`,
        report: 'funnel.enquiries',
        cron: '0 8 * * *',
        recipients: { roles: ['BRANCH_MANAGER'] },
        ownerId: other.employeeId,
        filters: { window: 'yesterday' },
      },
    });
    scheduleIds.push(sched.id);
  }, 120_000);

  afterAll(async () => {
    await prisma.reportRun.deleteMany({ where: { scheduleId: { in: scheduleIds } } });
    await prisma.reportSchedule.deleteMany({ where: { id: { in: scheduleIds } } });
    await prisma.importBatch.deleteMany({ where: { id: { in: batchIds } } });
    await prisma.fileObject.deleteMany({ where: { id: { in: fileIds } } });
    await prisma.rateHistory.deleteMany({ where: { id: { in: rateIds } } });
    await ps.cleanup();
    await app.close();
  });

  it('rates: history rows of another branch are not listed outside the scope, but are for company scope', async () => {
    const path = `/rates/history?routeId=${routeId}&vehicleTypeId=${vehicleTypeId}&pageSize=100`;
    const own = await mum.call.get(path).expect(200);
    expect(
      own.body.data.some((r: { ratePaise: unknown }) => String(r.ratePaise) === '123456'),
    ).toBe(false);
    const md = await login(app, { identifier: 'md@atol.local', password: 'Demo@12345' });
    const all = await request(app.getHttpServer())
      .get(`/api/v1${path}`)
      .set(bearer(md))
      .expect(200);
    expect(
      all.body.data.some((r: { ratePaise: unknown }) => String(r.ratePaise) === '123456'),
    ).toBe(true);
  });

  it('imports: a batch uploaded in another branch is 404 by id, in the list and for approve/reject', async () => {
    const id = batchIds[0];
    await mum.call.get(`/imports/${id}`).expect(404);
    await mum.call.get(`/imports/${id}/error-file`).expect(404);
    await mum.call.post(`/imports/${id}/approve`).send({}).expect(404);
    await mum.call.post(`/imports/${id}/reject`).expect(404);
    const list = await mum.call.get('/imports?pageSize=100').expect(200);
    expect(list.body.data.some((b: { id: string }) => b.id === id)).toBe(false);
    const admin = await login(app, ADMIN);
    await request(app.getHttpServer()).get(`/api/v1/imports/${id}`).set(bearer(admin)).expect(200);
  });

  it("report schedules: another owner's schedule is 404 for read, change, delete, run and run log", async () => {
    const id = scheduleIds[0];
    await mum.call.patch(`/report-schedules/${id}`).send({ name: 'hijack' }).expect(404);
    await mum.call.del(`/report-schedules/${id}`).expect(404);
    await mum.call.post(`/report-schedules/${id}/run`).send({}).expect(404);
    await mum.call.get(`/report-schedules/${id}/runs`).expect(404);
    const list = await mum.call.get('/report-schedules').expect(200);
    expect(list.body.data.some((s: { id: string }) => s.id === id)).toBe(false);
    const row = await prisma.reportSchedule.findUniqueOrThrow({ where: { id } });
    expect(row.name).not.toBe('hijack');
    expect(row.isActive).toBe(true);
  });

  it('vendor finder: asking for the history of a branch outside the scope is 403', async () => {
    const base = `/analytics/vendor-finder?routeId=${routeId}&vehicleTypeId=${vehicleTypeId}`;
    await mum.call.get(`${base}&branchId=${other.branchId}&rank=trips`).expect(403);
    await mum.call.get(`${base}&branchId=${mum.branchId}&rank=trips`).expect(200);
  });
});
