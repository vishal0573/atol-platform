// k6 load test: `staff-mixed` (docs/process/04-test-strategy.md section 8): 300 concurrent staff sessions browsing, filtering,
// listing, opening a requirement and its quote grid, checking notifications and masters. Staff = the 300 seeded users
// (ld.staff1..300: 70 % operations executives, 20 % marketing, 10 % branch managers, spread over 5 branches).
// Budgets (doc 12 section 9.1, p95 server time at 100 rps): list 150 ms, detail 100 ms, quote grid 200 ms; screen budget 2 s.
//   k6 run -e DATA_FILE=C:/path/load-data.json infra/k6/staff-mixed.js
import http from 'k6/http';
import { sleep } from 'k6';
import { Trend } from 'k6/metrics';
import exec from 'k6/execution';
import { BASE, authHeaders, staffPool, ok, rnd, pick } from './lib/common.js';

const VUS = Number(__ENV.VUS || 300);
// Marketing users (20 % of the seeded staff, indexes after the 70 % operations executives) hold no vendor permission, so
// `GET /vendors` is a correct 403 for them (D-LT-8: a script bug, not a server defect); they read the clients list instead.
// Same split as `seed-load.ts`: set STAFF if the data was seeded with `--staff`.
const STAFF = Number(__ENV.STAFF || 300);
const OPS_END = Math.round(STAFF * 0.7);
const MKT_END = OPS_END + Math.round(STAFF * 0.2);
const canListVendors = (me) => {
  const idx = me.n - 1000; // staffPool numbers its users 1000 + ld.staff index
  return !(idx > OPS_END && idx <= MKT_END);
};
const listMs = new Trend('list_ms', true);
const detailMs = new Trend('detail_ms', true);
const notifMs = new Trend('notifications_ms', true);
const gridMs = new Trend('quote_grid_ms', true);

export const options = {
  scenarios: {
    staff: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP || '2m', target: VUS },
        { duration: __ENV.HOLD || '8m', target: VUS },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '20s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    // doc 12 section 9.1 server-time budgets (p95); the 2 s screen budget is `http_req_duration`
    list_ms: ['p(95)<150'],
    detail_ms: ['p(95)<100'],
    notifications_ms: ['p(95)<100'],
    quote_grid_ms: ['p(95)<200'],
    http_req_duration: ['p(95)<2000'],
  },
};

export function setup() {
  const pool = staffPool(VUS, 1);
  if (pool.length < VUS * 0.98)
    throw new Error(`only ${pool.length}/${VUS} staff logins succeeded`);
  return { pool };
}

const STATUSES = ['POSTED', 'QUOTES_RECEIVED', 'VENDOR_SELECTED', 'COMPLETED', 'CANCELLED'];

export default function (d) {
  const me = d.pool[(exec.vu.idInTest - 1) % d.pool.length];
  const h = { headers: authHeaders(me.token, me.n) };
  const r = Math.random();
  if (r < 0.28) {
    // placement register with filters and paging
    const q = Math.random() < 0.5 ? `&status=${pick(STATUSES)}` : '';
    const res = http.get(`${BASE}/placements?pageSize=25&page=${1 + rnd(4)}${q}`, {
      ...h,
      tags: { name: 'GET /placements' },
    });
    listMs.add(res.timings.duration);
    ok(res, 'placements list');
    // the analytics seed derives ids from md5 (not always RFC-4122 shaped); the API rejects those on path params
    const cand = res.status === 200 ? res.json('data.0.id') : null;
    const first =
      cand && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-/.test(cand)
        ? cand
        : null;
    if (first && Math.random() < 0.6) {
      const det = http.get(`${BASE}/placements/${first}`, {
        ...h,
        tags: { name: 'GET /placements/:id' },
      });
      detailMs.add(det.timings.duration);
      ok(det, 'placement detail');
      const grid = http.get(`${BASE}/placements/${first}/quotes`, {
        ...h,
        tags: { name: 'GET /placements/:id/quotes' },
      });
      gridMs.add(grid.timings.duration);
      ok(grid, 'quote grid');
    }
  } else if (r < 0.45) {
    const res = http.get(`${BASE}/enquiries?pageSize=25&page=${1 + rnd(4)}`, {
      ...h,
      tags: { name: 'GET /enquiries' },
    });
    listMs.add(res.timings.duration);
    ok(res, 'enquiries list');
  } else if (r < 0.57) {
    const res = http.get(`${BASE}/tasks?pageSize=25`, { ...h, tags: { name: 'GET /tasks' } });
    listMs.add(res.timings.duration);
    ok(res, 'tasks list');
  } else if (r < 0.77) {
    // the bell: unread count is polled often, the list is opened sometimes
    const c = http.get(`${BASE}/me/notifications/unread-count`, {
      ...h,
      tags: { name: 'GET /me/notifications/unread-count' },
    });
    notifMs.add(c.timings.duration);
    ok(c, 'unread count');
    if (Math.random() < 0.3) {
      const n = http.get(`${BASE}/me/notifications`, {
        ...h,
        tags: { name: 'GET /me/notifications' },
      });
      notifMs.add(n.timings.duration);
      ok(n, 'notifications list');
    }
  } else if (r < 0.87 && canListVendors(me)) {
    const res = http.get(`${BASE}/vendors?pageSize=25&page=${1 + rnd(40)}`, {
      ...h,
      tags: { name: 'GET /vendors' },
    });
    listMs.add(res.timings.duration);
    ok(res, 'vendors list');
  } else if (r < 0.93) {
    const res = http.get(`${BASE}/clients?pageSize=25`, { ...h, tags: { name: 'GET /clients' } });
    listMs.add(res.timings.duration);
    ok(res, 'clients list');
  } else {
    const res = http.get(`${BASE}/me`, { ...h, tags: { name: 'GET /me' } });
    detailMs.add(res.timings.duration);
    ok(res, 'me');
  }
  sleep(2 + Math.random() * 4);
}
