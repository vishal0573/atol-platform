import { Controller, Get, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Authenticated } from '../src/common/decorators/auth.decorators';
import { Confidential } from '../src/common/field-mask/field-groups';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ScopeService } from '../src/common/scope/scope.service';
import { AccessService } from '../src/modules/auth/access.service';
import { ADMIN, BM, EXEC, bearer, createApp, createStaffUser, deleteUsers, login } from './helpers';

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };

class QuoteRow {
  id = 'q1';
  vendorRatePaise = 80_000;
  @Confidential('client_rate') customerPrice = 95_000; // decorated, name not in the safety-net list
  @Confidential('margin') spread = 15_000;
}

/** Test-only endpoints standing in for real modules: they return rows exactly as Prisma/services would. */
@Controller('test-fixtures')
class FixtureController {
  @Get('plain')
  @Authenticated()
  plain() {
    return {
      data: [
        {
          id: 1,
          clientRatePaise: 95_000,
          vendorRatePaise: 80_000,
          marginPaise: 15_000,
          outstanding: 500,
        },
        { id: 2, nested: { lines: [{ targetRatePaise: 1, qty: 3 }] } },
      ],
      meta: { page: 1 },
    };
  }

  @Get('dto')
  @Authenticated()
  dto() {
    return new QuoteRow();
  }
}

const deepKeys = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => deepKeys(x, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      out.add(k);
      deepKeys(x, out);
    }
  }
  return out;
};

describe('Confidential field groups (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp([FixtureController]);
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await deleteUsers(app, userIds);
    await app.close();
  });

  it('operations role never receives client rate or margin (plain rows and DTOs)', async () => {
    const exec = await login(app, EXEC);
    const plain = await http().get('/api/v1/test-fixtures/plain').set(bearer(exec)).expect(200);
    const keys = deepKeys(plain.body);
    for (const banned of ['clientRatePaise', 'marginPaise', 'targetRatePaise'])
      expect(keys.has(banned)).toBe(false);
    expect(plain.body.data[0]).toEqual({ id: 1, vendorRatePaise: 80_000, outstanding: 500 }); // outstanding group: ops has it
    expect(plain.body.data[1].nested.lines).toEqual([{ qty: 3 }]);

    const dto = await http().get('/api/v1/test-fixtures/dto').set(bearer(exec)).expect(200);
    expect(dto.body).toEqual({ id: 'q1', vendorRatePaise: 80_000 });
  });

  it('finance role (client_rate, margin, outstanding) receives them and a READ_CONFIDENTIAL row is written', async () => {
    const cfo = await createStaffUser(app, ['CFO']);
    userIds.push(cfo.id);
    const s = await login(app, cfo);
    const me = await http().get('/api/v1/me').set(bearer(s)).expect(200);
    expect(me.body.fieldGroups).toEqual(
      expect.arrayContaining(['client_rate', 'margin', 'outstanding']),
    );

    const before = await prisma.auditLog.count({
      where: { action: 'READ_CONFIDENTIAL', actorId: cfo.id },
    });
    const plain = await http().get('/api/v1/test-fixtures/plain').set(bearer(s)).expect(200);
    expect(plain.body.data[0]).toMatchObject({
      clientRatePaise: 95_000,
      marginPaise: 15_000,
      outstanding: 500,
    });
    const dto = await http().get('/api/v1/test-fixtures/dto').set(bearer(s)).expect(200);
    expect(dto.body).toMatchObject({ customerPrice: 95_000, spread: 15_000 });

    const rows = await prisma.auditLog.findMany({
      where: { action: 'READ_CONFIDENTIAL', actorId: cfo.id },
    });
    expect(rows.length - before).toBeGreaterThanOrEqual(5); // 3 groups on plain + 2 on dto, one per group per request
    expect(rows[0]).toMatchObject({ entity: 'Response' });
  });

  it('a role change removing the group strips it on the next request', async () => {
    const u = await createStaffUser(app, ['CFO']);
    userIds.push(u.id);
    const s = await login(app, u);
    expect((await http().get('/api/v1/test-fixtures/dto').set(bearer(s))).body.customerPrice).toBe(
      95_000,
    );
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'CFO' } });
    // simulate an admin edit through the API
    const admin = await login(app, ADMIN);
    const md = await login(app, MD);
    // D-97: the administrator sends the change, the MD decides it.
    const viaRequest = async (codes: string[]) => {
      const sent = await http()
        .post('/api/v1/change-requests')
        .set(bearer(admin))
        .send({
          kind: 'ROLE_FIELD_GROUPS',
          payload: { roleId: role.id, codes },
          reason: 'Scope mask e2e',
        })
        .expect(201);
      await http()
        .post(`/api/v1/approvals/${sent.body.id}/approve`)
        .set(bearer(md))
        .send({})
        .expect(200);
    };
    const groups = (
      await prisma.roleFieldGroup.findMany({
        where: { roleId: role.id },
        include: { fieldGroup: true },
      })
    ).map((g) => g.fieldGroup.code);
    try {
      await viaRequest(groups.filter((g) => g !== 'client_rate'));
      const after = await http().get('/api/v1/test-fixtures/dto').set(bearer(s)).expect(200);
      expect(after.body.customerPrice).toBeUndefined();
    } finally {
      await viaRequest(groups);
    }
  });

  it('unauthenticated callers cannot reach the fixtures', async () => {
    await http().get('/api/v1/test-fixtures/plain').expect(401);
  });
});

describe('Data scope (e2e against the real database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });

  const principalOf = async (creds: { identifier: string; password: string }) => {
    const s = await login(app, creds);
    const device = await prisma.device.findFirstOrThrow({
      where: { userId: s.user.id, deviceId: s.deviceId },
    });
    return (await app.get(AccessService).getPrincipal(s.user.id, device.id))!;
  };

  it('branch manager sees only own-branch branches and employees; other branches are 404 by id', async () => {
    const bm = await principalOf(BM);
    const scope = app.get(ScopeService);
    expect(bm.scope.scope).toBe('BRANCH');
    const mumbai = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const pune = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    expect(bm.scope.branchIds).toContain(mumbai.id);
    expect(bm.scope.branchIds).not.toContain(pune.id);

    const visible = await prisma.branch.findMany({ where: await scope.scoped(bm, 'Branch') });
    expect(visible.map((b) => b.id).sort()).toEqual([...bm.scope.branchIds].sort());

    await expect(
      scope.requireVisible(bm, 'Branch', (w) => prisma.branch.findFirst({ where: w }), {
        id: pune.id,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    await expect(
      scope.requireVisible(bm, 'Branch', (w) => prisma.branch.findFirst({ where: w }), {
        id: mumbai.id,
      }),
    ).resolves.toMatchObject({ code: 'MUM' });

    const employees = await prisma.employee.findMany({ where: await scope.scoped(bm, 'Employee') });
    expect(employees.length).toBeGreaterThan(0);
    for (const e of employees) expect(bm.scope.branchIds).toContain(e.homeBranchId);
    expect(scope.canAccessBranch(bm, pune.id)).toBe(false);
    expect(() => scope.assertBranch(bm, pune.id)).toThrow();
  });

  it('admin (company scope) is unrestricted', async () => {
    const admin = await principalOf(ADMIN);
    const scope = app.get(ScopeService);
    const all = await prisma.branch.count();
    expect(await prisma.branch.count({ where: await scope.scoped(admin, 'Branch') })).toBe(all);
  });

  it('a user with no employee area (OWN, no rows) sees nothing on branch-scoped models', async () => {
    const u = await createStaffUser(app, ['OPS_EXEC']);
    try {
      const principal = await principalOf(u);
      const scope = app.get(ScopeService);
      expect(await prisma.branch.count({ where: await scope.scoped(principal, 'Branch') })).toBe(0);
      expect(
        await prisma.employee.count({ where: await scope.scoped(principal, 'Employee') }),
      ).toBe(0);
    } finally {
      await deleteUsers(app, [u.id]);
    }
  });
});
