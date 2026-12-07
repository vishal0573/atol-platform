import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, createApp, login } from './helpers';
import { PermStaff, callAs } from './perm-staff';

/** Doc 13 gaps G2 (vendor add needs another approver), G7 (own clients), G8 (codes wired to routes). */
describe('Permission reconciliation gaps (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;
  let admin: ReturnType<typeof callAs>;
  const vendorIds: string[] = [];
  const clientIds: string[] = [];
  const mobile = () => `9${Math.floor(100000000 + Math.random() * 899999999)}`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    staff = new PermStaff(app, prisma);
    admin = callAs(app, await login(app, ADMIN));
  });
  afterAll(async () => {
    await prisma.auditLog
      .deleteMany({ where: { entityId: { in: [...vendorIds, ...clientIds] } } })
      .catch(() => undefined);
    await prisma.vendorContact
      .deleteMany({ where: { vendorId: { in: vendorIds } } })
      .catch(() => undefined);
    await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } }).catch(() => undefined);
    await prisma.clientContact
      .deleteMany({ where: { clientId: { in: clientIds } } })
      .catch(() => undefined);
    await prisma.client.deleteMany({ where: { id: { in: clientIds } } }).catch(() => undefined);
    await staff.cleanup();
    await app.close();
  });

  describe('G2 vendor add by Zonal Head / RM needs another approver', () => {
    const newVendor = (branchId: string) => ({
      type: 'BROKER',
      firm: `E2E gap vendor ${randomBytes(3).toString('hex')}`,
      onboardingBranchId: branchId,
      contacts: [{ name: 'Gap Owner', mobile: mobile(), consent: true }],
    });

    it.each(['ZONAL_HEAD', 'RM'])(
      '%s adds a pending vendor and cannot approve it',
      async (role) => {
        const adder = await staff.make({
          name: `Adder ${role}`,
          roles: [role],
          vertical: 'OPERATIONS',
          scopeType: role === 'RM' ? 'REGION' : 'ZONE',
          levelRank: 6,
        });
        const other = await staff.make({
          name: `Other ${role}`,
          roles: [role],
          vertical: 'OPERATIONS',
          scopeType: role === 'RM' ? 'REGION' : 'ZONE',
          levelRank: 6,
        });
        const created = await adder.call
          .post('/vendors')
          .send(newVendor(adder.branchId))
          .expect(201);
        vendorIds.push(created.body.id);
        expect(created.body.status).toBe('PENDING_APPROVAL');

        // not in my own approvals inbox, and the decision itself is refused
        const mine = await adder.call.get('/approvals/pending?type=VENDOR_ONBOARD').expect(200);
        expect(mine.body.data.map((i: { entityId: string }) => i.entityId)).not.toContain(
          created.body.id,
        );
        const self = await adder.call
          .post(`/vendors/${created.body.id}/approve`)
          .send({})
          .expect(403);
        expect(self.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
        expect(
          (await prisma.vendor.findUniqueOrThrow({ where: { id: created.body.id } })).status,
        ).toBe('PENDING_APPROVAL');

        // someone else sees it and approves it; the decision is audited
        const theirs = await other.call.get('/approvals/pending?type=VENDOR_ONBOARD').expect(200);
        expect(theirs.body.data.map((i: { entityId: string }) => i.entityId)).toContain(
          created.body.id,
        );
        await other.call.post(`/vendors/${created.body.id}/approve`).send({}).expect(200);
        const row = await prisma.vendor.findUniqueOrThrow({ where: { id: created.body.id } });
        expect(row.status).toBe('ACTIVE');
        expect(row.approvedById).toBe(other.employeeId);
        expect(
          await prisma.auditLog.count({
            where: { entity: 'Vendor', entityId: created.body.id, action: 'APPROVE' },
          }),
        ).toBe(1);
      },
    );

    it('a vendor outside the zone cannot be added (403) and a branch is required when the scope has several', async () => {
      const zh = await staff.make({
        name: 'Zone adder',
        roles: ['ZONAL_HEAD'],
        vertical: 'OPERATIONS',
        scopeType: 'ZONE',
        levelRank: 6,
      });
      const far = await prisma.branch.findFirstOrThrow({
        where: {
          zoneId: {
            not: (await prisma.branch.findUniqueOrThrow({ where: { id: zh.branchId } })).zoneId,
          },
          isActive: true,
        },
      });
      await zh.call.post('/vendors').send(newVendor(far.id)).expect(403);
      const inZone = await prisma.branch.count({
        where: { zone: { branches: { some: { id: zh.branchId } } }, isActive: true },
      });
      if (inZone > 1) {
        const body = newVendor(zh.branchId) as Record<string, unknown>;
        delete body.onboardingBranchId;
        const res = await zh.call.post('/vendors').send(body).expect(422);
        expect(res.body.errors[0].code).toBe('ONBOARDING_BRANCH_REQUIRED');
      }
    });

    it('the administrator still creates active vendors at once', async () => {
      const br = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
      const res = await admin.post('/vendors').send(newVendor(br.id)).expect(201);
      vendorIds.push(res.body.id);
      expect(res.body.status).toBe('ACTIVE');
    });
  });

  describe('G7 clients.manage for Marketing is limited to own clients', () => {
    it('forces the account owner to the caller on create and keeps others out', async () => {
      const m1 = await staff.make({ name: 'Mkt One', roles: ['MKT_EXEC'] });
      const m2 = await staff.make({ name: 'Mkt Two', roles: ['MKT_EXEC'] });
      const made = await m1.call
        .post('/clients')
        .send({
          name: `E2E gap client ${randomBytes(3).toString('hex')}`,
          accountOwnerId: m2.employeeId,
        })
        .expect(201);
      clientIds.push(made.body.id);
      expect(made.body.accountOwnerId).toBe(m1.employeeId);

      // editing: cannot hand the client to someone else, may edit own
      await m1.call
        .patch(`/clients/${made.body.id}`)
        .send({ accountOwnerId: m2.employeeId })
        .expect(403);
      await m1.call
        .patch(`/clients/${made.body.id}`)
        .send({ name: `${made.body.name} 2` })
        .expect(200);
      // a peer outside the team sees no such record (404, never 403)
      await m2.call.get(`/clients/${made.body.id}`).expect(404);
      await m2.call.patch(`/clients/${made.body.id}`).send({ name: 'x y z' }).expect(404);
      // company-wide callers (administrator) can still assign any owner
      const adminMade = await admin
        .post('/clients')
        .send({
          name: `E2E gap client ${randomBytes(3).toString('hex')}`,
          accountOwnerId: m2.employeeId,
        })
        .expect(201);
      clientIds.push(adminMade.body.id);
      expect(adminMade.body.accountOwnerId).toBe(m2.employeeId);
    });
  });

  describe('G5 employees.manage for CMO / CFO is limited to the own record', () => {
    it.each(['CMO', 'CFO'])('%s corrects own contact details only', async (role) => {
      const me = await staff.make({ name: `Own ${role}`, roles: [role], vertical: 'OPERATIONS' });
      const peer = await staff.make({
        name: `Peer of ${role}`,
        roles: ['OPS_EXEC'],
        vertical: 'OPERATIONS',
      });
      const newMobile = `8${Math.floor(100000000 + Math.random() * 899999999)}`;
      await me.call.patch(`/employees/${me.employeeId}`).send({ mobile: newMobile }).expect(200);
      expect(
        (await prisma.employee.findUniqueOrThrow({ where: { id: me.employeeId } })).mobile,
      ).toContain(newMobile);
      // never another person, never scope / reporting fields, never create, deactivate or branches
      await me.call
        .patch(`/employees/${peer.employeeId}`)
        .send({ name: 'Renamed By Cxo' })
        .expect(403);
      await me.call.patch(`/employees/${me.employeeId}`).send({ scopeType: 'COMPANY' }).expect(403);
      await me.call
        .patch(`/employees/${me.employeeId}`)
        .send({ managerId: peer.employeeId })
        .expect(403);
      await me.call.post(`/employees/${peer.employeeId}/deactivate`).send({}).expect(403);
      await me.call
        .put(`/employees/${peer.employeeId}/branches`)
        .send({ branches: [] })
        .expect(403);
      await me.call
        .post('/employees')
        .send({})
        .expect((r) => r.status === 403 || r.status === 422);
      expect(
        (await prisma.employee.findUniqueOrThrow({ where: { id: peer.employeeId } })).name,
      ).toBe(`Peer of ${role}`);
    });

    it('the Branch Manager and administrator keep full management within their scope', async () => {
      const peer = await staff.make({
        name: 'Peer of admin',
        roles: ['OPS_EXEC'],
        vertical: 'OPERATIONS',
      });
      await admin
        .patch(`/employees/${peer.employeeId}`)
        .send({ name: 'Renamed By Admin' })
        .expect(200);
    });
  });

  describe('G4 SLA breach report (tasks.sla_report)', () => {
    it('groups fired ladder levels per branch, excludes paused time and manual escalations, and is own-only for Ops', async () => {
      const ops1 = await staff.make({
        name: 'Sla Ops One',
        roles: ['OPS_EXEC'],
        vertical: 'OPERATIONS',
      });
      const ops2 = await staff.make({
        name: 'Sla Ops Two',
        roles: ['OPS_EXEC'],
        vertical: 'OPERATIONS',
      });
      const zh = await staff.make({
        name: 'Sla ZH',
        roles: ['ZONAL_HEAD'],
        vertical: 'OPERATIONS',
        scopeType: 'ZONE',
        levelRank: 6,
      });
      const far = await prisma.branch.findFirstOrThrow({
        where: {
          zoneId: {
            not: (await prisma.branch.findUniqueOrThrow({ where: { id: ops1.branchId } })).zoneId,
          },
          isActive: true,
        },
      });
      const farZh = await staff.make({
        name: 'Sla far ZH',
        roles: ['ZONAL_HEAD'],
        vertical: 'OPERATIONS',
        scopeType: 'ZONE',
        branchCode: far.code,
        levelRank: 6,
      });
      const noPerm = await staff.make({
        name: 'Sla none',
        roles: ['FIN_EXEC'],
        vertical: 'FINANCE',
      });
      const target = ops1.employeeId;
      const due = new Date(Date.now() - 3 * 3_600_000);
      const mk = async (assigneeId: string, branchId: string, pausedTotalSec: number) =>
        prisma.task.create({
          data: {
            type: 'BRANCH_ACK',
            assigneeId,
            branchId,
            status: 'OPEN',
            dueAt: due,
            pausedTotalSec,
            policy: {
              v: 1,
              kind: 'PLACEMENT',
              clock: 'WALL',
              ackMin: 10,
              ackDueAt: due.toISOString(),
              levels: [],
            },
          },
        });
      const t1 = await mk(ops1.employeeId, ops1.branchId, 0);
      const t2 = await mk(ops2.employeeId, ops2.branchId, 3 * 3600); // paused for the whole delay: no breach time
      const esc = (taskId: string, level: number, reason: 'ACK_OVERDUE' | 'MANUAL') =>
        prisma.taskEscalation.create({
          data: {
            taskId,
            level,
            reason,
            targetEmployeeId: target,
            jobId: `e2e-${randomBytes(4).toString('hex')}`,
          },
        });
      await esc(t1.id, 1, 'ACK_OVERDUE');
      await esc(t1.id, 2, 'ACK_OVERDUE');
      await esc(t2.id, 1, 'ACK_OVERDUE');
      await esc(t2.id, 2, 'MANUAL');
      try {
        const full = await zh.call.get('/escalations/sla-report').expect(200);
        const mine = (
          full.body.data as {
            branchId: string;
            level: number;
            count: number;
            avgDelayMin: number;
          }[]
        ).filter((g) => g.branchId === ops1.branchId);
        expect(mine.find((g) => g.level === 1)?.count).toBeGreaterThanOrEqual(2);
        expect(full.body.items.map((i: { taskId: string }) => i.taskId)).toEqual(
          expect.arrayContaining([t1.id, t2.id]),
        );
        const manual = full.body.items.filter((i: { reason: string }) => i.reason === 'MANUAL');
        expect(manual).toHaveLength(0);
        const paused = full.body.items.find((i: { taskId: string }) => i.taskId === t2.id);
        expect(paused.delayMin).toBe(0);
        expect(
          full.body.items.find((i: { taskId: string }) => i.taskId === t1.id).delayMin,
        ).toBeGreaterThanOrEqual(179);

        // filters
        const lvl2 = await zh.call.get('/escalations/sla-report?level=2').expect(200);
        expect(lvl2.body.items.every((i: { level: number }) => i.level === 2)).toBe(true);
        await zh.call.get('/escalations/sla-report?level=9').expect(422);

        // Ops sees only the tasks assigned to them
        const own = await ops1.call.get('/escalations/sla-report').expect(200);
        expect(own.body.scope).toBe('OWN');
        const ids = own.body.items.map((i: { taskId: string }) => i.taskId);
        expect(ids).toContain(t1.id);
        expect(ids).not.toContain(t2.id);

        // outside the scope or without the code
        const out = await farZh.call.get('/escalations/sla-report').expect(200);
        expect(out.body.items.map((i: { taskId: string }) => i.taskId)).not.toContain(t1.id);
        await noPerm.call.get('/escalations/sla-report').expect(403);
      } finally {
        await prisma.task.deleteMany({ where: { id: { in: [t1.id, t2.id] } } });
      }
    });
  });

  describe('G8 unused codes wired to their routes', () => {
    it('pause and resume need tasks.pause, manual escalation needs tasks.escalate (tasks.ack alone is not enough)', async () => {
      const ackOnly = await staff.role(['tasks.ack', 'tasks.view']);
      const pauseOnly = await staff.role(['tasks.pause', 'tasks.view']);
      const escOnly = await staff.role(['tasks.escalate', 'tasks.view']);
      const a = await staff.make({ name: 'Ack only', roles: [ackOnly] });
      const p = await staff.make({ name: 'Pause only', roles: [pauseOnly] });
      const e = await staff.make({ name: 'Esc only', roles: [escOnly] });
      const id = randomUUID();
      await a.call.post(`/tasks/${id}/pause`).send({}).expect(403);
      await a.call.post(`/tasks/${id}/resume`).send({}).expect(403);
      await a.call.post(`/tasks/${id}/escalate`).send({}).expect(403);
      // permission passes: the unknown task is a 404 (or a validation error for the body), never 403
      expect([404, 422]).toContain(
        (
          await p.call
            .post(`/tasks/${id}/pause`)
            .send({})
            .expect((r) => r.status !== 403)
        ).status,
      );
      await p.call.post(`/tasks/${id}/resume`).send({}).expect(404);
      await p.call.post(`/tasks/${id}/escalate`).send({}).expect(403);
      expect([404, 422]).toContain(
        (
          await e.call
            .post(`/tasks/${id}/escalate`)
            .send({ reason: 'need help here' })
            .expect((r) => r.status !== 403)
        ).status,
      );
      await e.call.post(`/tasks/${id}/pause`).send({}).expect(403);
    });

    it('editing recipients needs supply.edit_recipients on top of the posting permission', async () => {
      const enqOnly = await staff.role([
        'enquiries.post',
        'enquiries.view',
        'placements.create',
        'placements.view',
      ]);
      const both = await staff.role([
        'enquiries.post',
        'enquiries.view',
        'placements.create',
        'placements.view',
        'supply.edit_recipients',
      ]);
      const a = await staff.make({ name: 'Post only', roles: [enqOnly] });
      const b = await staff.make({ name: 'Post and edit', roles: [both] });
      const id = randomUUID();
      const body = { vendorIds: [randomUUID()] };
      await a.call.post(`/enquiries/${id}/recipients`).send(body).expect(403);
      await a.call.del(`/enquiries/${id}/recipients/${randomUUID()}`).expect(403);
      await a.call.post(`/placements/${id}/recipients`).send(body).expect(403);
      await a.call.del(`/placements/${id}/recipients/${randomUUID()}`).expect(403);
      await b.call.post(`/enquiries/${id}/recipients`).send(body).expect(404);
      await b.call.post(`/placements/${id}/recipients`).send(body).expect(404);
    });
  });
});
