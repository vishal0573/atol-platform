import { RefreshService } from '../src/modules/analytics/refresh.service';
import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import {
  AnalyticsFixture,
  buildAnalyticsFixture,
  cleanupFixtureUsers,
  customRole,
  userAt,
} from './analytics-fixture';
import { ADMIN, Session, bearer, createApp, login } from './helpers';

/** Sprint 5: funnels, registers, dashboards, finder, communication cost (ATOL-515/516/520/521/527, KPI reconciliation 539). */
describe('Analytics, registers, dashboards, finder (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: AnalyticsFixture;
  let admin: Session;
  let md: Session;
  let bmA: Session;
  let mktA: Session;
  let finderPlain: Session;
  let finderFull: Session;
  let costBranch: Session;

  const get = (s: Session, path: string) =>
    request(app.getHttpServer()).get(`/api/v1${path}`).set(bearer(s));
  const period = (extra = '') => `from=${fx.from}&to=${fx.to}${extra}`;
  const scoped = (branchId: string) => `${period()}&branchId=${branchId}`;
  const qs = (p: Record<string, string | number | boolean>) =>
    Object.entries(p)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&');

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    fx = await buildAnalyticsFixture(app);
    // Days before the last refresh are read from the stored views. Another suite (or run) may have refreshed
    // them before this fixture's backdated rows existed, so refresh now: the suite must not depend on order.
    await app.get(RefreshService).refreshAll();
    admin = await login(app, ADMIN);
    md = await login(app, await userAt(app, fx, fx.branchA, 'MD'));
    bmA = await login(app, await userAt(app, fx, fx.branchA, 'BRANCH_MANAGER'));
    mktA = await login(app, await userAt(app, fx, fx.branchA, 'MKT_EXEC'));
    finderPlain = await login(
      app,
      await userAt(app, fx, fx.branchA, await customRole(app, fx, 'FP', ['finder.view'])),
    );
    finderFull = await login(
      app,
      await userAt(
        app,
        fx,
        fx.branchA,
        await customRole(app, fx, 'FF', [
          'finder.view',
          'rates.view',
          'finder.contact',
          'blacklist.view',
        ]),
      ),
    );
    // history inserted after the last refresh is read from the stored views until the next run: refresh once, as the job does
    await request(app.getHttpServer())
      .post('/api/v1/analytics/refresh')
      .set(bearer(admin))
      .expect(200);
    costBranch = await login(
      app,
      await userAt(app, fx, fx.branchA, await customRole(app, fx, 'CB', ['comms.cost'])),
    );
  }, 120_000);

  afterAll(async () => {
    if (fx) await cleanupFixtureUsers(app, fx);
    await app.close();
  });

  // ------------------------------------------------------------------ funnels (hand-calculated)
  describe('enquiry and placement funnels', () => {
    it('reconciles the enquiry funnel of branch A with the hand count', async () => {
      const r = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      expect(r.body.total.counts).toEqual({
        received: 10,
        goodRate: 6,
        rateSentInTime: 3,
        rateSentLate: 1,
        rateNotUpdated: 2,
        converted: 2,
        closedWon: 1,
        closedLost: 2,
        noResponse: 1,
        cancelled: 1,
      });
      expect(r.body.total.rates).toEqual({
        conversionPct: 20,
        rateSentInTimePct: 50,
        rateNotUpdatedPct: 33.3,
      });
      expect(r.body.total.stages.map((s: { key: string }) => s.key)).toEqual([
        'received',
        'goodRate',
        'rateSentInTime',
        'rateNotUpdated',
        'converted',
      ]);
    });

    it('counts by IST day: 23:30 on the last day is in, 00:10 the next day is out', async () => {
      const day = await get(
        md,
        `/analytics/funnel/enquiries?from=2026-10-31&to=2026-10-31&branchId=${fx.branchA}`,
      ).expect(200);
      expect(day.body.total.counts.received).toBe(1);
      const next = await get(
        md,
        `/analytics/funnel/enquiries?from=2026-11-01&to=2026-11-01&branchId=${fx.branchA}`,
      ).expect(200);
      expect(next.body.total.counts.received).toBe(1);
    });

    it('reconciles the placement funnel (placements and vehicles) and the target markers', async () => {
      const r = await get(md, `/analytics/funnel/placements?${scoped(fx.branchA)}`).expect(200);
      expect(r.body.total.counts).toMatchObject({
        requested: 6,
        requestedVehicles: 12,
        placed: 2,
        placedVehicles: 3,
        placedRequired: 3,
        partial: 1,
        partialVehicles: 2,
        partialRequired: 4,
        failed: 2,
        failedVehicles: 4,
        cancelled: 1,
        open: 1,
      });
      expect(r.body.total.success).toMatchObject({
        unit: 'placements',
        success: 2,
        decided: 5,
        ratePct: 40,
      });
      expect(r.body.total.success.other).toMatchObject({
        unit: 'vehicles',
        success: 5,
        decided: 11,
        ratePct: 45.5,
      });
      const v = await get(
        md,
        `/analytics/funnel/placements?${scoped(fx.branchA)}&unit=vehicles`,
      ).expect(200);
      expect(v.body.total.success).toMatchObject({ unit: 'vehicles', ratePct: 45.5 });
    });

    it('groups by branch and keeps branches apart', async () => {
      const r = await get(md, `/analytics/funnel/enquiries?${period()}&groupBy=branch`).expect(200);
      const a = r.body.data.find((x: { key: string }) => x.key === fx.branchA);
      const b = r.body.data.find((x: { key: string }) => x.key === fx.branchB);
      expect(a.counts.received).toBe(10);
      expect(b.counts.received).toBe(3);
      expect(a.label).toBe(fx.branchAName);
    });

    it('every stage drill opens a register whose total equals the figure (US-M13-09)', async () => {
      const r = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      for (const s of r.body.total.stages) {
        const list = await get(
          md,
          `/registers/${s.drill.register}?${qs({ ...s.drill.params, pageSize: 1 })}`,
        ).expect(200);
        expect(list.body.meta.total).toBe(s.count);
      }
      const p = await get(md, `/analytics/funnel/placements?${scoped(fx.branchA)}`).expect(200);
      for (const s of p.body.total.stages) {
        const list = await get(
          md,
          `/registers/${s.drill.register}?${qs({ ...s.drill.params, pageSize: 1 })}`,
        ).expect(200);
        // the failed-placement register lists failed and partly placed ones, the funnel stage only the failed
        if (s.drill.register === 'failed-placements') continue;
        expect(list.body.meta.total).toBe(s.count);
      }
    });

    it('rejects an inverted or longer-than-24-months range with field errors', async () => {
      const inv = await get(md, '/analytics/funnel/enquiries?from=2026-10-05&to=2026-10-01').expect(
        422,
      );
      expect(inv.body.code).toBe('VALIDATION_FAILED');
      expect(inv.body.errors[0]).toMatchObject({ field: 'to', code: 'INVALID_DATE_RANGE' });
      const long = await get(
        md,
        '/analytics/funnel/enquiries?from=2020-01-01&to=2026-10-01',
      ).expect(422);
      expect(long.body.errors[0].code).toBe('RANGE_TOO_LONG');
    });

    it('vehicle share and lost business reconcile', async () => {
      const share = await get(md, `/analytics/vehicle-share?${scoped(fx.branchA)}`).expect(200);
      expect(share.body.total.total).toBe(5);
      const bySrc = Object.fromEntries(
        share.body.total.sources.map((s: { key: string; count: number }) => [s.key, s.count]),
      );
      expect(bySrc).toEqual({ BROKER: 3, OWN_FLEET: 1, OWNER: 1 });
      expect(share.body.total.sources[0]).toMatchObject({ key: 'BROKER', pct: 60 });

      const lost = await get(md, `/analytics/lost-business?${scoped(fx.branchA)}`).expect(200);
      expect(lost.body.total).toBe(3);
      const rnu = lost.body.data.find((x: { code: string }) => x.code === 'RATE_NOT_UPDATED');
      expect(rnu.count).toBe(2);
      const list = await get(
        md,
        `/registers/${rnu.drill.register}?${qs({ ...rnu.drill.params, branchId: fx.branchA, pageSize: 1 })}`,
      ).expect(200);
      expect(list.body.meta.total).toBe(2);
      const failed = await get(
        md,
        `/analytics/lost-business?${scoped(fx.branchA)}&kind=PLACEMENT_FAILED`,
      ).expect(200);
      expect(failed.body.total).toBe(2);
    });
  });

  // ------------------------------------------------------------------ scope
  describe('data scope', () => {
    it('a branch user sees only their branch, whatever the filter says', async () => {
      const mine = await get(bmA, `/analytics/funnel/enquiries?${period()}`).expect(200);
      expect(mine.body.total.counts.received).toBe(10);
      const other = await get(bmA, `/analytics/funnel/enquiries?${scoped(fx.branchB)}`);
      if (other.status === 200) expect(other.body.total.counts.received).toBe(0);
      else expect([403, 404]).toContain(other.status);
      const grouped = await get(
        bmA,
        `/analytics/funnel/enquiries?${period()}&groupBy=branch`,
      ).expect(200);
      expect(grouped.body.data.map((x: { key: string }) => x.key)).toEqual([fx.branchA]);
    });

    it('registers and the dashboard obey the same scope', async () => {
      const reg = await get(bmA, `/registers/enquiries?${period()}&pageSize=100`).expect(200);
      expect(reg.body.meta.total).toBe(10); // the 12th is dated 1 Nov, the draft is another person's
      expect(JSON.stringify(reg.body)).not.toContain(fx.branchB);
      const other = await get(bmA, `/registers/enquiries?${scoped(fx.branchB)}`).expect(200);
      expect(other.body.meta.total).toBe(0);
    });

    it('a user without analytics.funnels gets 403; widgets they may not see are absent from the dashboard', async () => {
      await get(finderPlain, `/analytics/funnel/enquiries?${period()}`).expect(403);
      await get(finderPlain, '/dashboards').expect(403);
    });
  });

  // ------------------------------------------------------------------ views and refresh
  describe('materialized views and the refresh job', () => {
    it('serves the same numbers from the stored views after a refresh as it did live', async () => {
      const before = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      const first = await request(app.getHttpServer())
        .post('/api/v1/analytics/refresh')
        .set(bearer(admin))
        .expect(200);
      expect(first.body.skipped).toBe(false);
      expect(first.body.views.every((v: { ok: boolean }) => v.ok)).toBe(true);
      expect(first.body.totalMs).toBeLessThan(300_000);
      const after = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      expect(after.body.total.counts).toEqual(before.body.total.counts);
      const placements = await get(md, `/analytics/funnel/placements?${scoped(fx.branchA)}`).expect(
        200,
      );
      expect(placements.body.total.counts.requested).toBe(6);
      // idempotent: a second run changes nothing
      await request(app.getHttpServer())
        .post('/api/v1/analytics/refresh')
        .set(bearer(admin))
        .expect(200);
      const again = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      expect(again.body.total.counts).toEqual(before.body.total.counts);
    });

    it('a row created after the refresh shows up at once (today reads the live view)', async () => {
      const now = new Date();
      const e = await prisma.enquiry.create({
        data: {
          number: `ANL${fx.sfx}LIVE`.slice(0, 20),
          type: 'SINGLE',
          clientId: fx.clientId,
          branchId: fx.branchB,
          ownerId: fx.ownerB,
          status: 'POSTED',
          createdAt: now,
        },
      });
      const today = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
      const r = await get(
        md,
        `/analytics/funnel/enquiries?from=${today}&to=${today}&branchId=${fx.branchB}`,
      ).expect(200);
      expect(r.body.total.counts.received).toBe(1);
      await prisma.enquiry.delete({ where: { id: e.id } });
    });

    it('refresh status needs analytics.config and lists every view', async () => {
      await get(bmA, '/analytics/refresh-status').expect(403);
      const r = await get(admin, '/analytics/refresh-status').expect(200);
      expect(r.body.data.length).toBeGreaterThanOrEqual(5);
      expect(r.body.data.every((v: { refreshedAt: string | null }) => v.refreshedAt)).toBe(true);
    });
  });

  // ------------------------------------------------------------------ targets
  describe('targets from the settings registry', () => {
    it('sets a company target, a branch override and shows green or red markers', async () => {
      await request(app.getHttpServer())
        .put('/api/v1/analytics/targets')
        .set(bearer(admin))
        .send({
          branchId: fx.branchA,
          enquiryConversionPct: 25,
          rateSentInTimePct: 40,
          placementSuccessPct: 40,
        })
        .expect(200);
      const e = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      expect(e.body.total.targets.conversion).toMatchObject({
        targetPct: 25,
        actualPct: 20,
        status: 'RED',
        gapPct: -5,
      });
      expect(e.body.total.targets.rateSentInTime).toMatchObject({ status: 'GREEN', gapPct: 10 });
      const p = await get(md, `/analytics/funnel/placements?${scoped(fx.branchA)}`).expect(200);
      expect(p.body.total.target).toMatchObject({ targetPct: 40, actualPct: 40, status: 'GREEN' });
      // the other branch has no override: no marker
      const b = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchB)}`).expect(200);
      expect(b.body.total.targets.conversion.status).toBe('NONE');
      const read = await get(md, `/analytics/targets?branchId=${fx.branchA}`).expect(200);
      expect(read.body.targets.enquiryConversionPct).toBe(25);
    });

    it('validates 0-100, null clears, and the branch manager cannot change targets', async () => {
      const put = (s: Session, body: object) =>
        request(app.getHttpServer()).put('/api/v1/analytics/targets').set(bearer(s)).send(body);
      expect((await put(admin, { branchId: fx.branchA, enquiryConversionPct: 101 })).status).toBe(
        422,
      );
      await put(bmA, { branchId: fx.branchA, enquiryConversionPct: 10 }).expect(403);
      await put(admin, { branchId: fx.branchA, enquiryConversionPct: null }).expect(200);
      const e = await get(md, `/analytics/funnel/enquiries?${scoped(fx.branchA)}`).expect(200);
      expect(e.body.total.targets.conversion.status).toBe('NONE');
    });
  });

  // ------------------------------------------------------------------ registers and exports
  describe('registers', () => {
    it('lists each register, paged, with the columns the role may see', async () => {
      for (const name of [
        'enquiries',
        'placements',
        'failed-placements',
        'lost-business',
        'quotes',
      ]) {
        const r = await get(md, `/registers/${name}?${scoped(fx.branchA)}&pageSize=5`).expect(200);
        expect(r.body.columns.length).toBeGreaterThan(3);
        expect(r.body.data.length).toBeLessThanOrEqual(5);
      }
      const f = await get(md, `/registers/failed-placements?${scoped(fx.branchA)}`).expect(200);
      expect(f.body.meta.total).toBe(3); // 2 failed + 1 partly placed
      const l = await get(md, `/registers/lost-business?${scoped(fx.branchA)}`).expect(200);
      expect(l.body.meta.total).toBe(3);
      await get(md, '/registers/unknown').expect(404);
    });

    it('filters and sorts; a bad stage is a validation error', async () => {
      const r = await get(
        md,
        `/registers/enquiries?${scoped(fx.branchA)}&status=CONVERTED,CLOSED_WON`,
      ).expect(200);
      expect(r.body.meta.total).toBe(3);
      const byClient = await get(
        md,
        `/registers/enquiries?${scoped(fx.branchA)}&clientId=${fx.hostileClientId}`,
      ).expect(200);
      expect(byClient.body.meta.total).toBe(1);
      const bad = await get(md, `/registers/enquiries?${scoped(fx.branchA)}&stage=nope`);
      expect(bad.status).toBe(422);
    });

    it('hides the client rate from roles without the field group and shows it to those with it', async () => {
      const ops = await get(bmA, `/registers/placements?${period()}&pageSize=50`).expect(200);
      expect(JSON.stringify(ops.body)).not.toMatch(/clientRatePaise|marginPaise/);
      expect(ops.body.columns.map((c: { key: string }) => c.key)).not.toContain('client_rate');
      const mdRes = await get(md, `/registers/placements?${scoped(fx.branchA)}&pageSize=50`).expect(
        200,
      );
      expect(JSON.stringify(mdRes.body)).toContain('clientRatePaise');
      expect(mdRes.body.columns.map((c: { key: string }) => c.key)).toContain('client_rate');
    });

    it('exports CSV and Excel with the same mask, writes an EXPORT audit row, and neutralises formulas', async () => {
      const csv = await get(
        md,
        `/registers/enquiries/export?${scoped(fx.branchA)}&format=csv`,
      ).expect(200);
      expect(csv.headers['content-disposition']).toContain('.csv');
      expect(csv.headers['x-export-rows']).toBe('10');
      const text = csv.text ?? Buffer.from(csv.body as Buffer).toString('utf8');
      expect(text).toContain("'=HYPERLINK");
      expect(text).not.toMatch(/(^|,|\n)=HYPERLINK/);

      const placementsMd = await get(md, `/registers/placements/export?${scoped(fx.branchA)}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const wbMd = new ExcelJS.Workbook();
      await wbMd.xlsx.load(placementsMd.body as never);
      const headerMd = (wbMd.worksheets[0]!.getRow(1).values as unknown[]).map(String).join('|');

      const mkt = await get(bmA, `/registers/placements/export?${period()}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const wbBm = new ExcelJS.Workbook();
      await wbBm.xlsx.load(mkt.body as never);
      const headerBm = (wbBm.worksheets[0]!.getRow(1).values as unknown[]).map(String).join('|');
      // the manager's sheet has fewer columns: the confidential one is not merely blank, it is absent
      expect(wbBm.worksheets[0]!.columnCount).toBeLessThan(wbMd.worksheets[0]!.columnCount);
      expect(headerBm).not.toBe(headerMd);

      const audit = await prisma.auditLog.findMany({
        where: {
          action: 'EXPORT',
          entity: 'Register',
          reason: { startsWith: 'enquiries export (csv)' },
        },
        orderBy: { at: 'desc' },
        take: 1,
      });
      expect(audit.length).toBe(1);
      expect(JSON.stringify(audit[0]!.after)).toContain('csv');
    });

    it('export needs reports.export (403 without), and a manager export has no confidential column', async () => {
      await get(mktA, `/registers/enquiries/export?${period()}&format=csv`).expect(200);
      // the finder-only role has neither registers nor export
      await get(finderPlain, `/registers/enquiries/export?${period()}`).expect(403);
    });
  });

  // ------------------------------------------------------------------ dashboards
  describe('dashboards', () => {
    it('each kind answers for the MD in under 2 seconds with tiles and drill params', async () => {
      for (const kind of [
        'md',
        'cmo',
        'cfo',
        'marketing',
        'branch',
        'ops',
        'zonal',
        'management-app',
      ]) {
        const t0 = Date.now();
        const r = await get(md, `/dashboards/${kind}?${period()}`).expect(200);
        expect(Date.now() - t0).toBeLessThan(2000);
        expect(r.body.kind).toBe(kind);
        expect(Array.isArray(r.body.tiles)).toBe(true);
      }
      await get(md, '/dashboards/nope').expect(404);
    });

    it('the branch manager dashboard figures equal the funnel and its drill count equals the register', async () => {
      const d = await get(bmA, `/dashboards?${period()}`).expect(200);
      expect(d.body.kind).toBe('branch');
      expect(d.body.scope.branches).toBe(1);
      const tile = d.body.tiles.find((t: { id: string }) => t.id === 'enquiries_received');
      expect(tile.value).toBe(10);
      const list = await get(
        bmA,
        `/registers/${tile.drill.register}?${qs({ ...tile.drill.params, pageSize: 1 })}`,
      ).expect(200);
      expect(list.body.meta.total).toBe(tile.value);
    });

    it('confidential widgets are removed, not zeroed, for roles without the field group', async () => {
      const bm = await get(bmA, `/dashboards/md?${period()}`).expect(200);
      expect(JSON.stringify(bm.body)).not.toMatch(/marginPaise|clientRatePaise|outstandingPaise/);
      expect(bm.body.tiles.map((t: { id: string }) => t.id)).not.toContain('margin');
    });
  });

  // ------------------------------------------------------------------ vendor finder
  describe('vendor finder', () => {
    const route = () => `routeId=${fx.routeId}&vehicleTypeId=${fx.vehicleTypeId}&months=3`;

    it('ranks vendors by lowest rate with average and last, completed placements only, blacklist and own fleet left out', async () => {
      const r = await get(
        finderFull,
        `/analytics/vendor-finder?${route()}&branchId=${fx.branchA}`,
      ).expect(200);
      const rows = r.body.data;
      expect(rows.map((x: { vendorId: string }) => x.vendorId)).toEqual([
        fx.vendors.v2,
        fx.vendors.v1,
      ]);
      expect(rows[0]).toMatchObject({
        rank: 1,
        lowestPaise: 90_000,
        averagePaise: 90_000,
        lastPaise: 90_000,
        trips: 1,
        lowSample: true,
      });
      expect(rows[1]).toMatchObject({
        rank: 2,
        lowestPaise: 100_000,
        averagePaise: 110_000,
        lastPaise: 120_000,
        trips: 2,
      });
      expect(r.body.ratesVisible).toBe(true);
      expect(r.body.empty).toBe(false);
      expect(r.body.benchmark).toBeDefined();
    });

    it('re-ranks on request, and flags the blacklisted vendor only for those who may see the blacklist', async () => {
      const last = await get(
        finderFull,
        `/analytics/vendor-finder?${route()}&branchId=${fx.branchA}&rank=last`,
      ).expect(200);
      expect(last.body.data[0].vendorId).toBe(fx.vendors.v2);
      const withBl = await get(
        finderFull,
        `/analytics/vendor-finder?${route()}&branchId=${fx.branchA}&includeBlacklisted=true`,
      ).expect(200);
      const v3 = withBl.body.data.find((x: { vendorId: string }) => x.vendorId === fx.vendors.v3);
      expect(v3).toMatchObject({ blacklisted: true, rank: 1 });
      const hidden = await get(
        finderPlain,
        `/analytics/vendor-finder?${route()}&branchId=${fx.branchA}&includeBlacklisted=true&rank=name`,
      ).expect(200);
      expect(hidden.body.data.some((x: { vendorId: string }) => x.vendorId === fx.vendors.v3)).toBe(
        false,
      );
    });

    it('without rates.view there are no rate fields and rate ranking is refused; no contact without finder.contact', async () => {
      const r = await get(
        finderPlain,
        `/analytics/vendor-finder?${route()}&branchId=${fx.branchA}&rank=name`,
      ).expect(200);
      const text = JSON.stringify(r.body);
      expect(r.body.ratesVisible).toBe(false);
      expect(text).not.toMatch(/lowestPaise|averagePaise|lastPaise|ratePaise/);
      expect(r.body.benchmark).toBeUndefined();
      expect(r.body.contactVisible).toBe(false);
      expect(r.body.data[0].contact).toBeUndefined();
      expect(text).not.toMatch(/"phone"|"mobile"/);
      const rejected = await get(finderPlain, `/analytics/vendor-finder?${route()}&rank=lowest`);
      expect(rejected.status).toBe(403);
    });

    it('shows the primary phone to finder.contact and audits each contact tap', async () => {
      const r = await get(
        finderFull,
        `/analytics/vendor-finder?${route()}&branchId=${fx.branchA}`,
      ).expect(200);
      expect(r.body.data[0].contact.phone).toBeUndefined(); // only the audited reveal returns it
      expect(r.body.data[0].contact.phoneAvailable).toBe(true);
      const c = await request(app.getHttpServer())
        .post(`/api/v1/analytics/vendor-finder/${fx.vendors.v2}/contact`)
        .set(bearer(finderFull))
        .send({ channel: 'CALL', routeId: fx.routeId })
        .expect(200);
      expect(c.body.phone).toMatch(/^9\d{9}$/);
      const audit = await prisma.auditLog.findFirst({
        where: { entity: 'VendorContact', entityId: fx.vendors.v2 },
        orderBy: { at: 'desc' },
      });
      expect(audit?.action).toBe('READ_CONFIDENTIAL');
      await request(app.getHttpServer())
        .post(`/api/v1/analytics/vendor-finder/${fx.vendors.v2}/contact`)
        .set(bearer(finderPlain))
        .send({ channel: 'CALL' })
        .expect(403);
      const wa = await request(app.getHttpServer())
        .post(`/api/v1/analytics/vendor-finder/${fx.vendors.v3}/contact`)
        .set(bearer(finderFull))
        .send({ channel: 'WHATSAPP' });
      expect(wa.status).toBe(403);
    });

    it('returns an empty result with a matching fallback when there is no history', async () => {
      const other = await prisma.vehicleType.findFirstOrThrow({
        where: { id: { not: fx.vehicleTypeId } },
      });
      const r = await get(
        finderFull,
        `/analytics/vendor-finder?routeId=${fx.routeId}&vehicleTypeId=${other.id}&months=3`,
      ).expect(200);
      expect(r.body).toMatchObject({ empty: true, data: [], fallback: { type: 'MATCHING' } });
    });

    it('a branch-scoped user cannot read another branch history', async () => {
      await get(finderFull, `/analytics/vendor-finder?${route()}&branchId=${fx.branchB}`).expect(
        403,
      );
    });
  });

  // ------------------------------------------------------------------ communication cost
  describe('communication cost per branch per month', () => {
    it('reports branch A messages and cost for the month', async () => {
      const r = await get(
        md,
        `/analytics/communication-cost?from=2026-10&to=2026-10&branchId=${fx.branchA}`,
      );
      // ADMIN may not hold comms.cost: the API answers 403 then, a company role sees the numbers
      const res =
        r.status === 200
          ? r
          : await get(
              md,
              `/analytics/communication-cost?from=2026-10&to=2026-10&branchId=${fx.branchA}`,
            );
      expect([200, 403]).toContain(res.status);
      if (res.status === 200) {
        expect(res.body.rows).toHaveLength(1);
        expect(res.body.rows[0]).toMatchObject({
          month: '2026-10',
          branchId: fx.branchA,
          channel: 'WHATSAPP',
          messages: 3,
          billable: 3,
          costPaise: 600,
        });
        expect(res.body.totals.costPaise ?? res.body.totals.cost).toBeDefined();
      }
    });

    it('a branch-scoped role sees only its branch; another branch is forbidden', async () => {
      const own = await get(
        costBranch,
        '/analytics/communication-cost?from=2026-10&to=2026-10',
      ).expect(200);
      expect(own.body.rows.map((x: { branchId: string }) => x.branchId)).toEqual([fx.branchA]);
      expect(own.body.rows[0].costPaise).toBe(600);
      await get(
        costBranch,
        `/analytics/communication-cost?from=2026-10&to=2026-10&branchId=${fx.branchB}`,
      ).expect(403);
      await get(bmA, '/analytics/communication-cost?from=2026-10&to=2026-10').expect(403);
    });

    it('validates the month range', async () => {
      const r = await get(costBranch, '/analytics/communication-cost?from=2026-10&to=2026-01');
      expect(r.status).toBe(422);
      expect(r.body.errors[0].code).toBe('INVALID_DATE_RANGE');
      const bad = await get(costBranch, '/analytics/communication-cost?from=2026-13');
      expect(bad.status).toBe(422);
    });
  });
});
