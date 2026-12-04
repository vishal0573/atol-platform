import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import {
  ADMIN,
  BM,
  EXEC,
  Session,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

describe('Users: activate / deactivate (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Session;
  let bm: Session;
  const userIds: string[] = [];
  const http = () => request(app.getHttpServer());
  const post = (s: Session, p: string) => http().post(`/api/v1${p}`).set(bearer(s));

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    bm = await login(app, BM);
  });
  afterAll(async () => {
    await deleteUsers(app, userIds);
    await app.close();
  });

  const fresh = async (role = 'OPS_EXEC') => {
    const u = await createStaffUser(app, [role]);
    userIds.push(u.id);
    return u;
  };

  it('administrator deactivates a user: sessions end, reason is audited, login is refused, then activates again', async () => {
    const u = await fresh();
    const s = await login(app, u);
    await http().get('/api/v1/me').set(bearer(s)).expect(200);
    await post(admin, `/users/${u.id}/deactivate`).send({}).expect(422);
    await post(admin, `/users/${u.id}/deactivate`).send({ reason: 'Left the company' }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe('DISABLED');
    await http().get('/api/v1/me').set(bearer(s)).expect(401);
    await http()
      .post('/api/v1/auth/login')
      .send({
        identifier: u.identifier,
        password: u.password,
        deviceId: 'x',
        platform: 'WEB',
        appFlavor: 'web',
      })
      .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'User', entityId: u.id, action: 'DEACTIVATE' },
    });
    expect(audit?.reason).toBe('Left the company');
    await post(admin, `/users/${u.id}/activate`).send({}).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe('ACTIVE');
    await login(app, u);
  });

  it('is administrators only (a branch manager in scope is refused), and never your own account', async () => {
    const exec = await login(app, EXEC);
    // exec is inside the branch manager's scope, so the refusal comes from the administrator rule, not from scope
    await post(bm, `/users/${exec.user.id}/deactivate`).send({ reason: 'Not allowed' }).expect(403);
    await post(exec, `/users/${bm.user.id}/deactivate`).send({ reason: 'Not allowed' }).expect(403);
    await post(admin, `/users/${admin.user.id}/deactivate`)
      .send({ reason: 'Self lockout' })
      .expect(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: exec.user.id } })).status).toBe(
      'ACTIVE',
    );
    // a target outside the caller's scope is not found
    const far = await fresh();
    await post(bm, `/users/${far.id}/deactivate`).send({ reason: 'Out of scope' }).expect(404);
  });

  it('another administrator can be deactivated while a second one remains', async () => {
    const a = await fresh('ADMIN');
    await post(admin, `/users/${a.id}/deactivate`)
      .send({ reason: 'Duplicate admin account' })
      .expect(200);
  });
});
