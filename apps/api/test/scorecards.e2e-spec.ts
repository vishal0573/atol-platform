import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ScorecardsService } from '../src/modules/scorecards/scorecards.service';
import {
  AnalyticsFixture,
  buildAnalyticsFixture,
  cleanupFixtureUsers,
  customRole,
  userAt,
} from './analytics-fixture';
import { ADMIN, Session, bearer, createApp, login } from './helpers';

/** Sprint 6: scorecards, league, inactive brokers, vendor scorecard and leaderboard, client feedback (ATOL-601/602/615). */
describe('Scorecards, league and feedback (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: AnalyticsFixture;
  let admin: Session;
  let md: Session;
  let bmA: Session;
  let bmB: Session;
  let plainVendorView: Session;
  let fullVendorView: Session;

  const get = (s: Session, path: string) =>
    request(app.getHttpServer()).get(`/api/v1${path}`).set(bearer(s));
  const send = (method: 'post' | 'put', s: Session, path: string, body: object = {}) =>
    request(app.getHttpServer())[method](`/api/v1${path}`).set(bearer(s)).send(body);
  const range = () => `from=${fx.from}&to=${fx.to}`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    fx = await buildAnalyticsFixture(app);
    admin = await login(app, ADMIN);
    md = await login(app, await userAt(app, fx, fx.branchA, 'MD'));
    bmA = await login(app, await userAt(app, fx, fx.branchA, 'BRANCH_MANAGER'));
    bmB = await login(app, await userAt(app, fx, fx.branchB, 'BRANCH_MANAGER'));
    plainVendorView = await login(
      app,
      await userAt(
        app,
        fx,
        fx.branchA,
        await customRole(app, fx, 'SV1', ['scores.view', 'vendors.view']),
      ),
    );
    fullVendorView = await login(
      app,
      await userAt(
        app,
        fx,
        fx.branchA,
        await customRole(app, fx, 'SV2', ['scores.view', 'vendors.view', 'blacklist.view']),
      ),
    );
  }, 120_000);

  afterAll(async () => {
    await prisma.scorecard.deleteMany({
      where: { subjectId: { in: [fx.branchA, fx.branchB, fx.ownerA, fx.ownerB] } },
    });
    await cleanupFixtureUsers(app, fx);
    await app.close();
  });

  describe('scorecard list and detail', () => {
    it('ranks branches for a company viewer and only the own branch for a branch manager', async () => {
      // filter to this run's branches: the shared e2e database holds branches from many runs, more than one page
      const all = await get(
        md,
        `/scorecards?subjectType=BRANCH&${range()}&q=${fx.sfx}&pageSize=100`,
      ).expect(200);
      const ids = all.body.data.map((r: { subjectId: string }) => r.subjectId);
      expect(ids).toEqual(expect.arrayContaining([fx.branchA, fx.branchB]));
      const a = all.body.data.find((r: { subjectId: string }) => r.subjectId === fx.branchA);
      expect(typeof a.score).toBe('number');
      expect(a.score).toBeGreaterThanOrEqual(0);
      expect(a.score).toBeLessThanOrEqual(100);
      expect(all.body.period.type).toBe('CUSTOM');

      const own = await get(
        bmA,
        `/scorecards?subjectType=BRANCH&${range()}&q=${fx.sfx}&pageSize=100`,
      ).expect(200);
      const ownIds = own.body.data.map((r: { subjectId: string }) => r.subjectId);
      expect(ownIds).toContain(fx.branchA);
      expect(ownIds).not.toContain(fx.branchB);
    });

    it('keeps other branches out of employee scorecards and answers 404 for a hidden subject', async () => {
      const emp = await get(bmA, `/scorecards?subjectType=EMPLOYEE&${range()}&pageSize=100`).expect(
        200,
      );
      const ids = emp.body.data.map((r: { subjectId: string }) => r.subjectId);
      expect(ids).toContain(fx.ownerA);
      expect(ids).not.toContain(fx.ownerB);
      await get(bmA, `/scorecards/BRANCH/${fx.branchB}?${range()}`).expect(404);
      await get(bmA, `/scorecards/EMPLOYEE/${fx.ownerB}?${range()}`).expect(404);
      const detail = await get(bmA, `/scorecards/EMPLOYEE/${fx.ownerA}?${range()}`).expect(200);
      expect(detail.body.subjectId).toBe(fx.ownerA);
      expect(detail.body.metrics).toBeDefined();
    });

    it('is closed to users without scores.view', async () => {
      const noView = await login(
        app,
        await userAt(app, fx, fx.branchA, await customRole(app, fx, 'NV', ['vendors.view'])),
      );
      await get(noView, `/scorecards?subjectType=BRANCH`).expect(403);
      await get(noView, `/scorecards/league`).expect(403);
    });
  });

  describe('nightly snapshots', () => {
    it('writes day, week and month rows once and a second run changes nothing', async () => {
      const svc = app.get(ScorecardsService);
      const run = () => svc.nightly(new Date('2026-10-16T21:00:00Z'), '2026-10-15');
      const first = await run();
      expect(first.written).toBeGreaterThan(0);
      const count = () =>
        prisma.scorecard.count({ where: { subjectType: 'BRANCH', subjectId: fx.branchA } });
      const n1 = await count();
      expect(n1).toBeGreaterThanOrEqual(3);
      await run();
      expect(await count()).toBe(n1);

      const month = await get(
        md,
        `/scorecards?subjectType=BRANCH&periodType=MONTH&periodStart=2026-10-01&pageSize=100`,
      ).expect(200);
      expect(month.body.source).toBe('SNAPSHOT');
      const a = month.body.data.find((r: { subjectId: string }) => r.subjectId === fx.branchA);
      expect(a).toBeDefined();
      expect(a.rank).toBeGreaterThanOrEqual(1);
      // live custom range over the same days and the stored month agree
      const live = await get(md, `/scorecards/BRANCH/${fx.branchA}?${range()}`).expect(200);
      expect(live.body.score).toBe(a.score);
    });

    it('limits an on-demand refresh to one a minute per user', async () => {
      await send('post', bmA, `/scorecards/BRANCH/${fx.branchA}/refresh`).expect(200);
      const again = await send('post', bmA, `/scorecards/BRANCH/${fx.branchA}/refresh`);
      expect(again.status).toBe(429);
      await send('post', bmB, `/scorecards/BRANCH/${fx.branchA}/refresh`).expect(404);
    });
  });

  describe('league table', () => {
    it('is closed to a branch manager, ranks branches for a company viewer and rolls up to zones', async () => {
      await get(bmA, `/scorecards/league?${range()}`).expect(403);
      const res = await get(md, `/scorecards/league?level=branch&${range()}`).expect(200);
      const rows = res.body.data as { id: string; rank: number | null; score: number | null }[];
      const ranked = rows.filter((r) => r.rank !== null);
      expect(ranked.length).toBeGreaterThan(0);
      expect(rows.map((r) => r.id)).toEqual(expect.arrayContaining([fx.branchA, fx.branchB]));
      const mum = await prisma.branch.findUniqueOrThrow({ where: { id: fx.branchA } });
      const zone = await get(md, `/scorecards/league?level=zone&${range()}`).expect(200);
      const z = zone.body.data.find((r: { id: string }) => r.id === mum.zoneId);
      expect(z.branches).toBeGreaterThanOrEqual(2);
    });
  });

  describe('vendor scorecard, inactive brokers, config', () => {
    it('shows a blacklisted vendor with a banner and the reason only with blacklist.view', async () => {
      const plain = await get(
        plainVendorView,
        `/vendors/${fx.vendors.v3}/scorecard?${range()}`,
      ).expect(200);
      expect(plain.body.vendor.blacklisted).toBe(true);
      expect(plain.body.vendor.blacklistReason).toBeNull();
      const full = await get(
        fullVendorView,
        `/vendors/${fx.vendors.v3}/scorecard?${range()}`,
      ).expect(200);
      expect(full.body.vendor.blacklisted).toBe(true);
      expect(full.body.vendor.blacklistReason).toBeTruthy();
      const clean = await get(md, `/vendors/${fx.vendors.v1}/scorecard?${range()}`).expect(200);
      expect(clean.body.vendor.blacklisted).toBe(false);
      expect(JSON.stringify(clean.body)).not.toMatch(/ratePaise|clientRate|margin/i);
    });

    it('lists inactive brokers inside the data scope', async () => {
      const res = await get(md, `/scorecards/inactive-brokers?days=30&pageSize=100`).expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      await get(
        await login(
          app,
          await userAt(app, fx, fx.branchA, await customRole(app, fx, 'NI', ['scores.view'])),
        ),
        `/scorecards/inactive-brokers`,
      ).expect(403);
    });

    it('validates and stores score weights, administrator only', async () => {
      await send('put', bmA, `/scorecards/config`, { subject: 'branch', weights: {} }).expect(403);
      const bad = await send('put', admin, `/scorecards/config`, {
        subject: 'branch',
        weights: {
          ackOnTime: 50,
          slaCompliance: 50,
          quoteCollection: 50,
          placementSuccess: 0,
          rateSentInTime: 0,
          clientRating: 0,
        },
      });
      expect(bad.status).toBe(422);
      const before = (await get(admin, `/scorecards/config`).expect(200)).body;
      expect(before.weights.branch).toBeDefined();
      const w = before.weights.branch as Record<string, number>;
      const sum = Object.values(w).reduce((a, b) => a + b, 0);
      expect(sum).toBe(100);
      await send('put', admin, `/scorecards/config`, { subject: 'branch', weights: w }).expect(200);
    });

    it('shows the leaderboard without rates and leaves blacklisted vendors out', async () => {
      const res = await get(md, `/leaderboard/vendors?month=2026-10`).expect(200);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(fx.vendors.v3);
      expect(text).not.toMatch(/ratePaise|rate_paise|clientRate|margin/i);
      await get(bmA, `/leaderboard/vendors`).expect(403);
    });
  });

  describe('client feedback', () => {
    it('creates a one-time link for a completed placement and takes a rating without sign-in', async () => {
      const placement = await prisma.placement.findFirstOrThrow({
        where: { branchId: fx.branchA, status: 'COMPLETED' },
        select: { id: true },
      });
      await send('post', bmB, `/placements/${placement.id}/feedback-request`).expect(404);
      const open = await prisma.placement.findFirstOrThrow({
        where: { branchId: fx.branchA, status: 'POSTED' },
        select: { id: true },
      });
      await send('post', bmA, `/placements/${open.id}/feedback-request`).expect(422);

      const link = await send('post', bmA, `/placements/${placement.id}/feedback-request`).expect(
        201,
      );
      const token = link.body.token as string;
      const stored = await prisma.feedbackRequest.findFirstOrThrow({
        where: { id: link.body.requestId },
      });
      expect(stored.tokenHash).not.toContain(token);

      const info = await request(app.getHttpServer())
        .get(`/api/v1/public/feedback/${token}`)
        .expect(200);
      expect(info.body.placementNumber).toBeTruthy();
      expect(JSON.stringify(info.body)).not.toMatch(/rate|margin/i);

      await request(app.getHttpServer())
        .post(`/api/v1/public/feedback/${token}`)
        .send({ rating: 9 })
        .expect(422);
      await request(app.getHttpServer())
        .post(`/api/v1/public/feedback/${token}`)
        .send({ rating: 2, comment: 'Late arrival' })
        .expect(200);
      const fb = await prisma.clientFeedback.findFirstOrThrow({
        where: { requestId: link.body.requestId },
      });
      expect(fb.rating).toBe(2);
      expect(fb.alertRaised).toBe(true);
      await request(app.getHttpServer())
        .post(`/api/v1/public/feedback/${token}`)
        .send({ rating: 5 })
        .expect(410);
      await request(app.getHttpServer()).get(`/api/v1/public/feedback/does-not-exist`).expect(404);

      const list = await get(
        await login(app, await userAt(app, fx, fx.branchA, 'BRANCH_MANAGER')),
        `/feedback`,
      ).expect(200);
      expect(list.body.data.some((r: { id: string }) => r.id === fb.id)).toBe(true);
      expect(list.body.summary.count).toBeGreaterThanOrEqual(1);
      const other = await get(bmB, `/feedback`).expect(200);
      expect(other.body.data.some((r: { id: string }) => r.id === fb.id)).toBe(false);
    });
  });
});
