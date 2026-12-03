import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SettingsService } from '../src/modules/config/settings.service';
import { ADMIN, EXEC, bearer, createApp, login } from './helpers';

describe('Settings and app version (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof login>>;
  const touched = new Set<string>();
  const http = () => request(app.getHttpServer());
  const patch = (key: string, body: Record<string, unknown>) => {
    touched.add(key);
    return http().patch(`/api/v1/settings/${key}`).set(bearer(admin)).send(body);
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
  });
  afterAll(async () => {
    for (const key of touched) {
      await http().delete(`/api/v1/settings/${key}`).set(bearer(admin));
    }
    await app.close();
  });

  it('requires config.manage', async () => {
    await http().get('/api/v1/settings').expect(401);
    const exec = await login(app, EXEC);
    await http().get('/api/v1/settings').set(bearer(exec)).expect(403);
    await http()
      .patch('/api/v1/settings/quote.lateQuotePolicy')
      .set(bearer(exec))
      .send({ value: 'REJECT' })
      .expect(403);
  });

  it('lists known keys with defaults', async () => {
    const res = await http().get('/api/v1/settings').set(bearer(admin)).expect(200);
    const keys = res.body.data.map((s: { key: string }) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'timers.placement.NORMAL',
        'matching.maxVendorRecipients',
        'workingHours.default',
        'app.minVersion.partner',
      ]),
    );
    const t = res.body.data.find((s: { key: string }) => s.key === 'timers.placement.NORMAL');
    expect(t.default).toMatchObject({ ackMin: 10, firstQuoteMin: 30 });
    expect((await http().get('/api/v1/settings/nope.nothing').set(bearer(admin))).status).toBe(404);
  });

  it('a change applies immediately (cache invalidated), is audited with before/after, and can be reset', async () => {
    const settings = app.get(SettingsService);
    expect(await settings.get('matching.maxVendorRecipients')).toBe(50); // warms the cache
    const res = await patch('matching.maxVendorRecipients', { value: 25, reason: 'pilot' }).expect(
      200,
    );
    expect(res.body).toMatchObject({
      key: 'matching.maxVendorRecipients',
      value: 25,
      source: 'GLOBAL',
    });
    expect(await settings.get('matching.maxVendorRecipients')).toBe(25);

    const row = await prisma.setting.findFirstOrThrow({
      where: { key: 'matching.maxVendorRecipients', scope: 'GLOBAL' },
    });
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'Setting', entityId: row.id },
      orderBy: { at: 'desc' },
    });
    expect(audit).toMatchObject({ actorId: admin.user.id, reason: 'pilot' });
    expect(audit?.after).toMatchObject({ value: 25 });

    await patch('matching.maxVendorRecipients', { value: null }).expect(200); // null = no cap
    expect(await settings.get('matching.maxVendorRecipients')).toBeNull();
    const second = await prisma.auditLog.findFirst({
      where: { entity: 'Setting', entityId: row.id },
      orderBy: { at: 'desc' },
    });
    expect(second?.before).toMatchObject({ value: 25 });

    const reset = await http()
      .delete('/api/v1/settings/matching.maxVendorRecipients')
      .set(bearer(admin))
      .expect(200);
    expect(reset.body).toMatchObject({ value: 50, source: 'DEFAULT' });
    expect(await settings.get('matching.maxVendorRecipients')).toBe(50);
  });

  it('validates ranges, enums and cross-field rules with field errors (422), in Hindi on request', async () => {
    const timers = {
      ackMin: 10,
      firstQuoteMin: 30,
      quoteDeadlineMin: 500,
      respectWorkingHours: false,
    };
    const res = await patch('timers.placement.NORMAL', { value: timers }).expect(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.errors[0]).toMatchObject({
      field: 'timers.placement.NORMAL.quoteDeadlineMin',
      code: 'MAX',
      params: { max: 120 },
    });

    const order = await patch('timers.placement.NORMAL', {
      value: { ...timers, quoteDeadlineMin: 45, ackMin: 40 },
    }).expect(422);
    expect(order.body.errors[0].field).toBe('timers.placement.NORMAL.ackMin');

    await patch('matching.maxVendorRecipients', { value: 3 }).expect(422);
    const en = await patch('quote.lateQuotePolicy', { value: 'MAYBE' }).expect(422);
    expect(en.body.errors[0].code).toBe('ENUM');
    const hi = await http()
      .patch('/api/v1/settings/quote.lateQuotePolicy')
      .set(bearer(admin))
      .set('Accept-Language', 'hi')
      .send({ value: 'MAYBE' })
      .expect(422);
    expect(hi.body.errors[0].message).toMatch(/इनमें से एक/);
    await patch('quote.lateQuotePolicy', { value: 'REJECT', extra: 1 }).expect(422);
    expect(await prisma.setting.count({ where: { key: 'quote.lateQuotePolicy' } })).toBe(0);
  });

  it('branch override takes precedence for the branch only', async () => {
    const settings = app.get(SettingsService);
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const pun = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    const v = { ackMin: 8, firstQuoteMin: 20, quoteDeadlineMin: 90, respectWorkingHours: false };
    await patch('timers.placement.NORMAL', { value: v, scope: 'BRANCH', scopeId: mum.id }).expect(
      200,
    );
    expect(await settings.get('timers.placement.NORMAL', { branchId: mum.id })).toEqual(v);
    expect(await settings.get('timers.placement.NORMAL', { branchId: pun.id })).toMatchObject({
      quoteDeadlineMin: 45,
    });
    expect(await settings.get('timers.placement.NORMAL')).toMatchObject({ quoteDeadlineMin: 45 });
    // a key without branch scope refuses branch overrides; unknown branch is 404
    await patch('quote.lateQuotePolicy', {
      value: 'REJECT',
      scope: 'BRANCH',
      scopeId: mum.id,
    }).expect(422);
    await patch('timers.placement.NORMAL', {
      value: v,
      scope: 'BRANCH',
      scopeId: '11111111-1111-4111-8111-111111111111',
    }).expect(404);
    await http()
      .delete(`/api/v1/settings/timers.placement.NORMAL?scope=BRANCH&scopeId=${mum.id}`)
      .set(bearer(admin))
      .expect(200);
    expect(await settings.get('timers.placement.NORMAL', { branchId: mum.id })).toMatchObject({
      quoteDeadlineMin: 45,
    });
  });

  it('X-App-Version below the minimum -> 426 APP_UPGRADE_REQUIRED with X-Min-App-Version', async () => {
    await patch('app.minVersion.team', { value: '2.0.0' }).expect(200);
    const exec = await login(app, EXEC);
    const old = await http()
      .get('/api/v1/me')
      .set(bearer(exec))
      .set('X-App-Flavor', 'team')
      .set('X-App-Version', '1.9.9')
      .expect(426);
    expect(old.body).toMatchObject({ status: 426, code: 'APP_UPGRADE_REQUIRED' });
    expect(old.headers['content-type']).toContain('application/problem+json');
    expect(old.headers['x-min-app-version']).toBe('2.0.0');
    const hi = await http()
      .get('/api/v1/me')
      .set(bearer(exec))
      .set('Accept-Language', 'hi')
      .set('X-App-Flavor', 'team')
      .set('X-App-Version', '1.0.0')
      .expect(426);
    expect(hi.body.title).toBe('जारी रखने के लिए ऐप अपडेट करें');
    await http().get('/api/v1/me').set(bearer(exec)).set('X-App-Flavor', 'team').expect(426); // flavor without a version
    const ok = await http()
      .get('/api/v1/me')
      .set(bearer(exec))
      .set('X-App-Flavor', 'team')
      .set('X-App-Version', '2.0.0')
      .expect(200);
    expect(ok.headers['x-min-app-version']).toBe('2.0.0');
    expect(ok.body.minAppVersion.team).toBe('2.0.0');
    // other flavors, flavorless callers and health are not gated
    await http()
      .get('/api/v1/me')
      .set(bearer(exec))
      .set('X-App-Flavor', 'partner')
      .set('X-App-Version', '0.0.1')
      .expect(200);
    await http().get('/api/v1/me').set(bearer(exec)).expect(200);
    await http()
      .get('/api/v1/health')
      .set('X-App-Flavor', 'team')
      .set('X-App-Version', '0.0.1')
      .expect(200);
    // login itself is gated too, so an outdated app is told to update before it signs in
    await http()
      .post('/api/v1/auth/login')
      .set('X-App-Flavor', 'team')
      .set('X-App-Version', '1.0.0')
      .send({})
      .expect(426);
  });
});
