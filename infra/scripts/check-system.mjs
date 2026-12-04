#!/usr/bin/env node
/**
 * Ops check for the ATOL VPS: disk, memory, API health and BullMQ queue health. Prints one line per check and exits
 * 0 (all OK), 1 (warning) or 2 (critical), so cron, Uptime Kuma "push" monitors or aaPanel can alert on the exit code.
 * Uses only packages the API already depends on (bullmq, ioredis); no extra install.
 *
 *   node infra/scripts/check-system.mjs [--env-file /srv/atol/shared/.env] [--json]
 *
 * Settings come from the environment (the env file is loaded when given): REDIS_URL, BULL_PREFIX, and optional
 * CHECK_API_URL (default http://127.0.0.1:3000/api/v1/health), CHECK_DISK_PATHS (comma list, default "/" plus
 * /data and /data/backups when they exist), thresholds CHECK_DISK_WARN_PCT=80 CHECK_DISK_CRIT_PCT=90
 * CHECK_MEM_WARN_PCT=85 CHECK_MEM_CRIT_PCT=93 CHECK_QUEUE_FAILED_WARN=1 CHECK_QUEUE_FAILED_CRIT=25
 * CHECK_QUEUE_WAITING_WARN=500 CHECK_QUEUE_WAITING_CRIT=5000 CHECK_QUEUE_OLDEST_WAIT_WARN_SEC=120
 * CHECK_QUEUE_OLDEST_WAIT_CRIT_SEC=600. Thresholds are documented in docs/runbooks/alerts.md.
 */
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : (args[i + 1] ?? true);
};
if (flag('--env-file')) {
  if (typeof flag('--env-file') !== 'string') {
    console.error('usage: check-system.mjs [--env-file <path>] [--json]');
    process.exit(2);
  }
  process.loadEnvFile(flag('--env-file'));
}
const asJson = args.includes('--json');

const num = (k, d) =>
  process.env[k] && !Number.isNaN(Number(process.env[k])) ? Number(process.env[k]) : d;
const results = [];
const add = (name, level, detail) => results.push({ name, level, detail }); // level: 0 ok, 1 warn, 2 crit
const grade = (value, warn, crit) => (value >= crit ? 2 : value >= warn ? 1 : 0);

// ---- disk
const paths = (process.env.CHECK_DISK_PATHS ?? '/,/data,/data/backups')
  .split(',')
  .filter((p) => existsSync(p));
for (const p of paths.length ? paths : [process.cwd()]) {
  const s = statfsSync(p);
  const usedPct = Math.round((1 - s.bavail / s.blocks) * 100);
  const freeGb = ((s.bavail * s.bsize) / 1024 ** 3).toFixed(1);
  add(
    `disk ${p}`,
    grade(usedPct, num('CHECK_DISK_WARN_PCT', 80), num('CHECK_DISK_CRIT_PCT', 90)),
    `${usedPct}% used, ${freeGb} GB free`,
  );
}

// ---- memory (Linux: MemAvailable counts reclaimable cache as free)
try {
  const m = Object.fromEntries(
    readFileSync('/proc/meminfo', 'utf8')
      .split('\n')
      .map((l) => l.split(/:\s+/))
      .filter((p) => p.length === 2)
      .map(([k, v]) => [k, parseInt(v, 10)]),
  );
  const usedPct = Math.round((1 - m.MemAvailable / m.MemTotal) * 100);
  const swapUsedPct = m.SwapTotal ? Math.round((1 - m.SwapFree / m.SwapTotal) * 100) : 0;
  const level = Math.max(
    grade(usedPct, num('CHECK_MEM_WARN_PCT', 85), num('CHECK_MEM_CRIT_PCT', 93)),
    swapUsedPct >= 50 ? 1 : 0,
  );
  add(
    'memory',
    level,
    `${usedPct}% used, ${(m.MemAvailable / 1048576).toFixed(1)} GB available, swap ${swapUsedPct}% used`,
  );
} catch {
  add('memory', 0, 'skipped (no /proc/meminfo; Linux only)');
}

// ---- API health
const apiUrl = process.env.CHECK_API_URL ?? 'http://127.0.0.1:3000/api/v1/health';
try {
  const res = await fetch(apiUrl, { signal: AbortSignal.timeout(5000) });
  add('api health', res.ok ? 0 : 2, `${apiUrl} -> HTTP ${res.status}`);
} catch (e) {
  add('api health', 2, `${apiUrl} -> ${e.message}`);
}

// ---- queues (bullmq + ioredis are resolved from apps/api, so this runs from any directory)
const here = dirname(fileURLToPath(import.meta.url));
const apiPkg = join(here, '..', '..', 'apps', 'api', 'package.json');
if (!process.env.REDIS_URL) {
  add('queues', 2, 'REDIS_URL is not set (pass --env-file)');
} else {
  const require = createRequire(apiPkg);
  const { Queue } = require('bullmq');
  const prefix = process.env.BULL_PREFIX ?? 'atol';
  const u = new URL(process.env.REDIS_URL);
  const connection = {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: 1,
  };
  // names from the code: messaging.types.ts, whatsapp.constants.ts, analytics.constants.ts, reports-scheduler.service.ts (analytics-jobs), timers.service.ts
  const names = (
    process.env.CHECK_QUEUES ?? 'messaging,webhooks,analytics,analytics-jobs,timers'
  ).split(',');
  for (const name of names) {
    const q = new Queue(name, { connection, prefix });
    q.on('error', () => undefined);
    try {
      const c = await Promise.race([
        q.getJobCounts('waiting', 'active', 'delayed', 'failed'),
        new Promise((_, rej) => setTimeout(() => rej(new Error('Redis timeout')), 5000)),
      ]);
      const [oldest] = c.waiting ? await q.getWaiting(0, 0) : [];
      const waitSec = oldest ? Math.round((Date.now() - oldest.timestamp) / 1000) : 0;
      const level = Math.max(
        grade(c.failed, num('CHECK_QUEUE_FAILED_WARN', 1), num('CHECK_QUEUE_FAILED_CRIT', 25)),
        grade(
          c.waiting,
          num('CHECK_QUEUE_WAITING_WARN', 500),
          num('CHECK_QUEUE_WAITING_CRIT', 5000),
        ),
        grade(
          waitSec,
          num('CHECK_QUEUE_OLDEST_WAIT_WARN_SEC', 120),
          num('CHECK_QUEUE_OLDEST_WAIT_CRIT_SEC', 600),
        ),
      );
      // every queue needs a consumer (atol-worker, or atol-api for timers); none connected means jobs pile up silently
      const consumers = (await q.getWorkers()).length;
      const mustHave = name === 'webhooks' ? process.env.WHATSAPP_ENABLED === 'true' : true;
      const noConsumer = mustHave && consumers === 0 ? 2 : 0;
      add(
        `queue ${name}`,
        Math.max(level, noConsumer),
        `waiting ${c.waiting}, active ${c.active}, delayed ${c.delayed}, failed ${c.failed}, oldest waiting ${waitSec}s, consumers ${consumers}`,
      );
    } catch (e) {
      add(`queue ${name}`, 2, e.message);
    } finally {
      await q.close().catch(() => undefined);
    }
  }
}

const label = ['OK  ', 'WARN', 'CRIT'];
if (asJson) console.log(JSON.stringify(results, null, 2));
else for (const r of results) console.log(`${label[r.level]} ${r.name}: ${r.detail}`);
process.exit(Math.max(...results.map((r) => r.level)));
