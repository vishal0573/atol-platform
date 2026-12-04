import { METRICS_TEST_TOKEN } from './metrics-env';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ADMIN, bearer, createApp, login } from './helpers';

describe('/metrics and /version', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });
  const http = () => request(app.getHttpServer());

  it('refuses /metrics without a token (401, no metrics in the body)', async () => {
    const res = await http().get('/metrics').expect(401);
    expect(JSON.stringify(res.body)).not.toContain('process_cpu');
  });

  it('refuses a wrong token and a valid user access token', async () => {
    await http().get('/metrics').set('Authorization', 'Bearer wrong').expect(401);
    const admin = await login(app, ADMIN);
    await http().get('/metrics').set(bearer(admin)).expect(401);
  });

  it('serves Prometheus text with the token', async () => {
    // generate one templated request first
    await http().get('/api/v1/health').expect(200);
    const res = await http()
      .get('/metrics')
      .set('Authorization', `Bearer ${METRICS_TEST_TOKEN}`)
      .expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain/);
    expect(res.text).toContain('process_cpu_user_seconds_total');
    expect(res.text).toContain('http_request_duration_seconds_bucket');
    expect(res.text).toMatch(/route="\/api\/v1\/health"/);
    expect(res.text).toMatch(/queue_jobs\{queue="messaging",state="failed"\} \d+/);
    expect(res.text).toMatch(/queue_metrics_up 1/);
  });

  it('uses the route template, not the raw URL, and leaks no secrets', async () => {
    const id = '11111111-2222-3333-4444-555555555555';
    await http().get(`/api/v1/vendors/${id}?secret=abc`).expect(401);
    await http().get('/api/v1/no-such-route-xyz').expect(404);
    const res = await http()
      .get('/metrics')
      .set('Authorization', `Bearer ${METRICS_TEST_TOKEN}`)
      .expect(200);
    expect(res.text).not.toContain(id);
    expect(res.text).not.toContain('secret=abc');
    expect(res.text).not.toContain('no-such-route-xyz');
    expect(res.text).toContain('route="unmatched"');
    expect(res.text).not.toContain(METRICS_TEST_TOKEN);
    expect(res.text).not.toMatch(/DATABASE_URL|JWT_SECRET|TOKEN_HMAC_KEY/);
  });

  it('/version is public and carries build identity without secrets', async () => {
    const res = await http().get('/api/v1/version').expect(200);
    expect(res.body).toMatchObject({
      name: 'atol-api',
      gitSha: 'e2esha1',
      buildTime: '2026-01-02T03:04:05Z',
    });
    expect(res.body.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(res.body.migration.latest).toMatch(/^\d{14}_/);
    expect(res.body.migration.applied).toBeGreaterThan(0);
    expect(Object.keys(res.body).sort()).toEqual(
      ['buildTime', 'environment', 'gitSha', 'migration', 'name', 'version'].sort(),
    );
  });

  it('/version is not gated by the app minimum-version middleware', async () => {
    await http()
      .get('/api/v1/version')
      .set('X-App-Flavor', 'partner')
      .set('X-App-Version', '0.0.1')
      .expect(200);
  });
});
