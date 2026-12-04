# Alerts: disk, RAM and queue failures

Who: ATOL ops look first (steps marked "Ops"); call the developer when the "Escalate" line applies. Alert routing (Uptime Kuma, aaPanel monitor, Sentry) is described in doc 07 section 4 step 10 and doc 12.

## The check script

`infra/scripts/check-system.mjs` checks disk, memory, API health and every queue in one go. Needs Node 22 and the deployed repo (it reads `bullmq` from `apps/api`). It prints one line per check and exits 0 (all OK), 1 (warning) or 2 (critical).

```
node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env
node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env --json
```

Run it every 5 minutes from aaPanel > Cron (as `deploy`) and alert on a non-zero exit, or call it from an Uptime Kuma "push" monitor:

```
*/5 * * * * deploy /usr/bin/node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env >> /data/logs/check-system.log 2>&1 || curl -fsS "<uptime-kuma push url>?status=down&msg=check-system" > /dev/null
```

It reads only Redis keys, the backup `status.json` and the health URL; it changes nothing.

### Getting told: `--notify`

Add `--notify` and the script sends the alert itself, so a disk, memory, queue or backup problem reaches the admins without anyone watching the log:

- **Email** through the platform's system mail: set `ALERT_EMAIL_TO` (comma list of admin addresses) in the env file; `SYSTEM_SMTP_URL` and `SYSTEM_MAIL_FROM` are already there for scheduled reports.
- **Webhook** (optional): `ALERT_WEBHOOK_URL` receives a JSON POST (`subject`, `text`, `level`, `results`); use it for the WhatsApp or chat gateway of the on-call phone.
- One message when the state changes (OK to WARN to CRIT and back, plus a "RECOVERED" message), repeated every 60 minutes while CRIT (`CHECK_NOTIFY_REPEAT_MIN`). If nothing could be delivered the state is not saved, so the next run (5 minutes later) tries again.

```
*/5 * * * * deploy /usr/bin/node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env --notify >> /data/logs/check-system.log 2>&1
```

Backups are checked too: `status.json` (written by `backup.sh`) older than 26 hours or showing `fail` is CRIT, a failed restore test is WARN.

### Test the alerts (drill, 10 minutes)

Run on staging, or on production at a quiet time; nothing is changed or stopped. Each command lowers a threshold or points at a fake input, so the **real** check path, mail and state handling are exercised. A mail must arrive for every one.

| Alert | Drill command (prefix: `node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env --notify`) | Expected |
|---|---|---|
| Disk | `CHECK_DISK_WARN_PCT=1 CHECK_DISK_CRIT_PCT=2 CHECK_STATE_FILE=/tmp/drill-disk.json <prefix>` | CRIT disk lines, mail `CRIT: disk ...`, exit 2 |
| RAM | `printf 'MemTotal: 16000000 kB
MemAvailable: 600000 kB
SwapTotal: 0 kB
SwapFree: 0 kB
' > /tmp/meminfo; CHECK_MEMINFO_FILE=/tmp/meminfo CHECK_STATE_FILE=/tmp/drill-mem.json <prefix>` | CRIT memory 96 % used, mail `CRIT: memory` |
| Queue failures | `CHECK_QUEUE_FAILED_WARN=0 CHECK_QUEUE_FAILED_CRIT=0 CHECK_STATE_FILE=/tmp/drill-q.json <prefix>` on a system with at least one recent failed job, or on staging add a failing job as in the test record below | CRIT queue ... failed, mail `CRIT: queue ...` |
| Backup | `CHECK_BACKUP_MAX_AGE_H=0 CHECK_STATE_FILE=/tmp/drill-bk.json <prefix>` | CRIT backup, mail `CRIT: backup` |

Delete the `/tmp/drill-*` files afterwards. The first real alert is not the time to find out the mail address was wrong.

Test record (development machine, Mailpit as the SMTP server, 4 December 2026): with a fake `meminfo` at 96 % used, disk thresholds of 1 and 2 percent, and two jobs that failed on purpose in a scratch `messaging` queue, one run sent one email `[ATOL drill] CRIT: disk ., memory, queue messaging` and exited 2; the second run, state unchanged, sent nothing (de-duplicated); a backup `status.json` 90 hours old raised `CRIT backup`. After the failed jobs were removed the queue check cleared. Thresholds can be changed with environment variables (listed at the top of the script).

## Thresholds

| Check | Warning | Critical | Source of the number |
|---|---|---|---|
| Disk used (`/`, `/data`, `/data/backups`) | 80 % | 90 % | doc 07 section 9 and doc 12: alert at 80 % |
| Memory used (available memory, cache not counted) | 85 % | 93 % | doc 12 section 2: servers have ample RAM, so high use means a leak or a runaway job |
| Swap used | 50 % (warning) | - | the 4 GB swap is only a safety net |
| API health URL | - | any non-200 or no answer | `/api/v1/health` checks database and Redis |
| Queue failed jobs (failed in the last 15 minutes, per queue) | 1 or more | 25 or more | each failure is a message, report or timer that did not run. Failed jobs stay on the list for review, so only recent ones count. Tune with `CHECK_QUEUE_FAILED_WINDOW_MIN` (default 15; 0 counts the whole kept list), `CHECK_QUEUE_FAILED_WARN` and `CHECK_QUEUE_FAILED_CRIT` in the env file of the cron job |
| Queue waiting jobs | 500 | 5,000 | a backlog the consumers are not draining |
| Oldest waiting job age | 2 minutes | 10 minutes | consumers stuck or not running |
| Queue has no connected consumer | - | any queue with 0 consumers (`webhooks` only when `WHATSAPP_ENABLED=true`) | worker down or started with the wrong settings |

Queues: `messaging` (outgoing messages), `webhooks` (incoming WhatsApp events), `analytics` (view refresh), `analytics-jobs` (scheduled reports, nightly scores, trend check), `timers` (escalation and reminder timers).

## Disk

1. Ops: `df -h / /data /data/backups`; find what grew: `du -xh --max-depth=2 /data | sort -h | tail -15`.
2. Safe to clear: old files in `/data/logs` after logrotate has run (`pm2 flush` empties PM2 logs; `pm2-logrotate` should keep 14 days), old Nginx logs, temporary files under `/tmp`, decrypted restore files left over from a [restore test](backup-and-restore.md) (`shred -u`).
3. **Never** delete files under the PostgreSQL data directory or its WAL by hand, and never delete the newest backups.
4. Backups full: the retention in doc 07 section 9 should remove old files nightly; if `/data/backups` is above 90 % check that the cleanup `find ... -delete` lines of the backup scripts ran, and that the second-disk copy is not duplicating into the same disk.
5. Escalate when disk stays above 90 % after clearing logs: the developer runs the retention jobs (doc 12 section 10) or the disk is extended.

## RAM

1. Ops: `pm2 status` (memory column per app), `free -h`, `ps aux --sort=-%mem | head`.
2. PM2 restarts an app by itself when it passes its limit (`max_memory_restart`: 900 MB per API instance, 1200 MB per worker). A growing **restart count** in `pm2 status` means a leak: note the time and send `pm2 logs --lines 200` to the developer.
3. If PostgreSQL or Redis is the big user, do not restart them without the developer; PostgreSQL restarts drop all connections and Redis restarts must be planned (queue data is on disk with `appendonly yes`).
4. Quick relief at a quiet time: `pm2 reload atol-worker`, then `pm2 reload atol-api` (one after the other).
5. Escalate when memory stays critical for 15 minutes or the kernel killed a process (`dmesg | grep -i "killed process"`).

## Queue failures

1. Ops: run the check script to see which queue and the counts. Open Bull Board at `/api/v1/admin/queues` (admin login, office IP only) to see failed jobs and their error text. Bull Board currently lists only `timers` and `messaging`; for `webhooks`, `analytics` and `analytics-jobs` read the worker log (`pm2 logs atol-worker`) and the portal screens named below. Do not retry in bulk yet.
2. Is the worker running? `pm2 status` must show `atol-worker` online, and `pm2 logs atol-worker --lines 50` should show `worker started` and no repeated errors. If it is stopped or crash-looping: `pm2 restart atol-worker`; if it crashes again, escalate. Backlog on `messaging`, `webhooks`, `analytics`, `analytics-jobs` with an empty worker log means the worker is not consuming; backlog on `timers` points at `atol-api`.
3. Is Redis up? `redis-cli -a <password> ping` (get the password from the server secret store, do not paste it anywhere) answers `PONG`. If Redis is down, start it from aaPanel; the apps reconnect on their own.
4. `messaging` failures: look at the error code in the message log (`/whatsapp/log`). Provider errors (invalid number, template not approved) are final and need a data or template fix ([WhatsApp template update](whatsapp-template-update.md)). A burst of provider timeouts means the provider is down; jobs retry on their own with backoff, wait first.
5. `webhooks` failures: replay from the portal (WhatsApp admin > webhook events > replay, needs `config.manage`) after the cause is fixed; handlers are safe to repeat.
6. `analytics-jobs` failures: a scheduled report did not send. Check the report schedule and mail settings; run **Send now** from the report schedule screen after fixing.
7. After the cause is fixed, retry failed jobs one queue at a time from Bull Board (`timers`, `messaging` only), then run the check script again. Failed jobs are kept for review (last 100 to 200); once understood, clean them in Bull Board.
8. Escalate when failed jobs keep increasing after a restart, when a queue's oldest waiting job passes 10 minutes, or when any job type that touches money, quotes or placements fails.

## Backups

If `status.json` is older than 26 hours or shows `fail` ([backup and restore](backup-and-restore.md)): check free space on `/data/backups`, run `/srv/atol/current/infra/scripts/backup.sh manual-<date>` by hand and read its error, check that PostgreSQL accepts the backup role (`~deploy/.pgpass`), then tell the developer. A missed night is acceptable once; two in a row is an incident.

## Metrics (`/metrics`)

The API exposes Prometheus metrics at `/metrics` (root of the API port, not under `/api/v1`). It needs `Authorization: Bearer <METRICS_TOKEN>` and is switched off with `METRICS_ENABLED=false` (then 404). It never accepts a user login token. In production the token must be a real one (`openssl rand -hex 32`, at least 32 characters; the API refuses to start with the `.env.example` value). Scrape it from the server itself (`http://127.0.0.1:3000/metrics`) and do not publish `/metrics` through Nginx.

Contents: Node process metrics, `http_request_duration_seconds{method,route,status}` (route is the template such as `/api/v1/vendors/:id`, never the raw URL), `queue_jobs{queue,state}` for every queue (waiting, active, delayed, failed) and `queue_metrics_up` (0 when Redis cannot be read).

Not exposed: the worker process (`atol-worker`) has no HTTP port and runs as a PM2 cluster, so a per-process scrape port would be shared between instances and give misleading numbers. Queue depth is read from Redis by the API and so already covers what the worker consumes; whether a worker is connected is the `consumers` field of the check script. Database pool and host metrics come from `postgres_exporter` and `node_exporter` (doc 12 section 8.2) when Prometheus is adopted.

## What is not automated yet

- The monitoring wiring itself (Uptime Kuma monitors, aaPanel alerts, Sentry DSN) is configuration on the server, not code; follow doc 07 section 4 step 10.
- Failed-login and 5xx rate alerts need Sentry or log rules on the server (or Prometheus rules on `http_request_duration_seconds_count{status=~"5.."}`); nothing in the repo sends them.
