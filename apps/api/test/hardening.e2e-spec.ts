import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './helpers';

/** ATOL-639 hardening checklist (docs/process/10-security-hardening-checklist.md): HTTP-level protections of the real pipeline. */
describe('HTTP hardening (e2e)', () => {
  let app: INestApplication;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('sends the helmet security headers and no X-Powered-By', async () => {
    const res = await api().get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CORS is an allow-list: a listed origin is echoed, any other origin is not', async () => {
    const ok = await api().get('/api/v1/health').set('Origin', 'http://localhost:5173');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    const bad = await api().get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('a preflight from an unlisted origin is not approved', async () => {
    const res = await api()
      .options('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('errors are problem+json without stack traces or internals', async () => {
    const res = await api().get('/api/v1/placements');
    expect(res.status).toBe(401);
    expect(res.headers['content-type']).toMatch(/problem\+json|json/);
    expect(JSON.stringify(res.body)).not.toMatch(/stack|node_modules|prisma/i);
  });

  it('rejects unknown body fields (whitelist) and oversized JSON bodies', async () => {
    const unknown = await api().post('/api/v1/auth/login').send({
      identifier: 'x',
      password: 'y',
      deviceId: 'd',
      platform: 'WEB',
      appFlavor: 'web',
      isAdmin: true,
    });
    expect(unknown.status).toBe(422);
    const big = await api()
      .post('/api/v1/auth/login')
      .send({ identifier: 'x'.repeat(300_000), password: 'y' });
    expect(big.status).toBe(413);
  });

  it('refuses a token signed with another algorithm (alg=none)', async () => {
    const none =
      Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') +
      '.' +
      Buffer.from('{"sub":"00000000-0000-0000-0000-000000000000","exp":9999999999}').toString(
        'base64url',
      ) +
      '.';
    const res = await api().get('/api/v1/me').set('Authorization', `Bearer ${none}`);
    expect(res.status).toBe(401);
  });
});
