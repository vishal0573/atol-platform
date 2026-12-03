import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AnalyticsFixture, userAt } from './analytics-fixture';
import { ADMIN, Session, bearer, createApp, login } from './helpers';

/**
 * Dashboard and refresh timing on 24 months of seeded history (ATOL-515 / ATOL-520). Skipped unless ANALYTICS_PERF=1:
 *   pnpm --filter @atol/api db:seed-analytics                      (against the database under test)
 *   ANALYTICS_PERF=1 E2E_DB_NAME=atol_perf pnpm test:e2e analytics-perf
 */
const run = process.env['ANALYTICS_PERF'] === '1' ? describe : describe.skip;

run('analytics performance on seeded history', () => {
  let app: INestApplication;
  let admin: Session;
  let md: Session;
  const get = (path: string) => request(app.getHttpServer()).get(`/api/v1${path}`).set(bearer(md));

  beforeAll(async () => {
    app = await createApp();
    admin = await login(app, ADMIN);
    const branch = await app.get(PrismaService).branch.findFirstOrThrow({ where: { code: 'MUM' } });
    const fx = { userIds: [], roleCodes: [] } as unknown as AnalyticsFixture;
    md = await login(app, await userAt(app, fx, branch.id, 'MD'));
  }, 120_000);
  afterAll(async () => {
    await app.close();
  });

  it('refreshes every view in under 5 minutes', async () => {
    const r = await request(app.getHttpServer())
      .post('/api/v1/analytics/refresh')
      .set(bearer(admin))
      .expect(200);
    console.log(`REFRESH ${JSON.stringify(r.body)}`);
    expect(r.body.totalMs).toBeLessThan(300_000);
    expect(r.body.views.every((v: { ok: boolean }) => v.ok)).toBe(true);
  });

  it.each(['md', 'cmo', 'cfo', 'marketing', 'zonal', 'branch', 'ops', 'management-app'])(
    'dashboard %s answers in under 2 s (warm)',
    async (kind) => {
      const cold = await get(`/dashboards/${kind}?period=ytd`).expect(200); // cold: plan cache, connection
      console.log(
        `DASHBOARD ${kind} tiles ${cold.body.tiles.length} sections ${Object.keys(cold.body.sections).join(',')}`,
      );
      const times: number[] = [];
      for (const period of ['mtd', 'lastMonth', 'ytd']) {
        const t0 = Date.now();
        await get(`/dashboards/${kind}?period=${period}`).expect(200);
        times.push(Date.now() - t0);
      }
      console.log(`DASHBOARD ${kind} ms ${times.join(' / ')}`);
      expect(Math.max(...times)).toBeLessThan(2000);
    },
  );

  it('24-month funnels, lists and the finder stay under 2 s', async () => {
    const paths = [
      '/analytics/funnel/enquiries?from=2025-01-01&to=2026-11-30&groupBy=branch',
      '/analytics/funnel/placements?from=2025-01-01&to=2026-11-30&groupBy=zone',
      '/analytics/vehicle-share?from=2025-01-01&to=2026-11-30&groupBy=branch',
      '/analytics/lost-business?from=2025-01-01&to=2026-11-30',
      '/registers/enquiries?from=2026-01-01&to=2026-11-30&pageSize=50&sort=-createdAt',
      '/registers/placements?from=2025-01-01&to=2026-11-30&pageSize=50',
    ];
    for (const p of paths) {
      const t0 = Date.now();
      const res = await get(p);
      if (res.status !== 200) console.log(`ENDPOINT ${p} -> ${res.status} ${res.body.code}`);
      expect(res.status).toBe(200);
      const ms = Date.now() - t0;
      console.log(`ENDPOINT ${p} ${ms} ms`);
      expect(ms).toBeLessThan(2000);
    }
  });
});
