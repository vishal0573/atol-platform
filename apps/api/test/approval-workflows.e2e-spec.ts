import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { ADMIN, BM, EXEC, Session, TEST_PASSWORD, bearer, createApp, login } from './helpers';

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const rup = (n: number) => n * 100;

/** US-M21-08: deadline extension beyond the limit and costlier-quote selection as request, pending, approve / reject. */
describe('Deadline-extension and costlier-selection approvals (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let R: ReturnType<typeof api>; // requester (no approver role)
  let R2: ReturnType<typeof api>; // a peer of the requester
  let BMX: ReturnType<typeof api>; // branch manager: approver, extends alone
  let ZH: ReturnType<typeof api>; // zonal head of the zone + approve_variance
  let FAR: ReturnType<typeof api>; // zonal head of another zone
  let ADM: ReturnType<typeof api>;
  let EX: ReturnType<typeof api>;
  let reqUserId: string;
  let clientId: string;
  let routeId: string;
  let typeId: string;
  let brokerId: string;
  let demoVendorId: string;
  const made = {
    placements: [] as string[],
    enquiries: [] as string[],
    users: [] as string[],
    employees: [] as string[],
    designations: [] as string[],
  };

  function api(s: Session) {
    return {
      get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
      post: (p: string) =>
        request(app.getHttpServer())
          .post(`/api/v1${p}`)
          .set(bearer(s))
          .set('Idempotency-Key', randomUUID()),
      patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
      del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
    };
  }

  const staff = async (
    name: string,
    levelRank: number,
    roles: string[],
    scopeType: 'ZONE' | 'BRANCH',
    where: 'mum' | 'other',
  ) => {
    const exe = await prisma.employee.findUniqueOrThrow({ where: { email: EXEC.identifier } });
    const mum = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const branch =
      where === 'mum'
        ? mum
        : await prisma.branch.findFirstOrThrow({
            where: { zoneId: { not: mum.zoneId }, isActive: true },
          });
    const level = await prisma.level.findFirstOrThrow({ where: { rank: levelRank } });
    const sfx = randomBytes(4).toString('hex');
    const d = await prisma.designation.create({
      data: { name: `E2E ${name} ${sfx}`, levelId: level.id, verticalId: exe.verticalId },
    });
    made.designations.push(d.id);
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: d.id,
        homeBranchId: branch.id,
        scopeType,
        scopeId: scopeType === 'ZONE' ? branch.zoneId : branch.id,
      },
    });
    made.employees.push(emp.id);
    const rows = await prisma.role.findMany({ where: { code: { in: roles } } });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: rows.map((r) => ({ roleId: r.id })) },
      },
    });
    made.users.push(u.id);
    return {
      session: await login(app, { identifier: emp.email as string, password: TEST_PASSWORD }),
      userId: u.id,
    };
  };

  const placement = async (opts: { deadlineH?: number } = {}) => {
    const res = await BMX.post('/placements')
      .send({ clientId, routeId, vehicleTypeId: typeId, qtyRequired: 2, loadingAt: hours(72) })
      .expect(201);
    const id = res.body.id as string;
    made.placements.push(id);
    await prisma.placement.update({
      where: { id },
      data: {
        status: 'POSTED',
        postedAt: new Date(),
        quoteDeadlineAt: new Date(hours(6)),
        deadlineAt: new Date(hours(opts.deadlineH ?? 12)),
        clientRatePaise: rup(30000),
      },
    });
    for (const vendorId of [demoVendorId, brokerId])
      await prisma.requirementRecipient.create({
        data: { placementId: id, kind: 'VENDOR', vendorId, channel: 'WHATSAPP' },
      });
    return res.body as { id: string; number: string };
  };

  const pending = async (who: typeof ZH, type?: string) =>
    (await who.get(`/approvals/pending${type ? `?type=${type}` : ''}`).expect(200)).body.data as {
      key: string;
      type: string;
      entityId: string;
      approvePath: string;
      rejectPath: string;
      reasonRequiredOnReject: boolean;
      title: string;
    }[];

  const inbox = (userId: string, type: string) =>
    prisma.notification.findMany({ where: { userId, type } });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    ADM = api(await login(app, ADMIN));
    BMX = api(await login(app, BM));
    EX = api(await login(app, EXEC));
    const execEmp = await prisma.employee.findUniqueOrThrow({ where: { email: EXEC.identifier } });
    const execLevel = await prisma.designation.findUniqueOrThrow({
      where: { id: execEmp.designationId },
      include: { level: true },
    });
    // test roles: a requester who can post, extend and select but holds no approver role / approve_variance
    const perms = await prisma.permission.findMany({
      where: {
        code: {
          in: [
            'placements.create',
            'placements.view',
            'enquiries.view',
            'enquiries.create',
            'enquiries.post',
            'quotes.select',
            'quotes.view_all',
            'quotes.assist',
          ],
        },
      },
    });
    await prisma.role.deleteMany({ where: { code: { in: ['T_APR_REQ', 'T_APR_VAR'] } } });
    await prisma.role.create({
      data: {
        code: 'T_APR_REQ',
        name: 'e2e approval requester',
        dataScope: 'BRANCH',
        isSystem: false,
        rolePermissions: { create: perms.map((p) => ({ permissionId: p.id })) },
      },
    });
    const varPerms = await prisma.permission.findMany({
      where: {
        code: {
          in: ['quotes.approve_variance', 'quotes.view_all', 'placements.view', 'enquiries.view'],
        },
      },
    });
    await prisma.role.create({
      data: {
        code: 'T_APR_VAR',
        name: 'e2e variance approver',
        dataScope: 'ZONE',
        isSystem: false,
        rolePermissions: { create: varPerms.map((p) => ({ permissionId: p.id })) },
      },
    });
    const r = await staff('E2E Requester', execLevel.level.rank, ['T_APR_REQ'], 'BRANCH', 'mum');
    R = api(r.session);
    reqUserId = r.userId;
    R2 = api(
      (await staff('E2E Peer', execLevel.level.rank, ['T_APR_REQ'], 'BRANCH', 'mum')).session,
    );
    ZH = api((await staff('E2E ZH', 6, ['ZONAL_HEAD', 'T_APR_VAR'], 'ZONE', 'mum')).session);
    FAR = api((await staff('E2E Far ZH', 6, ['ZONAL_HEAD', 'T_APR_VAR'], 'ZONE', 'other')).session);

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
    demoVendorId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'DEMO-V1' } })).id;
    brokerId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'SV-BRK-1' } })).id;
  });

  afterAll(async () => {
    await ADM.del('/settings/quote.costlierSelectionVariancePct').catch(() => undefined);
    await ADM.del('/settings/quote.lastPlacedCheck').catch(() => undefined);
    const ids = { in: made.placements };
    try {
      await prisma.approvalRequest.deleteMany({
        where: { requestedById: { in: made.employees } },
      });
      await prisma.rateHistory.deleteMany({ where: { placementId: ids } });
      await prisma.placementAllocation.deleteMany({ where: { placementId: ids } });
      await prisma.quote.deleteMany({ where: { placementId: ids } });
      await prisma.requirementRecipient.deleteMany({ where: { placementId: ids } });
      await prisma.placement.deleteMany({ where: { id: ids } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.notification
      .deleteMany({ where: { userId: { in: made.users } } })
      .catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await prisma.designation
      .deleteMany({ where: { id: { in: made.designations } } })
      .catch(() => undefined);
    await prisma.role
      .deleteMany({ where: { code: { in: ['T_APR_REQ', 'T_APR_VAR'] } } })
      .catch(() => undefined);
    await app.close();
  });

  describe('placement deadline extension', () => {
    it('within the limit anyone may extend; an approver extends beyond it alone', async () => {
      const p = await placement();
      const a = await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(13), reason: 'Customer asked for an hour' })
        .expect(200);
      expect(a.body.approvalPending).toBeUndefined();
      const b = await BMX.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(40), reason: 'Customer moved loading' })
        .expect(200);
      expect(b.body.approvalPending).toBeUndefined();
      expect(await prisma.approvalRequest.count({ where: { entityId: p.id } })).toBe(0);
    });

    it('beyond the limit a non-approver raises a request: reason mandatory, one open request, deadline unchanged', async () => {
      const p = await placement();
      const before = (await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).deadlineAt;
      await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(30), reason: '' })
        .expect(422);
      const res = await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(30), reason: 'Vehicle search needs a full day' })
        .expect(200);
      expect(res.body).toMatchObject({ approvalPending: true, approvalId: expect.any(String) });
      expect(
        (await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).deadlineAt,
      ).toEqual(before);
      const dup = await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(31), reason: 'Again please' })
        .expect(409);
      expect(dup.body.code).toBe('APPROVAL_PENDING');
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'ApprovalRequest', entityId: res.body.approvalId, action: 'CREATE' },
      });
      expect(audit).toBeTruthy();
      const mine = await R.get('/approvals/mine').expect(200);
      expect(mine.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: res.body.approvalId, status: 'PENDING' }),
        ]),
      );
    });

    it('lists it for approvers in scope only; rank, self and scope rules decide who may act; approval applies it', async () => {
      const p = await placement();
      const res = await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(30), reason: 'Vehicle search needs a full day' })
        .expect(200);
      const id = res.body.approvalId as string;

      const item = (await pending(ZH, 'DEADLINE_EXTENSION')).find((i) => i.entityId === id);
      expect(item).toMatchObject({
        type: 'DEADLINE_EXTENSION',
        approvePath: `/approvals/${id}/approve`,
        rejectPath: `/approvals/${id}/reject`,
        reasonRequiredOnReject: false,
        title: p.number,
      });
      expect((await pending(BMX)).some((i) => i.entityId === id)).toBe(true);
      // the zone of another zonal head: invisible in the list and 404 on the decision
      expect((await pending(FAR)).some((i) => i.entityId === id)).toBe(false);
      await FAR.post(`/approvals/${id}/approve`).send({}).expect(404);
      // the requester and a peer may not decide (no approver role); the requester is never in the list
      await R.get('/approvals/pending').expect(403);
      await R.post(`/approvals/${id}/approve`).send({}).expect(403);
      await R2.post(`/approvals/${id}/approve`).send({}).expect(403);
      expect(
        (await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).deadlineAt.getTime(),
      ).toBeLessThan(Date.now() + 13 * 3_600_000);

      const ok = await ZH.post(`/approvals/${id}/approve`).send({ note: 'Fine' }).expect(200);
      expect(ok.body.status).toBe('APPROVED');
      const after = await prisma.placement.findUniqueOrThrow({ where: { id: p.id } });
      expect(after.deadlineAt.getTime()).toBeGreaterThan(Date.now() + 29 * 3_600_000);
      expect((await pending(ZH)).some((i) => i.entityId === id)).toBe(false);
      // a decided request cannot be decided again
      await ZH.post(`/approvals/${id}/approve`).send({}).expect(422);
      // audited and the requester is told
      expect(
        await prisma.auditLog.count({
          where: { entity: 'ApprovalRequest', entityId: id, action: 'APPROVE' },
        }),
      ).toBe(1);
      expect(
        await prisma.auditLog.count({
          where: { entity: 'Placement', entityId: p.id, reason: 'Vehicle search needs a full day' },
        }),
      ).toBeGreaterThanOrEqual(1);
      const told = await inbox(reqUserId, 'approval.decided');
      expect(told.some((n) => n.titleKey === 'notif.approval.approved.title')).toBe(true);
    });

    it('a rejection leaves the deadline alone and tells the requester; the requester may withdraw an open request', async () => {
      const p = await placement();
      const before = (await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).deadlineAt;
      const res = await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(30), reason: 'Vehicle search needs a full day' })
        .expect(200);
      const id = res.body.approvalId as string;
      await ZH.post(`/approvals/${id}/reject`).send({ note: 'Not justified' }).expect(200);
      expect(
        (await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).deadlineAt,
      ).toEqual(before);
      expect(
        (await inbox(reqUserId, 'approval.decided')).some(
          (n) => n.titleKey === 'notif.approval.rejected.title',
        ),
      ).toBe(true);
      expect(
        await prisma.auditLog.count({
          where: { entity: 'ApprovalRequest', entityId: id, action: 'REJECT' },
        }),
      ).toBe(1);
      const again = await R.post(`/placements/${p.id}/extend-deadline`)
        .send({ deadlineAt: hours(30), reason: 'Second attempt after the call' })
        .expect(200);
      await R2.post(`/approvals/${again.body.approvalId}/cancel`).expect(404);
      await R.post(`/approvals/${again.body.approvalId}/cancel`).expect(200);
      const row = await prisma.approvalRequest.findUniqueOrThrow({
        where: { id: again.body.approvalId },
      });
      expect(row.status).toBe('CANCELLED');
    });
  });

  describe('enquiry deadline extension', () => {
    it('beyond the limit needs approval and is applied on approve', async () => {
      const when = new Date(Date.now() + 5 * 86_400_000);
      const created = await R.post('/enquiries')
        .send({
          type: 'SINGLE',
          clientId,
          lines: [
            {
              routeId,
              vehicleTypeId: typeId,
              qty: 1,
              loadingAt: when.toISOString(),
            },
          ],
        })
        .expect(201);
      made.enquiries.push(created.body.id);
      await R.post(`/enquiries/${created.body.id}/post`)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'e2e setup' })
        .expect(200);
      const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: created.body.id } });
      const far = new Date((e.quoteDeadlineAt as Date).getTime() + 3 * 86_400_000).toISOString();
      const res = await R.post(`/enquiries/${e.id}/extend-deadline`)
        .send({ quoteDeadlineAt: far, reason: 'Customer is travelling' })
        .expect(200);
      expect(res.body.approvalPending).toBe(true);
      const item = (await pending(ZH, 'DEADLINE_EXTENSION')).find(
        (i) => i.entityId === res.body.approvalId,
      );
      expect(item?.title).toBe(e.number);
      await ZH.post(`/approvals/${res.body.approvalId}/approve`).send({}).expect(200);
      const after = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } });
      expect(after.quoteDeadlineAt?.toISOString()).toBe(far);
    });
  });

  describe('costlier quote selection', () => {
    const quote = async (placementId: string, vendorId: string, rupees: number) =>
      (
        await EX.post('/quotes/assisted')
          .send({ placementId, vendorId, ratePaise: rup(rupees), source: 'PHONE' })
          .expect(201)
      ).body.quote.id as string;

    beforeAll(async () => {
      await ADM.patch('/settings/quote.costlierSelectionVariancePct')
        .send({ value: 10, reason: 'e2e' })
        .expect(200);
      // these cases cover the cheapest-quote check only; the last-placed check has its own block below
      await ADM.patch('/settings/quote.lastPlacedCheck')
        .send({ value: false, reason: 'e2e' })
        .expect(200);
    });

    it('the cheapest, or a quote within the variance, is selected without approval', async () => {
      const p = await placement();
      const cheap = await quote(p.id, brokerId, 20000);
      await quote(p.id, demoVendorId, 21000); // +5%: within 10%
      const ok = await R.post(`/quotes/${cheap}/select`).send({ qty: 1 }).expect(200);
      expect(ok.body.quote.status).toBe('SELECTED');
    });

    it('a costlier quote needs a reason and approval; rejection needs a reason and keeps the quote open', async () => {
      const p = await placement();
      await quote(p.id, brokerId, 20000);
      const dear = await quote(p.id, demoVendorId, 26000); // +30%
      await R.post(`/quotes/${dear}/select`).send({ qty: 1 }).expect(422);
      const res = await R.post(`/quotes/${dear}/select`)
        .send({ qty: 1, remarks: 'Only vendor with a covered body today' })
        .expect(200);
      expect(res.body).toMatchObject({ approvalPending: true, approvalId: expect.any(String) });
      expect((await prisma.quote.findUniqueOrThrow({ where: { id: dear } })).status).toBe(
        'SUBMITTED',
      );
      expect(await prisma.placementAllocation.count({ where: { quoteId: dear } })).toBe(0);
      const id = res.body.approvalId as string;
      await R.post(`/quotes/${dear}/select`)
        .send({ qty: 1, remarks: 'Trying again anyway' })
        .expect(409);

      const item = (await pending(ZH, 'COSTLIER_SELECTION')).find((i) => i.entityId === id);
      expect(item).toMatchObject({
        reasonRequiredOnReject: true,
        rejectPath: `/approvals/${id}/reject`,
      });
      expect((await pending(FAR)).some((i) => i.entityId === id)).toBe(false);
      await FAR.post(`/approvals/${id}/reject`).send({ note: 'No access to it' }).expect(404);
      // the broker-level manager has no approve_variance: not an approver for this kind
      await R2.post(`/approvals/${id}/approve`).send({}).expect(403);

      await ZH.post(`/approvals/${id}/reject`).send({}).expect(422);
      await ZH.post(`/approvals/${id}/reject`).send({ note: 'Take the cheaper quote' }).expect(200);
      expect((await prisma.quote.findUniqueOrThrow({ where: { id: dear } })).status).toBe(
        'SUBMITTED',
      );
      expect(
        (await inbox(reqUserId, 'approval.decided')).some(
          (n) => n.titleKey === 'notif.approval.rejected.title',
        ),
      ).toBe(true);
    });

    it('an approval selects the quote as the approver and is audited; a holder of approve_variance proceeds at once', async () => {
      const p = await placement();
      await quote(p.id, brokerId, 20000);
      const dear = await quote(p.id, demoVendorId, 26000);
      const res = await R.post(`/quotes/${dear}/select`)
        .send({ qty: 1, remarks: 'Only vendor with a covered body today' })
        .expect(200);
      await ZH.post(`/approvals/${res.body.approvalId}/approve`).send({ note: 'OK' }).expect(200);
      expect((await prisma.quote.findUniqueOrThrow({ where: { id: dear } })).status).toBe(
        'SELECTED',
      );
      expect(await prisma.placementAllocation.count({ where: { quoteId: dear } })).toBe(1);
      expect(
        await prisma.auditLog.count({
          where: {
            entity: 'Quote',
            entityId: dear,
            after: { path: ['action'], equals: 'select_costlier' },
          },
        }),
      ).toBeGreaterThanOrEqual(1);

      const q2 = await placement();
      await quote(q2.id, brokerId, 20000);
      const dear2 = await quote(q2.id, demoVendorId, 26000);
      await ZH.post(`/quotes/${dear2}/select`).send({ qty: 1 }).expect(422); // reason still mandatory
      const direct = await ZH.post(`/quotes/${dear2}/select`)
        .send({ qty: 1, remarks: 'Customer insisted on this vendor' })
        .expect(200);
      expect(direct.body.quote.status).toBe('SELECTED');
      expect(direct.body.approvalPending).toBeUndefined();
    });

    it('with the setting off (default) nothing needs approval', async () => {
      await ADM.patch('/settings/quote.costlierSelectionVariancePct')
        .send({ value: 0, reason: 'e2e' })
        .expect(200);
      const p = await placement();
      await quote(p.id, brokerId, 20000);
      const dear = await quote(p.id, demoVendorId, 40000);
      const ok = await R.post(`/quotes/${dear}/select`).send({ qty: 1 }).expect(200);
      expect(ok.body.quote.status).toBe('SELECTED');
    });
  });

  describe('return-load suggestions (D-115)', () => {
    let backRouteId: string;
    let backTransit: number | null = null;
    let createdBackRoute = false;

    beforeAll(async () => {
      const fwd = await prisma.route.findUniqueOrThrow({ where: { id: routeId } });
      const back = await prisma.route.findUnique({
        where: {
          originId_destinationId: { originId: fwd.destinationId, destinationId: fwd.originId },
        },
      });
      if (back) {
        backRouteId = back.id;
        backTransit = back.transitDays;
        await prisma.route.update({ where: { id: back.id }, data: { transitDays: 2 } });
      } else {
        createdBackRoute = true;
        backRouteId = (
          await prisma.route.create({
            data: { originId: fwd.destinationId, destinationId: fwd.originId, transitDays: 2 },
          })
        ).id;
      }
    });

    afterAll(async () => {
      if (createdBackRoute)
        await prisma.route.delete({ where: { id: backRouteId } }).catch(() => undefined);
      else
        await prisma.route.update({
          where: { id: backRouteId },
          data: { transitDays: backTransit },
        });
    });

    it('offers a vehicle arriving at the origin, and drops it once it is booked from there', async () => {
      const vehicle = await prisma.vehicle.findFirstOrThrow({
        where: { ownerVendorId: { not: null }, isOwnFleet: false, deletedAt: null },
      });
      const allocate = (placementId: string) =>
        prisma.placementAllocation.create({
          data: {
            placementId,
            lineNo: 1,
            source: 'OWNER',
            vendorId: vehicle.ownerVendorId,
            vehicleId: vehicle.id,
            status: 'CONFIRMED',
            confirmedAt: new Date(),
          },
        });
      const target = await placement();
      const t = await prisma.placement.findUniqueOrThrow({ where: { id: target.id } });
      // a trip on the return route loading 2 days before: it reaches the target origin on its loading day
      const running = await placement();
      await prisma.placement.update({
        where: { id: running.id },
        data: {
          routeId: backRouteId,
          loadingAt: new Date(t.loadingAt.getTime() - 2 * 86_400_000),
        },
      });
      await allocate(running.id);

      const first = await BMX.get(`/placements/${target.id}/return-vehicles`).expect(200);
      expect(first.body.data.map((r: { vehicleId: string }) => r.vehicleId)).toContain(vehicle.id);

      // the same truck is then confirmed on another load out of the origin that day
      const other = await placement();
      await allocate(other.id);
      const after = await BMX.get(`/placements/${target.id}/return-vehicles`).expect(200);
      expect(after.body.data.map((r: { vehicleId: string }) => r.vehicleId)).not.toContain(
        vehicle.id,
      );
    });
  });

  describe('quote above the last placed rate (D-115)', () => {
    const quote = async (placementId: string, vendorId: string, rupees: number) =>
      (
        await EX.post('/quotes/assisted')
          .send({ placementId, vendorId, ratePaise: rup(rupees), source: 'PHONE' })
          .expect(201)
      ).body.quote.id as string;
    const rates: { id: string; placedAt: Date }[] = [];

    beforeAll(async () => {
      await ADM.patch('/settings/quote.costlierSelectionVariancePct')
        .send({ value: 0, reason: 'e2e' })
        .expect(200);
      await ADM.patch('/settings/quote.lastPlacedCheck')
        .send({ value: true, reason: 'e2e' })
        .expect(200);
      const p = await placement();
      const { branchId } = await prisma.placement.findUniqueOrThrow({ where: { id: p.id } });
      // the newest placed FTL rate on this route and vehicle type: Rs 20,000
      rates.push(
        await prisma.rateHistory.create({
          data: {
            placedAt: new Date(Date.now() - 60_000),
            routeId,
            vehicleTypeId: typeId,
            branchId,
            ratePaise: BigInt(rup(20000)),
            sourceVehicle: 'BROKER',
          },
          select: { id: true, placedAt: true },
        }),
      );
    });

    afterAll(async () => {
      for (const r of rates)
        await prisma.rateHistory.deleteMany({ where: { id: r.id, placedAt: r.placedAt } });
    });

    it('a higher quote needs a reason; a lower one goes through', async () => {
      const p = await placement();
      const dear = await quote(p.id, demoVendorId, 20500);
      const cheap = await quote(p.id, brokerId, 18000);
      await R.post(`/quotes/${dear}/select`).send({ qty: 1 }).expect(422);
      const ok = await R.post(`/quotes/${cheap}/select`).send({ qty: 1 }).expect(200);
      expect(ok.body.quote.status).toBe('SELECTED');
    });

    it('with a reason it goes for approval carrying the last placed figures', async () => {
      const p = await placement();
      const dear = await quote(p.id, demoVendorId, 20500);
      const res = await R.post(`/quotes/${dear}/select`)
        .send({ qty: 1, remarks: 'Rates went up this week' })
        .expect(200);
      expect(res.body).toMatchObject({ approvalPending: true });
      const req = await prisma.approvalRequest.findUniqueOrThrow({
        where: { id: res.body.approvalId as string },
      });
      expect(req.payload).toMatchObject({
        basis: 'LAST_PLACED',
        lastPlacedPaise: rup(20000),
        lastPlacedVariancePct: 2.5,
      });
    });
  });
});
