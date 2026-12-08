import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AllocationsService } from '../src/modules/placements/allocations.service';
import { MatchingService } from '../src/modules/supply/matching/matching.service';
import { ADMIN, BM, EXEC, Session, bearer, createApp, login } from './helpers';

/** US-M21-04: a partner marks its own vehicles free from a place and date, or not available. */
describe('Partner vehicle availability (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let vendor: Session;
  let demoVendorId: string;
  let otherVendorId: string;
  let typeId: string;
  const sfx = randomBytes(3).toString('hex').toUpperCase();
  const made: string[] = [];
  let mine: string;
  let blocked: string;
  let foreign: string;
  let blacklistId: string;

  const V = (key = true) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(vendor)),
    post: (p: string) => {
      const r = request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(vendor));
      return key ? r.set('Idempotency-Key', randomUUID()) : r;
    },
  });

  const vendorLogin = async (): Promise<Session> => {
    const device = `e2e-vv-${randomBytes(3).toString('hex')}`;
    await prisma.otpChallenge.deleteMany({ where: { mobile: '919876543210' } });
    const req = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210', purpose: 'LOGIN', deviceId: device })
      .expect(200);
    const ver = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        challengeId: req.body.challengeId,
        code: '000000',
        deviceId: device,
        platform: 'ANDROID',
        appFlavor: 'partner',
      })
      .expect(200);
    return { ...ver.body, deviceId: device };
  };

  const vehicle = async (suffix: string, ownerVendorId: string) => {
    const v = await prisma.vehicle.create({
      data: { regNo: `ZZ${sfx}${suffix}`, vehicleTypeId: typeId, ownerVendorId },
    });
    made.push(v.id);
    return v.id;
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    vendor = await vendorLogin();
    demoVendorId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'DEMO-V1' } })).id;
    otherVendorId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'SV-OWN-1' } })).id;
    typeId = (await prisma.vehicleType.findFirstOrThrow({ where: { isActive: true } })).id;
    mine = await vehicle('1', demoVendorId);
    blocked = await vehicle('2', demoVendorId);
    foreign = await vehicle('3', otherVendorId);
    const entry = await prisma.blacklistEntry.create({
      data: {
        entityType: 'VEHICLE',
        entityId: blocked,
        reasonId: (await prisma.reasonCode.findFirstOrThrow({})).id,
        requestedById: (await prisma.employee.findFirstOrThrow({})).id,
        status: 'ACTIVE',
        active: true,
      },
    });
    blacklistId = entry.id;
  });

  afterAll(async () => {
    await prisma.blacklistEntry.deleteMany({ where: { id: blacklistId } }).catch(() => undefined);
    await prisma.vehicleAvailability.deleteMany({ where: { vehicleId: { in: made } } });
    await prisma.vehicle.deleteMany({ where: { id: { in: made } } });
    await app.close();
  });

  it('lists only my own vehicles', async () => {
    const res = await V().get('/vendor/vehicles?pageSize=100').expect(200);
    const ids = res.body.data.map((v: { id: string }) => v.id);
    expect(ids).toEqual(expect.arrayContaining([mine, blocked]));
    expect(ids).not.toContain(foreign);
    const row = res.body.data.find((v: { id: string }) => v.id === mine);
    expect(row).toMatchObject({ availability: null, blacklisted: false });
    expect(res.body.data.find((v: { id: string }) => v.id === blocked).blacklisted).toBe(true);
  });

  it('marks a vehicle free from a date at a PIN (city from the PIN) and shows it to staff', async () => {
    const from = new Date(Date.now() + 3_600_000).toISOString();
    const res = await V()
      .post(`/vendor/vehicles/${mine}/availability`)
      .send({ available: true, pin: '411001', availableFrom: from })
      .expect(200);
    expect(res.body.availability).toMatchObject({ state: 'AVAILABLE', pin: '411001' });
    expect(res.body.availability.placeName).toBeTruthy();
    expect(new Date(res.body.availability.availableFrom).toISOString()).toBe(from);

    const admin = await login(app, ADMIN);
    const staff = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${mine}`)
      .set(bearer(admin))
      .expect(200);
    expect(staff.body.availability).toMatchObject({ state: 'AVAILABLE', pin: '411001' });
    const audit = await prisma.auditLog.count({
      where: {
        entity: 'VehicleAvailability',
        actorId: (vendor as unknown as { user: { id: string } }).user.id,
      },
    });
    expect(audit).toBeGreaterThanOrEqual(1);
  });

  it('marks it not available again and clears the place', async () => {
    const res = await V()
      .post(`/vendor/vehicles/${mine}/availability`)
      .send({ available: false })
      .expect(200);
    expect(res.body.availability).toMatchObject({
      state: 'NOT_AVAILABLE',
      availableFrom: null,
      pin: null,
      placeName: null,
    });
  });

  it('validates: PIN required and known, date inside the allowed window, Idempotency-Key required', async () => {
    const url = `/vendor/vehicles/${mine}/availability`;
    const noPin = await V().post(url).send({ available: true }).expect(422);
    expect(noPin.body.errors[0]).toMatchObject({ field: 'pin', code: 'REQUIRED' });
    await V().post(url).send({ available: true, pin: '12345' }).expect(422);
    await V().post(url).send({ available: true, pin: '999999' }).expect(404);
    const far = new Date(Date.now() + 90 * 86_400_000).toISOString();
    const bad = await V()
      .post(url)
      .send({ available: true, pin: '411001', availableFrom: far })
      .expect(422);
    expect(bad.body.errors[0].code).toBe('AVAILABLE_FROM_OUT_OF_RANGE');
    await V(false).post(url).send({ available: false }).expect(400);
  });

  it('refuses a blacklisted vehicle, but lets it be marked not available', async () => {
    const res = await V()
      .post(`/vendor/vehicles/${blocked}/availability`)
      .send({ available: true, pin: '411001' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.code).toBe('VEHICLE_BLACKLISTED');
    await V()
      .post(`/vendor/vehicles/${blocked}/availability`)
      .send({ available: false })
      .expect(200);
  });

  describe('add a vehicle', () => {
    const newReg = `MH12ZQ${String(Math.floor(1000 + Math.random() * 8999))}`;
    const track = async (regNo: string) => {
      const v = await prisma.vehicle.findUnique({ where: { regNo } });
      if (v) made.push(v.id);
    };

    it('adds my vehicle, normalising the number, owned by me, audited', async () => {
      const spaced = newReg.slice(0, 4) + ' ' + newReg.slice(4).toLowerCase().replace('zq', 'ZQ');
      const res = await V()
        .post('/vendor/vehicles')
        .send({ regNo: ` ${spaced} `, vehicleTypeId: typeId })
        .expect(201);
      await track(newReg);
      expect(res.body).toMatchObject({ regNo: newReg, blacklisted: false, availability: null });
      const row = await prisma.vehicle.findUniqueOrThrow({ where: { regNo: newReg } });
      expect(row.ownerVendorId).toBe(demoVendorId);
      const list = await V().get('/vendor/vehicles?pageSize=100').expect(200);
      expect(list.body.data.map((v: { regNo: string }) => v.regNo)).toContain(newReg);
      expect(
        await prisma.auditLog.count({ where: { entity: 'Vehicle', entityId: row.id } }),
      ).toBeGreaterThanOrEqual(1);
    });

    it('replays the same Idempotency-Key without a second vehicle', async () => {
      const regNo = `MH12ZR${String(Math.floor(1000 + Math.random() * 8999))}`;
      const key = randomUUID();
      const send = () =>
        request(app.getHttpServer())
          .post('/api/v1/vendor/vehicles')
          .set(bearer(vendor))
          .set('Idempotency-Key', key)
          .send({ regNo, vehicleTypeId: typeId });
      await send().expect(201);
      await send().expect(201);
      await track(regNo);
      expect(await prisma.vehicle.count({ where: { regNo } })).toBe(1);
    });

    const validReg = () => `MH12ZT${Math.floor(1000 + Math.random() * 8999)}`;

    it('refuses a duplicate number, mine or another vendor, without leaking who owns it', async () => {
      const regs: string[] = [];
      for (const owner of [demoVendorId, otherVendorId]) {
        const regNo = validReg();
        const v = await prisma.vehicle.create({
          data: { regNo, vehicleTypeId: typeId, ownerVendorId: owner },
        });
        made.push(v.id);
        regs.push(regNo);
      }
      for (const regNo of regs) {
        const res = await V()
          .post('/vendor/vehicles')
          .send({ regNo, vehicleTypeId: typeId })
          .expect(409);
        expect(res.body.code).toBe('DUPLICATE');
        expect(res.body.errors[0]).toMatchObject({ field: 'regNo', code: 'UNIQUE' });
        expect(JSON.stringify(res.body)).not.toContain(otherVendorId);
      }
      const theirs = await prisma.vehicle.findUniqueOrThrow({ where: { regNo: regs[1] } });
      expect(theirs.ownerVendorId).toBe(otherVendorId);
      expect(await prisma.vehicle.count({ where: { regNo: regs[1] } })).toBe(1);
    });

    it('blocks a blacklisted number', async () => {
      const regNo = validReg();
      const v = await prisma.vehicle.create({
        data: { regNo, vehicleTypeId: typeId, ownerVendorId: otherVendorId },
      });
      made.push(v.id);
      const entry = await prisma.blacklistEntry.create({
        data: {
          entityType: 'VEHICLE',
          entityId: v.id,
          reasonId: (await prisma.reasonCode.findFirstOrThrow({})).id,
          requestedById: (await prisma.employee.findFirstOrThrow({})).id,
          status: 'ACTIVE',
          active: true,
        },
      });
      const res = await V().post('/vendor/vehicles').send({ regNo, vehicleTypeId: typeId });
      await prisma.blacklistEntry.delete({ where: { id: entry.id } });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body.code).toBe('VEHICLE_BLACKLISTED');
    });

    it('validates number format, type and required fields; ignores a body owner', async () => {
      const bad = await V()
        .post('/vendor/vehicles')
        .send({ regNo: 'HELLO', vehicleTypeId: typeId })
        .expect(422);
      expect(bad.body.errors[0]).toMatchObject({ field: 'regNo', code: 'INVALID_REG_NO' });
      const missing = await V().post('/vendor/vehicles').send({}).expect(422);
      expect(missing.body.errors.map((e: { field: string }) => e.field)).toEqual(
        expect.arrayContaining(['regNo', 'vehicleTypeId']),
      );
      const type = await V()
        .post('/vendor/vehicles')
        .send({ regNo: 'MH12ZS1234', vehicleTypeId: randomUUID() })
        .expect(422);
      expect(type.body.errors[0]).toMatchObject({ field: 'vehicleTypeId', code: 'REF_NOT_FOUND' });
      await V()
        .post('/vendor/vehicles')
        .send({ regNo: 'MH12ZS1234', vehicleTypeId: typeId, ownerVendorId: otherVendorId })
        .expect(422);
      await V(false)
        .post('/vendor/vehicles')
        .send({ regNo: 'MH12ZS1234', vehicleTypeId: typeId })
        .expect(400);
      expect(await prisma.vehicle.count({ where: { regNo: 'MH12ZS1234' } })).toBe(0);
    });

    it('lists active vehicle types for the picker and is closed to staff', async () => {
      const res = await V().get('/vendor/vehicles/types').expect(200);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0]).toHaveProperty('name');
      const bm = await login(app, BM);
      await request(app.getHttpServer())
        .post('/api/v1/vendor/vehicles')
        .set(bearer(bm))
        .set('Idempotency-Key', randomUUID())
        .send({ regNo: 'MH12ZS1234', vehicleTypeId: typeId })
        .expect(403);
    });
  });

  describe('pending verification (D-93)', () => {
    let pendingId: string;
    let pendingReg: string;

    beforeAll(async () => {
      pendingReg = `MH12ZV${Math.floor(1000 + Math.random() * 8999)}`;
      const res = await V()
        .post('/vendor/vehicles')
        .send({ regNo: pendingReg, vehicleTypeId: typeId })
        .expect(201);
      pendingId = res.body.id;
      made.push(pendingId);
    });

    it('a partner-added vehicle is unverified, a staff or seeded one is verified', async () => {
      const row = await prisma.vehicle.findUniqueOrThrow({ where: { id: pendingId } });
      expect(row.verifiedAt).toBeNull();
      const list = await V().get('/vendor/vehicles?pageSize=100').expect(200);
      const byId = new Map(list.body.data.map((v: { id: string }) => [v.id, v]));
      expect(byId.get(pendingId)).toMatchObject({ verified: false });
      expect(byId.get(mine)).toMatchObject({ verified: true });
      const admin = await login(app, ADMIN);
      const created = await request(app.getHttpServer())
        .post('/api/v1/vehicles')
        .set(bearer(admin))
        .send({
          regNo: `MH12ZW${Math.floor(1000 + Math.random() * 8999)}`,
          vehicleTypeId: typeId,
          ownerVendorId: demoVendorId,
        })
        .expect(201);
      made.push(created.body.id);
      expect(created.body.verifiedAt).toBeTruthy();
    });

    it('backfill: no vehicle that existed before is left unverified', async () => {
      const unverified = await prisma.vehicle.findMany({
        where: { verifiedAt: null },
        select: { id: true },
      });
      const stray = unverified.filter((v) => !made.includes(v.id));
      expect(stray).toEqual([]);
    });

    it('cannot be marked free or not available until staff verify it', async () => {
      const res = await V()
        .post(`/vendor/vehicles/${pendingId}/availability`)
        .send({ available: false })
        .expect(422);
      expect(res.body.errors[0]).toMatchObject({ field: 'vehicle', code: 'VEHICLE_NOT_VERIFIED' });
      expect(await prisma.vehicleAvailability.count({ where: { vehicleId: pendingId } })).toBe(0);
    });

    it('is not offered in matching or allocation until verified', async () => {
      const branch = await prisma.branch.findFirstOrThrow({
        where: { isActive: true, locationId: { not: null } },
      });
      const own = await prisma.vehicle.create({
        data: {
          regNo: `MH12ZX${Math.floor(1000 + Math.random() * 8999)}`,
          vehicleTypeId: typeId,
          isOwnFleet: true,
          homeBranchId: branch.id,
          verifiedAt: null,
        },
      });
      made.push(own.id);
      const matching = app.get(MatchingService) as unknown as {
        loadOwnVehicles(i: unknown, f: boolean): Promise<{ id: string }[]>;
      };
      const input = {
        fromLocationId: branch.locationId,
        toLocationId: branch.locationId,
        vehicleTypeId: typeId,
        branchId: branch.id,
        date: new Date(),
      };
      expect((await matching.loadOwnVehicles(input, true)).map((v) => v.id)).not.toContain(own.id);
      await prisma.vehicle.update({ where: { id: own.id }, data: { verifiedAt: new Date() } });
      expect((await matching.loadOwnVehicles(input, true)).map((v) => v.id)).toContain(own.id);
    });

    it('staff verify it once, audited, and the partner can then use it', async () => {
      const exec = await login(app, EXEC);
      await request(app.getHttpServer())
        .post(`/api/v1/vehicles/${pendingId}/verify`)
        .set(bearer(exec))
        .expect(403);
      const admin = await login(app, ADMIN);
      const pendingIds = async () =>
        (
          await request(app.getHttpServer())
            .get('/api/v1/vehicles?verified=false&pageSize=100')
            .set(bearer(admin))
            .expect(200)
        ).body.data.map((v: { id: string; verifiedAt: string | null }) => {
          expect(v.verifiedAt).toBeNull();
          return v.id;
        });
      expect(await pendingIds()).toContain(pendingId);
      const verify = () =>
        request(app.getHttpServer())
          .post(`/api/v1/vehicles/${pendingId}/verify`)
          .set(bearer(admin));
      const first = await verify().expect(200);
      expect(first.body.verifiedAt).toBeTruthy();
      expect(first.body.verifiedById).toBeTruthy();
      const audits = () =>
        prisma.auditLog.count({ where: { entity: 'Vehicle', entityId: pendingId } });
      const after = await audits();
      const second = await verify().expect(200);
      expect(second.body.verifiedAt).toBe(first.body.verifiedAt);
      expect(await audits()).toBe(after);
      const staff = await request(app.getHttpServer())
        .get(`/api/v1/vehicles/${pendingId}`)
        .set(bearer(admin))
        .expect(200);
      expect(staff.body.verifiedAt).toBe(first.body.verifiedAt);
      const list = await V().get('/vendor/vehicles?pageSize=100').expect(200);
      expect(list.body.data.find((v: { id: string }) => v.id === pendingId).verified).toBe(true);
      await V()
        .post(`/vendor/vehicles/${pendingId}/availability`)
        .send({ available: false })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/vehicles/${randomUUID()}/verify`)
        .set(bearer(admin))
        .expect(404);
    });
  });

  it('allocating by the number of an unverified vehicle is refused until staff verify it', async () => {
    const regNo = `MH12ZY${Math.floor(1000 + Math.random() * 8999)}`;
    const created = await V()
      .post('/vendor/vehicles')
      .send({ regNo, vehicleTypeId: typeId })
      .expect(201);
    made.push(created.body.id);
    const alloc = app.get(AllocationsService) as unknown as {
      resolveDetails(
        tx: PrismaService,
        input: { vehicleRegNo: string },
        errs: { field: string; code: string }[],
      ): Promise<{ vehicleId?: string }>;
    };
    const errs: { field: string; code: string }[] = [];
    const before = await alloc.resolveDetails(prisma, { vehicleRegNo: regNo }, errs);
    expect(errs).toEqual([{ field: 'vehicleRegNo', code: 'VEHICLE_NOT_VERIFIED' }]);
    expect(before.vehicleId).toBeUndefined();

    const admin = await login(app, ADMIN);
    await request(app.getHttpServer())
      .post(`/api/v1/vehicles/${created.body.id}/verify`)
      .set(bearer(admin))
      .expect(200);
    const errsAfter: { field: string; code: string }[] = [];
    const after = await alloc.resolveDetails(prisma, { vehicleRegNo: regNo }, errsAfter);
    expect(errsAfter).toEqual([]);
    expect(after.vehicleId).toBe(created.body.id);
  });

  it("another vendor's vehicle is 404, and staff cannot use the partner route", async () => {
    await V()
      .post(`/vendor/vehicles/${foreign}/availability`)
      .send({ available: false })
      .expect(404);
    expect(await prisma.vehicleAvailability.count({ where: { vehicleId: foreign } })).toBe(0);
    const bm = await login(app, BM);
    await request(app.getHttpServer()).get('/api/v1/vendor/vehicles').set(bearer(bm)).expect(403);
    await request(app.getHttpServer()).get('/api/v1/vendor/vehicles').expect(401);
  });

  it('an administrator revoking the partner sessions sets the vendor back to INSTALLED (one device, then all sessions)', async () => {
    const admin = await login(app, ADMIN);
    const status = async () =>
      (await prisma.vendor.findUniqueOrThrow({ where: { id: demoVendorId } })).appStatus;
    const userId = (await vendorLogin()).user.id;
    expect(await status()).toBe('ACTIVE');
    const devices = await prisma.device.findMany({
      where: { userId, revokedAt: null, appFlavor: 'partner' },
    });
    expect(devices).toHaveLength(1); // a partner keeps one device

    await request(app.getHttpServer())
      .delete(`/api/v1/users/${userId}/devices/${devices[0]!.id}`)
      .set(bearer(admin))
      .expect(204);
    expect(await status()).toBe('INSTALLED');

    // revoke-all: sign in again, then the administrator ends every session
    await vendorLogin();
    expect(await status()).toBe('ACTIVE');
    await request(app.getHttpServer())
      .post(`/api/v1/users/${userId}/sessions/revoke`)
      .set(bearer(admin))
      .expect(200);
    expect(await status()).toBe('INSTALLED');
  });

  it('partner app sign-in marks the vendor as an app user, and signing out of the last device clears it', async () => {
    // last in the file: it ends the suite session (a partner keeps one device)
    await prisma.vendor.update({
      where: { id: demoVendorId },
      data: { appStatus: 'NOT_INVITED', lastActivityAt: null },
    });
    const s = await vendorLogin();
    const on = await prisma.vendor.findUniqueOrThrow({ where: { id: demoVendorId } });
    expect(on.appStatus).toBe('ACTIVE');
    expect(on.lastActivityAt).not.toBeNull();
    expect(
      await prisma.auditLog.count({
        where: {
          entity: 'Vendor',
          entityId: demoVendorId,
          at: { gte: new Date(Date.now() - 60_000) },
        },
      }),
    ).toBeGreaterThan(0);

    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: s.refreshToken, deviceId: s.deviceId })
      .expect(200);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id: demoVendorId } })).appStatus).toBe(
      'ACTIVE',
    );

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .send({})
      .expect(204);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id: demoVendorId } })).appStatus).toBe(
      'INSTALLED',
    );

    await vendorLogin(); // leave the seeded vendor as an app user for the other suites
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id: demoVendorId } })).appStatus).toBe(
      'ACTIVE',
    );
  });
});
