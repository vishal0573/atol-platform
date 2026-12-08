import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, BM, createApp, login } from './helpers';
import { PermStaff, callAs } from './perm-staff';

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };
const KEY = 'tasks.manualEscalationsPerHour';

/** G1: MD / Director propose administrative changes, another approver applies them (doc 03 "A" cells, D-91). */
describe('Change requests for administrative changes (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;
  let md: ReturnType<typeof callAs>;
  let admin: ReturnType<typeof callAs>;
  let bm: ReturnType<typeof callAs>;
  let director: Awaited<ReturnType<PermStaff['make']>>;
  const requestIds: string[] = [];
  const roleIds: string[] = [];

  const newRole = async (codes = ['tasks.view']) => {
    const role = await staff.role(codes);
    const row = await prisma.role.findUniqueOrThrow({ where: { code: role } });
    roleIds.push(row.id);
    return row;
  };
  const submit = (who: ReturnType<typeof callAs>, body: object) =>
    who.post('/change-requests').send(body);
  const pendingFor = async (who: ReturnType<typeof callAs>, requestId: string) =>
    (
      (await who.get('/approvals/pending?type=CHANGE_REQUEST').expect(200)).body.data as {
        entityId: string;
        detail: { kind: string; diff: { field: string; before?: unknown; after?: unknown }[] };
        title: string;
      }[]
    ).find((i) => i.entityId === requestId);

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    staff = new PermStaff(app, prisma);
    md = callAs(app, await login(app, MD));
    admin = callAs(app, await login(app, ADMIN));
    bm = callAs(app, await login(app, BM));
    director = await staff.make({
      name: 'CR Director',
      roles: ['DIRECTOR'],
      vertical: 'OPERATIONS',
      levelRank: 2,
    });
  });
  afterAll(async () => {
    await admin.del(`/settings/${KEY}`).catch(() => undefined);
    await prisma.auditLog
      .deleteMany({ where: { entityId: { in: [...requestIds, ...roleIds] } } })
      .catch(() => undefined);
    await prisma.approvalRequest
      .deleteMany({ where: { id: { in: requestIds } } })
      .catch(() => undefined);
    await staff.cleanup();
    await app.close();
  });

  it('refuses direct administrative writes by an MD (403) but keeps the reads', async () => {
    const role = await newRole();
    const res = await md
      .put(`/roles/${role.id}/permissions`)
      .send({ codes: ['tasks.view', 'tasks.escalate'] })
      .expect(403);
    expect(res.body.params ?? res.body.detail ?? JSON.stringify(res.body)).toBeDefined();
    await md.put(`/roles/${role.id}/field-groups`).send({ codes: [] }).expect(403);
    await md.patch(`/settings/${KEY}`).send({ value: 5 }).expect(403);
    await md.get(`/roles/${role.id}`).expect(200);
    await md.get('/settings').expect(200);
    // the role was not changed
    expect(await prisma.rolePermission.count({ where: { roleId: role.id } })).toBe(1);
    // D-97: the administrator sends role changes for approval too; its other writes stay direct
    const adminDirect = await admin
      .put(`/roles/${role.id}/permissions`)
      .send({ codes: ['tasks.view', 'tasks.escalate'] })
      .expect(403);
    expect(adminDirect.body.params.reason).toBe('APPROVAL_REQUIRED');
    await admin.patch(`/settings/${KEY}`).send({ value: 5 }).expect(200);
    await admin.del(`/settings/${KEY}`).expect(200);
  });

  it('role permissions: submit, no self-approval, another approver applies it, all three steps audited', async () => {
    const role = await newRole();
    const sent = await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', 'tasks.escalate'] },
      reason: 'Give the new team the acknowledge right',
    }).expect(201);
    const id = sent.body.id as string;
    requestIds.push(id);
    expect(sent.body.status).toBe('PENDING');
    expect(await prisma.rolePermission.count({ where: { roleId: role.id } })).toBe(1);

    // one open request per record
    const dup = await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', 'tasks.escalate'] },
      reason: 'Same again please',
    }).expect(409);
    expect(dup.body.code).toBe('APPROVAL_PENDING');

    // the requester neither sees it in the inbox nor decides it
    expect(await pendingFor(md, id)).toBeUndefined();
    const self = await md.post(`/approvals/${id}/approve`).send({}).expect(403);
    expect(self.body.code).toBe('SELF_APPROVAL_FORBIDDEN');

    // the other approvers see the live diff
    const item = await pendingFor(director.call, id);
    expect(item?.detail.kind).toBe('ROLE_PERMISSIONS');
    expect(item?.detail.diff).toEqual([{ field: 'added', after: ['tasks.escalate'] }]);
    expect(await pendingFor(admin, id)).toBeDefined();

    // a user without access.approvals cannot decide (and a stranger id is a 404)
    await bm.post(`/approvals/${id}/approve`).send({}).expect(403);
    await bm
      .post(`/approvals/${'00000000-0000-4000-8000-000000000000'}/approve`)
      .send({})
      .expect(404);
    expect(await pendingFor(bm, id)).toBeUndefined();

    const dres = await director.call.post(`/approvals/${id}/approve`).send({});
    expect([dres.status, dres.body.code]).toEqual([200, undefined]);
    const codes = (
      await prisma.rolePermission.findMany({
        where: { roleId: role.id },
        select: { permission: { select: { code: true } } },
      })
    )
      .map((r) => r.permission.code)
      .sort();
    expect(codes).toEqual(['tasks.escalate', 'tasks.view']);
    const row = await prisma.approvalRequest.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('APPROVED');
    expect(row.approverId).toBe(director.employeeId);
    const entries = await prisma.auditLog.findMany({
      where: { entityId: { in: [id, role.id] } },
      select: { action: true, entity: true },
    });
    expect(entries).toEqual(
      expect.arrayContaining([
        { action: 'CREATE', entity: 'ApprovalRequest' },
        { action: 'APPROVE', entity: 'ApprovalRequest' },
        { action: 'UPDATE', entity: 'ApprovalRequest' },
        { action: 'UPDATE', entity: 'Role' },
      ]),
    );
    // decided: cannot be decided again
    await admin.post(`/approvals/${id}/approve`).send({}).expect(422);
  });

  it('a rejection needs a reason, changes nothing and tells the requester', async () => {
    const role = await newRole();
    const sent = await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', 'tasks.escalate'] },
      reason: 'Allow pausing the clock',
    }).expect(201);
    requestIds.push(sent.body.id);
    await admin.post(`/approvals/${sent.body.id}/reject`).send({}).expect(422);
    await admin
      .post(`/approvals/${sent.body.id}/reject`)
      .send({ note: 'Not for this team' })
      .expect(200);
    expect(await prisma.rolePermission.count({ where: { roleId: role.id } })).toBe(1);
    const mine = await md.get('/approvals/mine').expect(200);
    expect(mine.body.find((r: { id: string }) => r.id === sent.body.id)).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'Not for this team',
    });
  });

  it('re-validates at approval: an approver who holds the role cannot apply a change to it, the request stays pending', async () => {
    const role = await newRole();
    const holder = await staff.make({
      name: 'CR role holder',
      roles: ['DIRECTOR', role.code],
      vertical: 'OPERATIONS',
      levelRank: 2,
    });
    const sent = await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', 'tasks.escalate'] },
      reason: 'Needs a second right',
    }).expect(201);
    requestIds.push(sent.body.id);
    const res = await holder.call.post(`/approvals/${sent.body.id}/approve`).send({}).expect(403);
    expect(res.body.code).toBe('ROLE_SELF_EDIT_FORBIDDEN');
    expect(
      (await prisma.approvalRequest.findUniqueOrThrow({ where: { id: sent.body.id } })).status,
    ).toBe('PENDING');
    await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    expect(await prisma.rolePermission.count({ where: { roleId: role.id } })).toBe(2);
  });

  it('validates the payload at submit time', async () => {
    const role = await newRole();
    await submit(md, { kind: 'NOPE', payload: {}, reason: 'Unknown kind here' }).expect(422);
    await submit(md, { kind: 'ROLE_PERMISSIONS', payload: {}, reason: 'Missing payload' }).expect(
      422,
    );
    await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['no.such.code'] },
      reason: 'Unknown permission code',
    }).expect(422);
    // unchanged set = nothing to approve
    await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view'] },
      reason: 'No change at all',
    }).expect(422);
    await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: '00000000-0000-4000-8000-000000000000', codes: [] },
      reason: 'Role does not exist',
    }).expect(404);
    // a short reason, and no access.roles for a Branch Manager
    await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', 'tasks.escalate'] },
      reason: 'x',
    }).expect(422);
    await submit(bm, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', 'tasks.escalate'] },
      reason: 'Branch manager is not allowed',
    }).expect(403);
    const lacking = await prisma.permission.findFirstOrThrow({
      where: { rolePermissions: { none: { role: { code: 'MD' } } } },
    });
    // the MD cannot propose a right he does not hold himself (privilege escalation check as for a direct write)
    await submit(md, {
      kind: 'ROLE_PERMISSIONS',
      payload: { roleId: role.id, codes: ['tasks.view', lacking.code] },
      reason: 'Escalation check applies',
    }).expect(403);
  });

  it('field groups and settings follow the same path; settings are validated and applied once', async () => {
    const role = await newRole();
    // a group the MD holds himself (he cannot propose one he lacks), applied by the administrator
    const held = await prisma.roleFieldGroup.findFirstOrThrow({
      where: { role: { code: 'MD' } },
      select: { fieldGroup: { select: { code: true } } },
    });
    const sentFg = await submit(md, {
      kind: 'ROLE_FIELD_GROUPS',
      payload: { roleId: role.id, codes: [held.fieldGroup.code] },
      reason: 'Show this group to the role',
    }).expect(201);
    requestIds.push(sentFg.body.id);
    await admin.post(`/approvals/${sentFg.body.id}/approve`).send({}).expect(200);
    expect(await prisma.roleFieldGroup.count({ where: { roleId: role.id } })).toBe(1);

    await submit(md, {
      kind: 'SETTING',
      payload: { key: KEY, value: 999 },
      reason: 'Out of range value',
    }).expect(422);
    await submit(md, {
      kind: 'SETTING',
      payload: { key: 'no.such.key', value: 1 },
      reason: 'Unknown setting key',
    }).expect(404);
    const sent = await submit(md, {
      kind: 'SETTING',
      payload: { key: KEY, value: 7 },
      reason: 'Allow more manual escalations',
    }).expect(201);
    requestIds.push(sent.body.id);
    const item = await pendingFor(admin, sent.body.id);
    expect(item?.title).toBe(KEY);
    expect(item?.detail.diff).toEqual([{ field: KEY, before: 3, after: 7 }]);
    expect((await admin.get(`/settings/${KEY}`).expect(200)).body.value).toBe(3);
    await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    expect((await admin.get(`/settings/${KEY}`).expect(200)).body.value).toBe(7);
    expect(
      await prisma.auditLog.count({
        where: {
          entity: 'Setting',
          action: { in: ['CREATE', 'UPDATE'] },
          reason: { contains: sent.body.id },
        },
      }),
    ).toBe(1);
  });

  it('AI settings and funnel targets are further kinds: validated per setting key, applied through the settings path', async () => {
    await submit(md, {
      kind: 'AI_SETTINGS',
      payload: { values: { nope: 1 } },
      reason: 'Unknown field here',
    }).expect(422);
    await submit(md, {
      kind: 'AI_SETTINGS',
      payload: { values: { alertPercent: 500 } },
      reason: 'Out of range value',
    }).expect(422);
    const before = (await admin.get('/settings/ai.alertPercent').expect(200)).body.value as number;
    const next = before === 70 ? 75 : 70;
    const ai = await submit(md, {
      kind: 'AI_SETTINGS',
      payload: { values: { alertPercent: next } },
      reason: 'Warn the finance team earlier',
    }).expect(201);
    requestIds.push(ai.body.id);
    expect((await pendingFor(admin, ai.body.id))?.detail.diff).toEqual([
      { field: 'alertPercent', before, after: next },
    ]);
    await md.put('/ai/settings').send({ alertPercent: next }).expect(403);
    await admin.post(`/approvals/${ai.body.id}/approve`).send({}).expect(200);
    expect((await admin.get('/settings/ai.alertPercent').expect(200)).body.value).toBe(next);
    await admin.del('/settings/ai.alertPercent');

    const ft = await submit(md, {
      kind: 'FUNNEL_TARGETS',
      payload: { values: { enquiryConversionPct: 42 } },
      reason: 'Raise the conversion target',
    }).expect(201);
    requestIds.push(ft.body.id);
    await director.call.post(`/approvals/${ft.body.id}/approve`).send({}).expect(200);
    expect(
      (await admin.get('/settings/analytics.target.enquiryConversionPct').expect(200)).body.value,
    ).toBe(42);
    await admin.del('/settings/analytics.target.enquiryConversionPct');
    await md.put('/analytics/targets').send({ enquiryConversionPct: 50 }).expect(403);
  });
});
