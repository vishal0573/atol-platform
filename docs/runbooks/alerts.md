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

It reads only Redis keys and the health URL; it changes nothing. Thresholds can be changed with environment variables (listed at the top of the script).

## Thresholds

| Check | Warning | Critical | Source of the number |
|---|---|---|---|
| Disk used (`/`, `/data`, `/data/backups`) | 80 % | 90 % | doc 07 section 9 and doc 12: alert at 80 % |
| Memory used (available memory, cache not counted) | 85 % | 93 % | doc 12 section 2: servers have ample RAM, so high use means a leak or a runaway job |
| Swap used | 50 % (warning) | - | the 4 GB swap is only a safety net |
| API health URL | - | any non-200 or no answer | `/api/v1/health` checks database and Redis |
| Queue failed jobs (kept failed list) | 1 or more | 25 or more | each failure is a message, report or timer that did not run |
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

If `status.json` is older than 26 hours or shows `fail` ([backup and restore](backup-and-restore.md)): check free space on `/data/backups`, run `/srv/atol/scripts/backup-db.sh manual-<date>` by hand and read its error, check that PostgreSQL accepts the backup role (`~deploy/.pgpass`), then tell the developer. A missed night is acceptable once; two in a row is an incident.

## What is not automated yet

- The monitoring wiring itself (Uptime Kuma monitors, aaPanel alerts, Sentry DSN) is configuration on the server, not code; follow doc 07 section 4 step 10.
- There is no `/metrics` endpoint in the API yet (hardening checklist D-6), so Prometheus/Grafana are not used; the check script and Bull Board cover queues for now.
- Failed-login and 5xx rate alerts need Sentry or log rules on the server; nothing in the repo sends them.
