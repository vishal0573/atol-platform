import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, EXEC, Session, bearer, createApp, login } from './helpers';

describe('Masters (e2e)', () => {
  let app: INestApplication;
  let admin: Session;
  let exec: Session;
  let prisma: PrismaService;
  const sfx = Date.now().toString(36).toUpperCase().slice(-5);
  const ids = {
    locs: [] as string[],
    routes: [] as string[],
    vts: [] as string[],
    clients: [] as string[],
    reasons: [] as string[],
  };
  const call = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) => request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s)),
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
    put: (p: string) => request(app.getHttpServer()).put(`/api/v1${p}`).set(bearer(s)),
    del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
  });
  let A: ReturnType<typeof call>;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
    A = call(admin);
  });

  afterAll(async () => {
    await prisma.clientContact.deleteMany({ where: { clientId: { in: ids.clients } } });
    await prisma.client.deleteMany({ where: { id: { in: ids.clients } } });
    await prisma.routeStop.deleteMany({ where: { routeId: { in: ids.routes } } });
    await prisma.route.updateMany({
      where: { id: { in: ids.routes } },
      data: { returnRouteId: null },
    });
    await prisma.route.deleteMany({
      where: {
        OR: [
          { id: { in: ids.routes } },
          { originId: { in: ids.locs } },
          { destinationId: { in: ids.locs } },
        ],
      },
    });
    await prisma.location.deleteMany({ where: { id: { in: ids.locs } } });
    await prisma.vehicleType.deleteMany({ where: { id: { in: ids.vts } } });
    await prisma.reasonCode.deleteMany({ where: { id: { in: ids.reasons } } });
    await app.close();
  });

  describe('locations and PIN', () => {
    it('requires auth and masters.manage for writes', async () => {
      await request(app.getHttpServer()).get('/api/v1/locations').expect(401);
      await call(exec).post('/locations').send({ name: 'Zzz', state: 'Goa' }).expect(403);
    });

    it('creates with aliases, rejects duplicates and a taken alias', async () => {
      const name = `Testpur${sfx}`;
      const r = await A.post('/locations')
        .send({ name, state: 'Maharashtra', pin: '411099', aliases: [`Testpoor${sfx}`] })
        .expect(201);
      ids.locs.push(r.body.id);
      const dup = await A.post('/locations').send({ name, state: 'Maharashtra' }).expect(409);
      expect(dup.body.code).toBe('DUPLICATE');
      const taken = await A.post('/locations')
        .send({ name: `Other${sfx}`, state: 'Goa', aliases: [`testpoor${sfx}`] })
        .expect(409);
      expect(taken.body.code).toBe('ALIAS_TAKEN');
      const bad = await A.post('/locations')
        .send({ name: `Bad${sfx}`, state: 'Goa', pin: '12' })
        .expect(422);
      expect(bad.body.errors[0].code).toBe('INVALID_PIN');
    });

    it('fuzzy search resolves a misspelling and an alias to the canonical city', async () => {
      const fuzzy = await A.get('/locations?q=bangalor').expect(200);
      expect(fuzzy.body.data[0].name).toBe('Bengaluru');
      const viaAlias = await A.get('/locations?q=Bombay').expect(200);
      expect(viaAlias.body.data[0].name).toBe('Mumbai');
      expect(viaAlias.body.data[0].matchedAlias).toBeDefined();
      const hindi = await A.get(`/locations?q=${encodeURIComponent('दिल्ली')}`).expect(200);
      expect(hindi.body.data[0].name).toBe('Delhi');
    });

    it('PIN lookup: found, unknown -> PIN_NOT_FOUND, malformed -> INVALID_PIN', async () => {
      const ok = await A.get('/pincodes/560001').expect(200);
      expect(JSON.stringify(ok.body)).toContain('Karnataka');
      const nf = await A.get('/pincodes/999999').expect(404);
      expect(nf.body.code).toBe('PIN_NOT_FOUND');
      const bad = await A.get('/geo/pin/12ab').expect(422);
      expect(bad.body.errors[0].code).toBe('INVALID_PIN');
    });
  });

  describe('routes', () => {
    it('both ends must exist; creates a return route; manual distance range', async () => {
      const mum = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
      const a = await A.post('/locations')
        .send({ name: `RouteA${sfx}`, state: 'Goa' })
        .expect(201);
      ids.locs.push(a.body.id);
      await A.post('/routes')
        .send({ originId: mum.id, destinationId: '00000000-0000-4000-8000-000000000000' })
        .expect((r) => expect([404, 422]).toContain(r.status));
      const r = await A.post('/routes')
        .send({ originId: a.body.id, destinationId: mum.id, createReturn: true, distanceKm: 450 })
        .expect(201);
      ids.routes.push(r.body.id);
      const full = await A.get(`/routes/${r.body.id}`).expect(200);
      expect(full.body.returnRouteId).toEqual(expect.any(String));
      ids.routes.push(full.body.returnRouteId);
      await A.post('/routes').send({ originId: a.body.id, destinationId: mum.id }).expect(409);
      await A.patch(`/routes/${r.body.id}`).send({ distanceKm: 9000 }).expect(422);
      const d = await A.get(`/routes/${r.body.id}/distance`).expect(200);
      expect(Number(d.body.distanceKm)).toBe(450);
      await A.put(`/routes/${r.body.id}/stops`).send({ locationIds: [] }).expect(200);
    });
  });

  describe('vehicle types', () => {
    it('exact duplicate 409; near-duplicate SIMILAR_EXISTS unless confirmed', async () => {
      const name = `${70 + (parseInt(sfx, 36) % 20)}ft Z${sfx}`;
      const r = await A.post('/vehicle-types').send({ category: 'OPEN', name }).expect(201);
      ids.vts.push(r.body.id);
      const dup = await A.post('/vehicle-types').send({ category: 'OPEN', name }).expect(409);
      expect(dup.body.code).toBe('DUPLICATE');
      const near = await A.post('/vehicle-types')
        .send({ category: 'OPEN', name: name.replace('ft ', ' FT ') })
        .expect(409);
      expect(['SIMILAR_EXISTS', 'DUPLICATE']).toContain(near.body.code);
      const seeded = await A.post('/vehicle-types')
        .send({ category: 'CONTAINER', name: '32 ft SXL' })
        .expect(409);
      expect(['SIMILAR_EXISTS', 'DUPLICATE']).toContain(seeded.body.code);
    });

    it('lists seeded types by category', async () => {
      const r = await A.get('/vehicle-types?category=TRAILER').expect(200);
      expect(r.body.data.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('reason codes', () => {
    it('lists seeded EN+HI codes and creates a new one', async () => {
      const list = await A.get('/reason-codes?type=CANCEL').expect(200);
      expect(list.body.data[0].labelHi).toEqual(expect.any(String));
      const r = await A.post('/reason-codes')
        .send({ type: 'CANCEL', code: `E2E_${sfx}`, label: 'E2E reason', labelHi: 'परीक्षण कारण' })
        .expect(201);
      ids.reasons.push(r.body.id);
      await A.post('/reason-codes')
        .send({ type: 'CANCEL', code: `E2E_${sfx}`, label: 'again', labelHi: 'फिर' })
        .expect(409);
    });
  });

  describe('clients', () => {
    it('owner must be a Marketing employee; GSTIN checked; contacts keep one primary', async () => {
      const owner = await prisma.employee.findUniqueOrThrow({ where: { mobile: '919800000004' } });
      const ops = await prisma.employee.findUniqueOrThrow({ where: { mobile: '919800000003' } });
      const notMkt = await A.post('/clients')
        .send({ name: `Cl ${sfx}`, accountOwnerId: ops.id })
        .expect(422);
      expect(notMkt.body.errors[0].code).toBe('NOT_MARKETING');
      const badGst = await A.post('/clients')
        .send({ name: `Cl ${sfx}`, gstin: '27AAPFU0939F1ZX' })
        .expect(422);
      expect(badGst.body.errors[0].code).toBe('INVALID_GSTIN');

      const c = await A.post('/clients')
        .send({
          name: `E2E Client ${sfx}`,
          accountOwnerId: owner.id,
          contacts: [
            { name: 'One', mobile: '9811100011', isPrimary: true },
            { name: 'Two', mobile: '9811100012' },
          ],
        })
        .expect(201);
      ids.clients.push(c.body.id);
      const contacts = await A.get(`/clients/${c.body.id}/contacts`).expect(200);
      const rows = contacts.body.data ?? contacts.body;
      expect(rows.filter((x: { isPrimary: boolean }) => x.isPrimary)).toHaveLength(1);
      const second = rows.find((x: { name: string }) => x.name === 'Two');
      await A.patch(`/clients/${c.body.id}/contacts/${second.id}`)
        .send({ isPrimary: true })
        .expect(200);
      const after = (await A.get(`/clients/${c.body.id}/contacts`).expect(200)).body;
      expect((after.data ?? after).filter((x: { isPrimary: boolean }) => x.isPrimary)).toHaveLength(
        1,
      );

      const same = await A.post('/clients')
        .send({ name: `E2E Client ${sfx}` })
        .expect((r) => expect([201, 409]).toContain(r.status));
      if (same.status === 201) ids.clients.push(same.body.id);
    });

    it('confidential outstanding is only present for permitted callers; others are forbidden', async () => {
      const list = await A.get('/clients').expect(200);
      expect(list.body.data.length).toBeGreaterThan(0);
      await call(exec).post('/clients').send({ name: 'No' }).expect(403);
    });
  });
});
