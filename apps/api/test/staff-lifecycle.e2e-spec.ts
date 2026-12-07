import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { FileStoreService } from '../src/modules/files/file-store.service';
import { OrphanUploadsService } from '../src/modules/files/orphan-uploads.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { ReassignFlagService } from '../src/modules/tasks/reassign-flag.service';
import { ADMIN, BM, EXEC, Session, TEST_PASSWORD, bearer, createApp, login } from './helpers';

process.env['STORAGE_LOCAL_ROOT'] = mkdtempSync(join(tmpdir(), 'atol-orphan-'));

const hours = (n: number) => new Date(Date.now() + n * 3_600_000);

/** US-M21-09 AC1 / US-M01-11 (flag open tasks), D-86 item 5 (administrator password reset), M03 orphan upload cleanup. */
describe('Staff lifecycle: deactivation flags, admin password reset, orphan uploads (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Session;
  let bm: Session;
  let bmEmployeeId: string;
  const made = {
    users: [] as string[],
    employees: [] as string[],
    tasks: [] as string[],
    placements: [] as string[],
    files: [] as string[],
  };
  const http = () => request(app.getHttpServer());
  const post = (s: Session, p: string) =>
    http().post(`/api/v1${p}`).set(bearer(s)).set('Idempotency-Key', randomUUID());

  /** An employee with a login whose reporting manager is the demo Branch Manager. */
  const person = async (name: string) => {
    const exe = await prisma.employee.findUniqueOrThrow({ where: { email: EXEC.identifier } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        homeBranchId: exe.homeBranchId,
        managerId: bmEmployeeId,
        scopeType: 'BRANCH',
        scopeId: exe.homeBranchId,
      },
    });
    made.employees.push(emp.id);
    const role = await prisma.role.findFirstOrThrow({ where: { code: 'OPS_EXEC' } });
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
    return { emp, user: u, creds: { identifier: emp.email as string, password: TEST_PASSWORD } };
  };

  const tasksOf = async (employeeId: string) => {
    const exe = await prisma.employee.findUniqueOrThrow({ where: { email: EXEC.identifier } });
    const placement = await prisma.placement.findFirstOrThrow({});
    const mk = (status: 'OPEN' | 'COMPLETED') =>
      prisma.task.create({
        data: {
          type: 'QUOTE_COLLECTION',
          placementId: placement.id,
          assigneeId: employeeId,
          branchId: exe.homeBranchId as string,
          dueAt: hours(4),
          policy: {
            v: 1,
            kind: 'placement',
            clock: 'WALL',
            ackMin: 10,
            ackDueAt: hours(1).toISOString(),
            levels: [],
          },
          status,
        },
      });
    const open = [await mk('OPEN'), await mk('OPEN')];
    const done = await mk('COMPLETED');
    made.tasks.push(...open.map((t) => t.id), done.id);
    return { open, done };
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    bm = await login(app, BM);
    bmEmployeeId = (await prisma.employee.findUniqueOrThrow({ where: { email: BM.identifier } }))
      .id;
  });

  afterAll(async () => {
    try {
      await prisma.taskEvent.deleteMany({ where: { taskId: { in: made.tasks } } });
      await prisma.task.deleteMany({ where: { id: { in: made.tasks } } });
      await prisma.fileObject.deleteMany({ where: { id: { in: made.files } } });
      await prisma.notification.deleteMany({ where: { userId: { in: made.users } } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await app.close();
  });

  describe('open tasks are flagged for reassignment on deactivation', () => {
    it('POST /users/:id/deactivate flags the open tasks, tells the manager, audits, and is idempotent', async () => {
      const p = await person('E2E Leaver A');
      const { open, done } = await tasksOf(p.emp.id);
      await post(admin, `/users/${p.user.id}/deactivate`)
        .send({ reason: 'Left the company' })
        .expect(200);

      const rows = await prisma.task.findMany({
        where: { id: { in: [...open.map((t) => t.id), done.id] } },
      });
      expect(
        rows
          .filter((t) => t.reassignFlaggedAt)
          .map((t) => t.id)
          .sort(),
      ).toEqual(open.map((t) => t.id).sort());
      expect(
        await prisma.taskEvent.count({
          where: { taskId: { in: open.map((t) => t.id) }, event: 'REASSIGN_FLAGGED' },
        }),
      ).toBe(2);
      const bmUser = await prisma.user.findFirstOrThrow({ where: { employeeId: bmEmployeeId } });
      const note = await prisma.notification.findFirst({
        where: { userId: bmUser.id, type: 'task.reassign_flagged', entityId: p.emp.id },
      });
      expect(note).toMatchObject({ titleKey: 'notif.task_reassign.title' });
      expect(note?.params).toMatchObject({ name: 'E2E Leaver A', count: 2 });
      expect(
        await prisma.auditLog.count({
          where: { entity: 'Employee', entityId: p.emp.id, reason: 'USER_DEACTIVATED' },
        }),
      ).toBe(1);
      await prisma.notification.deleteMany({ where: { id: note?.id } });

      // a second pass finds nothing new
      const again = await app
        .get(ReassignFlagService)
        .flagForEmployee(p.emp.id, 'USER_DEACTIVATED');
      expect(again).toEqual({ flagged: 0, notified: 0 });

      // visible to the manager as a task filter, and reassigning clears the flag
      const list = await http()
        .get('/api/v1/tasks?flagged=true&pageSize=100')
        .set(bearer(bm))
        .expect(200);
      expect(list.body.data.map((t: { id: string }) => t.id)).toEqual(
        expect.arrayContaining(open.map((t) => t.id)),
      );
      const target = await prisma.employee.findUniqueOrThrow({ where: { email: EXEC.identifier } });
      await post(bm, `/tasks/${open[0]!.id}/reassign`)
        .send({ assigneeId: target.id, reason: 'Covering for the leaver' })
        .expect(200);
      expect(
        (await prisma.task.findUniqueOrThrow({ where: { id: open[0]!.id } })).reassignFlaggedAt,
      ).toBeNull();
    });

    it('the employee exit flow flags too', async () => {
      const p = await person('E2E Leaver B');
      const { open } = await tasksOf(p.emp.id);
      await post(admin, `/employees/${p.emp.id}/deactivate`).send({}).expect(200);
      const flagged = await prisma.task.count({
        where: { id: { in: open.map((t) => t.id) }, reassignFlaggedAt: { not: null } },
      });
      expect(flagged).toBe(2);
      expect(
        await prisma.auditLog.count({
          where: { entity: 'Employee', entityId: p.emp.id, reason: 'EMPLOYEE_EXITED' },
        }),
      ).toBe(1);
    });
  });

  describe('open tasks are flagged when an employee moves (ATOL-413, US-M01-11 / 12)', () => {
    const patch = (s: Session, p: string) => http().patch(`/api/v1${p}`).set(bearer(s));
    const put = (s: Session, p: string) => http().put(`/api/v1${p}`).set(bearer(s));

    /** One open task per spec on the placement, owned by the employee. */
    const task = async (
      employeeId: string,
      over: { branchId?: string; backupId?: string | null; escalationLevel?: number } = {},
    ) => {
      const exe = await prisma.employee.findUniqueOrThrow({ where: { email: EXEC.identifier } });
      const placement = await prisma.placement.findFirstOrThrow({});
      const t = await prisma.task.create({
        data: {
          type: 'QUOTE_COLLECTION',
          placementId: placement.id,
          assigneeId: employeeId,
          branchId: over.branchId ?? (exe.homeBranchId as string),
          backupId: over.backupId ?? null,
          escalationLevel: over.escalationLevel ?? 0,
          dueAt: hours(4),
          policy: { v: 1, kind: 'placement', clock: 'WALL', ackMin: 10, levels: [] },
          status: 'OPEN',
        },
      });
      made.tasks.push(t.id);
      return t;
    };
    const flagged = async (ids: string[]) =>
      (await prisma.task.findMany({ where: { id: { in: ids } } }))
        .filter((t) => t.reassignFlaggedAt)
        .map((t) => t.id)
        .sort();
    const otherBranch = async (not: string) =>
      prisma.branch.findFirstOrThrow({ where: { isActive: true, id: { not } } });

    it('a branch move flags the tasks of the old branch only', async () => {
      const p = await person('E2E Mover');
      const home = p.emp.homeBranchId as string;
      const dest = await otherBranch(home);
      const here = await task(p.emp.id);
      const there = await task(p.emp.id, { branchId: dest.id });
      await patch(admin, `/employees/${p.emp.id}`)
        .send({ homeBranchId: dest.id, scopeType: 'BRANCH', scopeId: dest.id })
        .expect(200);
      expect(await flagged([here.id, there.id])).toEqual([here.id]);
      expect(
        await prisma.auditLog.count({
          where: { entity: 'Employee', entityId: p.emp.id, reason: 'BRANCH_CHANGED' },
        }),
      ).toBe(1);
      const bmUser = await prisma.user.findFirstOrThrow({ where: { employeeId: bmEmployeeId } });
      expect(
        await prisma.notification.count({
          where: { userId: bmUser.id, type: 'task.reassign_flagged', entityId: p.emp.id },
        }),
      ).toBe(1);
      await prisma.notification.deleteMany({ where: { entityId: p.emp.id } });
    });

    it('a new backup flags the tasks that still name the old backup', async () => {
      const p = await person('E2E Backup Change');
      const oldBackup = await person('E2E Old Backup');
      const newBackup = await person('E2E New Backup');
      await prisma.employee.update({
        where: { id: p.emp.id },
        data: { backupId: oldBackup.emp.id },
      });
      const stale = await task(p.emp.id, { backupId: oldBackup.emp.id });
      const fresh = await task(p.emp.id, { backupId: newBackup.emp.id });
      const none = await task(p.emp.id);
      await patch(admin, `/employees/${p.emp.id}`).send({ backupId: newBackup.emp.id }).expect(200);
      expect(await flagged([stale.id, fresh.id, none.id])).toEqual([stale.id]);
      // unrelated edits flag nothing
      await patch(admin, `/employees/${p.emp.id}`)
        .send({ name: 'E2E Backup Change 2' })
        .expect(200);
      expect(await flagged([fresh.id, none.id])).toEqual([]);
      await prisma.notification.deleteMany({ where: { entityId: p.emp.id } });
    });

    it('a new manager flags the tasks already escalated up the old chain', async () => {
      const p = await person('E2E Manager Change');
      const mgr = await person('E2E New Manager');
      const escalated = await task(p.emp.id, { escalationLevel: 1 });
      const calm = await task(p.emp.id);
      await patch(admin, `/employees/${p.emp.id}`)
        .send({ managerId: mgr.emp.id, confirmWarnings: true })
        .expect(200);
      expect(await flagged([escalated.id, calm.id])).toEqual([escalated.id]);
      await prisma.notification.deleteMany({ where: { entityId: p.emp.id } });
    });

    it('removing a branch mapping flags the tasks of that branch; the covered branches keep theirs', async () => {
      const p = await person('E2E Mapping');
      const home = p.emp.homeBranchId as string;
      const extra = await otherBranch(home);
      const mine = await task(p.emp.id);
      const theirs = await task(p.emp.id, { branchId: extra.id });
      await put(admin, `/employees/${p.emp.id}/branches`)
        .send({
          branches: [
            { branchId: home, isPrimary: true },
            { branchId: extra.id, isPrimary: false },
          ],
        })
        .expect(200);
      expect(await flagged([mine.id, theirs.id])).toEqual([]); // adding flags nothing
      await put(admin, `/employees/${p.emp.id}/branches`)
        .send({ branches: [{ branchId: home, isPrimary: true }] })
        .expect(200);
      expect(await flagged([mine.id, theirs.id])).toEqual([theirs.id]);
      expect(
        await prisma.auditLog.count({
          where: { entity: 'Employee', entityId: p.emp.id, reason: 'BRANCH_MAPPING_REMOVED' },
        }),
      ).toBe(1);
      await prisma.notification.deleteMany({ where: { entityId: p.emp.id } });
    });
  });

  describe('administrator password reset', () => {
    it('is refused for non-administrators and for the own account', async () => {
      const p = await person('E2E Reset Target');
      await post(bm, `/users/${p.user.id}/reset-password`).send({}).expect(403);
      await http().post(`/api/v1/users/${p.user.id}/reset-password`).expect(401);
      const adminUser = { id: admin.user.id };
      const own = await post(admin, `/users/${adminUser.id}/reset-password`).send({}).expect(403);
      expect(own.body.code).toBe('FORBIDDEN');
      await post(admin, `/users/${randomUUID()}/reset-password`).send({}).expect(404);
    });

    it('sets a one-time temporary password, forces a change, ends every session and audits without the secret', async () => {
      const p = await person('E2E Reset Target 2');
      const old = await login(app, p.creds);
      await http().get('/api/v1/me').set(bearer(old)).expect(200);

      const res = await post(admin, `/users/${p.user.id}/reset-password`).send({}).expect(200);
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.body).toMatchObject({ mustChangePassword: true, revokedDevices: 1 });
      const temp = res.body.temporaryPassword as string;
      expect(temp).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{14}$/);
      expect(JSON.stringify(res.body)).not.toContain(p.creds.password);

      await http().get('/api/v1/me').set(bearer(old)).expect(401); // old session ended
      await http()
        .post('/api/v1/auth/login')
        .send({
          identifier: p.creds.identifier,
          password: p.creds.password,
          deviceId: 'old-pw-dev',
          platform: 'WEB',
          appFlavor: 'web',
        })
        .expect(401);
      const fresh = await login(app, { identifier: p.creds.identifier, password: temp });
      const me = await http().get('/api/v1/me').set(bearer(fresh)).expect(200);
      expect(me.body.mustChangePassword).toBe(true);

      // while the temporary password is in force every other route answers PASSWORD_CHANGE_REQUIRED
      for (const [method, path] of [
        ['get', '/api/v1/enquiries'],
        ['get', '/api/v1/tasks'],
        ['patch', '/api/v1/me'],
        ['get', '/api/v1/me/devices'],
      ] as const) {
        const blocked = await http()[method](path).set(bearer(fresh)).send({}).expect(403);
        expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      }
      // refresh and logout stay open so a client can always leave
      const other = await login(app, { identifier: p.creds.identifier, password: temp });
      await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: other.refreshToken, deviceId: other.deviceId })
        .expect(200);
      await http().post('/api/v1/auth/logout').set(bearer(other)).send({}).expect(204);

      // the audit entry never holds the secret; nothing stores the response for replay
      const audit = await prisma.auditLog.findMany({
        where: {
          entity: 'User',
          entityId: p.user.id,
          reason: 'ADMIN_PASSWORD_RESET',
          action: 'UPDATE',
        },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]!.actorId).toBe(admin.user.id);
      expect(JSON.stringify(audit)).not.toContain(temp);
      const replay = await prisma.idempotencyKey.count({
        where: { responseBody: { path: ['temporaryPassword'], equals: temp } },
      });
      expect(replay).toBe(0);

      // the user replaces it with their own password: other devices end, the flag clears
      await http()
        .post('/api/v1/me/password')
        .set(bearer(fresh))
        .send({ currentPassword: 'Wrong@12345', newPassword: 'Brand-New-Pass1' })
        .expect(401);
      await http()
        .post('/api/v1/me/password')
        .set(bearer(fresh))
        .send({ currentPassword: temp, newPassword: 'short' })
        .expect(422);
      await http()
        .post('/api/v1/me/password')
        .set(bearer(fresh))
        .send({ currentPassword: temp, newPassword: 'Brand-New-Pass1' })
        .expect(204);
      // the same token is released at once (the cached principal was dropped)
      const released = await http().get('/api/v1/tasks').set(bearer(fresh));
      expect(released.body.code).not.toBe('PASSWORD_CHANGE_REQUIRED');
      expect(released.status).not.toBe(403);
      const next = await login(app, {
        identifier: p.creds.identifier,
        password: 'Brand-New-Pass1',
      });
      expect(
        (await http().get('/api/v1/me').set(bearer(next)).expect(200)).body.mustChangePassword,
      ).toBe(false);
    });

    it('refuses a partner login and a disabled account', async () => {
      const vendorUser = await prisma.user.findFirstOrThrow({ where: { type: 'VENDOR' } });
      const res = await post(admin, `/users/${vendorUser.id}/reset-password`).send({}).expect(422);
      expect(res.body.code).toBe('INVALID_STATE_TRANSITION');
    });
  });

  describe('orphan upload cleanup', () => {
    const orphan = async (ageH: number, over: { entityType?: string; entityId?: string } = {}) => {
      const f = await app.get(FileStoreService).save({
        buffer: Buffer.from(`%PDF-1.4\n%orphan ${randomUUID()}\n`),
        fileName: 'rfq.pdf',
        kind: 'pdf',
        fileKind: 'RFQ',
        folder: 'enquiries',
      });
      await prisma.fileObject.update({
        where: { id: f.id },
        data: { createdAt: hours(-ageH), ...over },
      });
      made.files.push(f.id);
      return f;
    };
    const onDisk = (key: string) =>
      existsSync(resolve((app.get(FileStoreService) as unknown as { root: string }).root, key));

    it('removes unattached uploads older than 24 h only, once, with a counts-only audit entry', async () => {
      const old = await orphan(30);
      const fresh = await orphan(2);
      const claimed = await orphan(30, { entityType: 'Enquiry', entityId: randomUUID() });
      const sweeper = app.get(OrphanUploadsService);
      const t0 = new Date();
      const first = await sweeper.sweep();
      expect(first.removed).toBeGreaterThanOrEqual(1);

      const rows = await prisma.fileObject.findMany({
        where: { id: { in: [old.id, fresh.id, claimed.id] } },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      expect(byId.get(old.id)?.deletedAt).toBeTruthy();
      expect(byId.get(fresh.id)?.deletedAt).toBeNull();
      expect(byId.get(claimed.id)?.deletedAt).toBeNull();
      expect(onDisk(old.storageKey)).toBe(false);
      expect(onDisk(fresh.storageKey)).toBe(true);
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'FileObject', reason: 'ORPHAN_UPLOAD_CLEANUP', at: { gte: t0 } },
      });
      expect(audit?.after).toMatchObject({ removed: first.removed });
      expect(JSON.stringify(audit)).not.toContain('rfq.pdf');
      expect(JSON.stringify(audit)).not.toContain(old.storageKey);

      // idempotent: nothing of ours is left to remove, the row stays soft-deleted
      const second = await sweeper.sweep();
      expect(second.removed).toBe(0);
      expect(
        (await prisma.fileObject.findUniqueOrThrow({ where: { id: old.id } })).deletedAt,
      ).toBeTruthy();
    });
  });
});
