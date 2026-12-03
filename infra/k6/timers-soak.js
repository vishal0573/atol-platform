// k6 load test: escalation accuracy (`timers-soak`, docs/process/04-test-strategy.md section 8).
// Posts many placements, then polls the task list and compares when each acknowledgement reminder (level 0) should have
// fired with when the escalation row appeared. Target: 100% of due jobs fire within 60 s of their due time.
// DRAFT: not run in CI; STAGING only. Needs an account with placements.create + tasks.view (e.g. a Branch Manager).
//   k6 run -e BASE_URL=... -e LOGIN=... -e PASSWORD=... -e CLIENT_ID=... -e ROUTE_ID=... -e VEHICLE_TYPE_ID=... infra/k6/timers-soak.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const BASE = __ENV.BASE_URL || 'http://localhost:3000/api/v1';
const lateness = new Trend('escalation_late_ms');

export const options = {
  scenarios: {
    soak: { executor: 'per-vu-iterations', vus: 10, iterations: 50, maxDuration: '30m' },
  },
  thresholds: { escalation_late_ms: ['p(100)<60000'] },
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
  return { token: res.json('accessToken') };
}

export default function (data) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` };
  const created = http.post(
    `${BASE}/placements`,
    JSON.stringify({
      clientId: __ENV.CLIENT_ID,
      routeId: __ENV.ROUTE_ID,
      vehicleTypeId: __ENV.VEHICLE_TYPE_ID,
      qtyRequired: 1,
      loadingAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      remarks: 'k6',
    }),
    { headers: { ...headers, 'Idempotency-Key': uuidv4() } },
  );
  const id = created.json('id');
  http.post(
    `${BASE}/placements/${id}/post`,
    JSON.stringify({
      confirm: ['NO_VENDOR_MATCH', 'REPORTING_BEFORE_QUOTE_DEADLINE', 'DUPLICATE'],
      duplicateReason: 'k6',
    }),
    { headers },
  );
  // wait for the first escalation (reminder at +10 min by default) and measure how late it fired
  for (let i = 0; i < 80; i++) {
    sleep(10);
    const tasks = http.get(`${BASE}/tasks?placementId=${id}`, { headers });
    const task = (tasks.json('data') || [])[0];
    if (!task) continue;
    const detail = http.get(`${BASE}/tasks/${task.id}`, { headers }).json();
    const reminder = (detail.escalations || []).find((e) => e.level === 0);
    if (reminder) {
      lateness.add(Math.max(0, new Date(reminder.firedAt) - new Date(task.ackDueAt)));
      check(reminder, { 'reminder fired': () => true });
      return;
    }
  }
  check(null, { 'reminder fired within 13 minutes': () => false });
}
