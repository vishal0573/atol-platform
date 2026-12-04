import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { defaultLadderConfig, type LadderConfig } from '@atol/shared';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { EscalationService } from '../src/modules/escalation/escalation.service';
import { ADMIN, BM, EXEC, Session, bearer, createApp, drainMessaging, login } from './helpers';

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();

describe('Escalation ladder editor (e2e, US-M16-05)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let esc: EscalationService;
  let admin: Session;
  let exec: Session;
  let bm: Session;
  let bmId: string;
  let execId: string;
  let clientId: string;
  let routeId: string;
  let typeId: string;
  let originalBmManager: string | null;
  const placements: string[] = [];
  const parked = new Set<string>();
  const http = () => request(app.getHttpServer());
  const ladderGet = (s: Session = admin) => http().get('/api/v1/escalation-ladder').set(bearer(s));
  const ladderPut = (body: Record<string, unknown>, s: Session = admin) =>
    http()
      .put('/api/v1/escalation-ladder')
      .set(bearer(s))
      .set('Idempotency-Key', randomUUID())
      .send(body);
  const seed = (): LadderConfig => defaultLadderConfig();

  const postPlacement = async () => {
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
    const X = (p: string) =>
      http().post(`/api/v1${p}`).set(bearer(exec)).set('Idempotency-Key', randomUUID());
    const res = await X('/placements')
      .send({ clientId, routeId, vehicleTypeId: typeId, qtyRequired: 2, loadingAt: hours(72) })
      .expect(201);
    placements.push(res.body.id);
    await X(`/placements/${res.body.id}/post`)
      .send({
        confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
        duplicateReason: 'x',
      })
      .expect(200);
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const task = await prisma.task.findFirstOrThrow({
      where: { placementId: res.body.id, branchId: mum.id },
    });
    await prisma.employee.updateMany({
      where: { id: { in: [task.assigneeId, ...(task.backupId ? [task.backupId] : [])] } },
      data: { managerId: bmId },
    });
    return task;
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    esc = app.get(EscalationService);
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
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
    await http().delete('/api/v1/settings/escalation.ladder').set(bearer(admin));
    await prisma.employee
      .updateMany({ where: { id: { in: [...parked] } }, data: { isActive: true } })
      .catch(() => undefined);
    await prisma.employee
      .update({ where: { id: bmId }, data: { managerId: originalBmManager } })
      .catch(() => undefined);
    try {
      const tasks = await prisma.task.findMany({
        where: { placementId: { in: placements } },
        select: { id: true },
      });
      const ids = tasks.map((t) => t.id);
      await prisma.message.deleteMany({ where: { entityType: 'Task', entityId: { in: ids } } });
      await prisma.task.deleteMany({ where: { id: { in: ids } } });
      await prisma.requirementRecipient.deleteMany({ where: { placementId: { in: placements } } });
      await prisma.placementAllocation.deleteMany({ where: { placementId: { in: placements } } });
      await prisma.placement.deleteMany({ where: { id: { in: placements } } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await drainMessaging(app).catch(() => undefined);
    await app.close();
  });

  it('is gated by config.manage on the server (401 / 403)', async () => {
    await http().get('/api/v1/escalation-ladder').expect(401);
    await ladderGet(exec).expect(403);
    await ladderPut({ config: seed(), expectedVersion: 1 }, bm).expect(403);
    await http().get('/api/v1/escalation-ladder/chain').set(bearer(exec)).expect(403);
  });

  it('shows the standard ladder: offsets, recipient levels and channels', async () => {
    const res = await ladderGet().expect(200);
    expect(res.body.source).toBe('DEFAULT');
    const steps = res.body.config.profiles[0].steps;
    expect(steps.map((s: { offsetMin: number | null }) => s.offsetMin)).toEqual([
      10,
      20,
      30,
      40,
      null,
    ]);
    expect(steps[1].recipients).toEqual([{ rank: 8, channels: ['PUSH'] }]);
    expect(res.body.levels.length).toBeGreaterThan(5);
    expect(res.body.verticals.length).toBeGreaterThan(0);
  });

  it('blocks out-of-order offsets (Level 2 before Level 1) with a field error and stores nothing', async () => {
    const bad = seed();
    bad.profiles[0]!.steps[2]!.offsetMin = 15;
    const res = await ladderPut({ config: bad, expectedVersion: 1 }).expect(422);
    expect(res.body.errors).toContainEqual(
      expect.objectContaining({
        field: 'escalation.ladder.profiles.0.steps.2.offsetMin',
        code: 'OFFSET_ORDER',
      }),
    );
    expect((await ladderGet().expect(200)).body.source).toBe('DEFAULT');
  });

  it('a ladder edit is audited, raises the version, and a stale editor gets 409', async () => {
    const cfg = seed();
    cfg.profiles[0]!.steps[1]!.offsetMin = 15;
    const res = await ladderPut({ config: cfg, expectedVersion: 1, reason: 'faster BM' }).expect(
      200,
    );
    expect(res.body.config.version).toBe(2);
    expect(res.body.source).toBe('GLOBAL');
    expect(res.body.config.profiles[0].steps[1].offsetMin).toBe(15);
    const audit = await prisma.auditLog.findFirst({
      where: { entity: 'Setting', after: { path: ['key'], equals: 'escalation.ladder' } },
      orderBy: { at: 'desc' },
    });
    expect(audit).toMatchObject({ reason: 'faster BM' });
    expect((audit?.after as unknown as { value: LadderConfig }).value.version).toBe(2);
    // a second editor still on version 1
    await ladderPut({ config: cfg, expectedVersion: 1 }).expect(409);
  });

  it('shows the escalation chain names of a branch from the reporting lines', async () => {
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const res = await http()
      .get(`/api/v1/escalation-ladder/chain?branchId=${mum.id}`)
      .set(bearer(admin))
      .expect(200);
    expect(res.body.steps[0]).toMatchObject({ employeeId: bmId });
    expect(res.body.steps[0].name).toEqual(expect.any(String));
  });

  it('a ladder edit changes who is escalated to for new tasks; a running task keeps its own ladder (D-88)', async () => {
    const before = await postPlacement(); // started on the version-2 ladder: Level 1 = Branch Manager
    expect((before.policy as { ladderVersion?: number }).ladderVersion).toBe(2);

    // Level 1 now goes to the Zonal Head level (6); Critical adds the Director by push and WhatsApp
    const cfg = (await ladderGet().expect(200)).body.config as LadderConfig;
    cfg.profiles[0]!.steps[1]!.recipients = [{ rank: 6, channels: ['PUSH'] }];
    cfg.profiles[0]!.steps[4]!.recipients.push({ rank: 2, channels: ['PUSH', 'WHATSAPP'] });
    const saved = await ladderPut({ config: cfg, expectedVersion: 2 }).expect(200);
    expect(saved.body.config.version).toBe(3);

    const fresh = await postPlacement();
    expect((fresh.policy as { ladderVersion?: number }).ladderVersion).toBe(3);

    const old1 = await esc.fire(before.id, 1, before.timerVersion);
    expect(old1).toMatchObject({ status: 'FIRED', targetEmployeeId: bmId });
    const new1 = await esc.fire(fresh.id, 1, fresh.timerVersion);
    expect(new1.status).toBe('FIRED');
    expect(new1.targetEmployeeId).not.toBe(bmId);
    const target = await prisma.employee.findUniqueOrThrow({
      where: { id: new1.targetEmployeeId as string },
      select: { designation: { select: { level: { select: { rank: true } } } } },
    });
    expect(target.designation.level.rank).toBeLessThanOrEqual(6);

    // Critical: the Director level is told, by push and WhatsApp
    const crit = await esc.fire(fresh.id, 4, fresh.timerVersion);
    expect(crit.status).toBe('FIRED');
    await drainMessaging(app).catch(() => undefined);
    const top = crit.notified as string[];
    const wa = await prisma.message.findMany({
      where: { entityType: 'Task', entityId: fresh.id, channel: 'WHATSAPP' },
    });
    expect(wa.length).toBeGreaterThan(0);
    expect(wa.every((m) => top.includes(m.recipientEmployeeId as string))).toBe(true);
    const push = await prisma.message.findMany({
      where: { entityType: 'Task', entityId: fresh.id, channel: 'PUSH' },
    });
    expect(push.some((m) => top.includes(m.recipientEmployeeId as string))).toBe(true);
  });
});
