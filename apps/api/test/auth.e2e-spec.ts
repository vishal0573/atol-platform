import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { configureApp } from '../src/setup-app';

/**
 * Requires the local stack (docker compose up -d), `prisma migrate deploy` and `pnpm db:seed`.
 * Exercises the real pipeline: guards, validation pipe, exception filter, audit.
 */
describe('Health and auth (e2e)', () => {
  let app: INestApplication;
  const deviceId = 'e2e-device-0001-aaaa-bbbb';

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'test';
    process.env['LOG_LEVEL'] = 'silent';
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    // OTP requests are limited to 3 per hour per number: reset so the suite can be re-run
    await app.get(PrismaService).otpChallenge.deleteMany({ where: { mobile: '919876543210' } });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = (identifier: string, password: string) =>
    http()
      .post('/api/v1/auth/login')
      .send({ identifier, password, deviceId, platform: 'WEB', appFlavor: 'web' });

  it('GET /api/v1/health -> 200 with database and redis up', async () => {
    const res = await http().get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info.database.status).toBe('up');
    expect(res.body.info.redis.status).toBe('up');
  });

  it('login succeeds for the seeded admin and returns tokens', async () => {
    const res = await login('admin@atol.local', 'Admin@12345').expect(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
    expect(res.body.expiresIn).toBe(900);
    expect(res.body.user).toMatchObject({
      type: 'STAFF',
      email: 'admin@atol.local',
      roles: ['ADMIN'],
    });
  });

  it('wrong password -> 401 problem+json INVALID_CREDENTIALS with requestId', async () => {
    const res = await login('admin@atol.local', 'nope-nope').expect(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(res.body.type).toContain('invalid-credentials');
    expect(res.body.requestId).toEqual(expect.any(String));
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });

  it('validation errors -> 422 VALIDATION_FAILED with errors[] (Hindi on request)', async () => {
    const res = await http()
      .post('/api/v1/auth/login')
      .set('Accept-Language', 'hi')
      .send({ identifier: '', extra: 1 })
      .expect(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    const fields = res.body.errors.map(
      (e: { field: string; code: string }) => `${e.field}:${e.code}`,
    );
    expect(fields).toEqual(
      expect.arrayContaining(['identifier:REQUIRED', 'password:REQUIRED', 'extra:UNKNOWN_FIELD']),
    );
    expect(res.body.title).toBe('जानकारी सही नहीं है');
  });

  it('GET /me with the token returns roles, permissions, scope and language', async () => {
    const { body } = await login('admin@atol.local', 'Admin@12345').expect(200);
    const me = await http()
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ email: 'admin@atol.local', language: 'en' });
    expect(me.body.roles[0].code).toBe('ADMIN');
    expect(me.body.permissions).toContain('access.roles');
    expect(me.body.dataScope.scope).toBe('COMPANY');
  });

  it('GET /me carries branch, manager, backup, delegation; PATCH /me changes language (audited)', async () => {
    const { body } = await login('exec.mumbai@atol.local', 'Demo@12345').expect(200);
    const auth = { Authorization: `Bearer ${body.accessToken}` };
    const me = await http().get('/api/v1/me').set(auth).expect(200);
    expect(me.body.homeBranch).toMatchObject({
      code: expect.any(String),
      name: expect.any(String),
    });
    expect(me.body.manager).toMatchObject({
      name: expect.any(String),
      designation: expect.any(String),
    });
    expect(me.body).toHaveProperty('backup');
    expect(me.body).toHaveProperty('currentDelegation');

    const bad = await http().patch('/api/v1/me').set(auth).send({ language: 'fr' }).expect(422);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
    const hi = await http().patch('/api/v1/me').set(auth).send({ language: 'hi' }).expect(200);
    expect(hi.body.language).toBe('hi');
    expect((await http().get('/api/v1/me').set(auth).expect(200)).body.language).toBe('hi');
    const audit = await app.get(PrismaService).auditLog.findFirst({
      where: { entity: 'User', entityId: me.body.id, reason: 'LANGUAGE_CHANGED' },
      orderBy: { at: 'desc' },
    });
    expect(audit).not.toBeNull();
    await http().patch('/api/v1/me').set(auth).send({ language: 'en' }).expect(200);
  });

  it('GET /me without a token -> 401 UNAUTHENTICATED', async () => {
    const res = await http().get('/api/v1/me').expect(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  it('refresh rotates; reusing the old token revokes the family', async () => {
    const { body } = await login('exec.mumbai@atol.local', 'Demo@12345').expect(200);
    const rotated = await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: body.refreshToken, deviceId })
      .expect(200);
    expect(rotated.body.refreshToken).not.toBe(body.refreshToken);

    const reuse = await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: body.refreshToken, deviceId })
      .expect(401);
    expect(reuse.body.code).toBe('REFRESH_REUSED');

    // the successor token belongs to the revoked family now
    await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken, deviceId })
      .expect(401);
  });

  it('logout ends the session', async () => {
    const { body } = await login('bm.mumbai@atol.local', 'Demo@12345').expect(200);
    await http()
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .send({})
      .expect(204);
    await http().get('/api/v1/me').set('Authorization', `Bearer ${body.accessToken}`).expect(401);
  });

  describe('web refresh cookie (X-Client: web)', () => {
    const cookieOf = (res: request.Response): string => {
      const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
      return (raw ?? []).find((c) => c.startsWith('atol_rt=')) ?? '';
    };

    it('login sets an httpOnly SameSite=Strict cookie and omits refreshToken from the body', async () => {
      const res = await login('exec.mumbai@atol.local', 'Demo@12345')
        .set('X-Client', 'web')
        .expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.refreshToken).toBeUndefined();
      const c = cookieOf(res);
      expect(c).toContain('HttpOnly');
      expect(c).toContain('SameSite=Strict');
      expect(c).toContain('Path=/api/v1/auth');
      expect(c).toMatch(/Max-Age=2592000/); // 30 d staff TTL
      expect(c).not.toContain('Secure'); // NODE_ENV=test
    });

    it('refresh reads the cookie, rotates it, and never returns the token in the body', async () => {
      const first = await login('exec.mumbai@atol.local', 'Demo@12345')
        .set('X-Client', 'web')
        .expect(200);
      const cookie = cookieOf(first).split(';')[0] as string;
      const res = await http()
        .post('/api/v1/auth/refresh')
        .set('X-Client', 'web')
        .set('Cookie', cookie)
        .send({ deviceId })
        .expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.refreshToken).toBeUndefined();
      expect(cookieOf(res).split(';')[0]).not.toBe(cookie);
    });

    it('refresh without a body token or cookie -> 401', async () => {
      await http()
        .post('/api/v1/auth/refresh')
        .set('X-Client', 'web')
        .send({ deviceId })
        .expect(401);
    });

    it('a body token wins over the cookie', async () => {
      const mobile = await login('exec.mumbai@atol.local', 'Demo@12345').expect(200);
      const res = await http()
        .post('/api/v1/auth/refresh')
        .set('Cookie', 'atol_rt=not-a-real-token')
        .send({ refreshToken: mobile.body.refreshToken, deviceId })
        .expect(200);
      expect(res.body.refreshToken).toEqual(expect.any(String)); // no X-Client: body behaviour
    });

    it('logout clears the cookie and revokes the session', async () => {
      const first = await login('bm.mumbai@atol.local', 'Demo@12345')
        .set('X-Client', 'web')
        .expect(200);
      const cookie = cookieOf(first).split(';')[0] as string;
      const out = await http()
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${first.body.accessToken}`)
        .set('Cookie', cookie)
        .send({})
        .expect(204);
      expect(cookieOf(out)).toMatch(/atol_rt=;/);
      await http()
        .post('/api/v1/auth/refresh')
        .set('X-Client', 'web')
        .set('Cookie', cookie)
        .send({ deviceId })
        .expect(401);
    });
  });

  it('partner OTP login works with the dev bypass code', async () => {
    const req = await http()
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210', purpose: 'LOGIN', deviceId: 'e2e-partner-device-1' })
      .expect(200);
    expect(req.body).toMatchObject({ expiresInSec: 300 });
    const ver = await http().post('/api/v1/auth/otp/verify').send({
      challengeId: req.body.challengeId,
      code: '000000',
      deviceId: 'e2e-partner-device-1',
      platform: 'ANDROID',
      appFlavor: 'partner',
    });
    expect(ver.status).toBe(200);
    expect(ver.body.user.type).toBe('VENDOR');
  });
});
