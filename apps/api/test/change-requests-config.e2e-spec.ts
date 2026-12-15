import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, createApp, login } from './helpers';
import { PermStaff, callAs } from './perm-staff';

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };

/**
 * D-95: no dead ends for an MD / Director. Real configuration changes of the roles, the ladder and the trend alerts are sent
 * as change requests; operations that change no configuration (analytics refresh, queue monitor, webhook replay) run directly.
 */
describe('MD / Director dead ends closed (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;
  let md: ReturnType<typeof callAs>;
  let admin: ReturnType<typeof callAs>;
  let director: Awaited<ReturnType<PermStaff['make']>>;
  let target: Awaited<ReturnType<PermStaff['make']>>;
  const requestIds: string[] = [];
  const roleCodes: string[] = [];
  const submit = (who: ReturnType<typeof callAs>, body: object) =>
    who.post('/change-requests').send(body);
  const pendingFor = async (who: ReturnType<typeof callAs>, id: string) =>
    (
      (await who.get('/approvals/pending?type=CHANGE_REQUEST').expect(200)).body.data as {
        entityId: string;
        title: string;
        detail: {
          kind: string;
          op?: string;
          diff: { field: string; before?: unknown; after?: unknown }[];
        };
      }[]
    ).find((i) => i.entityId === id);

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    staff = new PermStaff(app, prisma);
    md = callAs(app, await login(app, MD));
    admin = callAs(app, await login(app, ADMIN));
    director = await staff.make({
      name: 'CRC Director',
      roles: ['DIRECTOR'],
      vertical: 'OPERATIONS',
      levelRank: 2,
    });
    target = await staff.make({ name: 'CRC Target', roles: ['OPS_EXEC'], vertical: 'OPERATIONS' });
  });
  afterAll(async () => {
    await prisma.auditLog
      .deleteMany({ where: { entityId: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.approvalRequest
      .deleteMany({ where: { id: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.role.deleteMany({ where: { code: { in: roleCodes } } }).catch(() => undefined);
    await admin.del('/settings/escalation.ladder').catch(() => undefined);
    await admin.del('/settings/analytics.trendAlerts').catch(() => undefined);
    await staff.cleanup();
    await app.close();
  });

  it('operational actions run directly for an MD and a Director (no APPROVAL_REQUIRED)', async () => {
    await md.post('/analytics/refresh').send({}).expect(200);
    await director.call.post('/analytics/refresh').send({}).expect(200);
    await md.post('/admin/queues/session').send({}).expect(204);
    await director.call.post('/admin/queues/session').send({}).expect(204);
    // replay of an event that does not exist is a 404 from the service, not the approval rule
    const missing = await md
      .post('/admin/webhook-events/00000000-0000-4000-8000-000000000000/replay')
      .send({})
      .expect(404);
    expect(missing.body.params?.reason).not.toBe('APPROVAL_REQUIRED');
    // the permission is still required
    await target.call.post('/analytics/refresh').send({}).expect(403);
    await target.call.post('/admin/queues/session').send({}).expect(403);
  });

  it('configuration writes are still refused directly with APPROVAL_REQUIRED', async () => {
    const res = await md
      .post('/roles')
      .send({ code: 'CRC_NOPE', name: 'Nope', dataScope: 'OWN' })
      .expect(403);
    expect(res.body.params.reason).toBe('APPROVAL_REQUIRED');
    await md.put('/escalation-ladder').send({}).expect(403);
    await md.del('/settings/tasks.manualEscalationsPerHour').expect(403);
  });

  it('ROLE_ADMIN: role create and deactivate are sent, diffed, applied by another approver; grant limits hold', async () => {
    const code = `CRC${randomBytes(3).toString('hex').toUpperCase()}`;
    roleCodes.push(code);
    await submit(md, {
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_CREATE', body: { code: 'bad code', name: 'x', dataScope: 'OWN' } },
      reason: 'Invalid code on purpose',
    }).expect(422);
    // a permission the MD does not hold cannot be handed out, whoever approves
    const mdHolds = new Set(
      (
        await prisma.rolePermission.findMany({
          where: { role: { code: 'MD' } },
          select: { permission: { select: { code: true } } },
        })
      ).map((p) => p.permission.code),
    );
    const notHeld = (await prisma.permission.findMany({ select: { code: true } })).find(
      (p) => !mdHolds.has(p.code),
    );
    if (notHeld) {
      const esc = await submit(md, {
        kind: 'ROLE_ADMIN',
        payload: {
          op: 'ROLE_CREATE',
          body: { code, name: 'Too much', dataScope: 'OWN', permissions: [notHeld.code] },
        },
        reason: 'Beyond the rights of the sender',
      }).expect(403);
      expect(esc.body.code).toBe('PRIVILEGE_ESCALATION_FORBIDDEN');
    }
    const sent = await submit(md, {
      kind: 'ROLE_ADMIN',
      payload: {
        op: 'ROLE_CREATE',
        body: { code, name: 'CRC role', dataScope: 'OWN', permissions: ['tasks.view'] },
      },
      reason: 'A role for the new desk',
    }).expect(201);
    requestIds.push(sent.body.id);
    expect(await prisma.role.count({ where: { code } })).toBe(0);
    const self = await md.post(`/approvals/${sent.body.id}/approve`).send({}).expect(403);
    expect(self.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
    const item = await pendingFor(director.call, sent.body.id);
    expect(item?.detail.kind).toBe('ROLE_ADMIN');
    expect(item?.detail.op).toBe('ROLE_CREATE');
    expect(item?.detail.diff).toEqual(
      expect.arrayContaining([
        { field: 'code', after: code },
        { field: 'permissions', after: ['tasks.view'] },
      ]),
    );
    await director.call.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    const role = await prisma.role.findUniqueOrThrow({ where: { code } });
    expect(role.isActive).toBe(true);

    // edit: a diff old -> new
    const upd = await submit(md, {
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_UPDATE', id: role.id, body: { name: 'CRC role renamed' } },
      reason: 'Better name for the role',
    }).expect(201);
    requestIds.push(upd.body.id);
    expect((await pendingFor(admin, upd.body.id))?.detail.diff).toEqual([
      { field: 'name', before: 'CRC role', after: 'CRC role renamed' },
    ]);
    await admin
      .post(`/approvals/${upd.body.id}/reject`)
      .send({ note: 'Keep the name' })
      .expect(200);
    expect((await prisma.role.findUniqueOrThrow({ where: { id: role.id } })).name).toBe('CRC role');

    // delete (a role is deactivated, never hard-deleted)
    const del = await submit(md, {
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_DEACTIVATE', id: role.id, body: {} },
      reason: 'The desk was closed',
    }).expect(201);
    requestIds.push(del.body.id);
    expect((await pendingFor(admin, del.body.id))?.detail.diff).toEqual([
      { field: 'isActive', before: true, after: false },
    ]);
    await admin.post(`/approvals/${del.body.id}/approve`).send({}).expect(200);
    expect((await prisma.role.findUniqueOrThrow({ where: { id: role.id } })).isActive).toBe(false);
    // nothing left to deactivate
    await submit(md, {
      kind: 'ROLE_ADMIN',
      payload: { op: 'ROLE_DEACTIVATE', id: role.id, body: {} },
      reason: 'Again, by mistake here',
    }).expect(422);
  });

  it("ROLE_ADMIN: a user's roles are sent as a diff of role codes; a rejection changes nothing", async () => {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'OPS_EXEC' } });
    const bm = await prisma.role.findUniqueOrThrow({ where: { code: 'BRANCH_MANAGER' } });
    const user = await prisma.user.findFirstOrThrow({ where: { employeeId: target.employeeId } });
    const sent = await submit(md, {
      kind: 'ROLE_ADMIN',
      payload: {
        op: 'USER_ROLES',
        id: user.id,
        body: { roles: [{ roleId: role.id }, { roleId: bm.id }] },
      },
      reason: 'Also acts as branch manager',
    }).expect(201);
    requestIds.push(sent.body.id);
    const diff = (await pendingFor(admin, sent.body.id))?.detail.diff.find(
      (d) => d.field === 'roles',
    );
    expect(diff?.before).toEqual(['OPS_EXEC']);
    expect(diff?.after).toEqual(['BRANCH_MANAGER', 'OPS_EXEC']);
    await admin.post(`/approvals/${sent.body.id}/reject`).send({ note: 'Not needed' }).expect(200);
    expect(await prisma.userRole.count({ where: { userId: user.id } })).toBe(1);
  });

  it('ESCALATION_LADDER: the save is sent with the version the editor loaded, shown as a diff, applied after approval', async () => {
    const live = (await admin.get('/escalation-ladder').expect(200)).body as {
      config: { version: number; timeBasis: string; profiles: unknown[] };
    };
    const config = {
      ...live.config,
      timeBasis: live.config.timeBasis === 'WORKING' ? 'AUTO' : 'WORKING',
    };
    // a stale editor version is refused when sent
    await submit(md, {
      kind: 'ESCALATION_LADDER',
      payload: {
        op: 'LADDER_SAVE',
        body: { config, expectedVersion: live.config.version + 5 },
      },
      reason: 'Editor opened long ago',
    }).expect(409);
    // an invalid ladder is refused like the direct route would
    await submit(md, {
      kind: 'ESCALATION_LADDER',
      payload: {
        op: 'LADDER_SAVE',
        body: { config: { ...config, profiles: [] }, expectedVersion: live.config.version },
      },
      reason: 'No default profile at all',
    }).expect(422);
    const sent = await submit(md, {
      kind: 'ESCALATION_LADDER',
      payload: { op: 'LADDER_SAVE', body: { config, expectedVersion: live.config.version } },
      reason: 'Count working hours only',
    }).expect(201);
    requestIds.push(sent.body.id);
    expect((await pendingFor(director.call, sent.body.id))?.detail.diff).toEqual([
      { field: 'timeBasis', before: live.config.timeBasis, after: config.timeBasis },
    ]);
    expect(
      ((await admin.get('/escalation-ladder').expect(200)).body as typeof live).config.timeBasis,
    ).toBe(live.config.timeBasis);
    await director.call.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    const after = (await admin.get('/escalation-ladder').expect(200)).body as typeof live;
    expect(after.config.timeBasis).toBe(config.timeBasis);
    expect(after.config.version).toBeGreaterThan(live.config.version);
  });

  it('TREND_ALERTS: the configuration is sent as a diff and applied after approval', async () => {
    const cfg = (await md.get('/analytics/trend-alerts/config').expect(200)).body as {
      thresholdPct: number;
    } & Record<string, unknown>;
    const next = cfg.thresholdPct === 20 ? 25 : 20;
    await submit(md, {
      kind: 'TREND_ALERTS',
      payload: { op: 'TREND_CONFIG', body: { ...cfg, thresholdPct: 500 } },
      reason: 'Out of range value',
    }).expect(422);
    await submit(md, {
      kind: 'TREND_ALERTS',
      payload: { op: 'TREND_CONFIG', body: cfg },
      reason: 'Same values as now',
    }).expect(422);
    const sent = await submit(md, {
      kind: 'TREND_ALERTS',
      payload: { op: 'TREND_CONFIG', body: { ...cfg, thresholdPct: next } },
      reason: 'Alert on smaller moves',
    }).expect(201);
    requestIds.push(sent.body.id);
    expect((await pendingFor(admin, sent.body.id))?.detail.diff).toEqual([
      { field: 'thresholdPct', before: cfg.thresholdPct, after: next },
    ]);
    await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    expect(
      ((await md.get('/analytics/trend-alerts/config').expect(200)).body as typeof cfg)
        .thresholdPct,
    ).toBe(next);
  });

  it('SETTING_RESET: removing an override is sent and applied after approval', async () => {
    const key = 'tasks.manualEscalationsPerHour';
    const before = (await admin.get(`/settings/${key}`).expect(200)).body as { value: number };
    const value = before.value === 7 ? 8 : 7;
    await admin.patch(`/settings/${key}`).send({ value }).expect(200);
    const sent = await submit(md, {
      kind: 'SETTING_RESET',
      payload: { op: 'SETTING_RESET', body: { key } },
      reason: 'Back to the default value',
    }).expect(201);
    requestIds.push(sent.body.id);
    try {
      const diff = (await pendingFor(admin, sent.body.id))?.detail.diff;
      expect(diff?.[0]).toMatchObject({ field: key, before: value });
      await director.call.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
      expect(
        ((await admin.get(`/settings/${key}`).expect(200)).body as { source: string }).source,
      ).toBe('DEFAULT');
    } finally {
      await admin.del(`/settings/${key}`).catch(() => undefined);
    }
  });

  it('INTEGRATION_SETTINGS: an MD sends keys for approval; the request stores them encrypted and shows them masked (D-114)', async () => {
    const token = `EAAG-${randomBytes(8).toString('hex')}-9911`;
    await prisma.integrationValue.deleteMany({ where: { key: 'WHATSAPP_ACCESS_TOKEN' } });
    // direct save is refused for an MD: the change goes through a request
    const direct = await md
      .put('/admin/integrations/whatsapp')
      .send({ values: { WHATSAPP_ACCESS_TOKEN: token }, currentPassword: MD.password })
      .expect(403);
    expect(direct.body.params?.reason ?? direct.body.code).toMatch(/APPROVAL_REQUIRED/);
    const sent = await submit(md, {
      kind: 'INTEGRATION_SETTINGS',
      payload: { integration: 'whatsapp', values: { WHATSAPP_ACCESS_TOKEN: token } },
      reason: 'New WhatsApp token from Meta',
    }).expect(201);
    requestIds.push(sent.body.id);
    try {
      const stored = await prisma.approvalRequest.findUnique({ where: { id: sent.body.id } });
      expect(JSON.stringify(stored)).not.toContain(token);
      const diff = (await pendingFor(admin, sent.body.id))?.detail.diff;
      expect(diff?.[0]).toMatchObject({ field: 'WHATSAPP_ACCESS_TOKEN', after: '••••9911' });
      expect(JSON.stringify(diff)).not.toContain(token);
      await director.call.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
      const row = await prisma.integrationValue.findUnique({
        where: { key: 'WHATSAPP_ACCESS_TOKEN' },
      });
      expect(row).not.toBeNull();
      expect(row?.valueEnc).not.toContain(token);
      // the MD can test and reveal directly: they change no configuration
      await md.post('/admin/integrations/storage/test').send({}).expect(200);
    } finally {
      await prisma.integrationValue.deleteMany({ where: { key: 'WHATSAPP_ACCESS_TOKEN' } });
    }
  });
});
