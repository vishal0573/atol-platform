import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ADMIN, EXEC, bearer, createApp, login } from './helpers';

describe('GET /admin/integrations (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('lists every integration for config.manage with masked secrets only', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/integrations')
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
    await request(app.getHttpServer())
      .get('/api/v1/admin/integrations')
      .set(bearer(await login(app, EXEC)))
      .expect(403);
    await request(app.getHttpServer()).get('/api/v1/admin/integrations').expect(401);
  });
});
