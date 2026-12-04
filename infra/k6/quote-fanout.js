// k6 load test: `quote-fanout` (docs/process/04-test-strategy.md section 8; NFR: new quote visible on the marketing screen < 5 s):
// 100 open quote grids (staff Socket.IO sessions in the `requirement:placement:<id>` rooms of 10 hot requirements) while partners submit
// 200 quotes in 5 minutes. When a grid receives `quote.created` / `quote.revised` it re-reads the grid over REST (exactly what the web
// screen does); `quote_visible_ms` = time from the quote's server `receivedAt` to the moment the grid response containing it arrived.
// Needs `db:seed-load --prepare` right before the run (open requirements, fresh partner OTP challenges).
//   k6 run -e DATA_FILE=C:/path/load-data.json infra/k6/quote-fanout.js
import http from 'k6/http';
import ws from 'k6/ws';
import { sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import exec from 'k6/execution';
import {
  BASE,
  authHeaders,
  staffLogin,
  partnerVerify,
  ok,
  rnd,
  uuidv4,
  ipOf,
} from './lib/common.js';

const data = JSON.parse(open(__ENV.DATA_FILE));
const GRIDS = Number(__ENV.GRIDS || 100);
const QUOTES = Number(__ENV.QUOTES || 200);
const WINDOW = __ENV.WINDOW || '5m';
const HOT = Number(__ENV.HOT || 10); // requirements being watched and quoted on
const WS_URL =
  (__ENV.WS_URL || BASE.replace(/^http/, 'ws').replace(/\/api\/v1$/, '')) +
  '/socket.io/?EIO=4&transport=websocket';
const visibleMs = new Trend('quote_visible_ms', true);
const eventsSeen = new Counter('quote_events_seen');
const eventsMissed = new Counter('quote_events_missed');
const submitMs = new Trend('quote_submit_ms', true);
const gridMs = new Trend('quote_grid_read_ms', true);

export const options = {
  scenarios: {
    grids: {
      executor: 'per-vu-iterations',
      vus: GRIDS,
      iterations: 1,
      maxDuration: '9m',
      exec: 'grid',
    },
    quoters: {
      executor: 'constant-arrival-rate',
      rate: QUOTES,
      timeUnit: WINDOW,
      duration: WINDOW,
      preAllocatedVUs: 20,
      maxVUs: 100,
      startTime: '30s', // sockets first
      exec: 'quoter',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    quote_visible_ms: ['p(95)<5000'],
    quote_submit_ms: ['p(95)<200'],
    quote_grid_read_ms: ['p(95)<200'],
  },
};

const hot = () => data.openPlacements.slice(0, HOT);

export function setup() {
  const sessions = [];
  for (let i = 0; i < GRIDS; i++) {
    const r = staffLogin('md@atol.local', 6000 + i, 'Demo@12345');
    if (r.status === 200)
      sessions.push({ token: r.json('accessToken'), deviceId: null, n: 6000 + i });
  }
  if (sessions.length < GRIDS)
    throw new Error(`only ${sessions.length}/${GRIDS} grid sessions logged in`);
  return { sessions };
}

function findQuote(node, id) {
  if (!node || typeof node !== 'object') return null;
  if (node.id === id && node.receivedAt) return node;
  for (const k of Object.keys(node)) {
    const f = findQuote(node[k], id);
    if (f) return f;
  }
  return null;
}

export function grid(d) {
  const idx = exec.scenario.iterationInTest; // 0..GRIDS-1 (one iteration per VU)
  const me = d.sessions[idx];
  const placement = hot()[idx % HOT];
  const room = `requirement:placement:${placement.id}`;
  const auth = JSON.stringify({ token: me.token });
  ws.connect(WS_URL, { headers: { 'X-Forwarded-For': ipOf(me.n) } }, (socket) => {
    socket.on('message', (msg) => {
      if (msg === '2') return socket.send('3'); // engine.io ping -> pong
      if (msg.startsWith('0')) return socket.send(`40/live,${auth}`);
      if (msg.startsWith('40/live')) {
        if (msg.includes('"sid"')) socket.send(`42/live,${JSON.stringify(['join', { room }])}`);
        return undefined;
      }
      if (msg.startsWith('44/live')) {
        eventsMissed.add(1);
        return undefined;
      }
      if (msg.startsWith('42/live,')) {
        let arr;
        try {
          arr = JSON.parse(msg.slice(8));
        } catch (e) {
          return undefined;
        }
        if (arr[0] === 'quote.created' || arr[0] === 'quote.revised') {
          eventsSeen.add(1);
          const quoteId = arr[1].quoteId;
          const res = http.get(`${BASE}/placements/${placement.id}/quotes`, {
            headers: authHeaders(me.token, me.n),
            tags: { name: 'GET /placements/:id/quotes' },
          });
          gridMs.add(res.timings.duration);
          if (res.status === 200) {
            const q = findQuote(res.json(), quoteId);
            if (q) visibleMs.add(Date.now() - Date.parse(q.receivedAt));
          }
        }
      }
      return undefined;
    });
    socket.setTimeout(() => socket.close(), 6 * 60 * 1000 + rnd(5000));
  });
}

export function quoter() {
  const i = exec.scenario.iterationInTest;
  const n = 30000 + i;
  // partner i quotes on the hot requirement it was sent (vendor v is a recipient of requirement k when (v + k) % 3 == 0, 1-based)
  const k = 1 + (i % HOT);
  let v = 1 + ((i * 3) % 990);
  while ((v + k) % 3 !== 0) v++;
  const partner = data.partners[v - 1];
  const login = partnerVerify(partner, n);
  if (!ok(login, 'partner login')) return;
  const placement = hot()[k - 1];
  const t0 = Date.now();
  const q = http.post(
    `${BASE}/vendor/quotes`,
    JSON.stringify({
      placementId: placement.id,
      ratePaise: 1_800_000 + rnd(1_200_000),
      availability: 'NOW',
      clientRequestId: uuidv4(),
    }),
    {
      headers: authHeaders(login.json('accessToken'), n, { 'Idempotency-Key': uuidv4() }),
      tags: { name: 'POST /vendor/quotes' },
    },
  );
  submitMs.add(Date.now() - t0);
  ok(q, 'quote submit', 201);
  sleep(1);
}
