import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, BM, Session, bearer, createApp, login } from './helpers';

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
});
