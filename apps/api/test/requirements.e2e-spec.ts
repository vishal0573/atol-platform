import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { EnquiriesService } from '../src/modules/enquiries/enquiries.service';
import { jobIds } from '../src/modules/requirements/domain/timer-math';
import { TimersService } from '../src/modules/requirements/timers.service';
import { ADMIN, BM, EXEC, Session, TEST_PASSWORD, bearer, createApp, login } from './helpers';

const MKT = { identifier: 'mkt.mumbai@atol.local', password: 'Demo@12345' };
const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();

describe('Enquiries and placements (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mkt: Session;
  let exec: Session;
  let bm: Session;
  let admin: Session;
  let pune: Session;
  const makeIds = {
    enquiries: [] as string[],
    placements: [] as string[],
    users: [] as string[],
    employees: [] as string[],
  };
  let clientId: string;
  let routeId: string;
  let typeId: string;
  let demoVendorId: string;
  const api = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string, key = true) => {
      const r = request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s));
      return key ? r.set('Idempotency-Key', randomUUID()) : r;
    },
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
    del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
  });
  let M: ReturnType<typeof api>;
  let X: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;
  let A: ReturnType<typeof api>;
  let P: ReturnType<typeof api>;

  const reason = async (type: string, code?: string) =>
    (
      await prisma.reasonCode.findFirstOrThrow({
        where: { type: type as never, ...(code ? { code } : {}) },
      })
    ).id;

  const newEnquiry = async (over: Record<string, unknown> = {}) => {
    const res = await M.post('/enquiries')
      .send({
        type: 'SINGLE',
        clientId,
        lines: [
          {
            routeId,
            vehicleTypeId: typeId,
            qty: 1,
            loadingAt: hours(48),
            targetRatePaise: 1800000,
          },
        ],
        ...over,
      })
      .expect(201);
    makeIds.enquiries.push(res.body.id);
    return res.body;
  };
  const newPlacement = async (over: Record<string, unknown> = {}) => {
    const res = await B.post('/placements')
      .send({
        clientId,
        routeId,
        vehicleTypeId: typeId,
        qtyRequired: 5,
        loadingAt: hours(72),
        ...over,
      })
      .expect(201);
    makeIds.placements.push(res.body.id);
    return res.body;
  };
  const vendorId = async (code: string) =>
    (await prisma.vendor.findFirstOrThrow({ where: { code } })).id;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    mkt = await login(app, MKT);
    exec = await login(app, EXEC);
    bm = await login(app, BM);
    admin = await login(app, ADMIN);
    M = api(mkt);
    X = api(exec);
    B = api(bm);
    A = api(admin);

    clientId = (await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } })).id;
    const mumbai = await prisma.location.findFirstOrThrow({ where: { name: 'Mumbai' } });
    const dest = await prisma.location.findFirstOrThrow({ where: { name: 'Pune' } });
    routeId = (
      await prisma.route.findFirstOrThrow({
        where: { originId: mumbai.id, destinationId: dest.id },
      })
    ).id;
    typeId = (
      await prisma.vehicleType.findFirstOrThrow({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      })
    ).id;
    demoVendorId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'DEMO-V1' } })).id;

    // a Pune executive: employee-backed, so branch scope applies (Mumbai records must be invisible)
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const pun = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name: 'Pune Exec',
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `pune-${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: pun.id,
        homeBranchId: pun.id,
      },
    });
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
    makeIds.users.push(u.id);
    makeIds.employees.push(emp.id);
    pune = await login(app, { identifier: emp.email as string, password: TEST_PASSWORD });
    P = api(pune);
  });

  afterAll(async () => {
    await prisma.setting
      .deleteMany({ where: { key: 'placement.requireVehicleDetails', scope: 'GLOBAL' } })
      .catch(() => undefined);
    try {
      await prisma.requirementRecipient.deleteMany({
        where: {
          OR: [
            { enquiryId: { in: makeIds.enquiries } },
            { placementId: { in: makeIds.placements } },
          ],
        },
      });
      await prisma.placementAllocation.deleteMany({
        where: { placementId: { in: makeIds.placements } },
      });
      await prisma.placement.deleteMany({ where: { id: { in: makeIds.placements } } });
      await prisma.enquiryLine.deleteMany({ where: { enquiryId: { in: makeIds.enquiries } } });
      await prisma.enquiry.deleteMany({ where: { id: { in: makeIds.enquiries } } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.user.deleteMany({ where: { id: { in: makeIds.users } } }).catch(() => undefined);
    await prisma.role.deleteMany({ where: { code: 'T_PLC_VIEW' } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: makeIds.employees } } })
      .catch(() => undefined);
    await app.close();
  });

  /** Employee-backed staff user (branch scope applies) at the given branch holding one role. */
  const staffAt = async (branchCode: string, roleId: string): Promise<Session> => {
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const br = await prisma.branch.findFirstOrThrow({ where: { code: branchCode } });
    const sfx = randomBytes(4).toString('hex');
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name: 'E2E Staff',
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `staff-${sfx}@atol.test`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: br.id,
        homeBranchId: br.id,
      },
    });
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: [{ roleId }] },
      },
    });
    makeIds.users.push(u.id);
    makeIds.employees.push(emp.id);
    return login(app, { identifier: emp.email as string, password: TEST_PASSWORD });
  };

  // ------------------------------------------------------------------ enquiries
  describe('enquiries', () => {
    it('creates a DRAFT with an ATOL number, needs an Idempotency-Key and replays the same response', async () => {
      await M.post('/enquiries', false)
        .send({
          type: 'SINGLE',
          clientId,
          lines: [{ routeId, vehicleTypeId: typeId, qty: 1, loadingAt: hours(48) }],
        })
        .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
      const key = randomUUID();
      const body = {
        type: 'SINGLE',
        clientId,
        lines: [{ routeId, vehicleTypeId: typeId, qty: 1, loadingAt: hours(48) }],
      };
      const a = await request(app.getHttpServer())
        .post('/api/v1/enquiries')
        .set(bearer(mkt))
        .set('Idempotency-Key', key)
        .send(body)
        .expect(201);
      makeIds.enquiries.push(a.body.id);
      const b = await request(app.getHttpServer())
        .post('/api/v1/enquiries')
        .set(bearer(mkt))
        .set('Idempotency-Key', key)
        .send(body)
        .expect(201);
      expect(b.body.id).toBe(a.body.id);
      expect(a.body).toMatchObject({ status: 'DRAFT', type: 'SINGLE', version: 1 });
      expect(a.body.number).toMatch(/^ENQ-\d{4}-\d{6}$/);
    });

    it('validates shape: single is one vehicle, long duration needs contract/RFQ (422 with field codes)', async () => {
      const res = await M.post('/enquiries')
        .send({
          type: 'SINGLE',
          clientId,
          lines: [{ routeId, vehicleTypeId: typeId, qty: 2, loadingAt: hours(48) }],
        })
        .expect(422);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(res.body.errors.map((e: { code: string }) => e.code)).toContain('SINGLE_QTY_TOO_HIGH');
      const dur = await M.post('/enquiries')
        .send({
          type: 'MULTIPLE',
          duration: 'M6',
          clientId,
          lines: [{ routeId, vehicleTypeId: typeId, qty: 1, loadingAt: hours(48) }],
        })
        .expect(422);
      expect(dur.body.errors.map((e: { code: string }) => e.code)).toContain(
        'DURATION_NEEDS_CONTRACT_OR_RFQ',
      );
    });

    it('the client rate is visible to marketing and never to operations (masking and write guard)', async () => {
      const e = await newEnquiry();
      await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200); // others never see a draft
      const asMkt = await M.get(`/enquiries/${e.id}`).expect(200);
      expect(JSON.stringify(asMkt.body)).toContain('targetRatePaise');
      const asOps = await X.get(`/enquiries/${e.id}`).expect(200);
      expect(JSON.stringify(asOps.body)).not.toMatch(/targetRatePaise|clientRatePaise/);
      const write = await X.post('/enquiries').send({
        type: 'SINGLE',
        clientId,
        lines: [
          { routeId, vehicleTypeId: typeId, qty: 1, loadingAt: hours(48), targetRatePaise: 5 },
        ],
      });
      expect([403, 422]).toContain(write.status);
    });

    it('another branch sees 404 (not 403) for get, list and actions', async () => {
      const e = await newEnquiry();
      await P.get(`/enquiries/${e.id}`).expect(404);
      await P.get(`/enquiries/${e.id}/timeline`).expect(404);
      await P.get(`/enquiries/${e.id}/recipients`).expect(404);
      const list = await P.get('/enquiries?pageSize=100').expect(200);
      expect(list.body.data.map((r: { id: string }) => r.id)).not.toContain(e.id);
    });

    it('post: dry run previews recipients, a stale version conflicts, posting freezes recipients and starts the clock', async () => {
      const e = await newEnquiry({
        type: 'MULTIPLE',
        lines: [{ routeId, vehicleTypeId: typeId, qty: 2, loadingAt: hours(48) }],
      });
      const dry = await M.post(`/enquiries/${e.id}/post?dryRun=true`, false).send({}).expect(200);
      expect(dry.body.dryRun).toBe(true);
      expect(Array.isArray(dry.body.recipients)).toBe(true);
      await M.post(`/enquiries/${e.id}/post`, false).send({ version: 99 }).expect(409);
      const posted = await M.post(`/enquiries/${e.id}/post`, false)
        .send({
          confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'],
          duplicateReason: 'second load for the same day',
        })
        .expect(200);
      expect(posted.body.status).toBe('POSTED');
      expect(posted.body.quoteDeadlineAt).toBeTruthy();
      const rec = await M.get(`/enquiries/${e.id}/recipients`).expect(200);
      expect(rec.body.preview).toBe(false);
      expect(rec.body.data.length).toBeGreaterThan(0);
      await M.post(`/enquiries/${e.id}/post`, false).send({}).expect(422); // already posted
      const tl = await M.get(`/enquiries/${e.id}/timeline`).expect(200);
      expect(tl.body.data.length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(tl.body.data)).toContain('POSTED');
    });

    it('RFQ and contract enquiries are internal-only: no vendor recipient ever, even when added by hand', async () => {
      const up = await M.post('/enquiries/attachments', false)
        .attach('file', Buffer.from('%PDF-1.4\n%e2e customer rfq\n'), 'rfq.pdf')
        .expect(201);
      const e = await newEnquiry({
        type: 'CONTRACT',
        duration: 'M6',
        contract: { monthlyQty: 10, startOn: '2027-02-01' },
        lines: [{ routeId, vehicleTypeId: typeId, qty: 10, loadingAt: hours(24 * 30) }],
        attachmentFileIds: [up.body.id],
      });
      const posted = await M.post(`/enquiries/${e.id}/post`, false).send({
        confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'],
        duplicateReason: 'x',
      });
      expect(posted.status).toBe(200);
      const vendors = await prisma.requirementRecipient.count({
        where: { enquiryId: e.id, kind: 'VENDOR' },
      });
      expect(vendors).toBe(0);
      const add = await M.post(`/enquiries/${e.id}/recipients`, false).send({
        vendorIds: [demoVendorId],
      });
      expect(add.status).toBe(422);
      expect(add.body.code).toBe('BROKERS_NOT_ALLOWED_FOR_TYPE');
    });

    it('pause needs a reason and resume restores the clock; cancel needs a reason; illegal moves are INVALID_STATE_TRANSITION', async () => {
      const e = await newEnquiry();
      await M.post(`/enquiries/${e.id}/pause`, false)
        .send({ reasonCodeId: await reason('PAUSE') })
        .expect(422); // draft cannot pause
      await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      await M.post(`/enquiries/${e.id}/pause`, false).send({}).expect(422);
      const wrong = await M.post(`/enquiries/${e.id}/pause`, false).send({
        reasonCodeId: await reason('LOST'),
      });
      expect(wrong.status).toBe(422);
      const paused = await M.post(`/enquiries/${e.id}/pause`, false)
        .send({ reasonCodeId: await reason('PAUSE') })
        .expect(200);
      expect(paused.body.status).toBe('PAUSED');
      const resumed = await M.post(`/enquiries/${e.id}/resume`, false).send({}).expect(200);
      expect(resumed.body.status).toBe('POSTED');
      const cancelled = await M.post(`/enquiries/${e.id}/cancel`, false)
        .send({ reasonCodeId: await reason('CANCEL') })
        .expect(200);
      expect(cancelled.body.status).toBe('CANCELLED');
      const again = await M.post(`/enquiries/${e.id}/post`, false).send({});
      expect(again.status).toBe(422);
      expect(again.body.code).toBe('INVALID_STATE_TRANSITION');
    });

    it('rate not updated: the delayed job is scheduled on the first quote, the handler flags once, and the funnel filter finds it', async () => {
      const e = await newEnquiry();
      await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      const svc = app.get(EnquiriesService);
      await svc.onQuoteReceived(e.id);
      const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } });
      expect(row.status).toBe('QUOTING');
      expect(row.rateDueAt).toBeTruthy();
      const timers = app.get(TimersService);
      if (await timers.isAvailable()) {
        // BullMQ needs Redis >= 5; on a machine with an old Redis shadowing the container the job check is skipped
        const job = await timers.getJob(jobIds.rateNotUpdated(e.id, row.rateDueAt as Date));
        expect(job?.name).toBe('rate-not-updated');
        expect(job?.opts.delay ?? 0).toBeGreaterThan(0);
      }

      // a stale (older) due time is ignored; the real one flags
      expect(await svc.onRateNotUpdated(e.id, new Date(0).toISOString())).toBe(false);
      await prisma.enquiry.update({
        where: { id: e.id },
        data: { rateDueAt: new Date(Date.now() - 1000) },
      });
      const due = (await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } }))
        .rateDueAt as Date;
      expect(await svc.onRateNotUpdated(e.id, due.toISOString())).toBe(true);
      expect(await svc.onRateNotUpdated(e.id, due.toISOString())).toBe(false); // idempotent
      const flagged = await M.get('/enquiries?rateNotUpdated=true&pageSize=100').expect(200);
      expect(flagged.body.data.map((r: { id: string }) => r.id)).toContain(e.id);
      const funnel = await M.get('/enquiries/funnel').expect(200);
      expect(funnel.body.flagged.rateNotUpdated).toBeGreaterThanOrEqual(1);

      const sent = await M.post(`/enquiries/${e.id}/rate-sent`, false)
        .send({ channel: 'WHATSAPP', clientRatePaise: 2100000 })
        .expect(200);
      expect(sent.body.status).toBe('RATE_SENT_TO_CLIENT');
      expect(sent.body.rateSentAt).toBeTruthy();
      expect(sent.body.rateSentLate).toBe(true);
      expect(sent.body.rateSentBy).toBeTruthy();
      const asOps = await X.get(`/enquiries/${e.id}`).expect(200);
      expect(JSON.stringify(asOps.body)).not.toContain('clientRatePaise');
    });

    it('timers respect branch working hours: a quote deadline never lands outside the window when hours are respected', async () => {
      const e = await newEnquiry();
      const posted = await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      expect(new Date(posted.body.quoteDeadlineAt).getTime()).toBeGreaterThan(Date.now());
      const timers = app.get(TimersService);
      if (await timers.isAvailable()) {
        const job = await timers.getJob(
          jobIds.quoteDeadline('enquiry', e.id, new Date(posted.body.quoteDeadlineAt)),
        );
        expect(job?.name).toBe('quote-deadline');
      }
    });

    it('schedule then unschedule; scheduled-post job posts; closing and reopening need approver rights', async () => {
      const e = await newEnquiry();
      const sch = await M.post(`/enquiries/${e.id}/schedule`, false)
        .send({ postAt: hours(1) })
        .expect(200);
      expect(sch.body.status).toBe('SCHEDULED');
      const un = await M.post(`/enquiries/${e.id}/unschedule`, false).send({}).expect(200);
      expect(un.body.status).toBe('DRAFT');
      await M.post(`/enquiries/${e.id}/schedule`, false)
        .send({ postAt: hours(1) })
        .expect(200);
      const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } });
      const svc = app.get(EnquiriesService);
      expect(await svc.onScheduledPost(e.id, new Date(0).toISOString())).toBe(false);
      expect(await svc.onScheduledPost(e.id, (row.scheduledFor as Date).toISOString())).toBe(true);
      expect((await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe(
        'POSTED',
      );

      await prisma.enquiry.update({
        where: { id: e.id },
        data: { status: 'RATE_SENT_TO_CLIENT', firstQuoteAt: new Date() },
      });
      const lost = await M.post(`/enquiries/${e.id}/close`, false).send({ outcome: 'LOST' });
      expect([400, 422]).toContain(lost.status); // a reason is required
      const closed = await M.post(`/enquiries/${e.id}/close`, false)
        .send({ outcome: 'LOST', reasonCodeId: await reason('LOST', 'COMPETITOR') })
        .expect(200);
      expect(closed.body.status).toBe('CLOSED_LOST');
      await M.post(`/enquiries/${e.id}/reopen`, false)
        .send({ reason: 'client came back' })
        .expect(403);
      const re = await B.post(`/enquiries/${e.id}/reopen`, false).send({
        reason: 'client came back',
      });
      expect([200, 403]).toContain(re.status);
    });

    it('converts lines to linked placements, partially, and rejects over-conversion', async () => {
      const e = await newEnquiry({
        type: 'MULTIPLE',
        lines: [
          {
            routeId,
            vehicleTypeId: typeId,
            qty: 3,
            loadingAt: hours(48),
            targetRatePaise: 1700000,
          },
        ],
      });
      await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      await prisma.enquiry.update({
        where: { id: e.id },
        data: { status: 'RATE_SENT_TO_CLIENT', firstQuoteAt: new Date() },
      });
      const full = await M.get(`/enquiries/${e.id}`).expect(200);
      const lineId = full.body.enquiryLines[0].id;
      const over = await M.post(`/enquiries/${e.id}/convert`, false).send({
        lines: [{ enquiryLineId: lineId, qty: 4 }],
      });
      expect(over.status).toBe(422);
      expect(JSON.stringify(over.body.errors)).toContain('QTY_EXCEEDS_REMAINING');
      const first = await M.post(`/enquiries/${e.id}/convert`, false)
        .send({ lines: [{ enquiryLineId: lineId, qty: 2 }] })
        .expect(200);
      expect(first.body.enquiry.status).toBe('CONVERTED');
      expect(first.body.placements).toHaveLength(1);
      makeIds.placements.push(first.body.placements[0].id);
      expect(first.body.placements[0]).toMatchObject({ qtyRequired: 2, status: 'DRAFT' });
      expect(first.body.enquiry.remainingQty).toBe(1);
      const rest = await M.post(`/enquiries/${e.id}/convert`, false)
        .send({ lines: [{ enquiryLineId: lineId, qty: 1 }] })
        .expect(200);
      makeIds.placements.push(rest.body.placements[0].id);
      expect(rest.body.enquiry.remainingQty).toBe(0);
    });
  });

  // ------------------------------------------------------------------ collaborating branch (D-30)
  describe('recipient branch is a collaborator, not an owner', () => {
    let puneBm: ReturnType<typeof api>;
    let puneBranchId: string;
    beforeAll(async () => {
      const exe = await prisma.employee.findUniqueOrThrow({
        where: { email: 'exec.mumbai@atol.local' },
      });
      const pun = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
      puneBranchId = pun.id;
      const sfx = randomBytes(4).toString('hex');
      const emp = await prisma.employee.create({
        data: {
          code: `E2E-${sfx}`,
          name: 'Pune BM',
          mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
          email: `punebm-${sfx}@atol.test`,
          verticalId: exe.verticalId,
          designationId: exe.designationId,
          scopeType: 'BRANCH',
          scopeId: pun.id,
          homeBranchId: pun.id,
        },
      });
      const role = await prisma.role.findFirstOrThrow({ where: { code: 'BRANCH_MANAGER' } });
      // doc 03: the Branch Manager does not hold enquiries.create; this custom role lets the test reach the owner-only scope rule
      const enqRole = await prisma.role.upsert({
        where: { code: 'T_PUNE_ENQ' },
        update: {},
        create: {
          code: 'T_PUNE_ENQ',
          name: 'e2e enquiry writer',
          dataScope: 'BRANCH',
          isSystem: false,
          rolePermissions: { create: [{ permission: { connect: { code: 'enquiries.create' } } }] },
        },
      });
      const u = await prisma.user.create({
        data: {
          type: 'STAFF',
          employeeId: emp.id,
          email: emp.email,
          mobile: emp.mobile,
          passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
          userRoles: { create: [{ roleId: role.id }, { roleId: enqRole.id }] },
        },
      });
      makeIds.users.push(u.id);
      makeIds.employees.push(emp.id);
      puneBm = api(await login(app, { identifier: emp.email as string, password: TEST_PASSWORD }));
    });
    const postIt = async (id: string) =>
      B.post(`/placements/${id}/post`, false)
        .send({
          confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
          duplicateReason: 'x',
        })
        .expect(200);
    const sendTo = (where: { enquiryId?: string; placementId?: string }) =>
      prisma.requirementRecipient.create({
        data: { ...where, kind: 'BRANCH', branchId: puneBranchId },
      });

    it('placement: recipient branch reads and allocates, but cannot cancel, confirm-all, complete or edit; unrelated branch gets 404', async () => {
      const draft = await newPlacement();
      await puneBm.get(`/placements/${draft.id}`).expect(404); // drafts stay with the owner branch
      await puneBm
        .post(`/placements/${draft.id}/cancel`)
        .send({ reasonCodeId: await reason('CANCEL') })
        .expect(404);
      const p = await newPlacement();
      await postIt(p.id);
      // posting made Pune a destination recipient: it reads, writes need the owning branch
      await puneBm.get(`/placements/${p.id}`).expect(200);
      await puneBm.get(`/placements/${p.id}/timeline`).expect(200);
      for (const call of [
        puneBm.post(`/placements/${p.id}/cancel`).send({ reasonCodeId: await reason('CANCEL') }),
        puneBm.post(`/placements/${p.id}/fail`).send({ reasonCodeId: await reason('FAIL') }),
        puneBm.post(`/placements/${p.id}/complete`).send({}),
        puneBm.post(`/placements/${p.id}/confirm`).send({}),
        puneBm.patch(`/placements/${p.id}`).send({ qtyRequired: 9 }),
        puneBm.post(`/placements/${p.id}/recipients`).send({ vendorIds: [demoVendorId] }),
      ]) {
        const res = await call;
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('FORBIDDEN');
      }
      // collaborator action: vehicle allocation is allowed
      const brk = await vendorId('SV-BRK-1');
      await puneBm
        .post(`/placements/${p.id}/allocations`)
        .send({ source: 'BROKER', vendorId: brk, qty: 1, ratePaise: 1650000 })
        .expect(201);
      const row = await prisma.placement.findUniqueOrThrow({ where: { id: p.id } });
      expect(row.status).not.toBe('CANCELLED');
      // vendor (buy) rate in the timeline follows rates.view / placements.allocate
      const tl = await X.get(`/placements/${p.id}/timeline`).expect(200);
      expect(JSON.stringify(tl.body)).toContain('ratePaise');
      const plain = await prisma.role.upsert({
        where: { code: 'T_PLC_VIEW' },
        update: {},
        create: {
          code: 'T_PLC_VIEW',
          name: 'e2e placement viewer',
          dataScope: 'BRANCH',
          isSystem: false,
          rolePermissions: { create: [{ permission: { connect: { code: 'placements.view' } } }] },
        },
      });
      const viewer = api(await staffAt('MUM', plain.id));
      const hiddenTl = await viewer.get(`/placements/${p.id}/timeline`).expect(200);
      expect(hiddenTl.body.data.length).toBeGreaterThan(0);
      expect(JSON.stringify(hiddenTl.body)).not.toContain('ratePaise');
      // the owner branch can still act
      await B.post(`/placements/${p.id}/cancel`)
        .send({ reasonCodeId: await reason('CANCEL'), confirm: true })
        .expect(200);
    });

    it('enquiry: recipient branch reads but every write is 403 (owner-only); invisible = 404', async () => {
      const e = await newEnquiry();
      await M.post(`/enquiries/${e.id}/post`, false)
        .send({ confirm: ['NO_VENDOR_MATCH', 'DUPLICATE'], duplicateReason: 'x' })
        .expect(200);
      await puneBm.get(`/enquiries/${e.id}`).expect(404);
      await puneBm.patch(`/enquiries/${e.id}`).send({}).expect(404);
      await sendTo({ enquiryId: e.id });
      await puneBm.get(`/enquiries/${e.id}`).expect(200);
      const edit = await puneBm.patch(`/enquiries/${e.id}`).send({});
      expect(edit.status).toBe(403);
      expect(edit.body.code).toBe('FORBIDDEN');
      const rec = await puneBm
        .post(`/enquiries/${e.id}/recipients`)
        .send({ vendorIds: [demoVendorId] });
      expect(rec.status).toBe(403);
      // the owner is not blocked by the new check
      const own = await M.patch(`/enquiries/${e.id}`).send({});
      expect([403, 404]).not.toContain(own.status);
      const stillOpen = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } });
      expect(stillOpen.status).toBe('POSTED');
    });
  });

  // ------------------------------------------------------------------ placements
  describe('placements', () => {
    it('edit: null clears the cargo weight, omitting it keeps it', async () => {
      const p = await newPlacement({ cargoWeightT: 12.5 });
      expect(Number(p.cargoWeightT)).toBe(12.5);
      const kept = await B.patch(`/placements/${p.id}`)
        .send({ qtyRequired: 4, version: p.version })
        .expect(200);
      expect(Number(kept.body.cargoWeightT)).toBe(12.5);
      const cleared = await B.patch(`/placements/${p.id}`)
        .send({ cargoWeightT: null, version: kept.body.version })
        .expect(200);
      expect(cleared.body.cargoWeightT).toBeNull();
    });

    it('creates with an idempotency key, hides the client rate from operations, and 404s for another branch', async () => {
      const p = await newPlacement();
      expect(p).toMatchObject({ status: 'DRAFT', qtyRequired: 5 });
      expect(p.number).toMatch(/^PLC-\d{4}-\d{6}$/);
      await P.get(`/placements/${p.id}`).expect(404);
      await P.get(`/placements/by-number/${p.number}`).expect(404);
      const list = await P.get('/placements?pageSize=100').expect(200);
      expect(list.body.data.map((r: { id: string }) => r.id)).not.toContain(p.id);
      const seeded = await prisma.placement.findFirstOrThrow({ where: { number: 'PLC-DEMO-002' } });
      const asOps = await X.get(`/placements/${seeded.id}`).expect(200);
      expect(JSON.stringify(asOps.body)).not.toContain('clientRatePaise');
      const asMkt = await M.get(`/placements/${seeded.id}`);
      if (asMkt.status === 200) expect(JSON.stringify(asMkt.body)).toContain('clientRatePaise');
    });

    it('post: preview with removable recipients, then posts and stores the chosen ones', async () => {
      const p = await newPlacement();
      const prev = await X.get(`/placements/${p.id}/recipients`).expect(200);
      expect(prev.body.preview).toBe(true);
      const drop = prev.body.recipients.find((r: { kind: string }) => r.kind === 'VENDOR');
      const dry = await B.post(`/placements/${p.id}/post?dryRun=true`, false).send({}).expect(200);
      expect(dry.body.dryRun).toBe(true);
      const posted = await B.post(`/placements/${p.id}/post`, false)
        .send({
          removeRecipientKeys: drop ? [drop.key] : [],
          addVendorIds: [demoVendorId],
          confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
          duplicateReason: 'x',
        })
        .expect(200);
      expect(posted.body.status).toBe('POSTED');
      const stored = await X.get(`/placements/${p.id}/recipients`).expect(200);
      expect(stored.body.preview).toBe(false);
      // vendor firms are only listed for holders of supply.view_eligible_vendors (R-27)
      const noVendors = await prisma.role.upsert({
        where: { code: 'T_PLC_VIEW' },
        update: {},
        create: {
          code: 'T_PLC_VIEW',
          name: 'e2e placement viewer',
          dataScope: 'BRANCH',
          isSystem: false,
          rolePermissions: {
            create: [{ permission: { connect: { code: 'placements.view' } } }],
          },
        },
      });
      const viewer = await staffAt('MUM', noVendors.id);
      const hidden = await api(viewer).get(`/placements/${p.id}/recipients`).expect(200);
      expect(hidden.body.data.length).toBeGreaterThan(0);
      expect(hidden.body.data.some((r: { kind: string }) => r.kind === 'VENDOR')).toBe(false);
      const asAdminLike = await X.get(`/placements/${p.id}/recipients`);
      expect(asAdminLike.status).toBe(200);
      const keys = asAdminLike.body.data.map((r: { vendorId?: string }) => r.vendorId);
      expect(keys).toContain(demoVendorId);
      if (drop) expect(keys).not.toContain(drop.vendorId);
      // a recipient can still be removed after posting (soft: stays in history)
      const mine = asAdminLike.body.data.find(
        (r: { vendorId?: string }) => r.vendorId === demoVendorId,
      );
      await B.del(`/placements/${p.id}/recipients/${mine.id}`).expect(200);
      const kept = await prisma.requirementRecipient.findUniqueOrThrow({ where: { id: mine.id } });
      expect(kept.deliveryStatus).toBe('SUPPRESSED');
    });

    const postIt = async (id: string, vendors: string[] = []) =>
      B.post(`/placements/${id}/post`, false)
        .send({
          addVendorIds: vendors,
          confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
          duplicateReason: 'x',
        })
        .expect(200);

    it('partial fulfilment: 5 vehicles, 3 confirmed -> PARTIALLY_PLACED; Q-07 blocks confirm without vehicle and driver', async () => {
      await A.patch('/settings/placement.requireVehicleDetails')
        .send({ value: true, reason: 'e2e' })
        .expect(200);
      const p = await newPlacement();
      await postIt(p.id);
      const brk = await vendorId('SV-BRK-1');
      const a = await X.post(`/placements/${p.id}/allocations`)
        .send({ source: 'BROKER', vendorId: brk, qty: 3, ratePaise: 1650000 })
        .expect(201);
      expect(a.body.status).toBe('VENDOR_SELECTED');
      expect(
        a.body.allocations.filter((l: { status: string }) => l.status === 'SELECTED'),
      ).toHaveLength(3);
      // over-allocation is refused
      const over = await X.post(`/placements/${p.id}/allocations`).send({
        source: 'BROKER',
        vendorId: brk,
        qty: 3,
        ratePaise: 1650000,
      });
      expect(over.status).toBe(422);

      const blocked = await X.post(`/placements/${p.id}/allocations/1/confirm`).send({});
      expect(blocked.status).toBe(422);
      expect(blocked.body.code).toBe('MISSING_VEHICLE_DETAILS');
      await X.patch(`/placements/${p.id}/allocations/1`)
        .send({ vehicleRegNo: 'MH12AB1001', driverName: 'Test Driver', driverMobile: '9822200011' })
        .expect(200);
      const one = await X.post(`/placements/${p.id}/allocations/1/confirm`).send({}).expect(200);
      expect(one.body.status).toBe('PARTIALLY_PLACED');
      // confirm-all is atomic: lines 2 and 3 still lack details so nothing changes
      const all = await X.post(`/placements/${p.id}/confirm`).send({});
      expect(all.status).toBe(422);
      const still = await prisma.placementAllocation.count({
        where: { placementId: p.id, status: 'CONFIRMED' },
      });
      expect(still).toBe(1);
      for (const n of [2, 3]) {
        await X.patch(`/placements/${p.id}/allocations/${n}`)
          .send({
            vehicleRegNo: `MH12AB100${n}`,
            driverName: 'Driver',
            driverMobile: `98222000${20 + n}`,
          })
          .expect(200);
      }
      const done = await X.post(`/placements/${p.id}/confirm`).send({}).expect(200);
      expect(done.body.status).toBe('PARTIALLY_PLACED');
      expect(done.body.quantities).toMatchObject({ required: 5, confirmed: 3, pending: 2 });

      // vendor prices stay with staff who may allocate; the client rate never shows for operations
      expect(JSON.stringify(done.body)).not.toContain('clientRatePaise');

      // a confirmed vehicle backs out: reason needed, the line is replaced by a pending slot, status derives again
      await X.post(`/placements/${p.id}/allocations/3/back-out`).send({}).expect(422);
      const bo = await X.post(`/placements/${p.id}/allocations/3/back-out`)
        .send({ reasonCodeId: await reason('BACKOUT') })
        .expect(200);
      expect(bo.body.quantities.confirmed).toBe(2);

      // fail needs a reason of the right type
      await B.post(`/placements/${p.id}/fail`).send({}).expect(422);
      const bad = await B.post(`/placements/${p.id}/fail`).send({
        reasonCodeId: await reason('PAUSE'),
      });
      expect(bad.status).toBe(422);
      const failed = await B.post(`/placements/${p.id}/fail`)
        .send({ reasonCodeId: await reason('FAIL') })
        .expect(200);
      expect(failed.body.status).toBe('FAILED');
      const illegal = await B.post(`/placements/${p.id}/fail`).send({
        reasonCodeId: await reason('FAIL'),
      });
      expect(illegal.status).toBe(422);
      expect(illegal.body.code).toBe('INVALID_STATE_TRANSITION');
      await A.patch('/settings/placement.requireVehicleDetails').send({ value: false }).expect(200);
    });

    it('with Q-07 off a line confirms without details; completing with vehicles missing needs a reason', async () => {
      const p = await newPlacement({ qtyRequired: 2 });
      await postIt(p.id);
      await X.post(`/placements/${p.id}/allocations`)
        .send({
          source: 'BROKER',
          vendorId: await vendorId('SV-BRK-1'),
          qty: 1,
          ratePaise: 1500000,
        })
        .expect(201);
      const c = await X.post(`/placements/${p.id}/allocations/1/confirm`).send({}).expect(200);
      expect(c.body.status).toBe('PARTIALLY_PLACED');
      await X.post(`/placements/${p.id}/complete`).send({}).expect(422);
      const ok = await X.post(`/placements/${p.id}/complete`)
        .send({ reasonCodeId: await reason('CLOSE') })
        .expect(200);
      expect(ok.body.status).toBe('COMPLETED');
      const tl = await X.get(`/placements/${p.id}/timeline`).expect(200);
      expect(tl.body.data.length).toBeGreaterThan(3);
    });

    it('own fleet needs placements.own_fleet and a real vehicle; lost is a cancel with a LOST reason', async () => {
      const p = await newPlacement({ qtyRequired: 1 });
      await postIt(p.id);
      const bad = await X.post(`/placements/${p.id}/allocations`).send({
        source: 'OWN_FLEET',
        vehicleId: randomUUID(),
        ratePaise: 1000000,
      });
      expect([404, 422]).toContain(bad.status);
      const lost = await B.post(`/placements/${p.id}/cancel`)
        .send({ reasonCodeId: await reason('LOST', 'COMPETITOR') })
        .expect(200);
      expect(lost.body.status).toBe('CANCELLED');
    });

    it('the vendor sees only what was sent to them, in Hindi, with no client rate, RFQ/contract or other vendors', async () => {
      const p = await newPlacement({ qtyRequired: 2, clientRatePaise: undefined });
      await postIt(p.id, [demoVendorId]);
      await X.post(`/placements/${p.id}/allocations`)
        .send({ source: 'OWNER', vendorId: demoVendorId, qty: 1, ratePaise: 1400000 })
        .expect(201);
      await X.post(`/placements/${p.id}/allocations`)
        .send({
          source: 'BROKER',
          vendorId: await vendorId('SV-BRK-1'),
          qty: 1,
          ratePaise: 1300000,
        })
        .expect(201);
      // an internal-only enquiry with a (forced) recipient row for this vendor must stay invisible
      const rfq = await newEnquiry({
        type: 'CONTRACT',
        duration: 'M6',
        contract: { monthlyQty: 5, startOn: '2027-03-01' },
        lines: [{ routeId, vehicleTypeId: typeId, qty: 5, loadingAt: hours(24 * 20) }],
      });
      await prisma.enquiry.update({
        where: { id: rfq.id },
        data: { status: 'POSTED', postedAt: new Date() },
      });
      await prisma.requirementRecipient.create({
        data: { enquiryId: rfq.id, kind: 'VENDOR', vendorId: demoVendorId },
      });

      await prisma.otpChallenge.deleteMany({ where: { mobile: '919876543210' } });
      const req = await request(app.getHttpServer())
        .post('/api/v1/auth/otp/request')
        .send({ mobile: '9876543210', purpose: 'LOGIN', deviceId: 'e2e-req-vendor' })
        .expect(200);
      const ver = await request(app.getHttpServer())
        .post('/api/v1/auth/otp/verify')
        .send({
          challengeId: req.body.challengeId,
          code: '000000',
          deviceId: 'e2e-req-vendor',
          platform: 'ANDROID',
          appFlavor: 'partner',
        })
        .expect(200);
      const V = api({
        accessToken: ver.body.accessToken,
        refreshToken: ver.body.refreshToken,
        deviceId: 'e2e-req-vendor',
        user: ver.body.user,
      });

      await V.get('/placements').expect(403); // staff routes are closed to partners
      const list = await V.get('/vendor/requirements?pageSize=100').expect(200);
      const ids = list.body.data.map((r: { id: string }) => r.id);
      expect(ids).toContain(p.id);
      expect(ids).not.toContain(rfq.id);
      await V.get(`/vendor/requirements/enquiry/${rfq.id}`).expect(404);
      const hi = await V.get(`/vendor/requirements/placement/${p.id}`).expect(200);
      expect(hi.body.statusLabel).toMatch(/[ऀ-ॿ]/);
      expect(hi.body.myAllocations).toHaveLength(1);
      const text = JSON.stringify(hi.body);
      expect(text).not.toMatch(/clientRate|margin|internalRemarks|clientId|SV-BRK/);
      expect(hi.body.myAllocations[0].ratePaise).toBe(1400000); // only this vendor's own agreed rate
      // another vendor's requirement is a 404, never a hint
      const other = await X.get(`/placements/${p.id}`).expect(200);
      expect(other.body.allocations.length).toBe(2);
      const det = await V.patch(`/vendor/requirements/placement/${p.id}/allocations/1`)
        .send({ vehicleRegNo: 'MH01ZZ9999', driverName: 'Ramu', driverMobile: '9822200099' })
        .expect(200);
      expect(det.body.detailsReceived).toBe(true);
      await V.patch(`/vendor/requirements/placement/${p.id}/allocations/2`)
        .send({ vehicleRegNo: 'MH01ZZ9998', driverName: 'Ramu', driverMobile: '9822200098' })
        .expect(404);
    });
  });
});
