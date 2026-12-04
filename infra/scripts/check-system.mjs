#!/usr/bin/env node
/**
 * Ops check for the ATOL VPS: disk, memory, API health and BullMQ queue health. Prints one line per check and exits
 * 0 (all OK), 1 (warning) or 2 (critical), so cron, Uptime Kuma "push" monitors or aaPanel can alert on the exit code.
 * With --notify it also sends the alert itself (see below).
 * Uses only packages the API already depends on (bullmq, ioredis); no extra install.
 *
 *   node infra/scripts/check-system.mjs [--env-file /srv/atol/shared/.env] [--json]
 *
 * Settings come from the environment (the env file is loaded when given): REDIS_URL, BULL_PREFIX, and optional
 * CHECK_API_URL (default http://127.0.0.1:3000/api/v1/health), CHECK_DISK_PATHS (comma list, default "/" plus
 * /data and /data/backups when they exist), thresholds CHECK_DISK_WARN_PCT=80 CHECK_DISK_CRIT_PCT=90
 * CHECK_MEM_WARN_PCT=85 CHECK_MEM_CRIT_PCT=93 CHECK_QUEUE_FAILED_WARN=1 CHECK_QUEUE_FAILED_CRIT=25
 * CHECK_QUEUE_FAILED_WINDOW_MIN=15 (only jobs that failed in the last N minutes count; 0 = every kept failed job)
 * CHECK_QUEUE_WAITING_WARN=500 CHECK_QUEUE_WAITING_CRIT=5000 CHECK_QUEUE_OLDEST_WAIT_WARN_SEC=120
 * CHECK_QUEUE_OLDEST_WAIT_CRIT_SEC=600. Thresholds are documented in docs/runbooks/alerts.md.
 */
import { existsSync, readFileSync, statfsSync, writeFileSync } from 'node:fs';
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
    readFileSync(process.env.CHECK_MEMINFO_FILE ?? '/proc/meminfo', 'utf8')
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

// ---- backups: status.json is written by backup.sh / restore-test.sh; stale (> 26 h) or failed is an alert
const statusFile = process.env.CHECK_BACKUP_STATUS_FILE ?? '/data/backups/status.json';
if (existsSync(statusFile)) {
  try {
    const st = JSON.parse(readFileSync(statusFile, 'utf8'));
    const b = st.backup;
    const ageH = b?.at ? (Date.now() - Date.parse(b.at)) / 3600000 : Infinity;
    const bad = !b || b.status !== 'ok' || ageH > num('CHECK_BACKUP_MAX_AGE_H', 26);
    add(
      'backup',
      bad ? 2 : 0,
      b
        ? `${b.status}, ${Number.isFinite(ageH) ? ageH.toFixed(1) + ' h ago' : 'no time'}: ${b.detail}`
        : 'no backup entry',
    );
    if (st.restore_test?.status === 'fail')
      add('restore test', 1, `last restore test failed: ${st.restore_test.detail}`);
  } catch (e) {
    add('backup', 2, `status file unreadable: ${e.message}`);
  }
} else if (process.env.CHECK_BACKUP_STATUS_FILE) {
  add('backup', 2, `status file missing: ${statusFile}`);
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
      // failed jobs are kept for review, so the total never falls; alert on the ones that failed recently
      const windowMin = num('CHECK_QUEUE_FAILED_WINDOW_MIN', 15);
      let failedNow = c.failed;
      if (windowMin > 0 && c.failed) {
        const cutoff = Date.now() - windowMin * 60_000;
        const newest = await q.getJobs(['failed'], 0, 499, false); // newest first
        failedNow = newest.filter((j) => (j.finishedOn ?? 0) >= cutoff).length;
      }
      const level = Math.max(
        grade(failedNow, num('CHECK_QUEUE_FAILED_WARN', 1), num('CHECK_QUEUE_FAILED_CRIT', 25)),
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
        `waiting ${c.waiting}, active ${c.active}, delayed ${c.delayed}, failed ${c.failed} (${failedNow} in last ${windowMin} min), oldest waiting ${waitSec}s, consumers ${consumers}`,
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
const worst = Math.max(...results.map((r) => r.level));

// ---- notify: email via the system mail + optional webhook, de-duplicated by state
if (args.includes('--notify')) {
  const stateFile = process.env.CHECK_STATE_FILE ?? '/var/tmp/atol-check-state.json';
  let prev = { level: 0, at: 0 };
  try {
    prev = JSON.parse(readFileSync(stateFile, 'utf8'));
  } catch {
    /* first run */
  }
  const repeatMs = num('CHECK_NOTIFY_REPEAT_MIN', 60) * 60000;
  const changed = worst !== prev.level;
  const repeat = worst === 2 && Date.now() - prev.at >= repeatMs;
  if (changed || repeat) {
    const host = process.env.CHECK_HOST_NAME ?? process.env.APP_ENV ?? 'atol';
    const bad = results.filter((r) => r.level > 0);
    const subject =
      worst === 0
        ? `[ATOL ${host}] RECOVERED: all checks OK`
        : `[ATOL ${host}] ${label[worst].trim()}: ${bad.map((r) => r.name).join(', ')}`;
    const text = (worst === 0 ? ['All checks are OK again.'] : [])
      .concat(results.map((r) => `${label[r.level]} ${r.name}: ${r.detail}`))
      .concat(['', 'Runbook: docs/runbooks/alerts.md'])
      .join('\n');
    let sent = 0;
    const to = (process.env.ALERT_EMAIL_TO ?? '')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    if (to.length && process.env.SYSTEM_SMTP_URL) {
      try {
        const { createTransport } = createRequire(apiPkg)('nodemailer');
        await createTransport(process.env.SYSTEM_SMTP_URL).sendMail({
          from: process.env.SYSTEM_MAIL_FROM ?? 'ATOL <noreply@atol.local>',
          to,
          subject,
          text,
        });
        sent++;
      } catch (e) {
        console.error(`notify: email failed: ${e.message}`);
      }
    } else console.error('notify: no email sent (set ALERT_EMAIL_TO and SYSTEM_SMTP_URL)');
    if (process.env.ALERT_WEBHOOK_URL) {
      try {
        const r = await fetch(process.env.ALERT_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ subject, text, level: worst, results }),
          signal: AbortSignal.timeout(8000),
        });
        if (r.ok) sent++;
        else console.error(`notify: webhook answered HTTP ${r.status}`);
      } catch (e) {
        console.error(`notify: webhook failed: ${e.message}`);
      }
    }
    // keep the old state when nothing could be delivered, so the next run tries again
    if (sent > 0) {
      try {
        writeFileSync(stateFile, JSON.stringify({ level: worst, at: Date.now() }));
      } catch (e) {
        console.error(`notify: cannot write ${stateFile}: ${e.message}`);
      }
    }
  }
}
process.exit(worst);
