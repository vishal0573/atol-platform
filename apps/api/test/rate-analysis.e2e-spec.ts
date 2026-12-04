import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TrendService } from '../src/modules/drilldown/trend.service';
import {
  AnalyticsFixture,
  buildAnalyticsFixture,
  cleanupFixtureUsers,
  customRole,
  userAt,
} from './analytics-fixture';
import { ADMIN, Session, bearer, createApp, login } from './helpers';

process.env['STORAGE_LOCAL_ROOT'] = mkdtempSync(join(tmpdir(), 'atol-rate-'));

const day = (back: number): Date => new Date(Date.now() - back * 86_400_000);

/** Sprint 6: rate analysis, exceptions, drill-down, heatmap, trend alerts and the historical rate import (ATOL-605/609/610/633). */
describe('Rate analysis, drill-down, heatmap, trends, rate import (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: AnalyticsFixture;
  let admin: Session;
  let md: Session;
  let bmB: Session;
  let noRates: Session;
  let advancedB: Session;
  let outlierRoute: string;
  let trendRoute: string;
  let heatRoute: string;
  const created: { routes: string[]; locations: string[] } = { routes: [], locations: [] };

  const get = (s: Session, path: string) =>
    request(app.getHttpServer()).get(`/api/v1${path}`).set(bearer(s));
  const http = () => request(app.getHttpServer());

  const newRoute = async (tag: string): Promise<string> => {
    const o = await prisma.location.create({
      data: { name: `RaO${tag}${fx.sfx}`, state: 'Maharashtra' },
    });
    const d = await prisma.location.create({
      data: { name: `RaD${tag}${fx.sfx}`, state: 'Gujarat' },
    });
    const r = await prisma.route.create({ data: { originId: o.id, destinationId: d.id } });
    created.routes.push(r.id);
    created.locations.push(o.id, d.id);
    return r.id;
  };
  const line = (routeId: string, rate: number, back: number, branchId = fx.branchA) =>
    prisma.rateHistory.create({
      data: {
        placedAt: day(back),
        routeId,
        vehicleTypeId: fx.vehicleTypeId,
        vendorId: fx.vendors.v1,
        branchId,
        ratePaise: BigInt(rate),
        qty: 1,
        sourceVehicle: 'BROKER',
        isInternal: false,
      },
    });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    fx = await buildAnalyticsFixture(app);
    admin = await login(app, ADMIN);
    md = await login(app, await userAt(app, fx, fx.branchA, 'MD'));
    bmB = await login(app, await userAt(app, fx, fx.branchB, 'BRANCH_MANAGER'));
    noRates = await login(
      app,
      await userAt(
        app,
        fx,
        fx.branchA,
        await customRole(app, fx, 'NR', ['rates.analysis', 'analytics.advanced']),
      ),
    );
    advancedB = await login(
      app,
      await userAt(
        app,
        fx,
        fx.branchB,
        await customRole(app, fx, 'AB', ['analytics.advanced', 'rates.view']),
      ),
    );
    // nine rates at 100000 and one at 400000 on one route: mean 130000, sample std 94868, outlier z 2.85
    outlierRoute = await newRoute('X');
    for (let i = 0; i < 9; i++) await line(outlierRoute, 100_000, 3 + i);
    await line(outlierRoute, 400_000, 2);
    // trend: five lines at 100000 in the 90 days before the last 30, five at 120000 in the last 30 (+20 %)
    trendRoute = await newRoute('T');
    for (let i = 0; i < 5; i++) await line(trendRoute, 100_000, 40 + i * 8);
    for (let i = 0; i < 5; i++) await line(trendRoute, 120_000, 1 + i * 4);
    // heatmap: one line in each of the last 24 months
    heatRoute = await newRoute('H');
    const now = new Date();
    for (let m = 0; m < 24; m++) {
      const when = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1, 6, 30));
      await prisma.rateHistory.create({
        data: {
          placedAt: when,
          routeId: heatRoute,
          vehicleTypeId: fx.vehicleTypeId,
          vendorId: fx.vendors.v1,
          branchId: fx.branchA,
          ratePaise: BigInt(80_000 + m * 1000),
          qty: 1,
          sourceVehicle: 'BROKER',
          isInternal: false,
        },
      });
    }
    await http().post('/api/v1/analytics/refresh').set(bearer(admin)).expect(200);
  }, 180_000);

  afterAll(async () => {
    await prisma.trendAlert.deleteMany({ where: { routeId: { in: created.routes } } });
    await prisma.rateHistory.deleteMany({
      where: { routeId: { in: [...created.routes, fx.routeId] } },
    });
    await cleanupFixtureUsers(app, fx);
    await app.close();
  });

  describe('rate analysis', () => {
    it('summarises by route with hand-calculated figures and leaves own fleet out unless asked', async () => {
      const res = await get(md, `/rates/analysis/summary?by=route`).expect(200);
      const row = res.body.data.find((r: { key: string }) => r.key === fx.routeId);
      // 100000, 120000, 90000, 50000 (own-fleet 10000 excluded): mean 90000, sample std 29439
      expect(row.n).toBe(4);
      expect(row.avgPaise).toBe(90_000);
      expect(row.minPaise).toBe(50_000);
      expect(row.maxPaise).toBe(120_000);
      expect(row.stdPaise).toBe(29_439);
      const withOwn = await get(md, `/rates/analysis/summary?by=route&includeInternal=true`).expect(
        200,
      );
      expect(withOwn.body.data.find((r: { key: string }) => r.key === fx.routeId).n).toBe(5);
    });

    it('applies the data scope and needs both rates.analysis and rates.view', async () => {
      const own = await get(bmB, `/rates/analysis/summary?by=route`).expect(200);
      expect(own.body.data.some((r: { key: string }) => r.key === fx.routeId)).toBe(false);
      await get(noRates, `/rates/analysis/summary?by=route`).expect(403);
      await get(noRates, `/rates/analysis/exceptions`).expect(403);
      await get(noRates, `/rates/analysis/seasonal`).expect(403);
      const byBranch = await get(md, `/rates/analysis/summary?by=branch`).expect(200);
      expect(
        byBranch.body.data.find((r: { key: string }) => r.key === fx.branchA).n,
      ).toBeGreaterThanOrEqual(4);
    });

    it('lists rates beyond two standard deviations and nothing inside them', async () => {
      const res = await get(md, `/rates/analysis/exceptions?routeId=${outlierRoute}`).expect(200);
      expect(res.body.sigma).toBe(2);
      expect(res.body.data).toHaveLength(1);
      const e = res.body.data[0];
      expect(e.ratedPaise).toBe(400_000);
      expect(e.meanPaise).toBe(130_000);
      expect(e.stdPaise).toBe(94_868);
      expect(e.z).toBeCloseTo(2.85, 2);
      expect(e.direction).toBe('ABOVE');
      expect(e.sample).toBe(10);
      // a wider band leaves nothing
      const wide = await get(
        md,
        `/rates/analysis/exceptions?routeId=${outlierRoute}&sigma=3`,
      ).expect(200);
      expect(wide.body.data).toHaveLength(0);
      // a route with fewer than the minimum sample never raises exceptions
      const small = await get(md, `/rates/analysis/exceptions?routeId=${fx.routeId}`).expect(200);
      expect(small.body.data).toHaveLength(0);
      const hidden = await get(bmB, `/rates/analysis/exceptions?routeId=${outlierRoute}`).expect(
        200,
      );
      expect(hidden.body.data).toHaveLength(0);
    });

    it('groups a route by calendar month for the seasonal view', async () => {
      const res = await get(
        md,
        `/rates/analysis/seasonal?routeId=${outlierRoute}&vehicleTypeId=${fx.vehicleTypeId}`,
      ).expect(200);
      const total = res.body.months.reduce((a: number, m: { n: number }) => a + m.n, 0);
      expect(total).toBe(10);
      expect(Array.isArray(res.body.seasonal)).toBe(true);
    });
  });

  describe('drill-down', () => {
    it('reconciles company, zone, branch and executive and compares periods', async () => {
      const q = `from=${fx.from}&to=${fx.to}`;
      const zones = await get(md, `/analytics/drill?level=zone&${q}`).expect(200);
      expect(zones.body.reconciliation.ok).toBe(true);
      const branchRow = await prisma.branch.findUniqueOrThrow({ where: { id: fx.branchA } });
      const branches = await get(
        md,
        `/analytics/drill?level=branch&zoneId=${branchRow.zoneId}&${q}`,
      ).expect(200);
      expect(branches.body.reconciliation.ok).toBe(true);
      const a = branches.body.rows.find((r: { key: string }) => r.key === fx.branchA);
      expect(a.enquiries.received).toBe(10);
      const zoneRow = zones.body.rows.find((r: { key: string }) => r.key === branchRow.zoneId);
      expect(branches.body.total.enquiries.received).toBe(zoneRow.enquiries.received);
      const execs = await get(
        md,
        `/analytics/drill?level=executive&branchId=${fx.branchA}&${q}`,
      ).expect(200);
      expect(execs.body.reconciliation.ok).toBe(true);
      expect(execs.body.total.enquiries.received).toBe(a.enquiries.received);
      expect(
        execs.body.rows.find((r: { key: string }) => r.key === fx.ownerA).enquiries.received,
      ).toBe(10);

      const cmp = await get(
        md,
        `/analytics/drill?level=branch&branchId=${fx.branchA}&compare=previous&${q}`,
      ).expect(200);
      expect(cmp.body.compare).toBeDefined();
      expect(cmp.body.total.comparison.delta).toBeDefined();
      await get(md, `/analytics/drill?level=zone&compare=custom&${q}`).expect(422);
    });

    it('hides other branches from a scoped viewer', async () => {
      const q = `from=${fx.from}&to=${fx.to}`;
      const res = await get(advancedB, `/analytics/drill?level=branch&${q}`).expect(200);
      const keys = res.body.rows.map((r: { key: string }) => r.key);
      expect(keys).not.toContain(fx.branchA);
      const other = await get(
        advancedB,
        `/analytics/drill?level=executive&branchId=${fx.branchA}&${q}`,
      );
      expect(other.status === 200 ? other.body.rows : []).toHaveLength(0);
    });
  });

  describe('heatmap', () => {
    it('returns 24 months of a route matrix inside two seconds and gates rate cells on rates.view', async () => {
      const t0 = Date.now();
      const res = await get(md, `/analytics/heatmap?kind=volume&months=24&routes=100`).expect(200);
      expect(Date.now() - t0).toBeLessThan(2000);
      expect(res.body.months).toHaveLength(24);
      const idx = res.body.routes.findIndex((r: { id: string }) => r.id === heatRoute);
      expect(idx).toBeGreaterThanOrEqual(0);
      const cells = res.body.data.filter((c: number[]) => c[1] === idx);
      expect(cells).toHaveLength(24);
      const rate = await get(
        md,
        `/analytics/heatmap?kind=rate&vehicleTypeId=${fx.vehicleTypeId}&months=24&routes=100`,
      ).expect(200);
      expect(rate.body.unit).toBe('paise');
      await get(noRates, `/analytics/heatmap?kind=rate&vehicleTypeId=${fx.vehicleTypeId}`).expect(
        403,
      );
      await get(md, `/analytics/heatmap?kind=rate`).expect(422);
    });
  });

  describe('trend alerts', () => {
    it('fires once per route and day, notifies through the dedupe key and respects scope', async () => {
      const svc = app.get(TrendService);
      const first = await svc.check();
      expect(first.alerts).toBeGreaterThanOrEqual(1);
      const row = await prisma.trendAlert.findFirstOrThrow({ where: { routeId: trendRoute } });
      expect(row.direction).toBe('UP');
      expect(Number(row.changePct)).toBeCloseTo(20, 1);
      const mdUser = await prisma.user.findFirstOrThrow({ where: { id: fx.userIds[0] } });
      const notes = () =>
        prisma.notification.count({
          where: { userId: mdUser.id, type: 'analytics.trend', entityId: trendRoute },
        });
      const n1 = await notes();
      expect(n1).toBe(1);
      await svc.check();
      expect(await prisma.trendAlert.count({ where: { routeId: trendRoute } })).toBe(1);
      expect(await notes()).toBe(n1);
      const params = (
        await prisma.notification.findFirstOrThrow({
          where: { userId: mdUser.id, entityId: trendRoute },
        })
      ).params;
      // no rupee amounts (paise) leak into the notification; the route name carries a random test suffix, so leave it out
      const { route: _route, ...rest } = params as Record<string, unknown>;
      expect(JSON.stringify(rest)).not.toMatch(/paise|\d{5,}/);

      const list = await get(md, `/analytics/trend-alerts?days=7`).expect(200);
      const a = list.body.data.find((r: { route: { id: string } }) => r.route.id === trendRoute);
      expect(a.direction).toBe('UP');
      expect(a.recentAvgPaise).toBe(120_000);
      const hidden = await get(advancedB, `/analytics/trend-alerts?days=7`).expect(200);
      expect(
        hidden.body.data.some((r: { route: { id: string } }) => r.route.id === trendRoute),
      ).toBe(false);
      // without rates.view the figures are left out
      const bare = await get(
        await login(
          app,
          await userAt(
            app,
            fx,
            fx.branchA,
            await customRole(app, fx, 'AO', ['analytics.advanced']),
          ),
        ),
        `/analytics/trend-alerts?days=7`,
      ).expect(200);
      const b = bare.body.data.find((r: { route: { id: string } }) => r.route.id === trendRoute);
      expect(b.recentAvgPaise).toBeUndefined();
    });

    it('stores the configuration (administrator) and readers see it', async () => {
      const cfg = (await get(md, `/analytics/trend-alerts/config`).expect(200)).body;
      expect(cfg.thresholdPct).toBe(10);
      await http()
        .put('/api/v1/analytics/trend-alerts/config')
        .set(bearer(md))
        .send(cfg)
        .expect(403);
      await http()
        .put('/api/v1/analytics/trend-alerts/config')
        .set(bearer(admin))
        .send({ ...cfg, thresholdPct: 10 })
        .expect(200);
    });
  });

  describe('historical rate import', () => {
    it('imports 12 to 24 months of history, resolves routes and vendors, lists unresolved rows and feeds the benchmark', async () => {
      const route = await prisma.route.findUniqueOrThrow({
        where: { id: fx.routeId },
        include: { origin: true, destination: true },
      });
      const vt = await prisma.vehicleType.findUniqueOrThrow({ where: { id: fx.vehicleTypeId } });
      const branch = await prisma.branch.findUniqueOrThrow({ where: { id: fx.branchA } });
      const v1 = await prisma.vendor.findUniqueOrThrow({ where: { id: fx.vendors.v1 } });
      const d = (back: number) => day(back).toISOString().slice(0, 10);
      const head =
        'date,origin,origin_state,destination,destination_state,vehicle_type,vendor,branch,rate_rupees,qty';
      const base = (date: string, vendor: string, rate: number) =>
        `${date},${route.origin.name},${route.origin.state},${route.destination.name},${route.destination.state},${vt.name},${vendor},${branch.code},${rate},1`;
      const csv = [
        head,
        base(d(200), v1.code as string, 700),
        base(d(210), 'Unknown Broker Ltd', 800),
        `${d(220)},Nowhere${fx.sfx},Goa,${route.destination.name},${route.destination.state},${vt.name},,${branch.code},900,1`,
        base(d(900), v1.code as string, 650),
      ].join('\n');
      const up = await http()
        .post('/api/v1/imports/rates')
        .set(bearer(admin))
        .attach('file', Buffer.from(csv), { filename: 'rates.csv', contentType: 'text/csv' })
        .expect(202);
      expect(up.body.status).toBe('VALIDATED');
      const id = up.body.id as string;
      // the unknown location and the row older than 24 months are errors; the unknown vendor is only a warning
      const blocked = await http()
        .post(`/api/v1/imports/${id}/approve`)
        .set(bearer(admin))
        .send({})
        .expect(422);
      expect(blocked.body.code).toBe('IMPORT_HAS_ERRORS');
      const unresolved = await get(admin, `/rates/import/${id}/unresolved`).expect(200);
      expect(unresolved.body.unresolvedRows).toBeGreaterThanOrEqual(2);
      await http().post(`/api/v1/imports/${id}/reject`).set(bearer(admin)).expect(200);

      const good = [
        head,
        base(d(200), v1.code as string, 700),
        base(d(210), 'Unknown Broker Ltd', 800),
      ].join('\n');
      const up2 = await http()
        .post('/api/v1/imports/rates')
        .set(bearer(admin))
        .attach('file', Buffer.from(good), { filename: 'rates.csv', contentType: 'text/csv' })
        .expect(202);
      expect(up2.body.status).toBe('VALIDATED');
      const before = await prisma.rateHistory.count({ where: { routeId: fx.routeId } });
      const ok = await http()
        .post(`/api/v1/imports/${up2.body.id}/approve`)
        .set(bearer(admin))
        .send({ onDuplicate: 'skip' })
        .expect(200);
      expect(ok.body.status).toBe('COMMITTED');
      const rows = await prisma.rateHistory.findMany({ where: { importBatchId: up2.body.id } });
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.isImported && r.placementId === null)).toBe(true);
      expect(rows.filter((r) => r.vendorId === null)).toHaveLength(1);
      expect(await prisma.rateHistory.count({ where: { routeId: fx.routeId } })).toBe(before + 2);

      // the same file again: exact repeats are duplicates and nothing is written twice
      const again = await http()
        .post('/api/v1/imports/rates')
        .set(bearer(admin))
        .attach('file', Buffer.from(good), { filename: 'rates.csv', contentType: 'text/csv' })
        .expect(202);
      await http()
        .post(`/api/v1/imports/${again.body.id}/approve`)
        .set(bearer(admin))
        .send({ onDuplicate: 'skip' })
        .expect(200);
      expect(await prisma.rateHistory.count({ where: { routeId: fx.routeId } })).toBe(before + 2);

      // imported history is visible in the route benchmark and in the analysis
      const bench = await get(
        md,
        `/rates/benchmark?routeId=${fx.routeId}&vehicleTypeId=${fx.vehicleTypeId}`,
      ).expect(200);
      expect(bench.body.empty).not.toBe(true);
      const summary = await get(md, `/rates/analysis/summary?by=route`).expect(200);
      expect(summary.body.data.find((r: { key: string }) => r.key === fx.routeId).n).toBe(6);
      await http()
        .get('/api/v1/rates/import/x/unresolved')
        .set(bearer(md))
        .expect((r) => expect([403, 404, 422]).toContain(r.status));
    });
  });
});
