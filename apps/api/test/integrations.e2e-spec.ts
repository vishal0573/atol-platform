import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { clearOverlayForTests } from '../src/config/config-overlay';
import {
  ADMIN,
  EXEC,
  TEST_PASSWORD,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

describe('Administration > Integrations (e2e, D-113/D-114)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];
  let admin: ReturnType<typeof bearer>;
  const TOKEN = 'EAAG-e2e-admin-token-7788';
  const base = '/api/v1/admin/integrations';

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    await prisma.integrationValue.deleteMany({});
    const u = await createStaffUser(app, ['ADMIN']);
    userIds.push(u.id);
    admin = bearer(await login(app, u));
  });
  afterAll(async () => {
    await prisma.integrationValue.deleteMany({});
    clearOverlayForTests();
    await deleteUsers(app, userIds);
    await app.close();
  });

  it('lists every integration for config.manage with masked secrets only', async () => {
    const res = await request(app.getHttpServer())
      .get(base)
      .set(bearer(await login(app, ADMIN)))
      .expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const keys = res.body.map((i: { key: string }) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining(['whatsapp', 'sms', 'zoho', 'maps', 'push', 'ai', 'sentry', 'legacy']),
    );
    for (const i of res.body)
      for (const f of i.fields) if (f.secret && f.hint) expect(f.hint).toMatch(/^••••.{0,4}$/);
    expect(JSON.stringify(res.body)).not.toContain(process.env['TOKEN_HMAC_KEY'] ?? '\u0000');
  });

  it('refuses users without config.manage and anonymous callers', async () => {
    const exec = bearer(await login(app, EXEC));
    await request(app.getHttpServer()).get(base).set(exec).expect(403);
    await request(app.getHttpServer())
      .put(`${base}/whatsapp`)
      .set(exec)
      .send({ values: { WHATSAPP_ACCESS_TOKEN: 'x' }, currentPassword: TEST_PASSWORD })
      .expect(403);
    await request(app.getHttpServer()).post(`${base}/whatsapp/reveal`).send({}).expect(401);
    await request(app.getHttpServer()).get(base).expect(401);
  });

  it('save needs the caller password; the value is encrypted, applied at once and audited by field name', async () => {
    await request(app.getHttpServer())
      .put(`${base}/whatsapp`)
      .set(admin)
      .send({ values: { WHATSAPP_ACCESS_TOKEN: TOKEN }, currentPassword: 'wrong-password' })
      .expect(422);

    const res = await request(app.getHttpServer())
      .put(`${base}/whatsapp`)
      .set(admin)
      .send({
        values: { WHATSAPP_ACCESS_TOKEN: TOKEN, WHATSAPP_ENABLED: 'true' },
        currentPassword: TEST_PASSWORD,
      })
      .expect(200);
    const wa = res.body.find((i: { key: string }) => i.key === 'whatsapp');
    const tok = wa.fields.find((f: { name: string }) => f.name === 'WHATSAPP_ACCESS_TOKEN');
    expect(tok).toMatchObject({ source: 'admin', set: true, hint: '••••7788' });
    expect(wa.enabled).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);

    const row = await prisma.integrationValue.findUnique({
      where: { key: 'WHATSAPP_ACCESS_TOKEN' },
    });
    expect(row?.valueEnc).toBeDefined();
    expect(row?.valueEnc).not.toContain(TOKEN);
    expect(app.get(ConfigService).get('WHATSAPP_ACCESS_TOKEN')).toBe(TOKEN);

    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'IntegrationSetting', actorId: userIds[0] },
      orderBy: { at: 'desc' },
    });
    expect(JSON.stringify(audit?.after)).toContain('WHATSAPP_ACCESS_TOKEN');
    expect(JSON.stringify(audit?.after)).not.toContain(TOKEN);
  });

  it('rejects server paths, unknown keys and invalid values', async () => {
    for (const values of [
      { STORAGE_LOCAL_ROOT: '/etc' },
      { DATABASE_URL: 'postgres://x' },
      { WHATSAPP_API_BASE_URL: 'not a url' },
    ]) {
      const key = 'STORAGE_LOCAL_ROOT' in values ? 'storage' : 'whatsapp';
      const res = await request(app.getHttpServer())
        .put(`${base}/${key}`)
        .set(admin)
        .send({ values, currentPassword: TEST_PASSWORD })
        .expect(422);
      expect(res.body.errors?.length).toBeGreaterThan(0);
    }
    await request(app.getHttpServer())
      .put(`${base}/push`)
      .set(admin)
      .send({
        values: { FIREBASE_SERVICE_ACCOUNT_JSON: '{"a":1}' },
        currentPassword: TEST_PASSWORD,
      })
      .expect(422);
    await request(app.getHttpServer())
      .put(`${base}/nope`)
      .set(admin)
      .send({ values: { X: '1' }, currentPassword: TEST_PASSWORD })
      .expect(404);
  });

  it('reveal shows the full secrets after re-auth, never cached, audited', async () => {
    await request(app.getHttpServer())
      .post(`${base}/whatsapp/reveal`)
      .set(admin)
      .send({ currentPassword: 'wrong-password' })
      .expect(422);
    const res = await request(app.getHttpServer())
      .post(`${base}/whatsapp/reveal`)
      .set(admin)
      .send({ currentPassword: TEST_PASSWORD })
      .expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.values.WHATSAPP_ACCESS_TOKEN).toBe(TOKEN);
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'IntegrationSetting', action: 'READ_CONFIDENTIAL', actorId: userIds[0] },
    });
    expect(audit?.reason).toBe('REVEAL_SECRET');
    await request(app.getHttpServer())
      .post(`${base}/storage/reveal`)
      .set(admin)
      .send({ currentPassword: TEST_PASSWORD })
      .expect(422);
  });

  it('clearing a value falls back to the server value', async () => {
    const res = await request(app.getHttpServer())
      .put(`${base}/whatsapp`)
      .set(admin)
      .send({
        values: { WHATSAPP_ACCESS_TOKEN: null, WHATSAPP_ENABLED: null },
        currentPassword: TEST_PASSWORD,
      })
      .expect(200);
    const tok = res.body
      .find((i: { key: string }) => i.key === 'whatsapp')
      .fields.find((f: { name: string }) => f.name === 'WHATSAPP_ACCESS_TOKEN');
    expect(tok.source).not.toBe('admin');
    expect(app.get(ConfigService).get('WHATSAPP_ACCESS_TOKEN')).not.toBe(TOKEN);
    expect(await prisma.integrationValue.count()).toBe(0);
  });

  it('test runs with the values in use and reports a result (no network for missing settings)', async () => {
    const res = await request(app.getHttpServer())
      .post(`${base}/storage/test`)
      .set(admin)
      .send({})
      .expect(200);
    expect(res.body).toMatchObject({ ok: true, code: 'writable' });
    const sentry = await request(app.getHttpServer())
      .post(`${base}/sentry/test`)
      .set(admin)
      .send({})
      .expect(200);
    expect(sentry.body.ok).toBe(false);
  });
});
