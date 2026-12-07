import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { EscalationService } from '../src/modules/escalation/escalation.service';
import { TimersService } from '../src/modules/requirements/timers.service';
import { taskJobIds } from '../src/modules/tasks/domain/ladder';
import {
  ADMIN,
  BM,
  EXEC,
  Session,
  TEST_PASSWORD,
  bearer,
  createApp,
  drainMessaging,
  login,
} from './helpers';

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();

describe('Tasks, timers and escalation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let esc: EscalationService;
  let timers: TimersService;
  let exec: Session;
  let bm: Session;
  let admin: Session;
  let X: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;
  let clientId: string;
  let routeId: string;
  let typeId: string;
  let bmId: string;
  let execId: string;
  let originalBmManager: string | null;
  const made = {
    placements: [] as string[],
    users: [] as string[],
    employees: [] as string[],
    designations: [] as string[],
  };

  const api = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) =>
      request(app.getHttpServer())
        .post(`/api/v1${p}`)
        .set(bearer(s))
        .set('Idempotency-Key', randomUUID()),
  });

  const mkEmployee = async (
    name: string,
    rank: number,
    branchCode: string | null,
    managerId?: string,
  ) => {
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const level = await prisma.level.findFirstOrThrow({ where: { rank } });
    const sfx = randomBytes(4).toString('hex');
    let designationId = exe.designationId;
    if (rank !== 9) {
      const d = await prisma.designation.create({
        data: { name: `E2E ${name} ${sfx}`, levelId: level.id, verticalId: exe.verticalId },
      });
      made.designations.push(d.id);
      designationId = d.id;
    }
    const br = branchCode
      ? await prisma.branch.findFirstOrThrow({ where: { code: branchCode } })
      : null;
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId,
        scopeType: br ? 'BRANCH' : 'COMPANY',
        scopeId: br?.id,
        homeBranchId: br?.id,
        managerId,
      },
    });
    made.employees.push(emp.id);
    return emp;
  };

  const mkUser = async (empId: string, roleCode: string) => {
    const emp = await prisma.employee.findUniqueOrThrow({ where: { id: empId } });
    const role = await prisma.role.findFirstOrThrow({ where: { code: roleCode } });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: [{ roleId: role.id }] },
      },
    });
    made.users.push(u.id);
    return login(app, { identifier: emp.email as string, password: TEST_PASSWORD });
  };

  const parked = new Set<string>();
  /**
   * Other suites add Mumbai executives; assignment is least-loaded, so park every other executive of the branch (inactive)
   * and the posted task always goes to exec.mumbai. Restored in afterAll.
   */
  const parkOthers = async () => {
    const others = await prisma.employee.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        id: { not: execId },
        designation: { level: { rank: 9 } },
        OR: [
          { homeBranch: { code: 'MUM' } },
          { employeeBranches: { some: { branch: { code: 'MUM' } } } },
        ],
      },
      select: { id: true },
    });
    for (const o of others) {
      parked.add(o.id);
      await prisma.employee.update({ where: { id: o.id }, data: { isActive: false } });
    }
  };

  /** A posted placement from Mumbai; returns the Mumbai branch task. */
  const postPlacement = async () => {
    await parkOthers();
    const res = await B.post('/placements')
      .send({ clientId, routeId, vehicleTypeId: typeId, qtyRequired: 2, loadingAt: hours(72) })
      .expect(201);
    made.placements.push(res.body.id);
    await B.post(`/placements/${res.body.id}/post`)
      .send({
        confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
        duplicateReason: 'x',
      })
      .expect(200);
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const task = await prisma.task.findFirstOrThrow({
      where: { placementId: res.body.id, branchId: mum.id },
    });
    // the ladder walks the reporting line of the assignee: whoever was picked reports to the Branch Manager
    await prisma.employee.updateMany({
      where: { id: { in: [task.assigneeId, ...(task.backupId ? [task.backupId] : [])] } },
      data: { managerId: bmId },
    });
    return { placementId: res.body.id as string, task };
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    esc = app.get(EscalationService);
    timers = app.get(TimersService);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    admin = await login(app, ADMIN);
    X = api(exec);
    B = api(bm);
    clientId = (await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } })).id;
    const from = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
    const to = await prisma.location.findFirstOrThrow({ where: { name: 'Pune' } });
    routeId = (
      await prisma.route.findFirstOrThrow({ where: { originId: from.id, destinationId: to.id } })
    ).id;
    typeId = (
      await prisma.vehicleType.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      })
    ).id;
    const bmEmp = await prisma.employee.findUniqueOrThrow({
      where: { email: 'bm.mumbai@atol.local' },
    });
    bmId = bmEmp.id;
    originalBmManager = bmEmp.managerId;
    execId = (
      await prisma.employee.findUniqueOrThrow({ where: { email: 'exec.mumbai@atol.local' } })
    ).id;
  });

  afterAll(async () => {
    await prisma.employee
      .updateMany({ where: { id: { in: [...parked] } }, data: { isActive: true } })
      .catch(() => undefined);
    await prisma.employee
      .update({ where: { id: bmId }, data: { managerId: originalBmManager } })
      .catch(() => undefined);
    try {
      const tasks = await prisma.task.findMany({
        where: { placementId: { in: made.placements } },
        select: { id: true },
      });
      const ids = tasks.map((t) => t.id);
      await prisma.message.deleteMany({ where: { entityType: 'Task', entityId: { in: ids } } });
      await prisma.task.deleteMany({ where: { id: { in: ids } } });
      await prisma.requirementRecipient.deleteMany({
        where: { placementId: { in: made.placements } },
      });
      await prisma.placementAllocation.deleteMany({
        where: { placementId: { in: made.placements } },
      });
      await prisma.placement.deleteMany({ where: { id: { in: made.placements } } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await prisma.designation
      .deleteMany({ where: { id: { in: made.designations } } })
      .catch(() => undefined);
    await drainMessaging(app).catch(() => undefined);
    await app.close();
  });

  describe('posting, acknowledgement and the timer jobs', () => {
    it('posting a placement creates a Mumbai task for the executive with the whole ladder on the timers queue', async () => {
      const { task } = await postPlacement();
      expect(task).toMatchObject({
        type: 'BRANCH_ACK',
        status: 'OPEN',
        escalationLevel: 0,
        timerVersion: 1,
      });
      expect(task.assigneeId).toBe(execId);
      const policy = task.policy as { clock: string; levels: { level: number }[] };
      expect(policy.clock).toBe('WALL'); // placements run 24x7 by default
      expect(policy.levels).toHaveLength(5);

      const ack = await timers.getJob(taskJobIds.ack(task.id, 1));
      expect(ack?.name).toBe('task-ack-due');
      // acknowledgement is due 10 minutes after posting
      expect(ack!.opts.delay).toBeGreaterThan(8 * 60_000);
      expect(ack!.opts.delay).toBeLessThanOrEqual(10 * 60_000);
      for (const l of [1, 2, 3, 4])
        expect(await timers.getJob(taskJobIds.escalate(task.id, l, 1))).toBeTruthy();

      const mine = await X.get('/tasks?mine=true&status=OPEN').expect(200);
      expect(mine.body.data.some((t: { id: string }) => t.id === task.id)).toBe(true);
      const row = mine.body.data.find((t: { id: string }) => t.id === task.id);
      expect(row.requirement.kind).toBe('PLACEMENT');
      expect(row.actions.acknowledge).toBe(true);
      expect(row.remainingSec).toBeGreaterThan(0);
      expect(
        await prisma.auditLog.count({ where: { entity: 'Task', entityId: task.id } }),
      ).toBeGreaterThan(0);
      expect(
        await prisma.message.count({
          where: { idempotencyKey: { startsWith: `task:${task.id}:assigned` } },
        }),
      ).toBeGreaterThan(0);
    });

    it('acknowledging stops the acknowledgement levels, keeps the critical level and is audited; a second ack is a 409', async () => {
      const { task } = await postPlacement();
      const res = await X.post(`/tasks/${task.id}/acknowledge`).send({}).expect(200);
      expect(res.body.status).toBe('ACKNOWLEDGED');
      expect(res.body.acknowledgedBy.id).toBe(execId);
      const fresh = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(fresh.timerVersion).toBe(2);
      expect(await timers.getJob(taskJobIds.ack(task.id, 1))).toBeFalsy();
      expect(await timers.getJob(taskJobIds.escalate(task.id, 1, 1))).toBeFalsy();
      expect(await timers.getJob(taskJobIds.escalate(task.id, 4, 2))).toBeTruthy(); // critical level kept
      expect(await timers.getJob(taskJobIds.escalate(task.id, 1, 2))).toBeFalsy();
      // a job that slips through is harmless: it re-reads the task
      expect((await esc.fire(task.id, 1, 1)).status).toBe('STALE');
      expect((await esc.fire(task.id, 1, 2)).status).toBe('ACK_SKIP');
      await X.post(`/tasks/${task.id}/acknowledge`).send({}).expect(409);
      const detail = await X.get(`/tasks/${task.id}`).expect(200);
      expect(detail.body.events.map((e: { event: string }) => e.event)).toEqual([
        'CREATED',
        'ACKNOWLEDGED',
      ]);
    });

    it('ack is refused for someone who is neither assignee, backup nor manager', async () => {
      const { task } = await postPlacement();
      const other = await mkEmployee('Other Exec', 9, 'MUM');
      const s = await mkUser(other.id, 'OPS_EXEC');
      await api(s).post(`/tasks/${task.id}/acknowledge`).send({}).expect(403);
    });
  });

  describe('escalation ladder', () => {
    let rmId: string;
    let zhId: string;
    beforeAll(async () => {
      const zh = await mkEmployee('E2E Zonal Head', 6, null);
      const rm = await mkEmployee('E2E RM', 7, null, zh.id);
      zhId = zh.id;
      rmId = rm.id;
      await prisma.employee.update({ where: { id: bmId }, data: { managerId: rmId } });
    });

    it('runs one step at a time up the reporting line; every step audited, notified and stored; a repeat is a no-op', async () => {
      const { task } = await postPlacement();
      const v = task.timerVersion;
      const r0 = await esc.fire(task.id, 0, v);
      expect(r0).toMatchObject({ status: 'FIRED', notified: expect.arrayContaining([execId]) });
      const r1 = await esc.fire(task.id, 1, v);
      expect(r1).toMatchObject({ status: 'FIRED', targetEmployeeId: bmId });
      expect(await esc.fire(task.id, 1, v)).toMatchObject({ status: 'ALREADY' }); // idempotent
      const r2 = await esc.fire(task.id, 2, v);
      expect(r2.targetEmployeeId).toBe(rmId);
      const r3 = await esc.fire(task.id, 3, v);
      expect(r3.targetEmployeeId).toBe(zhId);
      const r4 = await esc.fire(task.id, 4, v);
      // no GM / VP exists: the vacant levels are skipped and the company top (MD / Director, the seeded
      // demo MD) is told; "nobody left above" (exhausted) is covered by escalation/domain/chain.spec.ts
      expect(r4).toMatchObject({ status: 'FIRED', exhausted: false });
      const top = await prisma.employee.findUniqueOrThrow({
        where: { id: r4.targetEmployeeId as string },
        select: { designation: { select: { level: { select: { rank: true } } } } },
      });
      expect(top.designation.level.rank).toBeLessThanOrEqual(2);

      const t = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(t.escalationLevel).toBe(4);
      expect(t.overdue).toBe(true);
      expect(t.status).toBe('OPEN'); // never auto-closed
      const rows = await prisma.taskEscalation.findMany({
        where: { taskId: task.id },
        orderBy: { level: 'asc' },
      });
      expect(rows.map((r) => r.level)).toEqual([0, 1, 2, 3, 4]);
      expect(rows.map((r) => r.reason)).toEqual([
        'ACK_OVERDUE',
        'ACK_OVERDUE',
        'ACK_OVERDUE',
        'ACK_OVERDUE',
        'CONFIRM_OVERDUE',
      ]);
      expect(
        await prisma.message.count({
          where: { idempotencyKey: { startsWith: `esc:${task.id}:1:` } },
        }),
      ).toBe(1);
      const events = await prisma.taskEvent.findMany({
        where: { taskId: task.id, event: 'ESCALATED' },
      });
      expect(events).toHaveLength(4);
      expect(
        await prisma.auditLog.count({
          where: { entity: 'Task', entityId: task.id, actorRole: 'SYSTEM' },
        }),
      ).toBeGreaterThanOrEqual(5);
    });

    it('skips a vacant level: with the RM exited, level 2 goes to the Zonal Head and the skip is recorded', async () => {
      const { task } = await postPlacement();
      await esc.fire(task.id, 1, task.timerVersion);
      await prisma.employee.update({
        where: { id: rmId },
        data: { status: 'EXITED', isActive: false },
      });
      try {
        const r = await esc.fire(task.id, 2, task.timerVersion);
        expect(r.targetEmployeeId).toBe(zhId);
        expect(r.skipped).toEqual([{ rank: 7, reason: 'VACANT_OR_OFF' }]);
        const row = await prisma.taskEscalation.findUniqueOrThrow({
          where: { taskId_level: { taskId: task.id, level: 2 } },
        });
        expect(row.skippedLevels).toEqual([{ rank: 7, reason: 'VACANT_OR_OFF' }]);
      } finally {
        await prisma.employee.update({
          where: { id: rmId },
          data: { status: 'ACTIVE', isActive: true },
        });
      }
    });

    it('skips a switched-off level (ATOL-434, UAT-M1-03): with the RM level off for the vertical, level 2 goes to the Zonal Head', async () => {
      const exe = await prisma.employee.findUniqueOrThrow({ where: { id: execId } });
      const level = await prisma.level.findFirstOrThrow({ where: { rank: 7 } });
      const key = { verticalId_levelId: { verticalId: exe.verticalId, levelId: level.id } };
      const before = await prisma.verticalLevel.findUnique({ where: key });
      const { task } = await postPlacement();
      await esc.fire(task.id, 1, task.timerVersion);
      await prisma.verticalLevel.upsert({
        where: key,
        update: { isEnabled: false },
        create: { verticalId: exe.verticalId, levelId: level.id, isEnabled: false },
      });
      try {
        const r = await esc.fire(task.id, 2, task.timerVersion);
        expect(r).toMatchObject({ status: 'FIRED', targetEmployeeId: zhId });
        expect(r.targetEmployeeId).not.toBe(rmId);
        expect(r.skipped).toEqual([{ rank: 7, reason: 'VACANT_OR_OFF' }]);
        const row = await prisma.taskEscalation.findUniqueOrThrow({
          where: { taskId_level: { taskId: task.id, level: 2 } },
        });
        expect(row.targetEmployeeId).toBe(zhId);
        expect(row.skippedLevels).toEqual([{ rank: 7, reason: 'VACANT_OR_OFF' }]);
        // the audit entry records the skip too
        const audit = await prisma.auditLog.findMany({
          where: { entity: 'Task', entityId: task.id, actorRole: 'SYSTEM' },
        });
        const l2 = audit
          .map((a) => a.after as Record<string, unknown>)
          .filter((a) => a?.['level'] === 2);
        expect(l2).toHaveLength(1);
        expect(l2[0]).toMatchObject({ action: 'escalate', skipped: [{ rank: 7 }] });
      } finally {
        if (before)
          await prisma.verticalLevel.update({ where: key, data: { isEnabled: before.isEnabled } });
        else await prisma.verticalLevel.delete({ where: key });
      }
    });

    it('every step of the ladder is audited, stored, queued and notified to the person on the current line (ATOL-434)', async () => {
      const zhEmp = await prisma.employee.findUniqueOrThrow({ where: { id: zhId } });
      const rmEmp = await prisma.employee.findUniqueOrThrow({ where: { id: rmId } });
      await mkUser(zhEmp.id, 'OPS_EXEC');
      await mkUser(rmEmp.id, 'OPS_EXEC');
      const { task } = await postPlacement();
      const v = task.timerVersion;
      const steps = [
        { level: 1, target: bmId },
        { level: 2, target: rmId },
        { level: 3, target: zhId },
      ];
      for (const s of steps) {
        const r = await esc.fire(task.id, s.level, v);
        expect(r).toMatchObject({ status: 'FIRED', level: s.level, targetEmployeeId: s.target });
        const row = await prisma.taskEscalation.findUniqueOrThrow({
          where: { taskId_level: { taskId: task.id, level: s.level } },
        });
        expect(row.targetEmployeeId).toBe(s.target);
        expect(row.notifiedIds).toEqual([s.target]);
        expect(row.jobId).toBe(taskJobIds.escalate(task.id, s.level, v));
        const ev = await prisma.taskEvent.findMany({
          where: { taskId: task.id, event: 'ESCALATED' },
        });
        expect(ev.some((e) => (e.data as { level?: number } | null)?.level === s.level)).toBe(true);
        expect(
          await prisma.message.count({
            where: { idempotencyKey: { startsWith: `esc:${task.id}:${s.level}:` } },
          }),
        ).toBe(1);
        const u = await prisma.user.findFirstOrThrow({ where: { employeeId: s.target } });
        const notes = await prisma.notification.findMany({
          where: { userId: u.id, entityId: task.id, type: 'escalation.raised' },
        });
        expect(notes).toHaveLength(1);
        expect(notes[0]?.params).toMatchObject({ level: s.level });
        // the escalation level on the task only goes up
        expect(
          (await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).escalationLevel,
        ).toBe(s.level);
      }
      // each fire wrote one system audit entry
      const audit = await prisma.auditLog.findMany({
        where: { entity: 'Task', entityId: task.id, actorRole: 'SYSTEM' },
      });
      expect(
        audit.filter((a) => (a.after as { action?: string } | null)?.action === 'escalate'),
      ).toHaveLength(3);
      // a replay of any step changes nothing
      expect(await esc.fire(task.id, 2, v)).toMatchObject({ status: 'ALREADY' });
      expect(await prisma.taskEscalation.count({ where: { taskId: task.id } })).toBe(3);
    });

    it('the reminder (level 0) tells the assignee and the backup, and escalations never go to either of them', async () => {
      const { task } = await postPlacement();
      const backup = await mkEmployee('E2E Backup', 9, 'MUM', bmId);
      await prisma.task.update({ where: { id: task.id }, data: { backupId: backup.id } });
      const r0 = await esc.fire(task.id, 0, task.timerVersion);
      expect(r0.status).toBe('FIRED');
      expect([...(r0.notified ?? [])].sort()).toEqual([execId, backup.id].sort());
      const r1 = await esc.fire(task.id, 1, task.timerVersion);
      expect(r1.targetEmployeeId).toBe(bmId);
      expect(r1.notified).not.toContain(backup.id);
      expect(r1.notified).not.toContain(execId);
    });

    it('a manager on leave is replaced by the active delegate; once the delegation ended the manager is told again', async () => {
      const delegate = await mkEmployee('E2E RM Delegate', 7, null);
      const { task } = await postPlacement();
      await esc.fire(task.id, 1, task.timerVersion);
      const d = await prisma.delegation.create({
        data: {
          employeeId: rmId,
          delegateId: delegate.id,
          fromAt: new Date(Date.now() - 3_600_000),
          toAt: new Date(Date.now() + 86_400_000),
        },
      });
      await prisma.employee.update({ where: { id: rmId }, data: { status: 'ON_LEAVE' } });
      try {
        const r = await esc.fire(task.id, 2, task.timerVersion);
        expect(r.targetEmployeeId).toBe(delegate.id);
        expect(r.skipped).toEqual([]);
        // second task: the delegation has expired, the RM (still on leave) is the target
        await prisma.delegation.update({
          where: { id: d.id },
          data: { toAt: new Date(Date.now() - 60_000) },
        });
        const second = await postPlacement();
        await esc.fire(second.task.id, 1, second.task.timerVersion);
        const r2 = await esc.fire(second.task.id, 2, second.task.timerVersion);
        expect(r2.targetEmployeeId).toBe(rmId);
      } finally {
        await prisma.delegation.delete({ where: { id: d.id } });
        await prisma.employee.update({ where: { id: rmId }, data: { status: 'ACTIVE' } });
      }
    });

    it('a pause suspends the jobs and resume re-times them; paused tasks do not escalate', async () => {
      const { task } = await postPlacement();
      const bad = await X.post(`/tasks/${task.id}/pause`).send({});
      expect(bad.status).toBe(422); // reason is mandatory
      const reason = await prisma.reasonCode.findFirstOrThrow({
        where: { type: 'PAUSE', isActive: true },
      });
      const paused = await X.post(`/tasks/${task.id}/pause`)
        .send({ reasonCodeId: reason.id })
        .expect(200);
      expect(paused.body.status).toBe('PAUSED');
      expect(await timers.getJob(taskJobIds.escalate(task.id, 1, 1))).toBeFalsy();
      expect(await timers.getJob(taskJobIds.pause(task.id, 2))).toBeTruthy();
      expect((await esc.fire(task.id, 1, 2)).status).toBe('INACTIVE');
      await new Promise((r) => setTimeout(r, 1200));
      const resumed = await X.post(`/tasks/${task.id}/resume`).send({}).expect(200);
      expect(resumed.body.status).toBe('OPEN');
      const t = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(t.pausedTotalSec).toBeGreaterThanOrEqual(1);
      expect(t.timerVersion).toBe(3);
      expect(t.ackDueAt!.getTime()).toBeGreaterThan(task.ackDueAt!.getTime());
      expect(await timers.getJob(taskJobIds.escalate(task.id, 1, 3))).toBeTruthy();
    });

    it('manual escalation needs a reason, moves one level, and is rate limited', async () => {
      const { task } = await postPlacement();
      await X.post(`/tasks/${task.id}/escalate`).send({}).expect(422);
      const r = await X.post(`/tasks/${task.id}/escalate`)
        .send({ reason: 'Customer is waiting' })
        .expect(200);
      expect(r.body.escalationLevel).toBe(1);
      expect(r.body.fired.targetEmployeeId).toBe(bmId);
      const row = await prisma.taskEscalation.findUniqueOrThrow({
        where: { taskId_level: { taskId: task.id, level: 1 } },
      });
      expect(row.reason).toBe('MANUAL');
      await X.post(`/tasks/${task.id}/escalate`).send({ reason: 'again' }).expect(200);
      await X.post(`/tasks/${task.id}/escalate`).send({ reason: 'again' }).expect(200);
      const fourth = await X.post(`/tasks/${task.id}/escalate`).send({ reason: 'again' });
      expect(fourth.status).toBe(429);
      expect(fourth.body.code).toBe('ESCALATION_LIMIT_REACHED');
    });

    it('a task whose placement was cancelled stops at the next job and is never escalated', async () => {
      const { task, placementId } = await postPlacement();
      await prisma.placement.update({ where: { id: placementId }, data: { status: 'CANCELLED' } });
      expect((await esc.fire(task.id, 1, task.timerVersion)).status).toBe('CLOSED');
      const t = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(t.status).toBe('CANCELLED');
      expect(await prisma.taskEscalation.count({ where: { taskId: task.id } })).toBe(0);
      expect(await timers.getJob(taskJobIds.escalate(task.id, 2, 1))).toBeFalsy();
    });

    it('the sweeper recreates a missing job without duplicating existing ones', async () => {
      const { task } = await postPlacement();
      await timers.cancel(taskJobIds.escalate(task.id, 2, 1));
      expect(await timers.getJob(taskJobIds.escalate(task.id, 2, 1))).toBeFalsy();
      const res = await esc.sweep();
      expect(res.repaired).toBeGreaterThanOrEqual(1);
      expect(await timers.getJob(taskJobIds.escalate(task.id, 2, 1))).toBeTruthy();
      const again = await esc.sweep();
      expect(again.repaired).toBe(0);
    });
  });

  describe('reassignment, scope and views', () => {
    it('a Branch Manager reassigns inside the branch; the ladder level and history stay; others are refused', async () => {
      const { task } = await postPlacement();
      await esc.fire(task.id, 1, task.timerVersion);
      const newExec = await mkEmployee('New Exec', 9, 'MUM');
      await X.post(`/tasks/${task.id}/reassign`)
        .send({ assigneeId: newExec.id, reason: 'x' })
        .expect(403);
      const res = await B.post(`/tasks/${task.id}/reassign`)
        .send({ assigneeId: newExec.id, backupId: execId, reason: 'Original executive is busy' })
        .expect(200);
      expect(res.body.assignee.id).toBe(newExec.id);
      expect(res.body.escalationLevel).toBe(1); // never reset
      const reassigned = res.body.events.find((e: { event: string }) => e.event === 'REASSIGNED');
      expect(reassigned.data.from.assigneeId).toBe(task.assigneeId);
      expect(res.body.escalations).toHaveLength(1); // old escalation rows kept
      const t = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(t.timerVersion).toBe(task.timerVersion + 1);
      await B.post(`/tasks/${task.id}/reassign`).send({ assigneeId: newExec.id }).expect(422); // reason mandatory
    });

    it('a task flagged for reassignment shows its flag in the list, the detail and the board, and loses it when reassigned', async () => {
      const { task } = await postPlacement();
      await prisma.task.update({ where: { id: task.id }, data: { reassignFlaggedAt: new Date() } });
      const flagged = await B.get('/tasks?flagged=true').expect(200);
      const row = flagged.body.data.find((t: { id: string }) => t.id === task.id);
      expect(row.reassignFlaggedAt).toBeTruthy();
      expect(
        flagged.body.data.every((t: { reassignFlaggedAt: string | null }) => !!t.reassignFlaggedAt),
      ).toBe(true);
      expect((await B.get(`/tasks/${task.id}`).expect(200)).body.reassignFlaggedAt).toBeTruthy();
      const board = await B.get('/escalations/board').expect(200);
      expect(
        board.body.data.reduce(
          (n: number, g: { needsReassignment: number }) => n + g.needsReassignment,
          0,
        ),
      ).toBeGreaterThanOrEqual(1);
      const newExec = await mkEmployee('Flag Exec', 9, 'MUM');
      const done = await B.post(`/tasks/${task.id}/reassign`)
        .send({ assigneeId: newExec.id, reason: 'Owner left' })
        .expect(200);
      expect(done.body.reassignFlaggedAt).toBeNull();
      const after = await B.get('/tasks?flagged=true').expect(200);
      expect(after.body.data.find((t: { id: string }) => t.id === task.id)).toBeUndefined();
    });

    it('reassigning to a person or branch outside the manager scope is 403; another branch cannot see the task (404)', async () => {
      const { task } = await postPlacement();
      const puneExec = await mkEmployee('Pune Exec', 9, 'PUN');
      await B.post(`/tasks/${task.id}/reassign`)
        .send({ assigneeId: puneExec.id, reason: 'x' })
        .expect(403);
      const pune = await mkUser(puneExec.id, 'OPS_EXEC');
      await api(pune).get(`/tasks/${task.id}`).expect(404);
      const list = await api(pune).get(`/tasks?placementId=${task.placementId}`).expect(200);
      expect(
        list.body.data.filter((t: { branchId: string }) => t.branchId === task.branchId),
      ).toHaveLength(0);
    });

    it('lists my tasks, team tasks and overdue flags; the escalation views are scoped', async () => {
      const overdue = await B.get('/tasks?overdue=true&type=GENERAL').expect(200);
      expect(overdue.body.data.length).toBeGreaterThanOrEqual(1);
      expect(overdue.body.data.every((t: { overdue: boolean }) => t.overdue)).toBe(true);
      const team = await B.get('/tasks?team=true').expect(200);
      expect(team.body.data.length).toBeGreaterThanOrEqual(1);
      const escalated = await B.get('/tasks?minLevel=1').expect(200);
      expect(
        escalated.body.data.every((t: { escalationLevel: number }) => t.escalationLevel >= 1),
      ).toBe(true);
      const list = await B.get('/escalations?level=1').expect(200);
      expect(list.body.data.length).toBeGreaterThanOrEqual(1);
      const toMe = await B.get('/escalations?toMe=true').expect(200);
      expect(
        toMe.body.data.every((e: { targetEmployeeId: string }) => e.targetEmployeeId === bmId),
      ).toBe(true);
      const board = await B.get('/escalations/board').expect(200);
      expect(board.body.groupBy).toBe('branch');
      expect(board.body.data.every((g: { name: string }) => g.name === 'Mumbai')).toBe(true);
      const zone = await B.get('/escalations/board?groupBy=zone').expect(200);
      expect(zone.body.groupBy).toBe('zone');
    });
  });

  describe('in-app notifications and /me', () => {
    const notes = async (entityId: string, userEmployeeId: string, type?: string) => {
      const u = await prisma.user.findFirstOrThrow({ where: { employeeId: userEmployeeId } });
      return prisma.notification.findMany({
        where: { userId: u.id, entityId, ...(type ? { type } : {}) },
      });
    };

    it('GET /me carries the employee id for "Assign to me"', async () => {
      const me = await X.get('/me').expect(200);
      expect(me.body.employeeId).toBe(execId);
    });

    it('posting notifies the assignee once; overdue and each escalation level notify the person told; a repeat adds nothing', async () => {
      const { task } = await postPlacement();
      expect(await notes(task.id, task.assigneeId, 'task.assigned')).toHaveLength(1);
      const v = task.timerVersion;
      await esc.fire(task.id, 0, v);
      const overdue = await notes(task.id, execId, 'task.ack_overdue');
      expect(overdue).toHaveLength(1);
      expect(overdue[0]).toMatchObject({
        severity: 'CRITICAL',
        titleKey: 'notif.task.ack_overdue.title',
      });
      await esc.fire(task.id, 1, v);
      expect(await esc.fire(task.id, 1, v)).toMatchObject({ status: 'ALREADY' });
      const raised = await notes(task.id, bmId, 'escalation.raised');
      expect(raised).toHaveLength(1);
      expect(raised[0]?.params).toMatchObject({ level: 1 });
      expect(raised[0]?.deepLink).toBe(`/tasks/${task.id}`);
    });

    it('reassigning tells the new and the previous owner; acknowledging an escalation tells the assignee', async () => {
      const { task } = await postPlacement();
      await esc.fire(task.id, 1, task.timerVersion);
      const newExec = await mkEmployee('Notif Exec', 9, 'MUM');
      await mkUser(newExec.id, 'OPS_EXEC');
      await B.post(`/tasks/${task.id}/reassign`)
        .send({ assigneeId: newExec.id, reason: 'Balancing the load' })
        .expect(200);
      expect(await notes(task.id, newExec.id, 'task.reassigned')).toHaveLength(1);
      const old = await notes(task.id, execId, 'task.reassigned');
      expect(old.some((n) => n.titleKey === 'notif.task.reassigned_from_you.title')).toBe(true);

      const fresh = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
      await B.post(`/tasks/${task.id}/escalations/1/acknowledge`).send({}).expect(200);
      const acked = await notes(task.id, fresh.assigneeId, 'escalation.acknowledged');
      expect(acked).toHaveLength(1);
      expect(acked[0]?.params).toMatchObject({ level: 1 });
    });
  });

  describe('Bull Board (admin only)', () => {
    it('is closed to anonymous users and to non-admin staff, open to an administrator', async () => {
      const http = () => request(app.getHttpServer());
      await http().get('/api/v1/admin/queues').expect(401);
      await http().get('/api/v1/admin/queues').set(bearer(exec)).expect(403);
      await http().get('/api/v1/admin/queues').set(bearer(bm)).expect(403);
      const ok = await http().get('/api/v1/admin/queues/api/queues').set(bearer(admin));
      expect(ok.status).toBe(200);
      const names = (ok.body.queues as { name: string }[]).map((q) => q.name);
      expect(names).toEqual(expect.arrayContaining(['timers', 'messaging']));
      // tokens in the URL are never accepted
      await http()
        .get(`/api/v1/admin/queues/api/queues?access_token=${admin.accessToken}`)
        .expect(401);
      // the browser flow: an admin posts the session endpoint and gets an HttpOnly, SameSite=Strict cookie
      await http().post('/api/v1/admin/queues/session').expect(401);
      await http().post('/api/v1/admin/queues/session').set(bearer(exec)).expect(403);
      const session = await http().post('/api/v1/admin/queues/session').set(bearer(admin));
      expect(session.status).toBe(204);
      const setCookie = String(session.headers['set-cookie']);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Strict');
      const cookie = setCookie.split(';')[0] as string;
      const viaCookie = await http().get('/api/v1/admin/queues/api/queues').set('Cookie', cookie);
      expect(viaCookie.status).toBe(200);
    });
  });
});
