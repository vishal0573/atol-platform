import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SettingsService } from '../src/modules/config/settings.service';
import { ADMIN, EXEC, bearer, createApp, login } from './helpers';

describe('Feature flags and scope requests (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof login>>;
  const http = () => request(app.getHttpServer());

  const prevPhases = process.env['LICENSED_PHASES'];
  beforeAll(async () => {
    process.env['LICENSED_PHASES'] = '1'; // this suite is about the lock itself
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
  });
  afterAll(async () => {
    await http().delete('/api/v1/settings/matching.ownFleetFirst').set(bearer(admin));
    if (prevPhases === undefined) delete process.env['LICENSED_PHASES'];
    else process.env['LICENSED_PHASES'] = prevPhases;
    await app.close();
  });

  it('needs config.flags', async () => {
    const exec = await login(app, EXEC);
    await http().get('/api/v1/feature-flags').expect(401);
    await http().get('/api/v1/feature-flags').set(bearer(exec)).expect(403);
    await http()
      .patch('/api/v1/feature-flags/ownFleetFirst')
      .set(bearer(exec))
      .send({ enabled: false })
      .expect(403);
    await http().get('/api/v1/scope-requests').set(bearer(exec)).expect(403);
    await http().post('/api/v1/scope-requests').set(bearer(exec)).send({}).expect(403);
  });

  it('lists flags; Phase 2 flags are locked and refuse a switch with FLAG_NOT_LICENSED', async () => {
    const res = await http().get('/api/v1/feature-flags').set(bearer(admin)).expect(200);
    const byId = Object.fromEntries(res.body.data.map((f: { id: string }) => [f.id, f]));
    expect(byId.ownFleetFirst).toMatchObject({ phase: 1, locked: false, enabled: true });
    expect(byId.aiAsk).toMatchObject({ phase: 2, locked: true });
    const locked = await http()
      .patch('/api/v1/feature-flags/aiAsk')
      .set(bearer(admin))
      .send({ enabled: true })
      .expect(403);
    expect(locked.body.code).toBe('FLAG_NOT_LICENSED');
    await http()
      .patch('/api/v1/feature-flags/nothing')
      .set(bearer(admin))
      .send({ enabled: true })
      .expect(404);
    await http()
      .patch('/api/v1/feature-flags/ownFleetFirst')
      .set(bearer(admin))
      .send({ enabled: 'yes' })
      .expect(422);
  });

  it('a switch applies at once, is audited with old and new value, and a repeat changes nothing', async () => {
    const settings = app.get(SettingsService);
    expect(await settings.get('matching.ownFleetFirst')).toBe(true);
    const t0 = Date.now();
    const res = await http()
      .patch('/api/v1/feature-flags/ownFleetFirst')
      .set(bearer(admin))
      .send({ enabled: false, reason: 'pilot' })
      .expect(200);
    expect(res.body).toMatchObject({ enabled: false, overridden: true });
    expect(await settings.get('matching.ownFleetFirst')).toBe(false);
    expect(Date.now() - t0).toBeLessThan(5000);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entity: 'FeatureFlag', reason: 'pilot' },
      orderBy: { at: 'desc' },
    });
    expect(audit.before).toMatchObject({ flag: 'ownFleetFirst', enabled: true });
    expect(audit.after).toMatchObject({ flag: 'ownFleetFirst', enabled: false });
    const before = await prisma.auditLog.count({ where: { entity: 'FeatureFlag' } });
    await http()
      .patch('/api/v1/feature-flags/ownFleetFirst')
      .set(bearer(admin))
      .send({ enabled: false })
      .expect(200);
    expect(await prisma.auditLog.count({ where: { entity: 'FeatureFlag' } })).toBe(before);
  });

  it('raises, lists, exports and closes a scope request; nothing is deleted', async () => {
    await http()
      .post('/api/v1/scope-requests')
      .set(bearer(admin))
      .send({ title: 'x', description: 'short' })
      .expect(422);
    const created = await http()
      .post('/api/v1/scope-requests')
      .set(bearer(admin))
      .send({ title: 'Customer portal', description: 'Clients want to see their own enquiries.' })
      .expect(201);
    expect(created.body).toMatchObject({ status: 'OPEN', title: 'Customer portal' });
    expect(created.body.requesterName).toBeTruthy();
    // the user's own display name (employee, else email, else mobile), never a fixed word
    const account = await prisma.user.findFirstOrThrow({
      where: { email: ADMIN.identifier },
      select: { email: true, mobile: true, employee: { select: { name: true } } },
    });
    expect(created.body.requesterName).toBe(
      account.employee?.name ?? account.email ?? account.mobile,
    );
    expect(created.body.requesterName).not.toBe('Administrator');
    const id = created.body.id as string;

    const list = await http()
      .get('/api/v1/scope-requests?status=OPEN&q=portal')
      .set(bearer(admin))
      .expect(200);
    expect(list.body.data.map((r: { id: string }) => r.id)).toContain(id);

    const xlsx = await http()
      .get('/api/v1/scope-requests/export?q=portal')
      .set(bearer(admin))
      .buffer()
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
    expect(
      await prisma.auditLog.count({ where: { action: 'EXPORT', entity: 'ScopeChangeRequest' } }),
    ).toBeGreaterThan(0);

    const closed = await http()
      .post(`/api/v1/scope-requests/${id}/close`)
      .set(bearer(admin))
      .send({ note: 'Logged with the project team' })
      .expect(200);
    expect(closed.body).toMatchObject({
      status: 'CLOSED',
      closeNote: 'Logged with the project team',
    });
    const again = await http()
      .post(`/api/v1/scope-requests/${id}/close`)
      .set(bearer(admin))
      .send({})
      .expect(409);
    expect(again.body.code).toBe('SCOPE_REQUEST_CLOSED');
    await http()
      .post('/api/v1/scope-requests/not-a-uuid/close')
      .set(bearer(admin))
      .send({})
      .expect(404);
    expect(await prisma.scopeChangeRequest.count({ where: { id } })).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { entity: 'ScopeChangeRequest', entityId: id } }),
    ).toBe(2);
  });
});
