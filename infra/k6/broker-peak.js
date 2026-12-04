// k6 load test: `broker-peak` (docs/process/04-test-strategy.md section 8; NFR doc 12 section 9.3 scenario 3):
// 1,000 brokers/vendors open the requirements sent to them and quote within 10 minutes (about 100 partner sessions per minute).
// Each partner: real OTP verify (challenge prepared by `db:seed-load --prepare`), requirement list, one requirement detail, a quote
// (idempotent, with clientRequestId like the offline outbox), "my quotes" list, a notification poll, and 20 % revise the rate.
// Budgets: login 300 ms, list 150 ms, detail 100 ms, `POST /vendor/quotes` 200 ms (p95, doc 12 s9.1); error rate < 1 %.
//   k6 run -e DATA_FILE=C:/path/load-data.json infra/k6/broker-peak.js
import http from 'k6/http';
import { sleep } from 'k6';
import { Trend } from 'k6/metrics';
import exec from 'k6/execution';
import { BASE, authHeaders, partnerVerify, ok, rnd, uuidv4 } from './lib/common.js';

const data = JSON.parse(open(__ENV.DATA_FILE));
const PARTNERS = Math.min(Number(__ENV.PARTNERS || 1000), data.partners.length);
const WINDOW = __ENV.WINDOW || '10m';
const loginMs = new Trend('partner_login_ms', true);
const listMs = new Trend('partner_list_ms', true);
const detailMs = new Trend('partner_detail_ms', true);
const quoteMs = new Trend('partner_quote_ms', true);

export const options = {
  scenarios: {
    brokers: {
      executor: 'constant-arrival-rate',
      rate: PARTNERS,
      timeUnit: WINDOW === '10m' ? '10m' : '1m',
      duration: WINDOW,
      preAllocatedVUs: 150,
      maxVUs: 600,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    partner_login_ms: ['p(95)<300'],
    partner_list_ms: ['p(95)<150'],
    partner_detail_ms: ['p(95)<100'],
    partner_quote_ms: ['p(95)<200'],
    dropped_iterations: ['count<1'],
  },
};

export default function () {
  const i = exec.scenario.iterationInTest;
  if (i >= PARTNERS) return;
  const n = 20000 + i;
  const v = partnerVerify(data.partners[i], n);
  loginMs.add(v.timings.duration);
  if (!ok(v, 'partner login')) return;
  const h = { headers: authHeaders(v.json('accessToken'), n) };

  const list = http.get(`${BASE}/vendor/requirements?kind=PLACEMENT&open=true&pageSize=25`, {
    ...h,
    tags: { name: 'GET /vendor/requirements' },
  });
  listMs.add(list.timings.duration);
  ok(list, 'partner requirement list');
  const rows = list.status === 200 ? list.json('data') || [] : [];
  if (!rows.length) return;
  sleep(1 + Math.random() * 3);
  const target = rows[rnd(rows.length)];
  const id = target.id || target.placementId;
  const det = http.get(`${BASE}/vendor/requirements/placement/${id}`, {
    ...h,
    tags: { name: 'GET /vendor/requirements/:kind/:id' },
  });
  detailMs.add(det.timings.duration);
  ok(det, 'partner requirement detail');
  sleep(2 + Math.random() * 6);

  const body = {
    placementId: id,
    ratePaise: 1_800_000 + rnd(1_200_000),
    availability: 'NOW',
    clientRequestId: uuidv4(),
  };
  const q = http.post(`${BASE}/vendor/quotes`, JSON.stringify(body), {
    headers: { ...h.headers, 'Idempotency-Key': uuidv4() },
    tags: { name: 'POST /vendor/quotes' },
  });
  quoteMs.add(q.timings.duration);
  ok(q, 'partner quote', 201);
  if (Math.random() < 0.2) {
    sleep(3 + Math.random() * 5);
    const rev = http.post(
      `${BASE}/vendor/quotes`,
      JSON.stringify({ ...body, ratePaise: body.ratePaise - 50_000, clientRequestId: uuidv4() }),
      {
        headers: { ...h.headers, 'Idempotency-Key': uuidv4() },
        tags: { name: 'POST /vendor/quotes (revision)' },
      },
    );
    quoteMs.add(rev.timings.duration);
    ok(rev, 'partner quote revision', 201);
  }
  const mine = http.get(`${BASE}/vendor/quotes?pageSize=25`, {
    ...h,
    tags: { name: 'GET /vendor/quotes' },
  });
  listMs.add(mine.timings.duration);
  ok(mine, 'partner my quotes');
  const nt = http.get(`${BASE}/me/notifications/unread-count`, {
    ...h,
    tags: { name: 'GET /me/notifications/unread-count' },
  });
  ok(nt, 'partner unread count');
}
