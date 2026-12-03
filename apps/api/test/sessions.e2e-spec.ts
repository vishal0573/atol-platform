import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, BM, EXEC, bearer, createApp, createStaffUser, deleteUsers, login } from './helpers';

describe('Sessions and devices (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await deleteUsers(app, userIds);
    await app.close();
  });

  const fresh = async () => {
    const u = await createStaffUser(app, ['OPS_EXEC']);
    userIds.push(u.id);
    return u;
  };

  it('lists own devices with last seen and flags the current one', async () => {
    const u = await fresh();
    const a = await login(app, u);
    const b = await login(app, u);
    const res = await http().get('/api/v1/me/devices').set(bearer(a)).expect(200);
    expect(res.body.data).toHaveLength(2);
    const current = res.body.data.filter((d: { current: boolean }) => d.current);
    expect(current).toHaveLength(1);
    expect(current[0].deviceId).toBe(a.deviceId);
    expect(res.body.data[0]).toEqual(
      expect.objectContaining({
        platform: 'WEB',
        lastSeenAt: expect.any(String),
        firstSeenAt: expect.any(String),
      }),
    );
    expect(res.body.data.map((d: { deviceId: string }) => d.deviceId).sort()).toEqual(
      [a.deviceId, b.deviceId].sort(),
    );
    expect(JSON.stringify(res.body)).not.toMatch(/fcmToken|revokedAt/);
    await http().get('/api/v1/me/devices').expect(401);
  });

  it('remote logout revokes the refresh token and the access token on the next request', async () => {
    const u = await fresh();
    const a = await login(app, u);
    const b = await login(app, u);
    const list = await http().get('/api/v1/me/devices').set(bearer(a)).expect(200);
    const target = list.body.data.find((d: { deviceId: string }) => d.deviceId === b.deviceId);

    await http().delete(`/api/v1/me/devices/${target.id}`).set(bearer(a)).expect(204);

    await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: b.refreshToken, deviceId: b.deviceId })
      .expect(401);
    const dead = await http().get('/api/v1/me').set(bearer(b)).expect(401);
    expect(dead.body.code).toBe('DEVICE_REVOKED');
    await http().get('/api/v1/me').set(bearer(a)).expect(200);
    expect((await http().get('/api/v1/me/devices').set(bearer(a))).body.data).toHaveLength(1);
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'Device', entityId: target.id, action: 'DEACTIVATE' },
    });
    expect(audit?.actorId).toBe(u.id);

    // signing in again on that device works (revocation marker cleared)
    const again = await login(app, u, b.deviceId);
    await http().get('/api/v1/me').set(bearer(again)).expect(200);
  });

  it("cannot revoke someone else's device (404) or a malformed id (400)", async () => {
    const u = await fresh();
    const other = await fresh();
    const mine = await login(app, u);
    const theirs = await login(app, other);
    const theirDevice = (await http().get('/api/v1/me/devices').set(bearer(theirs))).body.data[0];
    await http().delete(`/api/v1/me/devices/${theirDevice.id}`).set(bearer(mine)).expect(404);
    await http().delete('/api/v1/me/devices/nope').set(bearer(mine)).expect(400);
    await http().get('/api/v1/me').set(bearer(theirs)).expect(200);
  });

  it('PUT /me/devices/current stores push token, app version and name (204)', async () => {
    const u = await fresh();
    const s = await login(app, u);
    await http()
      .put('/api/v1/me/devices/current')
      .set(bearer(s))
      .send({ fcmToken: 'fcm-token-abc', appVersion: '1.4.2', name: 'Ramesh phone' })
      .expect(204);
    const list = await http().get('/api/v1/me/devices').set(bearer(s)).expect(200);
    expect(list.body.data[0]).toMatchObject({ appVersion: '1.4.2', name: 'Ramesh phone' });
    const row = await prisma.device.findFirstOrThrow({
      where: { userId: u.id, deviceId: s.deviceId },
    });
    expect(row.fcmToken).toBe('fcm-token-abc');
    const bad = await http()
      .put('/api/v1/me/devices/current')
      .set(bearer(s))
      .send({ appVersion: 'x', role: 'ADMIN' })
      .expect(422);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
  });

  it('admin lists devices, revokes one, revokes all; target must be in scope', async () => {
    const admin = await login(app, ADMIN);
    const u = await fresh();
    const a = await login(app, u);
    await login(app, u);
    const devices = await http()
      .get(`/api/v1/users/${u.id}/devices`)
      .set(bearer(admin))
      .expect(200);
    expect(devices.body.data).toHaveLength(2);
    await http()
      .delete(`/api/v1/users/${u.id}/devices/${devices.body.data[0].id}`)
      .set(bearer(admin))
      .expect(204);
    const all = await http()
      .post(`/api/v1/users/${u.id}/sessions/revoke`)
      .set(bearer(admin))
      .expect(200);
    expect(all.body.revokedDevices).toBe(1);
    expect((await http().get('/api/v1/me').set(bearer(a))).status).toBe(401);
    await http()
      .get(`/api/v1/users/11111111-1111-4111-8111-111111111111/devices`)
      .set(bearer(admin))
      .expect(404);
  });

  it('branch manager (access.sessions, branch scope) manages own-branch staff only', async () => {
    const bm = await login(app, BM);
    const execUser = await prisma.user.findFirstOrThrow({ where: { email: EXEC.identifier } });
    await login(app, EXEC);
    const own = await http()
      .get(`/api/v1/users/${execUser.id}/devices`)
      .set(bearer(bm))
      .expect(200);
    expect(own.body.data.length).toBeGreaterThan(0);

    const adminUser = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } });
    await http().get(`/api/v1/users/${adminUser.id}/devices`).set(bearer(bm)).expect(404);
    const outsider = await fresh(); // no employee row -> outside any branch
    await http().get(`/api/v1/users/${outsider.id}/devices`).set(bearer(bm)).expect(404);
    await http().post(`/api/v1/users/${outsider.id}/sessions/revoke`).set(bearer(bm)).expect(404);
    // ops exec has no access.sessions
    const exec = await login(app, EXEC);
    await http().get(`/api/v1/users/${execUser.id}/devices`).set(bearer(exec)).expect(403);
  });
});
