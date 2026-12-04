// k6 load test: authentication (NFR doc 12 section 9.1: login/refresh p95 300 ms, OTP request 200 ms). Morning rush: staff
// password logins (argon2id) and partner OTP request + verify at a rising arrival rate. Rate limits stay ON: each simulated user
// has its own client address (X-Forwarded-For with TRUST_PROXY=1). Uses seeded staff ld.staff1..300 and partners 3001..4000
// (partners 1..1000 hold the prepared OTP challenges; a real OTP request would consume them, so it uses other partners).
//   k6 run infra/k6/login.js
import http from 'k6/http';
import { Trend } from 'k6/metrics';
import exec from 'k6/execution';
import { BASE, JSON_HEADERS, STAFF_PASSWORD, ipOf, ok, rnd, uuidv4 } from './lib/common.js';

const staffMs = new Trend('staff_login_ms', true);
const otpReqMs = new Trend('otp_request_ms', true);

export const options = {
  scenarios: {
    staff: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1s',
      preAllocatedVUs: 20,
      maxVUs: 100,
      stages: [
        { duration: '1m', target: 10 },
        { duration: '2m', target: 10 },
      ],
      exec: 'staff',
    },
    otp: {
      executor: 'constant-arrival-rate',
      rate: 5,
      timeUnit: '1s',
      duration: '3m',
      preAllocatedVUs: 10,
      maxVUs: 50,
      exec: 'otpRequest',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    staff_login_ms: ['p(95)<300'],
    otp_request_ms: ['p(95)<200'],
  },
};

export function staff() {
  const idx = 1 + rnd(300);
  const n = 40000 + exec.scenario.iterationInTest;
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({
      identifier: `ld.staff${idx}@atol.local`,
      password: STAFF_PASSWORD,
      deviceId: `k6-${uuidv4()}`,
      platform: 'WEB',
      appFlavor: 'web',
    }),
    {
      headers: { ...JSON_HEADERS, 'X-Forwarded-For': ipOf(n) },
      tags: { name: 'POST /auth/login' },
    },
  );
  staffMs.add(res.timings.duration);
  ok(res, 'staff login');
}

export function otpRequest() {
  const v = 3001 + (exec.scenario.iterationInTest % 1000);
  const n = 50000 + exec.scenario.iterationInTest;
  const mobile = `7${String(v).padStart(9, '0')}`;
  const res = http.post(
    `${BASE}/auth/otp/request`,
    JSON.stringify({ mobile, purpose: 'LOGIN', deviceId: `k6-${uuidv4()}` }),
    {
      headers: { ...JSON_HEADERS, 'X-Forwarded-For': ipOf(n) },
      tags: { name: 'POST /auth/otp/request' },
    },
  );
  otpReqMs.add(res.timings.duration);
  ok(res, 'otp request');
}
