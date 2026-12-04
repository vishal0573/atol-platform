// Pre-warms the API's database connection pool (15 connections) and caches before a measured run. Not a test: no thresholds.
// Reason: the Windows + Docker database port relay drops connections when many are opened at once (P1001); opening them
// here, before the measurement, keeps that artefact out of the numbers. On a real server this step is harmless.
import http from 'k6/http';
import { sleep } from 'k6';
import { BASE, staffLogin, authHeaders } from './lib/common.js';

export const options = { vus: 15, duration: '20s' };

export function setup() {
  for (let i = 0; i < 5; i++) {
    const r = staffLogin('md@atol.local', 7000 + i, 'Demo@12345');
    if (r.status === 200) return { token: r.json('accessToken') };
  }
  throw new Error('warm-up login failed');
}

export default function (d) {
  http.get(`${BASE}/tasks?pageSize=25`, {
    headers: authHeaders(d.token, 7000 + __VU),
    tags: { name: 'warmup' },
  });
  sleep(0.2);
}
