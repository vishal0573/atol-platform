// k6 load test: "post a requirement" (docs/process/04-test-strategy.md section 8, NFR doc 12 section 1).
// Target: p95 under 2 s for create + post of a placement; 50 concurrent posters, ramp 5 min, hold 10 min; error rate < 1 %.
// Staff: 50 seeded operations executives (ld.staff1..50, `pnpm db:seed-load`). Each iteration creates and posts one placement
// (create, then post: matching + recipient fan-out + message enqueue happen inside the post call; `post_requirement_ms` is both) and then thinks for 1-3 s.
//   k6 run -e DATA_FILE=C:/path/load-data.json infra/k6/post-requirement.js
import http from 'k6/http';
import { sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';
import exec from 'k6/execution';
import { BASE, authHeaders, staffPool, ok, rnd, pick, uuidv4 } from './lib/common.js';

const data = JSON.parse(open(__ENV.DATA_FILE));
const postMs = new Trend('post_requirement_ms', true);
const postPostMs = new Trend('post_step_ms', true);
const failed = new Rate('post_requirement_failed');
const RAMP = __ENV.RAMP || '5m';
const HOLD = __ENV.HOLD || '10m';
const VUS = Number(__ENV.VUS || 50);
const THINK = Number(__ENV.THINK || 2); // seconds, mean

export const options = {
  scenarios: {
    posters: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: RAMP, target: VUS },
        { duration: HOLD, target: VUS },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    post_requirement_ms: ['p(95)<2000'],
    post_requirement_failed: ['rate<0.01'],
  },
};

export function setup() {
  const pool = staffPool(VUS, 1);
  if (pool.length < VUS) throw new Error(`only ${pool.length}/${VUS} staff logins succeeded`);
  return { pool };
}

export default function (d) {
  const me = d.pool[(exec.vu.idInTest - 1) % d.pool.length];
  const combo = pick(data.postCombos);
  const headers = authHeaders(me.token, me.n, { 'Idempotency-Key': uuidv4() });
  // a different loading day each time keeps the duplicate check quiet, like different real requirements
  const loadingAt = new Date(
    Date.now() + (2 + rnd(90)) * 86400 * 1000 + rnd(86400) * 1000,
  ).toISOString();
  const started = Date.now();
  const created = http.post(
    `${BASE}/placements`,
    JSON.stringify({
      clientId: combo.client_id,
      routeId: combo.route_id,
      vehicleTypeId: combo.vehicle_type_id,
      qtyRequired: 1 + rnd(3),
      loadingAt,
      remarks: 'k6',
    }),
    { headers, tags: { name: 'POST /placements (create)' } },
  );
  if (!ok(created, 'create placement', 201)) {
    failed.add(1);
    return;
  }
  const posted = http.post(
    `${BASE}/placements/${created.json('id')}/post`,
    JSON.stringify({
      confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
      duplicateReason: 'k6 load test',
    }),
    {
      headers: { ...headers, 'Idempotency-Key': uuidv4() },
      tags: { name: 'POST /placements/:id/post' },
    },
  );
  postMs.add(Date.now() - started);
  postPostMs.add(posted.timings.duration);
  failed.add(!ok(posted, 'post placement', 200));
  // default think time 1-3 s is a stress profile (about 7 posts/s); THINK=30 gives a realistic poster (about 1.6 posts/s for 50 users)
  sleep(THINK * (0.5 + Math.random()));
}
