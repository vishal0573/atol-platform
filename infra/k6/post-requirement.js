// k6 load test: "post a requirement" (docs/process/04-test-strategy.md section 8).
// Target: p95 under 2 s for create + post of a placement, 50 concurrent posters, ramp 5 min, hold 10 min.
// DRAFT: not run in CI. Run against STAGING only (never production):
//   k6 run -e BASE_URL=https://staging.example/api/v1 -e LOGIN=exec@example -e PASSWORD=*** \
//     -e CLIENT_ID=<uuid> -e ROUTE_ID=<uuid> -e VEHICLE_TYPE_ID=<uuid> infra/k6/post-requirement.js
// Use a dedicated test account with the placements.create permission. Each iteration creates and posts one placement;
// clean the test data afterwards (placements created with remarks "k6").
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const BASE = __ENV.BASE_URL || 'http://localhost:3000/api/v1';
const postDuration = new Trend('post_requirement_ms', true);
const postFailed = new Rate('post_requirement_failed');

export const options = {
  scenarios: {
    posters: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5m', target: 50 },
        { duration: '10m', target: 50 },
        { duration: '1m', target: 0 },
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

export default function (data) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${data.token}`,
  };
  const loadingAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  const created = http.post(
    `${BASE}/placements`,
    JSON.stringify({
      clientId: __ENV.CLIENT_ID,
      routeId: __ENV.ROUTE_ID,
      vehicleTypeId: __ENV.VEHICLE_TYPE_ID,
      qtyRequired: 1,
      loadingAt,
      remarks: 'k6',
    }),
    { headers: { ...headers, 'Idempotency-Key': uuidv4() }, tags: { step: 'create' } },
  );
  if (!check(created, { 'created 201': (r) => r.status === 201 })) {
    postFailed.add(1);
    return;
  }
  const started = Date.now();
  const posted = http.post(
    `${BASE}/placements/${created.json('id')}/post`,
    JSON.stringify({
      confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
      duplicateReason: 'k6 load test',
    }),
    { headers, tags: { step: 'post' } },
  );
  postDuration.add(Date.now() - started);
  postFailed.add(!check(posted, { 'posted 200': (r) => r.status === 200 }));
  sleep(1 + Math.random() * 2);
}
