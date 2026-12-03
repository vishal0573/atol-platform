// k6 load test: role dashboards and funnels (ATOL-515 / ATOL-520, docs/process/04-test-strategy.md section 8).
// Target: p95 under 2 s for every dashboard and funnel endpoint on 24 months of data (prisma/seed-analytics.ts),
// 30 concurrent viewers, ramp 2 min, hold 5 min.
// DRAFT: not run in CI. Run against a seeded STAGING (or a local perf database), never production:
//   pnpm --filter @atol/api db:seed-analytics            # 24 months of synthetic history, on the target database
//   k6 run -e BASE_URL=https://staging.example/api/v1 -e LOGIN=md@example -e PASSWORD=*** infra/k6/dashboards.js
// Use an MD / company-scope account so the widest scope (the slowest case) is measured.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const BASE = __ENV.BASE_URL || 'http://localhost:3000/api/v1';
const dash = new Trend('dashboard_ms', true);
const funnel = new Trend('funnel_ms', true);

export const options = {
  scenarios: {
    viewers: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 30 },
        { duration: '5m', target: 30 },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    dashboard_ms: ['p(95)<2000'],
    funnel_ms: ['p(95)<2000'],
  },
};

export function setup() {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({
      identifier: __ENV.LOGIN,
      password: __ENV.PASSWORD,
      deviceId: `k6-${uuidv4()}`,
      platform: 'WEB',
      appFlavor: 'web',
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(res, { 'login ok': (r) => r.status === 200 });
  return { token: res.json('accessToken') };
}

const KINDS = ['md', 'cmo', 'cfo', 'marketing', 'zonal', 'branch', 'ops'];
const PERIODS = ['mtd', 'last30', 'lastMonth', 'ytd'];

export default function (data) {
  const params = { headers: { Authorization: `Bearer ${data.token}` } };
  const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
  const period = PERIODS[Math.floor(Math.random() * PERIODS.length)];
  const d = http.get(`${BASE}/dashboards/${kind}?period=${period}`, params);
  dash.add(d.timings.duration);
  check(d, { 'dashboard 200': (r) => r.status === 200 });

  const f = http.get(`${BASE}/analytics/funnel/enquiries?period=ytd&groupBy=branch`, params);
  funnel.add(f.timings.duration);
  check(f, { 'funnel 200': (r) => r.status === 200 });
  const p = http.get(
    `${BASE}/analytics/funnel/placements?from=2025-01-01&to=2026-11-30&groupBy=zone`,
    params,
  );
  funnel.add(p.timings.duration);
  check(p, { 'placement funnel 200': (r) => r.status === 200 });
  sleep(1);
}
