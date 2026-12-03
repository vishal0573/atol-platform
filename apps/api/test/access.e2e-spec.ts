import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, EXEC, bearer, createApp, createStaffUser, deleteUsers, login } from './helpers';

describe('Access control admin API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof login>>;
  const userIds: string[] = [];
  const roleIds: string[] = [];
  const http = () => request(app.getHttpServer());
  const code = () => `T_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
  });

  afterAll(async () => {
    await deleteUsers(app, userIds);
    await prisma.role.deleteMany({ where: { id: { in: roleIds } } });
    await app.close();
  });

  const createRole = async (extra: Record<string, unknown> = {}) => {
    const res = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .send({
        code: code(),
        name: 'Test role',
        dataScope: 'BRANCH',
        permissions: ['tasks.view'],
        ...extra,
      })
      .expect(201);
    roleIds.push(res.body.id);
    return res.body as { id: string; code: string };
  };

  it('denies unauthenticated and non-admin callers (deny by default)', async () => {
    await http().get('/api/v1/roles').expect(401);
    const exec = await login(app, EXEC);
    const res = await http().get('/api/v1/roles').set(bearer(exec)).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await http()
      .put('/api/v1/roles/' + roleIds[0] + '/permissions')
      .set(bearer(exec))
      .send({ codes: [] })
      .expect(403);
  });

  it('lists roles with their field-group codes and a scoped user directory', async () => {
    const roles = await http().get('/api/v1/roles?pageSize=100').set(bearer(admin)).expect(200);
    for (const r of roles.body.data) expect(Array.isArray(r.fieldGroups)).toBe(true);

    const u = await createStaffUser(app, ['OPS_EXEC']);
    userIds.push(u.id);
    const found = await http()
      .get(`/api/v1/users?q=${encodeURIComponent(u.identifier.slice(0, 12))}`)
      .set(bearer(admin))
      .expect(200);
    const row = found.body.data.find((x: { id: string }) => x.id === u.id);
    expect(row).toMatchObject({ id: u.id, email: u.identifier, type: 'STAFF', active: true });
    expect(Array.isArray(row.roles)).toBe(true);
    expect(found.body.meta.total).toBeGreaterThanOrEqual(1);

    await http().get('/api/v1/users').expect(401);
    const exec = await login(app, EXEC);
    await http().get('/api/v1/users').set(bearer(exec)).expect(403);
  });

  it('lists the permission and field-group catalogues', async () => {
    const perms = await http().get('/api/v1/permissions').set(bearer(admin)).expect(200);
    expect(perms.body.data.length).toBeGreaterThan(80);
    expect(perms.body.data.map((p: { code: string }) => p.code)).toContain('access.roles');
    const groups = await http().get('/api/v1/field-groups').set(bearer(admin)).expect(200);
    expect(groups.body.data.map((g: { code: string }) => g.code)).toEqual(
      expect.arrayContaining(['client_rate', 'margin', 'outstanding', 'other_branch_perf']),
    );
  });

  it('lists roles in the paginated envelope with counts, hides inactive by default', async () => {
    const res = await http()
      .get('/api/v1/roles?pageSize=5&sort=code')
      .set(bearer(admin))
      .expect(200);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 5 });
    expect(res.body.meta.total).toBeGreaterThanOrEqual(14);
    expect(res.body.data[0]).toEqual(
      expect.objectContaining({ code: expect.any(String), permissionCount: expect.any(Number) }),
    );
    await http().get('/api/v1/roles?sort=bogus').set(bearer(admin)).expect(400);
  });

  it('creates a role (audited), rejects duplicates and unknown permission codes', async () => {
    const role = await createRole({ fieldGroups: ['outstanding'] });
    const detail = await http().get(`/api/v1/roles/${role.id}`).set(bearer(admin)).expect(200);
    expect(detail.body).toMatchObject({
      permissions: ['tasks.view'],
      fieldGroups: ['outstanding'],
      isSystem: false,
      userCount: 0,
    });
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'Role', entityId: role.id, action: 'CREATE' },
    });
    expect(audit?.actorId).toBe(admin.user.id);

    const dup = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .send({ code: role.code, name: 'x', dataScope: 'OWN' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE');

    const bad = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .send({ code: code(), name: 'x', dataScope: 'OWN', permissions: ['nope.nothing'] })
      .expect(422);
    expect(bad.body.errors[0]).toMatchObject({ field: 'permissions', code: 'ENUM' });
    await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .send({ code: 'lower', name: 'x', dataScope: 'OWN' })
      .expect(422);
  });

  it('replaces permissions, reports affected users, audits, and applies to holders on their next request', async () => {
    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
    const s = await login(app, u);
    const before = await http().get('/api/v1/me').set(bearer(s)).expect(200);
    expect(before.body.permissions).toEqual(['tasks.view']);

    const res = await http()
      .put(`/api/v1/roles/${role.id}/permissions`)
      .set(bearer(admin))
      .send({ codes: ['tasks.view', 'tasks.ack'] })
      .expect(200);
    expect(res.body).toMatchObject({ added: ['tasks.ack'], removed: [], affectedUsers: 1 });

    const after = await http().get('/api/v1/me').set(bearer(s)).expect(200);
    expect(after.body.permissions).toEqual(['tasks.ack', 'tasks.view']);

    const row = await prisma.auditLog.findFirst({
      where: { entity: 'Role', entityId: role.id, action: 'UPDATE' },
      orderBy: { at: 'desc' },
    });
    expect(row?.before).toMatchObject({ permissions: ['tasks.view'] });
    expect(row?.after).toMatchObject({ added: ['tasks.ack'], affectedUsers: 1 });

    // unknown code -> 422 and nothing changes
    await http()
      .put(`/api/v1/roles/${role.id}/permissions`)
      .set(bearer(admin))
      .send({ codes: ['bogus.code'] })
      .expect(422);
    // idempotent no-op
    const same = await http()
      .put(`/api/v1/roles/${role.id}/permissions`)
      .set(bearer(admin))
      .send({ codes: ['tasks.view', 'tasks.ack'] })
      .expect(200);
    expect(same.body.added).toEqual([]);
  });

  it('field groups: replaced and visible in /me of holders', async () => {
    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
    const s = await login(app, u);
    expect((await http().get('/api/v1/me').set(bearer(s))).body.fieldGroups).toEqual([]);
    const res = await http()
      .put(`/api/v1/roles/${role.id}/field-groups`)
      .set(bearer(admin))
      .send({ codes: ['client_rate', 'margin'] })
      .expect(200);
    expect(res.body).toMatchObject({ added: ['client_rate', 'margin'], affectedUsers: 1 });
    expect((await http().get('/api/v1/me').set(bearer(s))).body.fieldGroups).toEqual([
      'client_rate',
      'margin',
    ]);
  });

  it('assigning user roles signs the user out everywhere (force logout) and audits', async () => {
    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    const s = await login(app, u);
    await http().get('/api/v1/me').set(bearer(s)).expect(200);

    const res = await http()
      .put(`/api/v1/users/${u.id}/roles`)
      .set(bearer(admin))
      .send({ roles: [{ roleId: role.id }] })
      .expect(200);
    expect(res.body).toMatchObject({ roles: [role.code], sessionsRevoked: true });

    // old access token and refresh token no longer work
    const me = await http().get('/api/v1/me').set(bearer(s)).expect(401);
    expect(me.body.code).toBe('DEVICE_REVOKED');
    await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: s.refreshToken, deviceId: s.deviceId })
      .expect(401);
    // signing in again shows the new role
    const again = await login(app, u);
    expect((await http().get('/api/v1/me').set(bearer(again)).expect(200)).body.roles[0].code).toBe(
      role.code,
    );

    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'User', entityId: u.id, reason: 'ROLES_CHANGED', action: 'UPDATE' },
    });
    expect(audit?.after).toMatchObject({ roles: [role.code] });

    // same set again does not log the user out
    const noop = await http()
      .put(`/api/v1/users/${u.id}/roles`)
      .set(bearer(admin))
      .send({ roles: [{ roleId: role.id }] })
      .expect(200);
    expect(noop.body.sessionsRevoked).toBe(false);
    await http().get('/api/v1/me').set(bearer(again)).expect(200);
  });

  it('refuses self role change, unknown/inactive roles, unknown users', async () => {
    await http()
      .put(`/api/v1/users/${admin.user.id}/roles`)
      .set(bearer(admin))
      .send({ roles: [] })
      .expect(403);
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await http()
      .put(`/api/v1/users/${u.id}/roles`)
      .set(bearer(admin))
      .send({ roles: [{ roleId: '11111111-1111-4111-8111-111111111111' }] })
      .expect(422);
    await http()
      .put('/api/v1/users/11111111-1111-4111-8111-111111111111/roles')
      .set(bearer(admin))
      .send({ roles: [] })
      .expect(404);
    await http()
      .put(`/api/v1/users/not-a-uuid/roles`)
      .set(bearer(admin))
      .send({ roles: [] })
      .expect(400);
  });

  it('protects system roles and roles in use; deactivates unused ones (soft)', async () => {
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } });
    const sys = await http().delete(`/api/v1/roles/${adminRole.id}`).set(bearer(admin)).expect(409);
    expect(sys.body.code).toBe('SYSTEM_ROLE_PROTECTED');
    const lock = await http()
      .put(`/api/v1/roles/${adminRole.id}/permissions`)
      .set(bearer(admin))
      .send({ codes: ['tasks.view'] })
      .expect(409);
    expect(lock.body.code).toBe('SYSTEM_ROLE_PROTECTED');

    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
    const inUse = await http()
      .delete(`/api/v1/roles/${role.id}`)
      .set(bearer(admin))
      .set('Accept-Language', 'hi')
      .expect(409);
    expect(inUse.body.code).toBe('ROLE_IN_USE');
    expect(inUse.body.params).toEqual({ users: 1 });
    expect(inUse.body.title).toBe('यह रोल उपयोगकर्ताओं को दिया गया है। पहले उनसे हटाएँ');

    await prisma.userRole.deleteMany({ where: { roleId: role.id } });
    const done = await http().delete(`/api/v1/roles/${role.id}`).set(bearer(admin)).expect(200);
    expect(done.body.isActive).toBe(false);
    const list = await http().get(`/api/v1/roles?q=${role.code}`).set(bearer(admin)).expect(200);
    expect(list.body.data).toHaveLength(0);
    const withInactive = await http()
      .get(`/api/v1/roles?q=${role.code}&includeInactive=true`)
      .set(bearer(admin))
      .expect(200);
    expect(withInactive.body.data).toHaveLength(1);
    // the row still exists (never hard-deleted)
    expect(await prisma.role.count({ where: { id: role.id } })).toBe(1);
  });

  it('Idempotency-Key: replay returns the stored response; different body is 422; required keys are enforced elsewhere', async () => {
    const key = `e2e-${Math.random().toString(36).slice(2)}-key-0001`;
    const body = { code: code(), name: 'Idem', dataScope: 'OWN' };
    const first = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .set('Idempotency-Key', key)
      .send(body)
      .expect(201);
    roleIds.push(first.body.id);
    expect(first.headers['idempotent-replay']).toBeUndefined();
    const replay = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .set('Idempotency-Key', key)
      .send(body)
      .expect(201);
    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.body).toEqual(first.body);
    expect(await prisma.role.count({ where: { code: body.code } })).toBe(1);

    const reused = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .set('Idempotency-Key', key)
      .send({ ...body, name: 'Other' })
      .expect(422);
    expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // a failed call releases the key so the client can retry with a corrected body
    const key2 = `e2e-${Math.random().toString(36).slice(2)}-key-0002`;
    await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .set('Idempotency-Key', key2)
      .send({ code: 'bad' })
      .expect(422);
    const retry = await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .set('Idempotency-Key', key2)
      .send({ ...body, code: code() })
      .expect(201);
    roleIds.push(retry.body.id);
  });
});
