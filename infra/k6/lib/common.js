// Shared helpers for the ATOL k6 scenarios (ATOL-639). See infra/k6/README.md for the run recipe.
//
// Security stays ON during load tests: login and OTP rate limits are NOT disabled. Instead every virtual user presents its own
// client address through X-Forwarded-For (the API runs with TRUST_PROXY=1, exactly as behind nginx), so each user is throttled
// separately, as real users on different networks are. Partner logins verify a real OTP challenge that `db:seed-load --prepare`
// inserted with a known code; nothing in the API is bypassed.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const BASE = __ENV.BASE_URL || 'http://localhost:3100/api/v1';
export const STAFF_PASSWORD = __ENV.STAFF_PASSWORD || 'Demo@12345';
export const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** Deterministic fake client address for virtual user `n` (10.x.y.z). */
export const ipOf = (n) => `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255 || 1}`;

export const authHeaders = (token, n, extra = {}) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
  'X-Forwarded-For': ipOf(n),
  ...extra,
});

export function staffLogin(identifier, n, password = STAFF_PASSWORD) {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({
      identifier,
      password,
      deviceId: `k6-${uuidv4()}`,
      platform: 'WEB',
      appFlavor: 'web',
    }),
    { headers: { ...JSON_HEADERS, 'X-Forwarded-For': ipOf(n) }, tags: { name: 'auth/login' } },
  );
  return res;
}

/**
 * Logs in many staff users in parallel batches; returns [{ token, n, email }]. Failed logins are retried (up to 4 attempts): on a
 * Windows + Docker workstation the database port relay occasionally drops a connection (P1001), which is not what is being measured.
 */
export function staffPool(count, firstIndex = 1, batch = 10) {
  const out = [];
  for (let start = 0; start < count; start += batch) {
    let todo = [];
    for (let i = start; i < Math.min(count, start + batch); i++) todo.push(firstIndex + i);
    for (let attempt = 0; attempt < 4 && todo.length; attempt++) {
      if (attempt) sleep(2);
      const reqs = todo.map((idx) => [
        'POST',
        `${BASE}/auth/login`,
        JSON.stringify({
          identifier: `ld.staff${idx}@atol.local`,
          password: STAFF_PASSWORD,
          deviceId: `k6-${uuidv4()}`,
          platform: 'WEB',
          appFlavor: 'web',
        }),
        {
          headers: { ...JSON_HEADERS, 'X-Forwarded-For': ipOf(1000 + idx) },
          tags: { name: 'auth/login (setup)' },
        },
      ]);
      const res = http.batch(reqs);
      const retry = [];
      res.forEach((r, i) => {
        if (r.status === 200)
          out.push({
            token: r.json('accessToken'),
            n: 1000 + todo[i],
            email: `ld.staff${todo[i]}@atol.local`,
          });
        else retry.push(todo[i]);
      });
      todo = retry;
    }
  }
  return out;
}

export function partnerVerify(p, n) {
  return http.post(
    `${BASE}/auth/otp/verify`,
    JSON.stringify({
      challengeId: p.challengeId,
      code: '000000',
      deviceId: `k6-p-${uuidv4()}`,
      platform: 'ANDROID',
      appFlavor: 'partner',
    }),
    { headers: { ...JSON_HEADERS, 'X-Forwarded-For': ipOf(n) }, tags: { name: 'auth/otp/verify' } },
  );
}

export function ok(res, name, status = 200) {
  return check(res, { [`${name} ${status}`]: (r) => r.status === status });
}

export const rnd = (n) => Math.floor(Math.random() * n);
export const pick = (arr) => arr[rnd(arr.length)];
export { uuidv4 };
