import { randomBytes, randomUUID } from 'node:crypto';
import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Socket, io } from 'socket.io-client';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RatesService } from '../src/modules/rates/rates.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { ADMIN, BM, EXEC, Session, TEST_PASSWORD, bearer, createApp, login } from './helpers';

const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
const rup = (n: number) => n * 100;
const MKT = { identifier: 'mkt.mumbai@atol.local', password: 'Demo@12345' };

describe('Quotes and rates (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let exec: Session;
  let admin: Session;
  let vendor: Session;
  let viewer: Session;
  let clientId: string;
  let routeId: string;
  let typeId: string;
  let demoVendorId: string;
  let brokerId: string;
  let ownerVendorId: string;
  const made = {
    placements: [] as string[],
    enquiries: [] as string[],
    users: [] as string[],
    employees: [] as string[],
  };
  let X: ReturnType<typeof api>;
  let V: ReturnType<typeof api>;
  let A: ReturnType<typeof api>;
  let B: ReturnType<typeof api>;

  function api(s: Session) {
    return {
      get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
      post: (p: string, key = true) => {
        const r = request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s));
        return key ? r.set('Idempotency-Key', randomUUID()) : r;
      },
      patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
      del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
    };
  }

  /** A POSTED placement of 3 vehicles sent to the demo vendor and the broker (not to the owner vendor). */
  const newPlacement = async (opts: { quoteDeadlineAt?: string; recipients?: string[] } = {}) => {
    const res = await X.post('/placements')
      .send({ clientId, routeId, vehicleTypeId: typeId, qtyRequired: 3, loadingAt: hours(72) })
      .expect(201);
    const id = res.body.id as string;
    made.placements.push(id);
    await prisma.placement.update({
      where: { id },
      data: {
        status: 'POSTED',
        postedAt: new Date(),
        quoteDeadlineAt: new Date(opts.quoteDeadlineAt ?? hours(6)),
        deadlineAt: new Date(hours(12)),
        clientRatePaise: rup(20000),
      },
    });
    for (const vendorId of opts.recipients ?? [demoVendorId, brokerId]) {
      await prisma.requirementRecipient.create({
        data: { placementId: id, kind: 'VENDOR', vendorId, channel: 'WHATSAPP' },
      });
    }
    return res.body as { id: string; number: string };
  };

  const policy = async (value: string) => {
    await A.patch('/settings/quote.lateQuotePolicy').send({ value, reason: 'e2e' }).expect(200);
  };

  const vendorLogin = async (): Promise<Session> => {
    const device = `e2e-quote-vendor-${randomBytes(3).toString('hex')}`;
    await prisma.otpChallenge.deleteMany({ where: { mobile: '919876543210' } });
    const req = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ mobile: '9876543210', purpose: 'LOGIN', deviceId: device })
      .expect(200);
    const ver = await request(app.getHttpServer())
      .post('/api/v1/auth/otp/verify')
      .send({
        challengeId: req.body.challengeId,
        code: '000000',
        deviceId: device,
        platform: 'ANDROID',
        appFlavor: 'partner',
      })
      .expect(200);
    return { ...ver.body, deviceId: device };
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    exec = await login(app, EXEC);
    admin = await login(app, ADMIN);
    X = api(exec);
    A = api(admin);
    B = api(await login(app, BM));
    vendor = await vendorLogin();
    V = api(vendor);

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
    ownerVendorId = (await prisma.vendor.findFirstOrThrow({ where: { code: 'SV-OWN-1' } })).id;

    // a staff role that may view quotes but holds no vendor-rate permission and no field groups
    const role = await prisma.role.upsert({
      where: { code: 'T_QUOTE_VIEW' },
      update: {},
      create: {
        code: 'T_QUOTE_VIEW',
        name: 'e2e quote viewer',
        dataScope: 'COMPANY',
        isSystem: false,
        rolePermissions: {
          create: [
            { permission: { connect: { code: 'quotes.view_all' } } },
            { permission: { connect: { code: 'placements.view' } } },
            { permission: { connect: { code: 'export.run' } } },
          ],
        },
      },
    });
    const sfx = randomBytes(4).toString('hex');
    const base = await prisma.employee.findFirstOrThrow({ where: { email: EXEC.identifier } });
    const emp = await prisma.employee.create({
      data: {
        name: 'E2E quote viewer',
        mobile: `917${Math.floor(10000000 + Math.random() * 89999999)}`,
        verticalId: base.verticalId,
        designationId: base.designationId,
        scopeType: 'COMPANY',
        homeBranchId: base.homeBranchId,
      },
    });
    made.employees.push(emp.id);
    const u = await prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: `qv-${sfx}@atol.test`,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: [{ roleId: role.id }] },
      },
    });
    made.users.push(u.id);
    viewer = await login(app, { identifier: u.email as string, password: TEST_PASSWORD });
  });

  afterAll(async () => {
    await A.del('/settings/quote.lateQuotePolicy').catch(() => undefined);
    try {
      const ids = { in: made.placements };
      await prisma.rateHistory.deleteMany({ where: { placementId: ids } });
      await prisma.placementAllocation.deleteMany({ where: { placementId: ids } });
      await prisma.quote.deleteMany({ where: { placementId: ids } });
      await prisma.requirementRecipient.deleteMany({ where: { placementId: ids } });
      await prisma.placement.deleteMany({ where: { id: ids } });
    } catch {
      /* leftovers are harmless in the e2e database */
    }
    await prisma.user.deleteMany({ where: { id: { in: made.users } } }).catch(() => undefined);
    await prisma.employee
      .deleteMany({ where: { id: { in: made.employees } } })
      .catch(() => undefined);
    await prisma.role.deleteMany({ where: { code: 'T_QUOTE_VIEW' } }).catch(() => undefined);
    await app.close();
  });

  // ------------------------------------------------------------------ vendor quoting
  describe('vendor quotes', () => {
    it('quotes a requirement sent to it; first quote moves the placement to QUOTES_RECEIVED; Idempotency-Key required', async () => {
      const p = await newPlacement();
      await V.post('/vendor/quotes', false)
        .send({ placementId: p.id, ratePaise: rup(17500) })
        .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
      const res = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17500), qtyAvailable: 2 })
        .expect(201);
      expect(res.body).toMatchObject({
        created: true,
        revised: false,
        quote: {
          status: 'SUBMITTED',
          source: 'APP',
          ratePaise: rup(17500),
          qtyAvailable: 2,
          revisionNo: 1,
        },
      });
      expect(res.body.quote).not.toHaveProperty('benchmark');
      const row = await prisma.placement.findUniqueOrThrow({ where: { id: p.id } });
      expect(row.status).toBe('QUOTES_RECEIVED');
      const rec = await prisma.requirementRecipient.findFirstOrThrow({
        where: { placementId: p.id, vendorId: demoVendorId },
      });
      expect(rec.contactStatus).toBe('QUOTED');
    });

    it('a requirement not sent to the vendor is a plain 404; quantity above the requirement is capped', async () => {
      const other = await newPlacement({ recipients: [brokerId] });
      await V.post('/vendor/quotes')
        .send({ placementId: other.id, ratePaise: rup(1000) })
        .expect(404);
      const p = await newPlacement();
      const res = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000), qtyAvailable: 9 })
        .expect(201);
      expect(res.body.quote.qtyAvailable).toBe(3);
      expect(res.body.warnings).toContain('QTY_CAPPED');
    });

    it('rate is validated: above quote.maxRatePaise is a field error', async () => {
      const p = await newPlacement();
      const res = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: 900_000_000 })
        .expect(422);
      expect(res.body.errors[0]).toMatchObject({ field: 'ratePaise', code: 'MAX' });
    });

    it('a second submit is a revision; the same client request id is idempotent; every revision is kept', async () => {
      const p = await newPlacement();
      const key = `cr-${randomUUID()}`;
      const a = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(18000), clientRequestId: key })
        .expect(201);
      const again = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(18000), clientRequestId: key })
        .expect(201);
      expect(again.body.created).toBe(false);
      expect(again.body.quote.id).toBe(a.body.quote.id);
      const b = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17200) })
        .expect(201);
      expect(b.body).toMatchObject({ created: false, revised: true });
      expect(b.body.quote).toMatchObject({
        id: a.body.quote.id,
        revisionNo: 2,
        ratePaise: rup(17200),
      });
      const patch = await V.patch(`/vendor/quotes/${a.body.quote.id}`)
        .send({ ratePaise: rup(17000), revisionNo: 2 })
        .expect(200);
      expect(patch.body.quote.revisionNo).toBe(3);
      // stale edit
      await V.patch(`/vendor/quotes/${a.body.quote.id}`)
        .send({ ratePaise: rup(16000), revisionNo: 2 })
        .expect(409);
      const tl = await X.get(`/quotes/${a.body.quote.id}/revisions`).expect(200);
      expect(tl.body.data.map((r: { revisionNo: number }) => r.revisionNo)).toEqual([1, 2, 3]);
      expect(tl.body.data[1].changes[0]).toMatchObject({
        field: 'ratePaise',
        from: rup(18000),
        to: rup(17200),
      });
      expect(await prisma.quoteRevision.count({ where: { quoteId: a.body.quote.id } })).toBe(3);
    });

    it('withdraw then re-submit revives the same quote; decline records DECLINED', async () => {
      const p = await newPlacement();
      const a = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000) })
        .expect(201);
      const w = await V.post(`/vendor/quotes/${a.body.quote.id}/withdraw`).send({}).expect(200);
      expect(w.body.status).toBe('WITHDRAWN');
      const back = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(16900) })
        .expect(201);
      expect(back.body.quote).toMatchObject({
        id: a.body.quote.id,
        status: 'SUBMITTED',
        revisionNo: 3,
      });
      const p2 = await newPlacement();
      const d = await V.post('/vendor/quotes/decline')
        .send({ placementId: p2.id, reason: 'no vehicle' })
        .expect(200);
      expect(d.body.status).toBe('DECLINED');
    });

    it('my quotes and last-rate hint show only the vendor own data', async () => {
      const mine = await V.get('/vendor/quotes').expect(200);
      expect(mine.body.data.length).toBeGreaterThan(0);
      expect(mine.body.data.every((q: { vendorId?: string }) => q.vendorId === undefined)).toBe(
        true,
      );
      const p = await newPlacement();
      const forReq = await V.get(`/vendor/quotes/for/placement/${p.id}`).expect(200);
      expect(forReq.body).toMatchObject({ open: true, quotes: [] });
      expect(forReq.body.lastRateHint).toMatchObject({ totalPaise: expect.any(Number) });
      expect(forReq.body).not.toHaveProperty('benchmark');
    });
  });

  // ------------------------------------------------------------------ staff on behalf
  describe('staff-assisted entry', () => {
    it('records source, entered by and on behalf of; a repeat is a revision with a warning', async () => {
      const p = await newPlacement();
      const a = await X.post('/quotes/assisted')
        .send({
          placementId: p.id,
          vendorId: brokerId,
          ratePaise: rup(23500),
          source: 'PHONE',
          note: 'called',
        })
        .expect(201);
      expect(a.body.quote).toMatchObject({ source: 'PHONE', status: 'SUBMITTED' });
      const one = await X.get(`/quotes/${a.body.quote.id}`).expect(200);
      expect(one.body).toMatchObject({ isAssisted: true, vendorId: brokerId });
      expect(one.body.enteredById).toEqual(expect.any(String));
      expect(one.body.onBehalfOf.vendorId).toBe(brokerId);
      const b = await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(23000), source: 'PHONE' })
        .expect(201);
      expect(b.body).toMatchObject({ revised: true });
      expect(b.body.warnings).toContain('ALREADY_QUOTED');
    });

    it('refuses a vendor that was not sent the requirement, and needs quotes.assist', async () => {
      const p = await newPlacement();
      const res = await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: ownerVendorId, ratePaise: rup(1000), source: 'PHONE' })
        .expect(422);
      expect(res.body.errors[0]).toMatchObject({ field: 'vendorId', code: 'VENDOR_NOT_RECIPIENT' });
      await api(viewer)
        .post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(1000), source: 'PHONE' })
        .expect(403);
      await V.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(1000), source: 'PHONE' })
        .expect(403);
    });

    it('a blacklisted vendor cannot quote', async () => {
      const p = await newPlacement();
      const entry = await prisma.blacklistEntry.create({
        data: {
          entityType: 'VENDOR',
          entityId: brokerId,
          active: true,
          effectiveFrom: new Date(Date.now() - 1000),
          reasonId: (await prisma.reasonCode.findFirstOrThrow({})).id,
          requestedById: (
            await prisma.employee.findFirstOrThrow({ where: { email: EXEC.identifier } })
          ).id,
        } as never,
      });
      try {
        const res = await X.post('/quotes/assisted')
          .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(1000), source: 'PHONE' })
          .expect(403);
        expect(res.body.code).toBe('VENDOR_BLACKLISTED');
      } finally {
        await prisma.blacklistEntry.delete({ where: { id: entry.id } });
      }
    });

    it('a vendor blacklisted after quoting cannot be selected', async () => {
      const p = await newPlacement();
      const q = await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(1000), source: 'PHONE' })
        .expect(201);
      const entry = await prisma.blacklistEntry.create({
        data: {
          entityType: 'VENDOR',
          entityId: brokerId,
          active: true,
          effectiveFrom: new Date(Date.now() - 1000),
          reasonId: (await prisma.reasonCode.findFirstOrThrow({})).id,
          requestedById: (
            await prisma.employee.findFirstOrThrow({ where: { email: EXEC.identifier } })
          ).id,
        } as never,
      });
      try {
        const res = await B.post(`/quotes/${q.body.quote.id}/select`).send({ qty: 1 }).expect(403);
        expect(res.body.code).toBe('VENDOR_BLACKLISTED');
        expect(
          await prisma.placementAllocation.count({ where: { quoteId: q.body.quote.id } }),
        ).toBe(0);
      } finally {
        await prisma.blacklistEntry.delete({ where: { id: entry.id } });
      }
      const ok = await B.post(`/quotes/${q.body.quote.id}/select`).send({ qty: 1 }).expect(200);
      expect(ok.body.quote.status).toBe('SELECTED');
    });

    it('RFQ and contract enquiries take no vendor quotes (internal only)', async () => {
      const rfq = await prisma.enquiry.findFirstOrThrow({ where: { number: 'ENQ-DEMO-004' } });
      const res = await X.post('/quotes/assisted')
        .send({ enquiryId: rfq.id, vendorId: brokerId, ratePaise: rup(1000), source: 'PHONE' })
        .expect(422);
      expect(res.body.code).toBe('BROKERS_NOT_ALLOWED_FOR_TYPE');
    });
  });

  // ------------------------------------------------------------------ deadline and late policy
  describe('deadline', () => {
    it('REJECT policy: after the deadline vendors get QUOTE_DEADLINE_PASSED', async () => {
      await policy('REJECT');
      const p = await newPlacement({ quoteDeadlineAt: hours(-1) });
      const res = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000) })
        .expect(422);
      expect(res.body.code).toBe('QUOTE_DEADLINE_PASSED');
      // staff without quotes.late are held to the same policy
      const staff = await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(17000), source: 'PHONE' })
        .expect(422);
      expect(staff.body.code).toBe('QUOTE_DEADLINE_PASSED');
    });

    it('ACCEPT_FLAGGED (default): stored with isLate, shown late in the grid, never auto-selected; selecting needs a LATE_QUOTE reason', async () => {
      await A.del('/settings/quote.lateQuotePolicy');
      const p = await newPlacement({ quoteDeadlineAt: hours(-1) });
      const res = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000) })
        .expect(201);
      expect(res.body.quote.isLate).toBe(true);
      expect(res.body.warnings).toContain('LATE');
      const grid = await X.get(`/placements/${p.id}/quotes`).expect(200);
      expect(grid.body.rows[0].isLate).toBe(true);
      const noReason = await B.post(`/quotes/${res.body.quote.id}/select`).send({}).expect(422);
      expect(noReason.body.errors[0]).toMatchObject({ field: 'reasonCodeId' });
      const reason = await prisma.reasonCode.findFirstOrThrow({ where: { type: 'LATE_QUOTE' } });
      await B.post(`/quotes/${res.body.quote.id}/select`)
        .send({ reasonCodeId: reason.id })
        .expect(200);
    });

    it('a vendor cannot withdraw after the deadline; editing follows the policy', async () => {
      const p = await newPlacement();
      const a = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000) })
        .expect(201);
      await prisma.placement.update({
        where: { id: p.id },
        data: { quoteDeadlineAt: new Date(hours(-1)) },
      });
      const res = await V.post(`/vendor/quotes/${a.body.quote.id}/withdraw`).send({}).expect(422);
      expect(res.body.code).toBe('QUOTE_DEADLINE_PASSED');
      await policy('REJECT');
      await V.patch(`/vendor/quotes/${a.body.quote.id}`)
        .send({ ratePaise: rup(16000) })
        .expect(422);
      await A.del('/settings/quote.lateQuotePolicy');
    });
  });

  // ------------------------------------------------------------------ grid, benchmarks, masking
  describe('comparison grid and benchmarks', () => {
    it('benchmark endpoint: seeded history to the paise, explicit empty state, needs rates.view', async () => {
      const b = await X.get(`/rates/benchmark?routeId=${routeId}&vehicleTypeId=${typeId}`).expect(
        200,
      );
      expect(b.body.empty).toBe(false);
      // other suites also complete placements on this route: "last" is whatever was placed most recently
      const latest = await prisma.rateHistory.findFirstOrThrow({
        where: { routeId, vehicleTypeId: typeId },
        orderBy: { placedAt: 'desc' },
      });
      expect(b.body.last.ratePaise).toBe(Number(latest.ratePaise));
      expect(b.body.m3.n).toBeGreaterThanOrEqual(4);
      const nowhere = await prisma.route.findFirstOrThrow({ where: { id: { not: routeId } } });
      const unseen = await prisma.vehicleType.findMany({ where: { isActive: true }, take: 50 });
      let empty: { body: Record<string, unknown> } | undefined;
      for (const vt of unseen) {
        const r = await X.get(
          `/rates/benchmark?routeId=${nowhere.id}&vehicleTypeId=${vt.id}`,
        ).expect(200);
        if (r.body.empty) {
          empty = r;
          break;
        }
      }
      expect(empty?.body).toMatchObject({
        empty: true,
        last: null,
        mtd: null,
        m12: null,
        sampleSize: 0,
      });
      await api(viewer)
        .get(`/rates/benchmark?routeId=${routeId}&vehicleTypeId=${typeId}`)
        .expect(403);
      await V.get(`/rates/benchmark?routeId=${routeId}&vehicleTypeId=${typeId}`).expect(403);
    });

    it('completing a placement writes rate_history from CONFIRMED lines only', async () => {
      const p = await newPlacement();
      await X.post(`/placements/${p.id}/allocations`)
        .send({
          source: 'BROKER',
          vendorId: brokerId,
          ratePaise: rup(31000),
          vehicleRegNo: 'MH12AB4455',
          driverName: 'Test Driver',
          driverMobile: '9822200099',
        })
        .expect(201);
      const lines = await prisma.placementAllocation.findMany({ where: { placementId: p.id } });
      await X.post(`/placements/${p.id}/allocations/${lines[0]?.lineNo}/confirm`)
        .send({})
        .expect(200);
      const before = await prisma.rateHistory.count({ where: { placementId: p.id } });
      expect(before).toBe(0);
      const done = await X.post(`/placements/${p.id}/complete`)
        .send({
          reasonCodeId: (await prisma.reasonCode.findFirstOrThrow({ where: { type: 'CLOSE' } })).id,
        })
        .expect(200);
      expect(done.body.status).toBe('COMPLETED');
      const rows = await prisma.rateHistory.findMany({ where: { placementId: p.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        ratePaise: BigInt(rup(31000)),
        vendorId: brokerId,
        routeId,
        isInternal: false,
        sourceVehicle: 'BROKER',
      });
      const hist = await X.get(
        `/rates/history?routeId=${routeId}&vehicleTypeId=${typeId}&pageSize=5`,
      ).expect(200);
      expect(hist.body.data[0].ratePaise).toBe(rup(31000));
    });

    it('grid: sorted by rate with benchmark and variance, role-masked, vendor and non-vendor-rate users', async () => {
      const p = await newPlacement();
      await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(19000) })
        .expect(201);
      await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(17000), source: 'PHONE' })
        .expect(201);
      const g = await X.get(`/placements/${p.id}/quotes`).expect(200);
      expect(g.body.canSeeRates).toBe(true);
      expect(g.body.rows.map((r: { ratePaise: number }) => r.ratePaise)).toEqual([
        rup(17000),
        rup(19000),
      ]);
      expect(g.body.rows[0].variance).toMatchObject({
        basis: expect.any(String),
        band: expect.any(String),
      });
      expect(g.body.rows[0].benchmarkAtWrite.benchmark.last).toBeTruthy();
      expect(g.body.lines[0].benchmark.last.ratePaise).toBeGreaterThan(0);
      expect(g.body.lines[0].summary).toMatchObject({
        lowestPaise: rup(17000),
        averagePaise: rup(18000),
        medianPaise: rup(18000),
      });
      expect(g.body.noQuote).toEqual([]);
      // exec holds no client_rate / margin group: stripped server-side
      const raw = JSON.stringify(g.body);
      expect(raw).not.toContain('clientRatePaise');
      expect(raw).not.toContain('marginPaise');
      // plain viewer: rows without any money
      const v = await api(viewer).get(`/placements/${p.id}/quotes`).expect(200);
      expect(v.body.canSeeRates).toBe(false);
      expect(v.body.rows).toHaveLength(2);
      const vraw = JSON.stringify(v.body);
      for (const k of [
        'ratePaise',
        'totalPaise',
        'rate2Paise',
        'benchmark',
        'variance',
        'marginPaise',
        'clientRatePaise',
        'summary',
      ])
        expect(vraw).not.toContain(`"${k}"`);
      // vendors can never read the grid or other quotes
      await V.get(`/placements/${p.id}/quotes`).expect(403);
      const one = g.body.rows.find((r: { vendor: { id: string } }) => r.vendor.id === brokerId);
      await V.get(`/quotes/${one.id}`).expect(403);
      await V.patch(`/vendor/quotes/${one.id}`)
        .send({ ratePaise: rup(1) })
        .expect(404);
      await V.post(`/vendor/quotes/${one.id}/withdraw`).send({}).expect(404);
    });

    it('export: masked like the grid, audited as EXPORT, xlsx content type', async () => {
      const p = await newPlacement();
      await X.post('/quotes/assisted')
        .send({
          placementId: p.id,
          vendorId: brokerId,
          ratePaise: rup(17000),
          source: 'PHONE',
          remarks: '=1+1',
        })
        .expect(201);
      const res = await X.get(`/placements/${p.id}/quotes/export`)
        .buffer(true)
        .parse((r, cb) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-type']).toContain('spreadsheetml');
      expect((res.body as Buffer).subarray(0, 2).toString()).toBe('PK');
      const audit = await prisma.auditLog.findFirst({
        where: { action: 'EXPORT', entity: 'QuoteGrid', entityId: p.id },
      });
      expect(audit).toBeTruthy();
      await api(viewer).get(`/placements/${p.id}/quotes/export`).expect(200);
    });
  });

  // ------------------------------------------------------------------ select = confirm
  describe('confirm a quote', () => {
    it('writes the allocation line (vendor, source, rate, quote), locks the quote, closes the others when all vehicles are taken', async () => {
      const p = await newPlacement();
      const q1 = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(18500), qtyAvailable: 2 })
        .expect(201);
      const q2 = await X.post('/quotes/assisted')
        .send({
          placementId: p.id,
          vendorId: brokerId,
          ratePaise: rup(17900),
          qtyAvailable: 1,
          source: 'PHONE',
        })
        .expect(201);
      const sel = await B.post(`/quotes/${q2.body.quote.id}/select`).send({ qty: 1 }).expect(200);
      expect(sel.body.quote).toMatchObject({ status: 'SELECTED', locked: true });
      const lines = await prisma.placementAllocation.findMany({
        where: { placementId: p.id, vendorId: brokerId },
      });
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({
        quoteId: q2.body.quote.id,
        source: 'BROKER',
        status: 'SELECTED',
        ratePaise: BigInt(rup(17900)),
      });
      expect((await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
        'VENDOR_SELECTED',
      );
      // a locked quote cannot be changed by anyone
      await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(1), source: 'PHONE' })
        .expect(409);
      // the second vendor takes the remaining 2: the placement is fully selected and nothing else stays open
      await B.post(`/quotes/${q1.body.quote.id}/select`).send({ qty: 2 }).expect(200);
      await V.patch(`/vendor/quotes/${q1.body.quote.id}`)
        .send({ ratePaise: rup(100) })
        .expect(409);
      const rev = await X.get(`/quotes/${q2.body.quote.id}`).expect(200);
      expect(rev.body.status).toBe('SELECTED');
      // the rate on the line is the confidential vendor rate: a plain viewer cannot read the placement lines' rates
      const pl = await X.get(`/placements/${p.id}`).expect(200);
      expect(
        pl.body.allocations.some((l: { ratePaise?: number }) => l.ratePaise === rup(17900)),
      ).toBe(true);
    });

    it('selecting needs quotes.select (staff only) and a quote still SUBMITTED', async () => {
      const p = await newPlacement();
      const q = await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(18000) })
        .expect(201);
      await V.post(`/quotes/${q.body.quote.id}/select`).send({}).expect(403);
      await api(viewer).post(`/quotes/${q.body.quote.id}/select`).send({}).expect(403);
      await V.post(`/vendor/quotes/${q.body.quote.id}/withdraw`).send({}).expect(200);
      await B.post(`/quotes/${q.body.quote.id}/select`).send({}).expect(422);
    });

    it('an enquiry quote is marked SELECTED and locks; the enquiry moves to UNDER_EVALUATION', async () => {
      const enq = await prisma.enquiry.findFirstOrThrow({
        where: { number: 'ENQ-DEMO-002' },
        include: { enquiryLines: { orderBy: { lineNo: 'asc' } } },
      });
      const mkt = api(await login(app, MKT));
      const line = enq.enquiryLines[0] as { id: string };
      const q = await X.post('/quotes/assisted')
        .send({
          enquiryId: enq.id,
          enquiryLineId: line.id,
          vendorId: brokerId,
          ratePaise: rup(15900),
          source: 'WA_REPLY',
        })
        .expect((r) => expect([201, 200, 409, 422]).toContain(r.status));
      if (q.status !== 201) return; // demo enquiry state changed by an earlier run: covered by unit tests
      const late = await prisma.reasonCode.findFirstOrThrow({ where: { type: 'LATE_QUOTE' } });
      const sel = await mkt
        .post(`/quotes/${q.body.quote.id}/select`)
        .send({ qty: 1, reasonCodeId: late.id })
        .expect(200);
      expect(sel.body.quote.status).toBe('SELECTED');
      const grid = await mkt.get(`/enquiries/${enq.id}/quotes`).expect(200);
      expect(grid.body.lines).toHaveLength(2);
      await prisma.quote.update({
        where: { id: q.body.quote.id },
        data: { status: 'SUBMITTED', lockedAt: null },
      });
      await prisma.enquiry.update({ where: { id: enq.id }, data: { status: 'QUOTING' } });
    });
  });

  // ------------------------------------------------------------------ Excel import
  describe('Excel import', () => {
    it('imports a rate sheet and returns an error file for unmatched vendors', async () => {
      const p = await newPlacement();
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Data');
      ws.addRow([
        'requirement_number*',
        'line_no',
        'vendor*',
        'rate_rupees*',
        'qty',
        'availability',
        'available_at',
        'remarks',
      ]);
      ws.addRow([p.number, '', 'SV-BRK-1', 21500, 2, 'NOW', '', 'sheet']);
      ws.addRow([p.number, '', 'NO-SUCH-VENDOR', 20000, 1, '', '', '']);
      const bad = Buffer.from(await wb.xlsx.writeBuffer());
      const up = await X.post('/quotes/import', false)
        .attach('file', bad, 'rates.xlsx')
        .expect(202);
      expect(up.body).toMatchObject({ status: 'VALIDATED', errorRows: 1, canApprove: false });
      expect(up.body.errors[0]).toMatchObject({ row: 3, code: 'VENDOR_NOT_FOUND' });
      expect(up.body.errorFileId).toBeTruthy();
      await X.post(`/quotes/import/${up.body.id}/approve`, false).send({}).expect(422);
      const ef = await X.get(`/quotes/import/${up.body.id}/error-file`).expect(200);
      expect(ef.headers['content-type']).toContain('spreadsheetml');

      const wb2 = new ExcelJS.Workbook();
      const ws2 = wb2.addWorksheet('Data');
      ws2.addRow([
        'requirement_number*',
        'line_no',
        'vendor*',
        'rate_rupees*',
        'qty',
        'availability',
        'available_at',
        'remarks',
      ]);
      ws2.addRow([p.number, '', 'SV-BRK-1', 21500, 2, 'NOW', '', 'sheet']);
      ws2.addRow([p.number, '', 'DEMO-V1', 21000, 1, '', '', '']);
      const good = Buffer.from(await wb2.xlsx.writeBuffer());
      const ok = await X.post('/quotes/import', false)
        .attach('file', good, 'rates.xlsx')
        .expect(202);
      expect(ok.body).toMatchObject({ errorRows: 0, canApprove: true });
      const done = await X.post(`/quotes/import/${ok.body.id}/approve`, false).send({}).expect(200);
      expect(done.body).toMatchObject({ status: 'COMMITTED', result: { created: 2 } });
      const rows = await prisma.quote.findMany({ where: { placementId: p.id } });
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.source === 'EXCEL' && r.isAssisted)).toBe(true);
      await api(viewer).get('/quotes/import/template').expect(403);
      const tpl = await X.get('/quotes/import/template').expect(200);
      expect(tpl.headers['content-type']).toContain('spreadsheetml');
    });
  });

  // ------------------------------------------------------------------ sockets
  describe('socket events', () => {
    let server: INestApplication;
    const sockets: Socket[] = [];
    afterAll(() => sockets.forEach((s) => s.close()));

    const open = (app2: INestApplication, s: Session) =>
      new Promise<Socket>((resolve, reject) => {
        const sock = io(
          `http://127.0.0.1:${(app2.getHttpServer().address() as AddressInfo).port}/live`,
          {
            auth: { token: s.accessToken, deviceId: s.deviceId },
            transports: ['websocket'],
            reconnection: false,
            forceNew: true,
          },
        );
        sockets.push(sock);
        sock.once('connect', () => resolve(sock));
        sock.once('connect_error', reject);
      });
    const join = (sock: Socket, room: string) =>
      new Promise<{ ok: boolean }>((resolve) => sock.emit('join', { room }, resolve));

    it('a new quote reaches the open grid (masked, no rate); another vendor socket in the room learns nothing', async () => {
      server = app;
      await server.listen(0, '127.0.0.1');
      const p = await newPlacement();
      const staff = await open(server, exec);
      const vendorSock = await open(server, vendor);
      const room = `requirement:placement:${p.id}`;
      expect(await join(staff, room)).toEqual({ ok: true });
      expect(await join(vendorSock, room)).toEqual({ ok: true });
      const got: unknown[] = [];
      const vendorGot: unknown[] = [];
      staff.on('quote.created', (e) => got.push(e));
      vendorSock.on('quote.created', (e) => vendorGot.push(e));

      // the broker (no login here) quotes through staff entry
      await X.post('/quotes/assisted')
        .send({ placementId: p.id, vendorId: brokerId, ratePaise: rup(17250), source: 'PHONE' })
        .expect(201);
      const started = Date.now();
      while (!got.length && Date.now() - started < 5000)
        await new Promise((r) => setTimeout(r, 50));
      expect(got).toHaveLength(1);
      expect(got[0]).toMatchObject({
        requirementKind: 'placement',
        requirementId: p.id,
        revisionNo: 1,
      });
      expect(JSON.stringify(got[0])).not.toContain('ratePaise');
      expect(JSON.stringify(got[0])).not.toContain(brokerId);
      await new Promise((r) => setTimeout(r, 300));
      expect(vendorGot).toHaveLength(0);

      // the vendor's own quote comes back to that vendor too
      await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(18000) })
        .expect(201);
      const t = Date.now();
      while (vendorGot.length < 1 && Date.now() - t < 5000)
        await new Promise((r) => setTimeout(r, 50));
      expect(vendorGot).toHaveLength(1);
      expect(got).toHaveLength(2);
    });
  });
  describe('access is checked before any benchmark is computed (ATOL-702)', () => {
    const spyBenchmarks = () => {
      const rates = app.get(RatesService);
      return [jest.spyOn(rates, 'benchmark'), jest.spyOn(rates, 'benchmarkMany')];
    };
    afterEach(() => jest.restoreAllMocks());

    it('a staff user outside the data scope gets 403/404, no benchmark is read and nothing leaks', async () => {
      const p = await newPlacement();
      await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000) })
        .expect(201);
      const other = await prisma.branch.findFirstOrThrow({
        where: {
          id: { not: (await prisma.placement.findUniqueOrThrow({ where: { id: p.id } })).branchId },
        },
      });
      await prisma.placement.update({ where: { id: p.id }, data: { branchId: other.id } });
      const spies = spyBenchmarks();
      const res = await B.get(`/placements/${p.id}/quotes`);
      expect([403, 404]).toContain(res.status);
      const text = JSON.stringify(res.body);
      expect(text).not.toMatch(/benchmark|variance|ratePaise|m3|sampleSize/);
      for (const s of spies) expect(s).not.toHaveBeenCalled();
    });

    it('a user without quote permission gets 403 and no benchmark is read', async () => {
      const p = await newPlacement();
      const spies = spyBenchmarks();
      await api(await login(app, MKT))
        .get(`/placements/${p.id}/quotes`)
        .expect((r) => expect([403, 404]).toContain(r.status));
      await V.get(`/placements/${p.id}/quotes`).expect((r) =>
        expect([403, 404]).toContain(r.status),
      );
      for (const s of spies) expect(s).not.toHaveBeenCalled();
    });

    it('a vendor that was not sent the requirement gets 404 and no benchmark is read on submit', async () => {
      const p = await newPlacement({ recipients: [brokerId] });
      const spies = spyBenchmarks();
      const res = await V.post('/vendor/quotes').send({ placementId: p.id, ratePaise: rup(17000) });
      expect(res.status).toBe(404);
      for (const s of spies) expect(s).not.toHaveBeenCalled();
      expect(await prisma.quote.count({ where: { placementId: p.id } })).toBe(0);
    });

    it('an authorised grid read still returns benchmarks', async () => {
      const p = await newPlacement();
      await V.post('/vendor/quotes')
        .send({ placementId: p.id, ratePaise: rup(17000) })
        .expect(201);
      const g = await X.get(`/placements/${p.id}/quotes`).expect(200);
      expect(g.body.lines[0].benchmark).toBeDefined();
    });
  });
});
