import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, EXEC, Session, bearer, createApp, login } from './helpers';

describe('Option lists (e2e)', () => {
  let app: INestApplication;
  let admin: Session;
  let exec: Session;
  let prisma: PrismaService;
  const sfx = Date.now().toString(36).toUpperCase().slice(-5);
  const created: string[] = [];
  const call = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) => request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s)),
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
  });
  let A: ReturnType<typeof call>;
  let E: ReturnType<typeof call>;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
    A = call(admin);
    E = call(exec);
  });

  afterAll(async () => {
    await prisma.listOption.deleteMany({ where: { id: { in: created } } });
    await app.close();
  });

  it('requires auth; masters.view to read the admin list, masters.manage to write', async () => {
    await request(app.getHttpServer()).get('/api/v1/list-options').expect(401);
    await E.post('/list-options')
      .send({ listKey: 'MATERIAL', code: `NOPE${sfx}`, label: 'x', labelHi: 'x' })
      .expect(403);
    await E.patch('/list-options/00000000-0000-4000-8000-000000000000')
      .send({ label: 'x' })
      .expect(403);
  });

  it('catalogue lists every list with its kind and counts, and the seed is in place', async () => {
    const r = await A.get('/list-options/lists').expect(200);
    const byKey = Object.fromEntries(r.body.map((l: { key: string }) => [l.key, l]));
    expect(byKey.PRIORITY.kind).toBe('fixed');
    expect(byKey.DOC_TYPE.kind).toBe('open');
    expect(byKey.STATE.total).toBeGreaterThanOrEqual(36);
    expect(byKey.ENQUIRY_TYPE.total).toBe(4);
  });

  it('lists a list ordered, with search', async () => {
    const r = await A.get('/list-options?listKey=DOC_TYPE&pageSize=50').expect(200);
    const codes = r.body.data.map((x: { code: string }) => x.code);
    expect(codes).toEqual(expect.arrayContaining(['RC', 'KYC', 'DL', 'PAN']));
    const s = await A.get('/list-options?listKey=DOC_TYPE&q=licence').expect(200);
    expect(s.body.data.map((x: { code: string }) => x.code)).toContain('DL');
    await A.get('/list-options?listKey=NOPE').expect(404);
  });

  it('open list: add, duplicate 409, relabel, hide, show; the picker follows', async () => {
    const code = `COKE${sfx}`;
    const c = await A.post('/list-options')
      .send({ listKey: 'MATERIAL', code: code.toLowerCase(), label: 'Coke', labelHi: 'कोक' })
      .expect(201);
    created.push(c.body.id);
    expect(c.body.code).toBe(code);
    expect(c.body.isSystem).toBe(false);
    const dup = await A.post('/list-options')
      .send({ listKey: 'MATERIAL', code, label: 'Coke', labelHi: 'कोक' })
      .expect(409);
    expect(dup.body.code).toBe('DUPLICATE');
    await A.post('/list-options')
      .send({ listKey: 'MATERIAL', code: 'x', label: 'Coke', labelHi: 'कोक' })
      .expect(422);

    const pick = await A.get('/lookups/options?listKey=MATERIAL').expect(200);
    const item = pick.body.data.find((x: { code: string }) => x.code === code);
    expect(item).toMatchObject({ name: 'Coke', nameHi: 'कोक', id: c.body.id });

    const up = await A.patch(`/list-options/${c.body.id}`)
      .send({ label: 'Pet coke', code: 'HACK' })
      .expect((r) => expect([200, 422]).toContain(r.status));
    if (up.status === 422) {
      // the code is not part of the update contract: an unknown field is refused
      expect(up.body.errors[0].code).toBe('UNKNOWN_FIELD');
      await A.patch(`/list-options/${c.body.id}`).send({ label: 'Pet coke' }).expect(200);
    }
    const row = await prisma.listOption.findUniqueOrThrow({ where: { id: c.body.id } });
    expect(row.code).toBe(code);
    expect(row.label).toBe('Pet coke');

    await A.patch(`/list-options/${c.body.id}`).send({ isActive: false }).expect(200);
    const hidden = await A.get('/lookups/options?listKey=MATERIAL').expect(200);
    expect(hidden.body.data.map((x: { code: string }) => x.code)).not.toContain(code);
    const adminView = await A.get(`/list-options?listKey=MATERIAL&isActive=false`).expect(200);
    expect(adminView.body.data.map((x: { code: string }) => x.code)).toContain(code);
    await A.patch(`/list-options/${c.body.id}`).send({ isActive: true }).expect(200);

    const audit = await prisma.auditLog.count({
      where: { entity: 'ListOption', entityId: c.body.id },
    });
    expect(audit).toBeGreaterThanOrEqual(3);
  });

  it('fixed list: no new codes, no hiding, relabel and reorder work', async () => {
    await A.post('/list-options')
      .send({ listKey: 'PRIORITY', code: `LOW${sfx}`, label: 'Low', labelHi: 'कम' })
      .expect(422);
    const row = await prisma.listOption.findUniqueOrThrow({
      where: { listKey_code: { listKey: 'PRIORITY', code: 'URGENT' } },
    });
    await A.patch(`/list-options/${row.id}`).send({ isActive: false }).expect(422);
    try {
      await A.patch(`/list-options/${row.id}`)
        .send({ label: 'Urgent!', labelHi: 'तुरंत' })
        .expect(200);
      const pick = await A.get('/lookups/options?listKey=PRIORITY').expect(200);
      expect(pick.body.data.find((x: { code: string }) => x.code === 'URGENT')).toMatchObject({
        name: 'Urgent!',
        nameHi: 'तुरंत',
      });
      const all = await A.get('/list-options?listKey=PRIORITY').expect(200);
      const ids = all.body.data.map((x: { id: string }) => x.id).reverse();
      await A.post('/list-options/reorder').send({ listKey: 'PRIORITY', ids }).expect(200);
      const after = await A.get('/lookups/options?listKey=PRIORITY').expect(200);
      expect(after.body.data.map((x: { id: string }) => x.id)).toEqual(ids);
    } finally {
      // restore the seeded labels and order for the other specs
      await prisma.listOption.update({
        where: { id: row.id },
        data: { label: 'Urgent', labelHi: 'ज़रूरी' },
      });
      for (const [i, code] of ['NORMAL', 'URGENT', 'CRITICAL'].entries())
        await prisma.listOption.update({
          where: { listKey_code: { listKey: 'PRIORITY', code } },
          data: { sortOrder: (i + 1) * 10 },
        });
    }
    await A.post('/list-options/reorder')
      .send({ listKey: 'PRIORITY', ids: ['00000000-0000-4000-8000-000000000000'] })
      .expect(422);
  });

  it('the picker is open to any staff user and rejects an unknown list', async () => {
    const r = await E.get('/lookups/options?listKey=RATE_SENT_CHANNEL').expect(200);
    expect(r.body.data.map((x: { code: string }) => x.code)).toEqual(
      expect.arrayContaining(['WHATSAPP', 'EMAIL', 'PHONE', 'IN_PERSON']),
    );
    await E.get('/lookups/options?listKey=NOPE').expect(404);
    await E.get('/lookups/options').expect(422);
  });

  it('vehicle category and location state follow the lists', async () => {
    const cat = `REEFER${sfx}`;
    await A.post('/vehicle-types')
      .send({ category: cat, name: `Cat Z${sfx}` })
      .expect(422);
    const c = await A.post('/list-options')
      .send({ listKey: 'VEHICLE_CATEGORY', code: cat, label: 'Reefer', labelHi: 'रीफ़र' })
      .expect(201);
    created.push(c.body.id);
    const vt = await A.post('/vehicle-types')
      .send({ category: cat, name: `Cat Z${sfx}` })
      .expect(201);
    await A.post('/locations')
      .send({ name: `Zed${sfx}`, state: 'Atlantis' })
      .expect(422);
    await prisma.vehicleType.delete({ where: { id: vt.body.id } });
  });

  it('a hidden document type is refused for new uploads', async () => {
    const dt = await prisma.listOption.findUniqueOrThrow({
      where: { listKey_code: { listKey: 'DOC_TYPE', code: 'PERMIT' } },
    });
    await A.patch(`/list-options/${dt.id}`).send({ isActive: false }).expect(200);
    try {
      const r = await A.post('/documents')
        .attach('file', Buffer.from('%PDF-1.4 test'), 'p.pdf')
        .field('title', `Permit ${sfx}`)
        .field('docType', 'PERMIT');
      expect(r.status).toBe(422);
    } finally {
      await prisma.listOption.update({ where: { id: dt.id }, data: { isActive: true } });
    }
  });
});
