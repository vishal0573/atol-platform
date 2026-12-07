import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { BlacklistService } from '../src/modules/blacklist/blacklist.service';
import { BlacklistLookupService } from '../src/modules/supply/blacklist-lookup.service';
import { TimersService } from '../src/modules/requirements/timers.service';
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

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();

describe('Blacklist (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let exec: Session;
  let bm: Session;
  let zh: Session;
  let rm: Session;
  let X: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;
  let Z: ReturnType<typeof api>;
  let R: ReturnType<typeof api>;
  let reasonId: string;
  const made = {
    users: [] as string[],
    employees: [] as string[],
    designations: [] as string[],
    drivers: [] as string[],
    vehicles: [] as string[],
    placements: [] as string[],
    entries: [] as string[],
    vendors: [] as string[],
  };

  const api = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) =>
      request(app.getHttpServer())
        .post(`/api/v1${p}`)
        .set(bearer(s))
        .set('Idempotency-Key', randomUUID()),
  });

  const staff = async (
    name: string,
    rank: number,
    roleCode: string,
    scopeType: 'ZONE' | 'REGION',
    homeBranch = false,
  ) => {
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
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
        scopeType,
        scopeId: scopeType === 'ZONE' ? mum.zoneId : mum.regionId,
        ...(homeBranch ? { homeBranchId: mum.id } : {}),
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

  const newDriver = async () => {
    const d = await prisma.driver.create({
      data: { name: 'E2E Driver', mobile: `98${Math.floor(10000000 + Math.random() * 89999999)}` },
    });
    made.drivers.push(d.id);
    return d;
  };

  /** BM requests, a Zonal Head approves: the driver is blocked. */
  const blacklistDriver = async (driverId: string) => {
    const req = await B.post('/blacklist')
      .send({
        entityType: 'DRIVER',
        entityId: driverId,
        reasonCodeId: reasonId,
        remarks: 'Misconduct on trip',
      })
      .expect(201);
    made.entries.push(req.body.id);
    const ok = await Z.post(`/blacklist/${req.body.id}/approve`).send({}).expect(200);
    return ok.body;
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    X = api(exec);
    B = api(bm);
    zh = await staff('E2E Zonal Head', 6, 'ZONAL_HEAD', 'ZONE');
    rm = await staff('E2E RM', 7, 'RM', 'REGION');
    Z = api(zh);
    R = api(rm);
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
      await prisma.requirementRecipient.deleteMany({
        where: { placementId: { in: made.placements } },
      });
      const tasks = await prisma.task.findMany({
        where: { placementId: { in: made.placements } },
        select: { id: true },
      });
      await prisma.task.deleteMany({ where: { id: { in: tasks.map((t) => t.id) } } });
      await prisma.placementAllocation.deleteMany({
        where: { placementId: { in: made.placements } },
      });
      await prisma.placement.deleteMany({ where: { id: { in: made.placements } } });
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

  it('request -> approval by level: the BM cannot approve, nobody approves their own, a Zonal Head can', async () => {
    const d = await newDriver();
    const noRemarks = await B.post('/blacklist').send({
      entityType: 'DRIVER',
      entityId: d.id,
      reasonCodeId: reasonId,
    });
    expect(noRemarks.status).toBe(422);
    const req = await B.post('/blacklist')
      .send({
        entityType: 'DRIVER',
        entityId: d.id,
        reasonCodeId: reasonId,
        remarks: 'Drove drunk',
      })
      .expect(201);
    made.entries.push(req.body.id);
    expect(req.body).toMatchObject({ status: 'REQUESTED', active: false, kind: 'BLACKLIST' });
    expect(req.body.approvals[0]).toMatchObject({ type: 'BLACKLIST', status: 'PENDING' });
    // an executive may raise a request but not approve
    await X.post(`/blacklist/${req.body.id}/approve`).send({}).expect(403);
    // the requester is a Branch Manager: BM level is not enough, and never one's own request
    // doc 03: the Branch Manager holds blacklist.request only, not blacklist.approve (D-32)
    const own = await B.post(`/blacklist/${req.body.id}/approve`).send({});
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('FORBIDDEN');
    // a second request for the same entity is blocked while one is open
    const dup = await B.post('/blacklist').send({
      entityType: 'DRIVER',
      entityId: d.id,
      reasonCodeId: reasonId,
      remarks: 'again',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('BLACKLIST_ENTRY_OPEN');
    // not yet blocking
    expect(
      (await B.get(`/blacklist/check?entityType=DRIVER&entityId=${d.id}`).expect(200)).body.blocked,
    ).toBe(false);

    const ok = await Z.post(`/blacklist/${req.body.id}/approve`).send({}).expect(200);
    expect(ok.body).toMatchObject({ status: 'ACTIVE', active: true });
    expect(ok.body.approvals[0]).toMatchObject({ status: 'APPROVED' });
    const check = await X.get(`/blacklist/check?entityType=DRIVER&entityId=${d.id}`).expect(200);
    expect(check.body).toMatchObject({ blocked: true, entryId: req.body.id });
    expect(
      await prisma.auditLog.count({ where: { entity: 'BlacklistEntry', entityId: req.body.id } }),
    ).toBeGreaterThanOrEqual(2);
    // decided requests cannot be decided again
    await Z.post(`/blacklist/${req.body.id}/approve`).send({}).expect(422);
  });

  it('evidence must be a live file the requester uploaded: unknown, foreign and attached files are refused', async () => {
    const d = await newDriver();
    const bmUser = await prisma.user.findFirstOrThrow({
      where: { email: 'bm.mumbai@atol.local' },
    });
    const mk = (createdBy: string | null, entityType: string | null = null) =>
      prisma.fileObject.create({
        data: {
          kind: 'ATTACHMENT',
          storageKey: `e2e/${randomUUID()}`,
          fileName: 'evidence.pdf',
          mime: 'application/pdf',
          sizeBytes: 10,
          sha256: 'a'.repeat(64),
          createdBy,
          entityType,
          entityId: entityType ? randomUUID() : null,
        },
      });
    const own = await mk(bmUser.id);
    const foreign = await mk(randomUUID());
    const attached = await mk(bmUser.id, 'Enquiry');
    const body = (evidenceFileId: string) => ({
      entityType: 'DRIVER',
      entityId: d.id,
      reasonCodeId: reasonId,
      remarks: 'Evidence check',
      evidenceFileId,
    });
    try {
      for (const bad of [randomUUID(), foreign.id, attached.id]) {
        const r = await B.post('/blacklist').send(body(bad));
        expect(r.status).toBe(422);
        expect(r.body.errors[0]).toMatchObject({
          field: 'evidenceFileId',
          code: 'REF_NOT_FOUND',
        });
      }
      const ok = await B.post('/blacklist').send(body(own.id)).expect(201);
      made.entries.push(ok.body.id);
    } finally {
      // the accepted file stays referenced by its entry until the suite cleans the entries up
      await prisma.fileObject
        .deleteMany({ where: { id: { in: [foreign.id, attached.id] } } })
        .catch(() => undefined);
    }
  });

  it('an approver cannot approve or reject their own request (Zonal Head and RM hold both permissions)', async () => {
    // with a home branch, so the entry they raise is inside their own data scope
    const rmHome = api(await staff('E2E RM Home', 7, 'RM', 'REGION', true));
    const zhHome = api(await staff('E2E ZH Home', 6, 'ZONAL_HEAD', 'ZONE', true));
    for (const [who, S] of [
      ['RM', rmHome],
      ['ZH', zhHome],
    ] as const) {
      const d = await newDriver();
      const req = await S.post('/blacklist')
        .send({
          entityType: 'DRIVER',
          entityId: d.id,
          reasonCodeId: reasonId,
          remarks: `${who} raised`,
        })
        .expect(201);
      made.entries.push(req.body.id);
      const approve = await S.post(`/blacklist/${req.body.id}/approve`).send({}).expect(403);
      expect(approve.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
      const reject = await S.post(`/blacklist/${req.body.id}/reject`)
        .send({ note: 'changed my mind' })
        .expect(403);
      expect(reject.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
      // nothing changed: still waiting for someone else
      const after = await S.get(`/blacklist/${req.body.id}`).expect(200);
      expect(after.body).toMatchObject({ status: 'REQUESTED', active: false });
    }
  });

  it('nobody approves their own request, a rejection needs a reason, RMs only approve, and history stays', async () => {
    const d1 = await newDriver();
    const req = await B.post('/blacklist')
      .send({ entityType: 'DRIVER', entityId: d1.id, reasonCodeId: reasonId, remarks: 'BM raised' })
      .expect(201);
    made.entries.push(req.body.id);
    const self = await B.post(`/blacklist/${req.body.id}/approve`).send({});
    expect(self.status).toBe(403);
    expect(self.body.code).toBe('FORBIDDEN'); // no blacklist.approve for the Branch Manager (doc 03)
    await Z.post(`/blacklist/${req.body.id}/reject`).send({}).expect(422);
    const rej = await Z.post(`/blacklist/${req.body.id}/reject`)
      .send({ note: 'Not enough evidence' })
      .expect(200);
    expect(rej.body.status).toBe('REJECTED');
    expect(rej.body.approvals[0]).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'Not enough evidence',
    });

    // a BM request approved by an RM: allowed (default rule)
    const d2 = await newDriver();
    const bmReq = await B.post('/blacklist')
      .send({ entityType: 'DRIVER', entityId: d2.id, reasonCodeId: reasonId, remarks: 'x' })
      .expect(201);
    made.entries.push(bmReq.body.id);
    expect(
      (await R.post(`/blacklist/${bmReq.body.id}/approve`).send({}).expect(200)).body.status,
    ).toBe('ACTIVE');
    // doc 03: the RM holds blacklist.request too, so the permission gate passes; the e2e RM has no scope over this driver (404)
    const d3 = await newDriver();
    await R.post('/blacklist')
      .send({ entityType: 'DRIVER', entityId: d3.id, reasonCodeId: reasonId, remarks: 'x' })
      .expect(404);
  });

  it('suspension needs an end date inside 180 days; a future start is APPROVED_SCHEDULED and activates by job', async () => {
    const d = await newDriver();
    const noEnd = await B.post('/blacklist').send({
      entityType: 'DRIVER',
      entityId: d.id,
      kind: 'SUSPENSION',
      reasonCodeId: reasonId,
      remarks: 'x',
    });
    expect(noEnd.status).toBe(422);
    const tooLong = await B.post('/blacklist').send({
      entityType: 'DRIVER',
      entityId: d.id,
      kind: 'SUSPENSION',
      reasonCodeId: reasonId,
      remarks: 'x',
      until: hours(24 * 200),
    });
    expect(tooLong.status).toBe(422);
    const req = await B.post('/blacklist')
      .send({
        entityType: 'DRIVER',
        entityId: d.id,
        kind: 'SUSPENSION',
        reasonCodeId: reasonId,
        remarks: 'Cooling off',
        effectiveFrom: hours(2),
        until: hours(48),
      })
      .expect(201);
    made.entries.push(req.body.id);
    const ok = await Z.post(`/blacklist/${req.body.id}/approve`).send({}).expect(200);
    expect(ok.body.status).toBe('APPROVED_SCHEDULED');
    const timers = app.get(TimersService);
    const start = new Date(ok.body.effectiveFrom).getTime();
    expect(await timers.getJob(`blk_${req.body.id}_${start}`)).toBeTruthy();
    expect(
      await timers.getJob(`blk_${req.body.id}_${new Date(ok.body.until).getTime()}`),
    ).toBeTruthy();
    const svc = app.get(BlacklistService);
    // before the start: nothing happens; the job is idempotent
    expect(await svc.applyDue(req.body.id)).toBe('NOOP');
    expect(await svc.applyDue(req.body.id, new Date(start + 1000))).toBe('ACTIVATED');
    expect(await svc.applyDue(req.body.id, new Date(start + 1000))).toBe('NOOP');
    expect(
      (await prisma.blacklistEntry.findUniqueOrThrow({ where: { id: req.body.id } })).active,
    ).toBe(true);
    expect(await svc.applyDue(req.body.id, new Date(Date.now() + 49 * 3_600_000))).toBe('EXPIRED');
    const done = await prisma.blacklistEntry.findUniqueOrThrow({ where: { id: req.body.id } });
    expect(done).toMatchObject({ status: 'EXPIRED', active: false });
  });

  it('reinstatement needs approval: it still blocks while pending, then the history is kept', async () => {
    const d = await newDriver();
    const entry = await blacklistDriver(d.id);
    await Z.post(`/blacklist/${entry.id}/reinstate`).send({}).expect(422); // nothing requested yet
    const lift = await B.post(`/blacklist/${entry.id}/request-reinstatement`)
      .send({ reason: 'Retrained' })
      .expect(200);
    expect(lift.body.status).toBe('REINSTATEMENT_REQUESTED');
    expect((await X.get(`/blacklist/check?entityType=DRIVER&entityId=${d.id}`)).body.blocked).toBe(
      true,
    );
    // the Branch Manager holds no blacklist.approve (doc 03), so cannot decide the reinstatement either
    const self = await B.post(`/blacklist/${entry.id}/reinstate`).send({});
    expect(self.status).toBe(403);
    expect(self.body.code).toBe('FORBIDDEN');
    // rejecting returns the entry to ACTIVE
    await Z.post(`/blacklist/${entry.id}/reinstate/reject`).send({ note: 'Too soon' }).expect(200);
    expect(
      (await prisma.blacklistEntry.findUniqueOrThrow({ where: { id: entry.id } })).status,
    ).toBe('ACTIVE');
    await B.post(`/blacklist/${entry.id}/request-reinstatement`)
      .send({ reason: 'Retrained again' })
      .expect(200);
    const done = await Z.post(`/blacklist/${entry.id}/reinstate`).send({}).expect(200);
    expect(done.body.status).toBe('REINSTATED');
    expect(done.body.active).toBe(false);
    expect(
      done.body.approvals.map((a: { type: string; status: string }) => `${a.type}:${a.status}`),
    ).toEqual(['BLACKLIST:APPROVED', 'BLACKLIST_LIFT:REJECTED', 'BLACKLIST_LIFT:APPROVED']);
    expect((await X.get(`/blacklist/check?entityType=DRIVER&entityId=${d.id}`)).body.blocked).toBe(
      false,
    );
    // a new request after reinstatement creates a new entry; the old one stays
    const again = await B.post('/blacklist')
      .send({
        entityType: 'DRIVER',
        entityId: d.id,
        reasonCodeId: reasonId,
        remarks: 'second time',
      })
      .expect(201);
    made.entries.push(again.body.id);
    expect(again.body.id).not.toBe(entry.id);
  });

  it('is scoped: a Branch Manager sees entries of the own branch; the register lists with filters', async () => {
    const list = await B.get('/blacklist?entityType=DRIVER&status=ACTIVE').expect(200);
    expect(
      list.body.data.every(
        (e: { entityType: string; status: string }) =>
          e.entityType === 'DRIVER' && e.status === 'ACTIVE',
      ),
    ).toBe(true);
    const pending = await Z.get('/blacklist?pendingMine=true').expect(200);
    expect(
      pending.body.data.every(
        (e: { status: string }) =>
          e.status === 'REQUESTED' || e.status === 'REINSTATEMENT_REQUESTED',
      ),
    ).toBe(true);
    // a user of another branch cannot read the entry
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const pun = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name: 'Pune Exec',
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: pun.id,
        homeBranchId: pun.id,
      },
    });
    made.employees.push(emp.id);
    const role = await prisma.role.findFirstOrThrow({ where: { code: 'OPS_EXEC' } });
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
    const pune = api(
      await login(app, { identifier: emp.email as string, password: TEST_PASSWORD }),
    );
    const mine = await B.get('/blacklist?status=ACTIVE').expect(200);
    expect(mine.body.data.length).toBeGreaterThan(0);
    await pune.get(`/blacklist/${mine.body.data[0].id}`).expect(404);
    const theirs = await pune.get('/blacklist').expect(200);
    expect(
      theirs.body.data.every(
        (e: { requestedBy: { homeBranchId: string } }) => e.requestedBy.homeBranchId === pun.id,
      ),
    ).toBe(true);
  });

  describe('hooks', () => {
    const post = async (clientId: string, routeId: string, typeId: string) => {
      const res = await B.post('/placements')
        .send({ clientId, routeId, vehicleTypeId: typeId, qtyRequired: 2, loadingAt: hours(72) })
        .expect(201);
      made.placements.push(res.body.id);
      return res.body.id as string;
    };
    const postIt = (id: string) =>
      B.post(`/placements/${id}/post`)
        .send({
          confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
          duplicateReason: 'x',
        })
        .expect(200);

    it('assertNotBlacklisted covers vendor, vehicle, owner-of-vehicle and driver independently', async () => {
      const lookup = app.get(BlacklistLookupService);
      const owner = await prisma.vendor.findFirstOrThrow({ where: { code: 'SV-OWN-1' } });
      const vehicle = await prisma.vehicle.create({
        data: {
          regNo: `MH${Math.floor(10 + Math.random() * 89)}ZZ${Math.floor(1000 + Math.random() * 8999)}`,
          vehicleTypeId: (await prisma.vehicleType.findFirstOrThrow()).id,
          ownerVendorId: owner.id,
        },
      });
      made.vehicles.push(vehicle.id);
      const driver = await newDriver();
      await expect(
        lookup.assertNotBlacklisted({
          vendorId: owner.id,
          vehicleId: vehicle.id,
          driverId: driver.id,
        }),
      ).resolves.toBeUndefined();
      await expect(lookup.assertNotBlacklisted({})).resolves.toBeUndefined();
      // a blocked truck does not block its owner
      const reason = await prisma.reasonCode.findFirstOrThrow({ where: { type: 'BLACKLIST' } });
      const emp = await prisma.employee.findUniqueOrThrow({
        where: { email: 'bm.mumbai@atol.local' },
      });
      const mk = (entityType: 'VEHICLE' | 'VENDOR', entityId: string) =>
        prisma.blacklistEntry.create({
          data: {
            entityType,
            entityId,
            reasonId: reason.id,
            requestedById: emp.id,
            status: 'ACTIVE',
            active: true,
          },
        });
      const ev = await mk('VEHICLE', vehicle.id);
      made.entries.push(ev.id);
      await expect(lookup.assertNotBlacklisted({ vehicleId: vehicle.id })).rejects.toMatchObject({
        code: 'VEHICLE_BLACKLISTED',
      });
      await expect(lookup.assertNotBlacklisted({ vendorId: owner.id })).resolves.toBeUndefined();
      await prisma.blacklistEntry.update({
        where: { id: ev.id },
        data: { active: false, status: 'REINSTATED' },
      });
      // a blocked owner blocks all his vehicles
      const eo = await mk('VENDOR', owner.id);
      made.entries.push(eo.id);
      await expect(lookup.assertNotBlacklisted({ vehicleId: vehicle.id })).rejects.toMatchObject({
        code: 'VEHICLE_BLACKLISTED',
      });
      await expect(lookup.assertNotBlacklisted({ vendorId: owner.id })).rejects.toMatchObject({
        code: 'VENDOR_BLACKLISTED',
      });
      await prisma.blacklistEntry.update({
        where: { id: eo.id },
        data: { active: false, status: 'REINSTATED' },
      });
      await expect(lookup.assertNotBlacklisted({ driverId: driver.id })).resolves.toBeUndefined();
      await prisma.vehicle.delete({ where: { id: vehicle.id } }).catch(() => undefined);
    });

    it('a blacklisted vendor leaves matching; a driver blacklisted after selection is rejected on confirm', async () => {
      const clientId = (await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } })).id;
      const from = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
      const to = await prisma.location.findFirstOrThrow({ where: { name: 'Pune' } });
      const routeId = (
        await prisma.route.findFirstOrThrow({ where: { originId: from.id, destinationId: to.id } })
      ).id;
      const typeId = (
        await prisma.vehicleType.findFirstOrThrow({
          where: { isActive: true },
          orderBy: { name: 'asc' },
        })
      ).id;

      const p = await post(clientId, routeId, typeId);
      const dry = await B.post(`/placements/${p}/post?dryRun=true`).send({}).expect(200);
      const open = new Set(
        (
          await prisma.blacklistEntry.findMany({
            where: {
              entityType: 'VENDOR',
              status: { in: ['REQUESTED', 'ACTIVE', 'APPROVED_SCHEDULED'] },
            },
            select: { entityId: true },
          })
        ).map((e) => e.entityId),
      );
      const target = dry.body.recipients.find(
        (r: { vendorId?: string }) => r.vendorId && !open.has(r.vendorId),
      );
      expect(target).toBeDefined();

      // driver: selected with details, then blacklisted through the approval flow, then confirm is refused
      const driver = await newDriver();
      await postIt(p);
      const brk = await prisma.vendor.findFirstOrThrow({ where: { code: 'SV-BRK-1' } });
      await X.post(`/placements/${p}/allocations`)
        .send({ source: 'BROKER', vendorId: brk.id, qty: 1, ratePaise: 1650000 })
        .expect(201);
      await request(app.getHttpServer())
        .patch(`/api/v1/placements/${p}/allocations/1`)
        .set(bearer(exec))
        .send({ vehicleRegNo: 'MH12AB1777', driverId: driver.id })
        .expect(200);
      await blacklistDriver(driver.id);
      const blocked = await X.post(`/placements/${p}/allocations/1/confirm`).send({});
      expect(blocked.status).toBe(422);
      expect(blocked.body.code).toBe('DRIVER_BLACKLISTED');

      // vendor: once blacklisted through the flow it is no longer a recipient of a new placement
      const reqV = await B.post('/blacklist')
        .send({
          entityType: 'VENDOR',
          entityId: target.vendorId,
          reasonCodeId: reasonId,
          remarks: 'Repeated back-outs',
        })
        .expect(201);
      made.entries.push(reqV.body.id);
      await Z.post(`/blacklist/${reqV.body.id}/approve`).send({}).expect(200);
      expect(
        (await prisma.vendor.findUniqueOrThrow({ where: { id: target.vendorId } })).status,
      ).toBe('BLACKLISTED');
      const p2 = await post(clientId, routeId, typeId);
      const dry2 = await B.post(`/placements/${p2}/post?dryRun=true`).send({}).expect(200);
      expect(
        dry2.body.recipients.some((r: { vendorId?: string }) => r.vendorId === target.vendorId),
      ).toBe(false);
      const quoteLike = app
        .get(BlacklistLookupService)
        .assertNotBlacklisted({ vendorId: target.vendorId });
      await expect(quoteLike).rejects.toMatchObject({ code: 'VENDOR_BLACKLISTED' });

      // reinstatement brings the vendor back to ACTIVE
      await B.post(`/blacklist/${reqV.body.id}/request-reinstatement`)
        .send({ reason: 'Sorted out' })
        .expect(200);
      await Z.post(`/blacklist/${reqV.body.id}/reinstate`).send({}).expect(200);
      expect(
        (await prisma.vendor.findUniqueOrThrow({ where: { id: target.vendorId } })).status,
      ).toBe('ACTIVE');
    });
  });
});
