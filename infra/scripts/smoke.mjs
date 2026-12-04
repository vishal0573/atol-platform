#!/usr/bin/env node
/**
 * Production smoke test (ATOL-805). Read-only by default: health, version, login with a provided test account, then one
 * read per major area. With --write it also does one reversible round trip (see below). Prints PASS/FAIL per check and
 * exits 0 only when every check passed. Uses only Node 22 built-ins.
 *
 *   SMOKE_BASE_URL=https://app.<domain> SMOKE_USER=<test account> SMOKE_PASSWORD=<password> node infra/scripts/smoke.mjs
 *   options: --base <url>  (instead of SMOKE_BASE_URL; default http://127.0.0.1:3000)
 *            --expect-sha <sha>  fail unless /version reports this gitSha (deploy.sh passes the release)
 *            --write  also do one harmless write (mark the smoke account's own notifications read); SMOKE_ALLOW_WRITE=1 is required as well
 *            --json   machine-readable result
 * Credentials come only from the environment (SMOKE_USER, SMOKE_PASSWORD), never from arguments, so they stay out of
 * shell history and process lists. Use a dedicated smoke account with the lowest role that can read each area; never log in
 * as an admin or a real user. The password is never printed.
 */
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(n);
  return i === -1 ? undefined : args[i + 1];
};
const base = (opt('--base') ?? process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000').replace(
  /\/$/,
  '',
);
const api = `${base}/api/v1`;
const expectSha = opt('--expect-sha');
const write = args.includes('--write');
const asJson = args.includes('--json');
const results = [];

async function check(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, ms: Date.now() - t0, detail: detail ?? '' });
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, detail: e.message });
  }
}
async function http(path, init = {}) {
  const res = await fetch(path.startsWith('http') ? path : `${api}${path}`, {
    ...init,
    signal: AbortSignal.timeout(Number(process.env.SMOKE_TIMEOUT_MS ?? 15000)),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}
const expectOk = (r, what) => {
  if (r.status < 200 || r.status >= 300) throw new Error(`${what}: HTTP ${r.status}`);
  return r.body;
};

await check('health', async () => {
  const b = expectOk(await http('/health'), 'GET /health');
  if (b?.status !== 'ok') throw new Error(`status ${b?.status}`);
  return 'database and redis up';
});

let environment = '';
await check('version', async () => {
  const b = expectOk(await http('/version'), 'GET /version');
  if (!b?.version || !b?.gitSha) throw new Error('missing version or gitSha');
  if (expectSha && b.gitSha !== expectSha)
    throw new Error(`gitSha ${b.gitSha}, expected ${expectSha}`);
  environment = b.environment;
  if (!b.migration) throw new Error('migration level unknown');
  return `${b.version} ${b.gitSha} migration ${b.migration.latest}`;
});

await check('metrics refuse anonymous', async () => {
  const r = await http(`${base}/metrics`);
  if (r.status === 200) throw new Error('/metrics answered 200 without a token');
  return `HTTP ${r.status}`;
});

await check('swagger not exposed', async () => {
  const r = await http(`${base}/api/docs`);
  if (r.status === 200 && environment === 'production')
    throw new Error('/api/docs is public in production');
  return `HTTP ${r.status} (checked in production only)`;
});

let token;
const user = process.env.SMOKE_USER;
const password = process.env.SMOKE_PASSWORD;
if (!user || !password) {
  results.push({
    name: 'login',
    ok: false,
    ms: 0,
    detail: 'SMOKE_USER and SMOKE_PASSWORD are not set',
  });
} else {
  await check('login', async () => {
    const r = await http('/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        identifier: user,
        password,
        deviceId: `smoke-${randomUUID()}`,
        platform: 'WEB',
        appFlavor: 'web',
      }),
    });
    const b = expectOk(r, 'POST /auth/login');
    token = b.accessToken;
    if (!token)
      throw new Error('no access token (does the account need OTP? use a dedicated smoke account)');
    return 'signed in';
  });
}

// One read per major area. A 403 means the smoke account lacks the permission: that is reported as a failure too, so the
// account's role is fixed rather than the check weakened.
const reads = [
  ['me (session and permissions)', '/me'],
  ['requirements / enquiries', '/enquiries?pageSize=1'],
  ['placements', '/placements?pageSize=1'],
  ['vendors (supply)', '/vendors?pageSize=1'],
  ['vehicles (supply)', '/vehicles?pageSize=1'],
  ['tasks', '/tasks?pageSize=1'],
  ['dashboards', '/dashboards'],
  ['messages log', '/messages?limit=1'],
  ['lookups (masters)', '/lookups/branches'],
  ['notifications', '/me/notifications?limit=1'],
];
if (token) {
  for (const [name, path] of reads) {
    await check(`read: ${name}`, async () => {
      expectOk(await http(path, { headers: { authorization: `Bearer ${token}` } }), `GET ${path}`);
      return path;
    });
  }
  if (write) {
    if (process.env.SMOKE_ALLOW_WRITE !== '1') {
      results.push({
        name: 'write round trip',
        ok: false,
        ms: 0,
        detail: '--write needs SMOKE_ALLOW_WRITE=1 as well',
      });
    } else {
      await check('write: mark own notifications read', async () => {
        const h = {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'idempotency-key': randomUUID(),
        };
        expectOk(
          await http('/me/notifications/read-all', { method: 'POST', headers: h, body: '{}' }),
          'POST /me/notifications/read-all',
        );
        return 'harmless write on the smoke account only';
      });
    }
  }
}

const failed = results.filter((r) => !r.ok);
if (asJson) console.log(JSON.stringify({ base, ok: failed.length === 0, results }, null, 2));
else {
  for (const r of results)
    console.log(
      `${r.ok ? 'PASS' : 'FAIL'} ${r.name} (${r.ms} ms)${r.detail ? ': ' + r.detail : ''}`,
    );
  console.log(
    failed.length
      ? `\nSMOKE FAILED: ${failed.length} of ${results.length} checks`
      : `\nSMOKE PASSED: ${results.length} checks`,
  );
}
process.exit(failed.length ? 1 : 0);
