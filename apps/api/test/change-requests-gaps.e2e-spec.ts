import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, BM, createApp, login } from './helpers';
import { PermStaff, callAs } from './perm-staff';

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };

/**
 * Known gaps of the change-request layer: a pending list that is correct for any number of requests, the way out of a
 * stuck claim, and two flows that had no end-to-end test (a user's roles, removing a holiday).
 */
describe('Change requests: list size, stuck claims, user roles, holidays (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;
  let md: ReturnType<typeof callAs>;
  let admin: ReturnType<typeof callAs>;
  let bm: ReturnType<typeof callAs>;
  let mdEmployeeId: string;
  let adminEmployeeId: string;
  const requestIds: string[] = [];
  const holidayIds: string[] = [];

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    staff = new PermStaff(app, prisma);
    const mdSession = await login(app, MD);
    md = callAs(app, mdSession);
    const adminSession = await login(app, ADMIN);
    admin = callAs(app, adminSession);
    bm = callAs(app, await login(app, BM));
    mdEmployeeId = (await prisma.user.findUniqueOrThrow({ where: { id: mdSession.user.id } }))
      .employeeId as string;
    adminEmployeeId = (await prisma.user.findUniqueOrThrow({ where: { id: adminSession.user.id } }))
      .employeeId as string;
  });
  afterAll(async () => {
    await prisma.approvalRequest
      .deleteMany({ where: { id: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.holiday.deleteMany({ where: { id: { in: holidayIds } } }).catch(() => undefined);
    await staff.cleanup();
    await app.close();
  });

  /** A pending change request inserted directly, so a test can make hundreds of them or set the claim time. */
  const insert = async (over: Record<string, unknown> = {}) => {
    const row = await prisma.approvalRequest.create({
      data: {
        type: 'CHANGE_REQUEST',
        entityType: 'Setting',
        entityId: crypto.randomUUID(),
        requestedById: mdEmployeeId,
        reason: 'inserted by the e2e suite',
        payload: {
          kind: 'SETTING',
          label: 'quote.maxRatePaise',
          data: { key: 'quote.maxRatePaise', value: 4_000_000, scope: 'GLOBAL' },
          diff: [],
        },
        ...over,
      },
    });
    requestIds.push(row.id);
    return row;
  };

  it('3a: the change-request list is counted and paged in the database; the mixed list says when it is truncated', async () => {
    const before = (
      await admin.get('/approvals/pending?type=CHANGE_REQUEST&pageSize=1').expect(200)
    ).body.meta.total as number;
    const need = Math.max(0, 105 - before);
    for (let i = 0; i < need; i++) await insert();
    const total = before + need;

    const first = await admin
      .get('/approvals/pending?type=CHANGE_REQUEST&pageSize=100')
      .expect(200);
    expect(first.body.meta).toMatchObject({ total, truncated: false });
    expect(first.body.data).toHaveLength(100);
    const second = await admin
      .get('/approvals/pending?type=CHANGE_REQUEST&pageSize=100&page=2')
      .expect(200);
    expect(second.body.data).toHaveLength(total - 100);
    // no row is listed twice, and the oldest ones are reachable
    const ids = [...first.body.data, ...second.body.data].map(
      (r: { entityId: string }) => r.entityId,
    );
    expect(new Set(ids).size).toBe(total);

    const mixed = await admin.get('/approvals/pending?pageSize=100').expect(200);
    expect(mixed.body.meta).toMatchObject({ truncated: true, limit: 100 });
    expect(mixed.body.data.length).toBeLessThanOrEqual(100);
  });

  it('3b: a claim stuck for more than 10 minutes can be released by hand, with a reason, audited; nothing else can', async () => {
    const old = new Date(Date.now() - 20 * 60_000);
    const stuck = await insert({ approverId: adminEmployeeId, updatedAt: old });
    const fresh = await insert({ approverId: adminEmployeeId });
    const free = await insert();
    const applied = await insert({
      approverId: adminEmployeeId,
      updatedAt: old,
      payload: {
        kind: 'SETTING',
        label: 'quote.maxRatePaise',
        data: { key: 'quote.maxRatePaise', value: 4_000_000, scope: 'GLOBAL' },
        diff: [],
        appliedAt: new Date().toISOString(),
      },
    });

    // the inbox marks the stuck row
    const list = (await md.get('/approvals/pending?type=CHANGE_REQUEST&pageSize=100').expect(200))
      .body.data as { entityId: string; detail: { stuck?: boolean; claimedSince?: string } }[];
    expect(list.find((i) => i.entityId === stuck.id)?.detail.stuck).toBe(undefined); // MD's own request: not in MD's inbox
    const asAdmin = (
      await admin.get('/approvals/pending?type=CHANGE_REQUEST&pageSize=100').expect(200)
    ).body.data as typeof list;
    expect(asAdmin.find((i) => i.entityId === stuck.id)?.detail.stuck).toBe(true);
    expect(asAdmin.find((i) => i.entityId === fresh.id)?.detail.stuck).toBe(false);

    const release = (id: string, reason?: string) =>
      admin.post(`/approvals/${id}/release-claim`).send(reason === undefined ? {} : { reason });
    await release(stuck.id).expect(422); // the reason is mandatory
    await release(stuck.id, 'abc').expect(422);
    for (const row of [fresh, free, applied]) {
      const res = await release(row.id, 'Checked the record history first').expect(409);
      expect(res.body.code).toBe('CLAIM_NOT_STUCK');
    }
    // the right to release is access.approvals (administrator, MD, Director)
    await bm
      .post(`/approvals/${stuck.id}/release-claim`)
      .send({ reason: 'Not mine to do' })
      .expect(403);
    await admin
      .post('/approvals/not-a-uuid/release-claim')
      .send({ reason: 'Not a request' })
      .expect(404);
    await release(crypto.randomUUID(), 'Unknown request here').expect(404);

    await release(stuck.id, 'Checked the record history first').expect(200);
    expect(
      (await prisma.approvalRequest.findUniqueOrThrow({ where: { id: stuck.id } })).approverId,
    ).toBeNull();
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        entity: 'ApprovalRequest',
        entityId: stuck.id,
        reason: { contains: 'claim released' },
      },
    });
    expect(audit.actorId).toBeTruthy();
    expect(audit.reason).toContain('Checked the record history first');
    expect(audit.before).toMatchObject({ claimedBy: adminEmployeeId });
    // released once: a second attempt finds nothing to release
    await release(stuck.id, 'Checked the record history first').expect(409);
    // a request that is not a change request is a 404, nothing is learnt about other approvals
    const other = await prisma.approvalRequest.create({
      data: {
        type: 'DEADLINE_EXTENSION',
        entityType: 'Enquiry',
        entityId: crypto.randomUUID(),
        requestedById: mdEmployeeId,
        approverId: adminEmployeeId,
        updatedAt: old,
      },
    });
    requestIds.push(other.id);
    await release(other.id, 'Not a change request').expect(404);
  });

  it("3c: a user's roles sent as a change request are applied after approval and sign the user out", async () => {
    const target = await staff.make({
      name: 'CRG Target',
      roles: ['OPS_EXEC'],
      vertical: 'OPERATIONS',
    });
    const bmRole = await prisma.role.findUniqueOrThrow({ where: { code: 'BRANCH_MANAGER' } });
    const opsRole = await prisma.role.findUniqueOrThrow({ where: { code: 'OPS_EXEC' } });
    const roles = [{ roleId: opsRole.id }, { roleId: bmRole.id }];
    const sent = await md
      .post('/change-requests')
      .send({
        kind: 'ROLE_ADMIN',
        payload: { op: 'USER_ROLES', id: target.userId, body: { roles } },
        reason: 'Also acts as branch manager',
      })
      .expect(201);
    requestIds.push(sent.body.id);
    expect(await prisma.userRole.count({ where: { userId: target.userId } })).toBe(1);
    await target.call.get('/me').expect(200);
    await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    const held = await prisma.userRole.findMany({
      where: { userId: target.userId },
      select: { role: { select: { code: true } } },
    });
    expect(held.map((h) => h.role.code).sort()).toEqual(['BRANCH_MANAGER', 'OPS_EXEC']);
    // the new rights apply from the next sign-in: the old session is gone
    const stale = await target.call.get('/me').expect(401);
    expect(stale.body.code).toBe('DEVICE_REVOKED');
    const audits = await prisma.auditLog.findMany({
      where: { entity: 'User', entityId: target.userId, reason: 'ROLES_CHANGED' },
    });
    expect(audits.map((x) => x.after)).toEqual(
      expect.arrayContaining([expect.objectContaining({ roles: ['BRANCH_MANAGER', 'OPS_EXEC'] })]),
    );
  });

  it('3c: removing a holiday sent as a change request is applied after approval', async () => {
    const day = `2037-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-${String(
      1 + Math.floor(Math.random() * 27),
    ).padStart(2, '0')}`;
    const created = await admin
      .post('/holidays')
      .send({ date: day, name: `CRG holiday ${randomBytes(2).toString('hex')}` })
      .expect(201);
    holidayIds.push(created.body.id);
    const sent = await md
      .post('/change-requests')
      .send({
        kind: 'ORG_STRUCTURE',
        payload: { op: 'HOLIDAY_REMOVE', id: created.body.id, body: {} },
        reason: 'Not a holiday after all',
      })
      .expect(201);
    requestIds.push(sent.body.id);
    expect(
      (await prisma.holiday.findUniqueOrThrow({ where: { id: created.body.id } })).isActive,
    ).toBe(true);
    const item = (
      (await admin.get('/approvals/pending?type=CHANGE_REQUEST&pageSize=100').expect(200)).body
        .data as { entityId: string; detail: { op?: string; diff: unknown[] } }[]
    ).find((i) => i.entityId === sent.body.id);
    expect(item?.detail.op).toBe('HOLIDAY_REMOVE');
    expect(item?.detail.diff).toEqual([{ field: 'isActive', before: true, after: false }]);
    await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    expect(
      (await prisma.holiday.findUniqueOrThrow({ where: { id: created.body.id } })).isActive,
    ).toBe(false);
    const audit = await prisma.auditLog.count({
      where: { entity: 'Holiday', entityId: created.body.id },
    });
    expect(audit).toBeGreaterThanOrEqual(2); // created, then removed
  });
});
