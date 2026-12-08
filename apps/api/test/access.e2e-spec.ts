import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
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

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };

describe('Access control admin API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof login>>;
  let md: Awaited<ReturnType<typeof login>>;
  const requestIds: string[] = [];
  const userIds: string[] = [];
  const roleIds: string[] = [];
  const employeeIds: string[] = [];
  const http = () => request(app.getHttpServer());
  const code = () => `T_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    md = await login(app, MD);
  });

  afterAll(async () => {
    await deleteUsers(app, userIds);
    await prisma.auditLog
      .deleteMany({ where: { entityId: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.approvalRequest
      .deleteMany({ where: { id: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.employee.deleteMany({ where: { id: { in: employeeIds } } }).catch(() => undefined);
    await prisma.role.deleteMany({ where: { id: { in: roleIds } } });
    await app.close();
  });

  /**
   * D-97: the administrator's role and field-group changes are sent as change requests and decided by an MD or Director.
   * `send` is the submit step (validation errors come back here, with the codes the direct route used to give);
   * `approved` also lets the MD decide it, which applies the change.
   */
  const send = (kind: string, payload: object, reason = 'Access e2e change') =>
    http().post('/api/v1/change-requests').set(bearer(admin)).send({ kind, payload, reason });
  const approved = async (kind: string, payload: object) => {
    const sent = await send(kind, payload).expect(201);
    requestIds.push(sent.body.id);
    await http()
      .post(`/api/v1/approvals/${sent.body.id}/approve`)
      .set(bearer(md))
      .send({})
      .expect(200);
    return sent.body as { id: string };
  };
  const putPerms = (roleId: string, codes: string[]) =>
    approved('ROLE_PERMISSIONS', { roleId, codes });
  const putGroups = (roleId: string, codes: string[]) =>
    approved('ROLE_FIELD_GROUPS', { roleId, codes });
  const putUserRoles = (userId: string, roles: object[]) =>
    approved('ROLE_ADMIN', { op: 'USER_ROLES', id: userId, body: { roles } });
  const createRole = async (extra: Record<string, unknown> = {}) => {
    const body = {
      code: code(),
      name: 'Test role',
      dataScope: 'BRANCH',
      permissions: ['tasks.view'],
      ...extra,
    };
    await approved('ROLE_ADMIN', { op: 'ROLE_CREATE', body });
    const row = await prisma.role.findUniqueOrThrow({ where: { code: body.code } });
    roleIds.push(row.id);
    return { id: row.id, code: row.code };
  };

  it('the administrator cannot write roles or field groups directly (D-97); other admin routes stay direct', async () => {
    const role = await createRole();
    for (const req of [
      http().post('/api/v1/roles').send({ code: code(), name: 'x', dataScope: 'OWN' }),
      http().patch(`/api/v1/roles/${role.id}`).send({ name: 'Renamed directly' }),
      http().delete(`/api/v1/roles/${role.id}`),
      http()
        .put(`/api/v1/roles/${role.id}/permissions`)
        .send({ codes: ['tasks.view'] }),
      http().put(`/api/v1/roles/${role.id}/field-groups`).send({ codes: [] }),
      http().put(`/api/v1/users/${admin.user.id}/roles`).send({ roles: [] }),
    ]) {
      const res = await req.set(bearer(admin)).expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
      expect(res.body.params).toEqual({ reason: 'APPROVAL_REQUIRED' });
    }
    expect((await prisma.role.findUniqueOrThrow({ where: { id: role.id } })).name).toBe(
      'Test role',
    );
    // /me tells the screens which writes are requests for this user
    const me = await http().get('/api/v1/me').set(bearer(admin)).expect(200);
    expect(me.body.changeApproval).toEqual(['access.roles', 'access.field_groups']);
    // a request the administrator sends is decided only by an MD or Director, never by another administrator
    const sent = await send('ROLE_ADMIN', {
      op: 'ROLE_UPDATE',
      id: role.id,
      body: { name: 'Renamed by request' },
    }).expect(201);
    requestIds.push(sent.body.id);
    const self = await http()
      .post(`/api/v1/approvals/${sent.body.id}/approve`)
      .set(bearer(admin))
      .send({})
      .expect(403);
    expect(self.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
    expect((await prisma.role.findUniqueOrThrow({ where: { id: role.id } })).name).toBe(
      'Test role',
    );
    await http()
      .post(`/api/v1/approvals/${sent.body.id}/approve`)
      .set(bearer(md))
      .send({})
      .expect(200);
    const renamed = await prisma.role.findUniqueOrThrow({ where: { id: role.id } });
    expect(renamed.name).toBe('Renamed by request');
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'Role', entityId: role.id, action: 'UPDATE' },
      orderBy: { at: 'desc' },
    });
    expect(audit?.actorId).toBe(md.user.id); // applied by the decider, requested by the administrator
    // the administrator's other writes are unchanged
    await http()
      .patch('/api/v1/settings/quote.maxRatePaise')
      .set(bearer(admin))
      .send({ value: 5_000_000, reason: 'still direct' })
      .expect(200);
    await http().delete('/api/v1/settings/quote.maxRatePaise').set(bearer(admin)).expect(200);
  });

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
    expect(audit?.actorId).toBe(md.user.id); // created by the MD's decision, asked for by the administrator

    const dup = await send('ROLE_ADMIN', {
      op: 'ROLE_CREATE',
      body: { code: role.code, name: 'x', dataScope: 'OWN' },
    });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE');

    const bad = await send('ROLE_ADMIN', {
      op: 'ROLE_CREATE',
      body: { code: code(), name: 'x', dataScope: 'OWN', permissions: ['nope.nothing'] },
    }).expect(422);
    expect(bad.body.errors[0]).toMatchObject({ code: 'ENUM' });
    await send('ROLE_ADMIN', {
      op: 'ROLE_CREATE',
      body: { code: 'lower', name: 'x', dataScope: 'OWN' },
    }).expect(422);
  });

  it('replaces permissions, reports affected users, audits, and applies to holders on their next request', async () => {
    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
    const s = await login(app, u);
    const before = await http().get('/api/v1/me').set(bearer(s)).expect(200);
    expect(before.body.permissions).toEqual(['tasks.view']);

    await putPerms(role.id, ['tasks.view', 'tasks.ack']);

    const after = await http().get('/api/v1/me').set(bearer(s)).expect(200);
    expect(after.body.permissions).toEqual(['tasks.ack', 'tasks.view']);

    const row = await prisma.auditLog.findFirst({
      where: { entity: 'Role', entityId: role.id, action: 'UPDATE' },
      orderBy: { at: 'desc' },
    });
    expect(row?.before).toMatchObject({ permissions: ['tasks.view'] });
    expect(row?.after).toMatchObject({ added: ['tasks.ack'], affectedUsers: 1 });

    // unknown code -> 422 and nothing changes
    await send('ROLE_PERMISSIONS', { roleId: role.id, codes: ['bogus.code'] }).expect(422);
    // a request that changes nothing is refused when sent
    const same = await send('ROLE_PERMISSIONS', {
      roleId: role.id,
      codes: ['tasks.view', 'tasks.ack'],
    }).expect(422);
    expect(same.body.errors[0]).toMatchObject({ code: 'NO_CHANGE' });
  });

  it('field groups: replaced and visible in /me of holders', async () => {
    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
    const s = await login(app, u);
    expect((await http().get('/api/v1/me').set(bearer(s))).body.fieldGroups).toEqual([]);
    await putGroups(role.id, ['client_rate', 'margin']);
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

    await putUserRoles(u.id, [{ roleId: role.id }]);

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

    // same set again is refused when sent (nothing to change), and nobody is logged out
    await send('ROLE_ADMIN', {
      op: 'USER_ROLES',
      id: u.id,
      body: { roles: [{ roleId: role.id }] },
    }).expect(422);
    await http().get('/api/v1/me').set(bearer(again)).expect(200);
  });

  it('refuses self role change, unknown/inactive roles, unknown users', async () => {
    await send('ROLE_ADMIN', { op: 'USER_ROLES', id: admin.user.id, body: { roles: [] } }).expect(
      403,
    );
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await send('ROLE_ADMIN', {
      op: 'USER_ROLES',
      id: u.id,
      body: { roles: [{ roleId: '11111111-1111-4111-8111-111111111111' }] },
    }).expect(422);
    await send('ROLE_ADMIN', {
      op: 'USER_ROLES',
      id: '11111111-1111-4111-8111-111111111111',
      body: { roles: [] },
    }).expect(404);
    await send('ROLE_ADMIN', {
      op: 'USER_ROLES',
      id: 'not-a-uuid',
      body: { roles: [] },
    }).expect(422);
  });

  it('protects system roles and roles in use; deactivates unused ones (soft)', async () => {
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } });
    const sys = await send('ROLE_ADMIN', {
      op: 'ROLE_DEACTIVATE',
      id: adminRole.id,
      body: {},
    }).expect(409);
    expect(sys.body.code).toBe('SYSTEM_ROLE_PROTECTED');
    const lock = await send('ROLE_PERMISSIONS', {
      roleId: adminRole.id,
      codes: ['tasks.view'],
    }).expect(409);
    expect(lock.body.code).toBe('SYSTEM_ROLE_PROTECTED');

    const role = await createRole();
    const u = await createStaffUser(app, []);
    userIds.push(u.id);
    await prisma.userRole.create({ data: { userId: u.id, roleId: role.id } });
    const inUse = await send('ROLE_ADMIN', { op: 'ROLE_DEACTIVATE', id: role.id, body: {} })
      .set('Accept-Language', 'hi')
      .expect(409);
    expect(inUse.body.code).toBe('ROLE_IN_USE');
    expect(inUse.body.params).toEqual({ users: 1 });
    expect(inUse.body.title).toBe('यह रोल कुछ यूज़र को दिया गया है। पहले उनसे हटाएँ');

    await prisma.userRole.deleteMany({ where: { roleId: role.id } });
    await approved('ROLE_ADMIN', { op: 'ROLE_DEACTIVATE', id: role.id, body: {} });
    expect((await prisma.role.findUniqueOrThrow({ where: { id: role.id } })).isActive).toBe(false);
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

  /** Branch-scoped, employee-backed staff user (scope rules need an employee) holding the given roles. */
  const branchUser = async (branchCode: string, roleCodes: string[]) => {
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const branch = await prisma.branch.findFirstOrThrow({ where: { code: branchCode } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name: 'Access Test',
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `acc-${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: branch.id,
        homeBranchId: branch.id,
      },
    });
    employeeIds.push(emp.id);
    const roles = await prisma.role.findMany({ where: { code: { in: roleCodes } } });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: roles.map((r) => ({ roleId: r.id })) },
      },
    });
    userIds.push(u.id);
    return {
      id: u.id,
      identifier: emp.email as string,
      password: TEST_PASSWORD,
      branchId: branch.id,
    };
  };

  it('blocks role self-escalation, granting rights the actor lacks, and field-group bypass on create', async () => {
    // delegate role: may administer roles, but holds neither access.field_groups nor a company scope
    const delegate = await createRole({ permissions: ['access.roles', 'tasks.view'] });
    const other = await createRole();
    const actor = await branchUser('MUM', [delegate.code]);
    const target = await branchUser('MUM', []);
    const s = await login(app, actor);
    const code403 = async (req: request.Test, expected: string) => {
      const res = await req.expect(403);
      expect(res.body.code).toBe(expected);
    };

    // 1. editing a role the actor holds: scope and permissions are refused
    await code403(
      http().patch(`/api/v1/roles/${delegate.id}`).set(bearer(s)).send({ dataScope: 'COMPANY' }),
      'ROLE_SELF_EDIT_FORBIDDEN',
    );
    await code403(
      http()
        .put(`/api/v1/roles/${delegate.id}/permissions`)
        .set(bearer(s))
        .send({ codes: ['access.roles', 'tasks.view', 'tasks.ack'] }),
      'ROLE_SELF_EDIT_FORBIDDEN',
    );
    // name edits of the own role are not an escalation
    await http()
      .patch(`/api/v1/roles/${delegate.id}`)
      .set(bearer(s))
      .send({ name: 'Renamed' })
      .expect(200);

    // 2. other roles: only rights the actor holds can be granted
    await code403(
      http()
        .put(`/api/v1/roles/${other.id}/permissions`)
        .set(bearer(s))
        .send({ codes: ['tasks.view', 'enquiries.view'] }),
      'PRIVILEGE_ESCALATION_FORBIDDEN',
    );
    await code403(
      http().patch(`/api/v1/roles/${other.id}`).set(bearer(s)).send({ dataScope: 'COMPANY' }),
      'PRIVILEGE_ESCALATION_FORBIDDEN',
    );
    await http()
      .put(`/api/v1/roles/${other.id}/permissions`)
      .set(bearer(s))
      .send({ codes: ['tasks.view', 'access.roles'] })
      .expect(200);
    await http()
      .patch(`/api/v1/roles/${other.id}`)
      .set(bearer(s))
      .send({ dataScope: 'OWN' })
      .expect(200);

    // 3. create: field groups need access.field_groups; permissions and scope must be held
    await code403(
      http()
        .post('/api/v1/roles')
        .set(bearer(s))
        .send({ code: code(), name: 'x', dataScope: 'BRANCH', fieldGroups: ['client_rate'] }),
      'FORBIDDEN',
    );
    await code403(
      http()
        .post('/api/v1/roles')
        .set(bearer(s))
        .send({ code: code(), name: 'x', dataScope: 'BRANCH', permissions: ['enquiries.view'] }),
      'PRIVILEGE_ESCALATION_FORBIDDEN',
    );
    await code403(
      http()
        .post('/api/v1/roles')
        .set(bearer(s))
        .send({ code: code(), name: 'x', dataScope: 'COMPANY' }),
      'PRIVILEGE_ESCALATION_FORBIDDEN',
    );
    const ok = await http()
      .post('/api/v1/roles')
      .set(bearer(s))
      .send({ code: code(), name: 'ok', dataScope: 'BRANCH', permissions: ['tasks.view'] })
      .expect(201);
    roleIds.push(ok.body.id);

    // 4. assignments: area must lie inside the actor scope; the role's rights must be grantable
    const url = `/api/v1/users/${target.id}/roles`;
    await code403(
      http()
        .put(url)
        .set(bearer(s))
        .send({ roles: [{ roleId: other.id, scopeType: 'COMPANY' }] }),
      'FORBIDDEN',
    );
    const pune = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    await code403(
      http()
        .put(url)
        .set(bearer(s))
        .send({ roles: [{ roleId: other.id, scopeType: 'BRANCH', scopeId: pune.id }] }),
      'FORBIDDEN',
    );
    const strong = await prisma.role.findUniqueOrThrow({ where: { code: 'MD' } });
    await code403(
      http()
        .put(url)
        .set(bearer(s))
        .send({ roles: [{ roleId: strong.id }] }),
      'PRIVILEGE_ESCALATION_FORBIDDEN',
    );
    await http()
      .put(url)
      .set(bearer(s))
      .send({ roles: [{ roleId: other.id, scopeType: 'BRANCH', scopeId: actor.branchId }] })
      .expect(200);
  });

  it('the seeded administrator still manages roles but cannot edit its own role', async () => {
    const role = await createRole({
      fieldGroups: ['client_rate'],
      permissions: ['enquiries.view'],
    });
    await putGroups(role.id, ['client_rate', 'margin']);
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } });
    const res = await send('ROLE_ADMIN', {
      op: 'ROLE_UPDATE',
      id: adminRole.id,
      body: { dataScope: 'BRANCH' },
    }).expect(403);
    expect(res.body.code).toBe('ROLE_SELF_EDIT_FORBIDDEN');
    expect((await prisma.role.findUniqueOrThrow({ where: { id: adminRole.id } })).dataScope).toBe(
      'COMPANY',
    );
  });

  it('Idempotency-Key: replay returns the stored response; different body is 422; required keys are enforced elsewhere', async () => {
    const key = `e2e-${Math.random().toString(36).slice(2)}-key-0001`;
    const body = {
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_CREATE', body: { code: code(), name: 'Idem', dataScope: 'OWN' } },
      reason: 'Idempotency check',
    };
    const first = await http()
      .post('/api/v1/change-requests')
      .set(bearer(admin))
      .set('Idempotency-Key', key)
      .send(body)
      .expect(201);
    requestIds.push(first.body.id);
    expect(first.headers['idempotent-replay']).toBeUndefined();
    const replay = await http()
      .post('/api/v1/change-requests')
      .set(bearer(admin))
      .set('Idempotency-Key', key)
      .send(body)
      .expect(201);
    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.body).toEqual(first.body);
    expect(await prisma.approvalRequest.count({ where: { id: first.body.id } })).toBe(1);

    const reused = await http()
      .post('/api/v1/change-requests')
      .set(bearer(admin))
      .set('Idempotency-Key', key)
      .send({ ...body, reason: 'Other reason entirely' })
      .expect(422);
    expect(reused.body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // a failed call releases the key so the client can retry with a corrected body
    const key2 = `e2e-${Math.random().toString(36).slice(2)}-key-0002`;
    await http()
      .post('/api/v1/change-requests')
      .set(bearer(admin))
      .set('Idempotency-Key', key2)
      .send({ ...body, payload: { op: 'ROLE_CREATE', body: { code: 'bad' } } })
      .expect(422);
    const retry = await http()
      .post('/api/v1/change-requests')
      .set(bearer(admin))
      .set('Idempotency-Key', key2)
      .send({
        ...body,
        payload: { op: 'ROLE_CREATE', body: { code: code(), name: 'Idem', dataScope: 'OWN' } },
      })
      .expect(201);
    requestIds.push(retry.body.id);
  });
});
