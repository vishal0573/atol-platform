import { randomBytes } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, BM, createApp, login } from './helpers';
import { PermStaff, callAs } from './perm-staff';

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };

/** G1 (D-92): org.manage, org.levels and employees.manage are sent for approval; the administrator's changes go to MD / Director. */
describe('Change requests for org, levels and employees (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let staff: PermStaff;
  let md: ReturnType<typeof callAs>;
  let admin: ReturnType<typeof callAs>;
  let bm: ReturnType<typeof callAs>;
  let director: Awaited<ReturnType<PermStaff['make']>>;
  let target: Awaited<ReturnType<PermStaff['make']>>;
  let secondAdmin: Awaited<ReturnType<PermStaff['make']>>;
  const requestIds: string[] = [];
  const zoneCodes: string[] = [];

  const submit = (who: ReturnType<typeof callAs>, body: object) =>
    who.post('/change-requests').send(body);
  const sfx = () => randomBytes(3).toString('hex').toUpperCase();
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
    bm = callAs(app, await login(app, BM));
    director = await staff.make({
      name: 'CRO Director',
      roles: ['DIRECTOR'],
      vertical: 'OPERATIONS',
      levelRank: 2,
    });
    secondAdmin = await staff.make({ name: 'CRO Admin', roles: ['ADMIN'], levelRank: 9 });
    target = await staff.make({ name: 'CRO Target', roles: ['OPS_EXEC'], vertical: 'OPERATIONS' });
  });
  afterAll(async () => {
    await prisma.auditLog
      .deleteMany({ where: { entityId: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.approvalRequest
      .deleteMany({ where: { id: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.zone.deleteMany({ where: { code: { in: zoneCodes } } }).catch(() => undefined);
    await staff.cleanup();
    await app.close();
  });

  it('refuses direct writes of an MD under the three codes, keeps the reads', async () => {
    const level = await prisma.level.findFirstOrThrow({ where: { rank: 9 } });
    await md.post('/zones').send({ code: 'NOPE', name: 'Nope' }).expect(403);
    await md.patch(`/levels/${level.id}`).send({ name: 'Nope' }).expect(403);
    await md.patch(`/employees/${target.employeeId}`).send({ name: 'Nope' }).expect(403);
    await md.get('/zones').expect(200);
    await md.get('/employees').expect(200);
    expect(
      (await prisma.employee.findUniqueOrThrow({ where: { id: target.employeeId } })).name,
    ).toBe('CRO Target');
  });

  it('ORG_STRUCTURE: a zone is created only after another approver decides; requester never approves; audited', async () => {
    const code = `Z${sfx()}`;
    zoneCodes.push(code);
    await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_CREATE', body: { code: 'bad code!', name: 'x' } },
      reason: 'Invalid code on purpose',
    }).expect(422);
    await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: { op: 'NO_SUCH_OP', body: {} },
      reason: 'Unknown operation here',
    }).expect(422);
    const sent = await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_CREATE', body: { code, name: 'Test zone' } },
      reason: 'Open the new test zone',
    }).expect(201);
    const id = sent.body.id as string;
    requestIds.push(id);
    expect(await prisma.zone.count({ where: { code } })).toBe(0);

    await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_CREATE', body: { code, name: 'Test zone' } },
      reason: 'Same zone again please',
    }).expect(409);
    expect(await pendingFor(md, id)).toBeUndefined();
    const self = await md.post(`/approvals/${id}/approve`).send({}).expect(403);
    expect(self.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
    await bm.post(`/approvals/${id}/approve`).send({}).expect(403);

    const item = await pendingFor(director.call, id);
    expect(item?.detail.kind).toBe('ORG_STRUCTURE');
    expect(item?.detail.op).toBe('ZONE_CREATE');
    expect(item?.detail.diff).toEqual(
      expect.arrayContaining([
        { field: 'code', after: code },
        { field: 'name', after: 'Test zone' },
      ]),
    );
    await director.call.post(`/approvals/${id}/approve`).send({}).expect(200);
    expect(await prisma.zone.count({ where: { code } })).toBe(1);
    const zone = await prisma.zone.findUniqueOrThrow({ where: { code } });
    const entries = await prisma.auditLog.findMany({
      where: { entityId: { in: [id, zone.id] } },
      select: { action: true, entity: true },
    });
    expect(entries).toEqual(
      expect.arrayContaining([
        { action: 'CREATE', entity: 'ApprovalRequest' },
        { action: 'APPROVE', entity: 'ApprovalRequest' },
        { action: 'CREATE', entity: 'Zone' },
      ]),
    );

    // an update of the same record is a diff old -> new, and a rejection changes nothing
    const upd = await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_UPDATE', id: zone.id, body: { name: 'Renamed zone' } },
      reason: 'Better name for the zone',
    }).expect(201);
    requestIds.push(upd.body.id);
    expect((await pendingFor(admin, upd.body.id))?.detail.diff).toEqual([
      { field: 'name', before: 'Test zone', after: 'Renamed zone' },
    ]);
    await admin.post(`/approvals/${upd.body.id}/reject`).send({}).expect(422);
    await admin
      .post(`/approvals/${upd.body.id}/reject`)
      .send({ note: 'Keep the old name' })
      .expect(200);
    expect((await prisma.zone.findUniqueOrThrow({ where: { id: zone.id } })).name).toBe(
      'Test zone',
    );
    await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: {
        op: 'ZONE_UPDATE',
        id: '00000000-0000-4000-8000-000000000000',
        body: { name: 'x1' },
      },
      reason: 'Zone does not exist',
    }).expect(404);
    await submit(md, {
      kind: 'ORG_STRUCTURE',
      payload: { op: 'ZONE_UPDATE', body: { name: 'No id' } },
      reason: 'Id is missing here',
    }).expect(422);
  });

  it('ORG_LEVELS: a level rename is a diff and is applied after approval', async () => {
    const level = await prisma.level.findFirstOrThrow({ where: { rank: 9 } });
    const sent = await submit(md, {
      kind: 'ORG_LEVELS',
      payload: { op: 'LEVEL_RENAME', id: level.id, body: { name: `${level.name} CR` } },
      reason: 'Rename the lowest level',
    }).expect(201);
    requestIds.push(sent.body.id);
    expect((await pendingFor(director.call, sent.body.id))?.detail.diff).toEqual([
      { field: 'name', before: level.name, after: `${level.name} CR` },
    ]);
    try {
      await director.call.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
      expect((await prisma.level.findUniqueOrThrow({ where: { id: level.id } })).name).toBe(
        `${level.name} CR`,
      );
    } finally {
      await prisma.level.update({ where: { id: level.id }, data: { name: level.name } });
    }
  });

  it('EMPLOYEES: edit of an employee is sent, validated, and applied by the other approver', async () => {
    await submit(md, {
      kind: 'EMPLOYEES',
      payload: { op: 'EMPLOYEE_UPDATE', id: target.employeeId, body: { nope: 1 } },
      reason: 'Unknown field in body',
    }).expect(422);
    const sent = await submit(md, {
      kind: 'EMPLOYEES',
      payload: { op: 'EMPLOYEE_UPDATE', id: target.employeeId, body: { name: 'CRO Renamed' } },
      reason: 'Correct the name of the employee',
    }).expect(201);
    requestIds.push(sent.body.id);
    expect((await pendingFor(admin, sent.body.id))?.detail.diff).toEqual([
      { field: 'name', before: 'CRO Target', after: 'CRO Renamed' },
    ]);
    await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
    expect(
      (await prisma.employee.findUniqueOrThrow({ where: { id: target.employeeId } })).name,
    ).toBe('CRO Renamed');
  });

  it('the administrator sends, only MD or Director decide (D-92); another administrator cannot', async () => {
    const level = await prisma.level.findFirstOrThrow({ where: { rank: 9 } });
    const sent = await submit(admin, {
      kind: 'ORG_LEVELS',
      payload: { op: 'LEVEL_RENAME', id: level.id, body: { name: `${level.name} ADM` } },
      reason: 'Administrator proposes a rename',
    }).expect(201);
    requestIds.push(sent.body.id);
    // not the requester, not another administrator
    const selfDecision = await admin
      .post(`/approvals/${sent.body.id}/approve`)
      .send({})
      .expect(403);
    expect(selfDecision.body.code).toBe('SELF_APPROVAL_FORBIDDEN');
    const other = await secondAdmin.call
      .post(`/approvals/${sent.body.id}/approve`)
      .send({})
      .expect(403);
    expect(other.body.code).toBe('APPROVER_NOT_ELIGIBLE');
    expect(await pendingFor(secondAdmin.call, sent.body.id)).toBeUndefined();
    expect(await pendingFor(md, sent.body.id)).toBeDefined();
    try {
      await md.post(`/approvals/${sent.body.id}/approve`).send({}).expect(200);
      expect((await prisma.level.findUniqueOrThrow({ where: { id: level.id } })).name).toBe(
        `${level.name} ADM`,
      );
    } finally {
      await prisma.level.update({ where: { id: level.id }, data: { name: level.name } });
    }
  });
});
