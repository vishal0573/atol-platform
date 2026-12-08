import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { BOOTSTRAP_REASON } from '../src/common/guards/admin-approval.guard';
import { ADMIN, bearer, createApp, login } from './helpers';

/**
 * D-97 bootstrap exception: while no active MD or Director exists nobody could decide the administrator's request, so its
 * direct role write is allowed and audited with that reason. With an approver it is refused (covered in access.e2e-spec).
 */
describe('Administrator role writes without an MD or Director (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof login>>;
  const http = () => request(app.getHttpServer());
  let parked: string[] = [];
  const code = `BOOT_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
  });
  afterAll(async () => {
    if (parked.length)
      await prisma.user.updateMany({ where: { id: { in: parked } }, data: { status: 'ACTIVE' } });
    await prisma.role.deleteMany({ where: { code } }).catch(() => undefined);
    await app.close();
  });

  it('with an MD / Director login the direct write is refused, also when every such login is disabled; with none it is allowed and audited', async () => {
    const body = { code, name: 'Bootstrap role', dataScope: 'OWN', permissions: ['tasks.view'] };
    const refused = await http().post('/api/v1/roles').set(bearer(admin)).send(body).expect(403);
    expect(refused.body.params).toEqual({ reason: 'APPROVAL_REQUIRED' });

    const approvers = await prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        userRoles: { some: { role: { code: { in: ['MD', 'DIRECTOR'] } } } },
      },
      select: { id: true },
    });
    parked = approvers.map((u) => u.id);
    // D-103: the administrator can disable logins, so disabled approvers must NOT open the exception
    await prisma.user.updateMany({ where: { id: { in: parked } }, data: { status: 'LOCKED' } });
    const held = await prisma.userRole.findMany({
      where: { role: { code: { in: ['MD', 'DIRECTOR'] } } },
    });
    try {
      const still = await http().post('/api/v1/roles').set(bearer(admin)).send(body).expect(403);
      expect(still.body.params).toEqual({ reason: 'APPROVAL_REQUIRED' });

      // a fresh installation: no MD or Director login has been created yet
      await prisma.userRole.deleteMany({ where: { role: { code: { in: ['MD', 'DIRECTOR'] } } } });
      const me = await http().get('/api/v1/me').set(bearer(admin)).expect(200);
      expect(me.body.changeApproval).toEqual([]);
      const before = await prisma.auditLog.count({ where: { entity: 'AccessBootstrapWrite' } });
      const created = await http().post('/api/v1/roles').set(bearer(admin)).send(body).expect(201);
      expect(created.body.code).toBe(code);
      expect(await prisma.auditLog.count({ where: { entity: 'AccessBootstrapWrite' } })).toBe(
        before + 1,
      );
      const entry = await prisma.auditLog.findFirstOrThrow({
        where: { entity: 'AccessBootstrapWrite' },
        orderBy: { at: 'desc' },
      });
      expect(entry).toMatchObject({ actorId: admin.user.id, reason: BOOTSTRAP_REASON });
      // the role's own audit entry carries the reason too
      const roleAudit = await prisma.auditLog.findFirstOrThrow({
        where: { entity: 'Role', entityId: created.body.id, action: 'CREATE' },
      });
      expect(roleAudit.reason).toBe(BOOTSTRAP_REASON);
    } finally {
      await prisma.userRole.createMany({ data: held, skipDuplicates: true });
      await prisma.user.updateMany({ where: { id: { in: parked } }, data: { status: 'ACTIVE' } });
      parked = [];
    }
    // an approver exists again: refused again
    await http()
      .post('/api/v1/roles')
      .set(bearer(admin))
      .send({ ...body, code: `${code}2` })
      .expect(403);
    expect(
      (
        (await http().get('/api/v1/me').set(bearer(admin)).expect(200)).body as {
          changeApproval: string[];
        }
      ).changeApproval,
    ).toEqual(['access.roles', 'access.field_groups']);
  });
});
