// k6 load test: role dashboards, funnels and the vendor finder (ATOL-515 / ATOL-520 / NFR doc 12 section 9.3 scenario 5).
// Target: p95 under 2 s (UAT-M13-06) on 24 months of data (prisma/seed-analytics.ts, `pnpm db:seed-load`) with 30 concurrent
// viewers, ramp 2 min, hold 5 min. Uses the MD account (company scope: the widest and slowest case), one session per viewer.
// Doc 12 s9.1 budgets are tighter (dashboards 400 ms cold / 50 ms warm, vendor finder 300 ms): reported as separate trends.
//   k6 run -e DATA_FILE=C:/path/load-data.json infra/k6/dashboards.js   (BASE_URL, LOGIN, PASSWORD overridable)
import http from 'k6/http';
import { sleep } from 'k6';
import { Trend } from 'k6/metrics';
import exec from 'k6/execution';
import { BASE, authHeaders, staffLogin, ok, pick } from './lib/common.js';

const VUS = Number(__ENV.VUS || 30);
const THINK = Number(__ENV.THINK || 8);
const dash = new Trend('dashboard_ms', true);
const funnel = new Trend('funnel_ms', true);
const finder = new Trend('vendor_finder_ms', true);

export const options = {
  scenarios: {
    viewers: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP || '2m', target: VUS },
        { duration: __ENV.HOLD || '5m', target: VUS },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    dashboard_ms: ['p(95)<2000'],
    funnel_ms: ['p(95)<2000'],
    vendor_finder_ms: ['p(95)<2000'],
  },
};

export function setup() {
  const sessions = [];
  for (let i = 0; i < VUS; i++) {
    const res = staffLogin(
      __ENV.LOGIN || 'md@atol.local',
      5000 + i,
      __ENV.PASSWORD || 'Demo@12345',
    );
    if (res.status === 200) sessions.push({ token: res.json('accessToken'), n: 5000 + i });
  }
  if (sessions.length < VUS) throw new Error(`only ${sessions.length}/${VUS} MD logins succeeded`);
  return { sessions };
}

const KINDS = ['md', 'cmo', 'cfo', 'marketing', 'zonal', 'branch', 'ops'];
const PERIODS = ['mtd', 'last30', 'lastMonth', 'ytd'];
const data = __ENV.DATA_FILE ? JSON.parse(open(__ENV.DATA_FILE)) : { postCombos: [] };
const COMBOS = data.postCombos.map((c) => [c.route_id, c.vehicle_type_id]);

export default function (d) {
  const me = d.sessions[(exec.vu.idInTest - 1) % d.sessions.length];
  const h = { headers: authHeaders(me.token, me.n) };
  const kind = pick(KINDS);
  const dres = http.get(`${BASE}/dashboards/${kind}?period=${pick(PERIODS)}`, {
    ...h,
    tags: { name: 'GET /dashboards/:kind' },
  });
  dash.add(dres.timings.duration);
  ok(dres, `dashboard ${kind}`);
  if (Math.random() < 0.6) {
    const f = http.get(`${BASE}/analytics/funnel/enquiries?period=ytd&groupBy=branch`, {
      ...h,
      tags: { name: 'GET /analytics/funnel/enquiries' },
    });
    funnel.add(f.timings.duration);
    ok(f, 'enquiry funnel');
    const p = http.get(
      `${BASE}/analytics/funnel/placements?from=2025-01-01&to=2026-11-30&groupBy=zone`,
      { ...h, tags: { name: 'GET /analytics/funnel/placements' } },
    );
    funnel.add(p.timings.duration);
    ok(p, 'placement funnel');
  }
  if (COMBOS.length && Math.random() < 0.4) {
    const [route, vt] = pick(COMBOS);
    const v = http.get(
      `${BASE}/analytics/vendor-finder?routeId=${route}&vehicleTypeId=${vt}&months=${pick([1, 3, 6, 12])}`,
      { ...h, tags: { name: 'GET /analytics/vendor-finder' } },
    );
    finder.add(v.timings.duration);
    ok(v, 'vendor finder');
  }
  // a viewer reads a dashboard for a while before the next one: THINK is the mean pause in seconds (default 8, 0.5x to 1.5x)
  sleep(THINK * (0.5 + Math.random()));
}
