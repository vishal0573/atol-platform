// k6 load test: `broadcast-burst` (docs/process/04-test-strategy.md section 8): 2,000-recipient burst. 40 posters post at the same
// moment; each requirement matches up to 50 vendors, so about 2,000 vendor messages are queued within a few seconds. The API calls
// are measured here; the queue timing (first message out < 10 s, drained < 60 s) is read from the database afterwards with
// infra/k6/sql/broadcast-burst.sql (message `queued_at` / `sent_at` of the placements remarked `k6-burst`).
//   k6 run -e DATA_FILE=C:/path/load-data.json infra/k6/broadcast-burst.js
import http from 'k6/http';
import { Trend } from 'k6/metrics';
import exec from 'k6/execution';
import { BASE, authHeaders, staffPool, ok, rnd, pick, uuidv4 } from './lib/common.js';

const data = JSON.parse(open(__ENV.DATA_FILE));
const POSTERS = Number(__ENV.POSTERS || 40);
const postMs = new Trend('burst_post_ms', true);

export const options = {
  scenarios: {
    burst: { executor: 'per-vu-iterations', vus: POSTERS, iterations: 1, maxDuration: '2m' },
  },
  thresholds: { http_req_failed: ['rate<0.01'], burst_post_ms: ['p(95)<2000'] },
};

export function setup() {
  const pool = staffPool(POSTERS, 101);
  if (pool.length < POSTERS)
    throw new Error(`only ${pool.length}/${POSTERS} staff logins succeeded`);
  return { pool };
}

export default function (d) {
  const me = d.pool[(exec.vu.idInTest - 1) % d.pool.length];
  const combo = data.postCombos[(exec.vu.idInTest - 1) % data.postCombos.length];
  const headers = authHeaders(me.token, me.n, { 'Idempotency-Key': uuidv4() });
  const loadingAt = new Date(Date.now() + (100 + rnd(200)) * 86400 * 1000).toISOString();
  const created = http.post(
    `${BASE}/placements`,
    JSON.stringify({
      clientId: combo.client_id,
      routeId: combo.route_id,
      vehicleTypeId: combo.vehicle_type_id,
      qtyRequired: 1,
      loadingAt,
      remarks: 'k6-burst',
    }),
    { headers, tags: { name: 'POST /placements (create)' } },
  );
  if (!ok(created, 'create placement', 201)) return;
  const started = Date.now();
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
  ok(posted, 'post placement', 200);
}
