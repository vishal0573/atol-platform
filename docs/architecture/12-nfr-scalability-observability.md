# 12 - Non-Functional Requirements, Scalability, Observability and DR

Status: draft v0.1. Targets come from the client blueprint service levels; volumes are **planning assumptions** (ATOL has not supplied numbers, Q-13) and must be re-baselined after discovery and again after the pilot. Related: deployment [07](./07-environments-deployment.md), jobs [04](./04-jobs-timers-escalation.md), data [02](./02-data-model.md).

## 1. Targets (from the blueprint)

| Area | Target | How verified |
|---|---|---|
| Post a requirement | < 2 s response (p95) | k6, 50 concurrent posters |
| First message out after posting | < 10 s (p95), 2,000-recipient burst drained < 60 s | queue timing log in load test |
| New quote visible on marketing screen | < 5 s (p95) | socket timing with 100 open grids |
| Screen load on office internet | < 2 s (p95) | Playwright/Lighthouse |
| Scale | all branches, few hundred staff, several thousand brokers, no cap on requirements | load profile in section 2 |
| Availability | 99.5 % monthly in business hours (06:00-22:00 IST) = about 3.6 h/month allowed downtime in a 30-day month during those hours | Uptime Kuma report |
| Languages/devices | EN + HI; Windows 10/11; Android 8+ (min SDK 24 supports Android 7), iOS 15+ per blueprint (iOS 13 floor in build config) | device matrix test |

## 2. Capacity estimate (assumptions - to be confirmed in discovery)

| Driver | Assumption (go-live) | Peak/growth assumption (year 2) |
|---|---|---|
| Branches | 38 across 4 zones | 50 |
| Staff users | 300 named, 120 concurrent peak | 600 / 250 |
| Vendors (brokers/owners) | 4,000 registered, 1,500 app-active | 8,000 / 4,000 |
| Enquiries + placements | 150/day (placements ~60 %) | 400/day |
| Vendors matched per requirement | 30 (cap 50) | 40 |
| Quotes per requirement | 5 | 6 |
| Peak concurrency | morning 09:30-11:30: 40 % of daily volume in 2 h | same |
| Reminders | +0.5 message per matched vendor | same |

Derived volumes:

| Metric | go-live | year 2 | Note |
|---|---|---|---|
| Outbound vendor messages/day | 150 x 30 x 1.5 = 6,750 | 400 x 40 x 1.5 = 24,000 | + staff alerts/OTP ~ 3,000 / 8,000 |
| WhatsApp/month | ~ 300k (incl. staff, OTP) | ~ 960k | cost log by category (doc 05) |
| Peak send rate | 60 % of day's vendor messages in 2 h = ~0.6 msg/s average; burst 50 msgs in a few seconds when one requirement posts | 3-5 msgs/s average, burst 50-100 | Meta limit 80/s, our limiter 70/s |
| API requests/day | staff 120 x ~600 = 72k + partners 1,500 x 40 = 60k + sockets/polls | ~ 400k | ~ 10 req/s peak; k6 target 100 rps sustained |
| Socket connections | 120 staff + 200 desktop/mobile foreground | 600 | < 2k fits one Node cluster |
| Webhook events/day | statuses ~ 3 per message + inbound = 30k | 100k | `webhooks` queue concurrency 10 |
| Email | 10 mailboxes, 3,000 mails/day | 8,000 | poll 90 s |
| AI calls/day | 1,500 | 5,000 | budget capped (doc 05) |

Row growth (year 1 -> year 3, uncompressed with indexes):

| Table | Rows/day | Avg row (with indexes) | Year 1 | Year 3 |
|---|---|---|---|---|
| `messages` | 10k -> 32k | 1.2 KB | 4 GB | 20 GB |
| `wa_messages` | 12k -> 40k | 1.5 KB | 6 GB | 28 GB |
| `webhook_events` (payload JSON) | 30k -> 100k | 1.5 KB | 16 GB (purge to 12 mo) | capped ~16 GB |
| `audit_log` | 25k -> 80k | 1.5 KB (jsonb diffs) | 14 GB | 60 GB (archive > 24 mo) |
| `quotes` + revisions | 1.2k -> 3.5k | 1 KB | 0.6 GB | 3 GB |
| `requirement_recipients` | 4.5k -> 16k | 0.6 KB | 1 GB | 5 GB |
| `enquiries/placements` + lines/allocations | 0.5k -> 1.5k | 2 KB | 0.5 GB | 2.5 GB |
| `rate_history` | 0.4k -> 1.2k | 0.5 KB | 0.1 GB | 0.5 GB |
| `email_messages` + attachments meta | 3k -> 8k | 8 KB (bodies) | 8 GB | 40 GB (bodies purged > 24 mo) |
| `ai_requests` | 1.5k -> 5k | 0.5 KB | 0.3 GB | 1.5 GB |
| Aggregates, masters, tasks, notifications | - | - | 3 GB | 12 GB |
| **Database total** | | | **~ 40-55 GB** | **~ 150-190 GB before archival** |
| Files (attachments, exports, imports, email attachments, WA media) | | | 40-80 GB | 200-300 GB |

Conclusion: the 200 GB NVMe VPS holds ~ year 1-2 with retention policies; enable archival jobs (doc 02 s18) and move files to a second disk/object storage by month 18. Disk alert at 80 %. CPU/RAM are ample: 8 vCPU / 16 GB serves > 10x the go-live request rate (PG ~ 6 GB incl. caches, Redis < 1 GB, API 4 x 400 MB, workers 2 x 500 MB).

## 3. Database design for scale

| Topic | Decision |
|---|---|
| Partitioning | `rate_history` and `audit_log` monthly range partitions (created ahead by `maintenance.create-partitions`). `messages`, `wa_messages`, `webhook_events` start unpartitioned with `(created_at)` btree indexes; convert to monthly partitions **when `messages` > 20 M rows or autovacuum lag appears** (raw migration prepared; table swap in a maintenance window). Old partitions detached and dumped to `/data/backups/archive/`. |
| Index policy | only indexes in doc 02 (FK indexes, composite filters). Review monthly with `pg_stat_statements` + `pg_stat_user_indexes` (drop unused). Hot composites: `tasks(assignee_id,status,due_at)`, `quotes(placement_id,status)`, `requirement_recipients(placement_id,vendor_id)`, `messages(status,created_at)`, `rate_history(route_id,vehicle_type_id,placed_at DESC)`, trigram GIN on search columns. BRIN on `created_at` for append-only big tables when partitioning is not yet used. |
| Aggregates | dashboards read `agg_daily_*` + MVs only (doc 02 s17); concurrent refresh nightly at 02:30 IST; days since the last refresh are read live (D-84). |
| Connections | Prisma `connection_limit=15` per process x (4 api + 2 worker) = 90 + admin/reporting headroom <= `max_connections=150`. PgBouncer (transaction mode) added if processes > 10. Long queries (exports) use `atol_ro` + statement timeout 60 s; OLTP statement timeout 15 s (`ALTER ROLE atol_app SET statement_timeout='15s'`). |
| Maintenance | autovacuum tuned for hot tables (`autovacuum_vacuum_scale_factor=0.05` on `tasks`, `quotes`, `messages`); weekly `ANALYZE` after bulk imports; `pg_stat_statements` reviewed monthly. |
| Migrations | expand/contract; no table rewrites during peak (add columns nullable, backfill in jobs, concurrent index creation via raw SQL `CREATE INDEX CONCURRENTLY`). |

## 4. Caching strategy

Two Redis roles (doc 07): **queue Redis** (BullMQ, Socket.IO adapter; `noeviction`) and **cache Redis** (`allkeys-lru`; cache-manager, throttler). Local in-process LRU (30 s) only for hot immutable reference reads to avoid Redis round trips.

| What | Where | TTL | Invalidation |
|---|---|---|---|
| `/me`, resolved ability + scope per user | cache Redis `scope:{userId}:{ver}` | 60 s | permission-version bump (`user.permissions.changed`), logout |
| Settings (typed) | cache + local LRU | 60 s | `settings.changed` pub/sub on every write |
| Feature flags | cache + local | 60 s | write-through |
| Reference masters (locations, vehicle types, reason codes, routes list) | cache | 10 min | version key bump on master write; clients also use ETag |
| PIN lookups | cache | 30 days | dataset reload |
| Route distance | DB column (not cache) | forever | route/location edit |
| Benchmarks per route/vehicle (from MV) | cache | 5 min | MV refresh completion event |
| Analytics endpoint results | cache keyed by filter hash + scope hash | 5 min (dashboards), 60 s (red-item counters) | TTL only (as built: 45 s per user and scope in Redis, D-84) |
| Vendor finder results | cache | 5 min | TTL |
| Org tree / escalation chain | cache | 5 min | `org.changed`, `employee.changed` |
| Idempotency keys | DB (`idempotency_keys`), Redis lock for in-flight | 24 h | purge job |
| Rate-limit counters | cache Redis | window | - |
| OTP attempts / lockouts | Redis (+ DB source of truth) | 5-15 min | - |
| Quote grids, tasks, inbox, anything transactional | **not cached** | - | always DB; sockets + refetch |
| HTTP caching | static assets `immutable` 1 y; `index.html` no-store; reference GETs send `ETag` (weak, from version stamps) | | |

Rules: cache values never contain confidential groups unless the key includes the **group set hash**; never cache per-user responses without the user/scope in the key; every cache write has a TTL; cache loss must never break correctness (all reads fall through to DB).

## 5. Rate limiting and protection

| Layer | Control |
|---|---|
| Nginx | `limit_req` api 20 r/s/IP (burst 60), login/OTP 10 r/min/IP, webhooks 600 r/min/IP; `limit_conn` 40/IP; `client_max_body_size 20m` |
| App (`@nestjs/throttler`, Redis) | per-user 300/min, per-IP anonymous 60/min, OTP request 3/10 min/mobile, quote submit 30/min/vendor, export create 5/min/user, AI endpoints 20/min/user |
| Outbound | WhatsApp 70/s queue limiter + reminder caps, MSG91 20/s, Zoho adaptive polling, Google Maps daily cap, AI quotas/budget |
| Back-pressure | `messaging` queue depth > 5,000 -> alert + pause non-critical reminders; `matching` recipient cap per requirement (default 50) |
| Abuse | fail2ban on Nginx 401/429 patterns; IP allow-lists on admin/integration endpoints; WAF-lite via Nginx rules |

## 6. Availability and single-VPS risks

| Risk | Impact | Mitigation |
|---|---|---|
| VPS hardware/host failure | total outage | provider snapshots weekly (host-level), nightly encrypted dumps, tested restore to a fresh VPS (RTO 4 h), prepared `provision.sh` + Ansible-lite playbook, DNS TTL 300 s |
| Process crash/memory leak | partial | PM2 cluster auto-restart, `max_memory_restart`, health gates, Sentry alerts |
| Bad deploy | outage | health-gated deploy + one-command rollback (doc 07), expand/contract migrations, release outside peak hours |
| PostgreSQL failure/corruption | outage/data loss | WAL archiving (Phase 2, RPO 1 h), nightly dump (RPO 24 h), `pg_amcheck` monthly, checksums on, disk monitoring |
| Redis loss | timers/jobs vanish | AOF everysec, outbox rows in PG, **sweeper recreates timers** (doc 04 s4.6), dispatcher replays PENDING outbox; cache Redis loss harmless |
| Disk full | outage | alerts at 80/90 %, log rotation, retention jobs, backups on separate path/disk |
| Certificate expiry | outage | aaPanel auto-renew + cron check + Uptime Kuma 14-day alert |
| Provider outage (Meta, Zoho, AI, SMS, Maps) | degraded | queues retry; SMS fallback; AI manual path; cached distances; banner on admin dashboard; requirements still post |
| Time drift | wrong timers | `chrony`/systemd-timesyncd, monitored |
| Single operator error | outage | change windows, aaPanel root locked to IPs, 2FA, audited admin accounts |
| Security incident | data loss/leak | doc 06 controls, offline backups, incident runbook |

Expected availability: single host with health-gated deploys realistically achieves 99.5-99.8 %. Sections 7-8 define the path when the business requires more.

## 7. Horizontal scale path (when the single VPS is outgrown)

Triggers: sustained CPU > 70 % or DB p95 query latency > 200 ms, disk > 70 % after archival, queue lag > 60 s at peak, or availability target raised to 99.9 %.

| Step | Change | Effort | Notes |
|---|---|---|---|
| 0 | Vertical: 16 vCPU / 32 GB, NVMe; tune PG | hours | cheapest first |
| 1 | Move **PostgreSQL to a dedicated server** (same region, private network); keep `DATABASE_URL`; PgBouncer | 1 day | WAL streaming replica for DR |
| 2 | **Read replica** (streaming); `DATABASE_URL_RO` already used by analytics/export/reporting queries | 1 day | aggregates, exports, vendor finder on replica; lag-aware |
| 3 | **Dedicated Redis** (queue) + separate cache instance; Redis Sentinel or managed | 1 day | adapter/queues unchanged |
| 4 | **Second app host** behind a load balancer (Nginx/HAProxy); stateless API (sessions in JWT + Redis), uploads on shared storage (S3/MinIO via `StorageProvider`) | 2-3 days | sockets via Redis adapter already |
| 5 | **More/dedicated workers**: separate worker host; split queues per host (`messaging` and `email-sync` on one, `analytics`/`reports` on another) with `PROCESS_QUEUES=` env | 1 day | same codebase |
| 6 | Object storage for files (MinIO/S3-compatible) | 1-2 days | switch `STORAGE_DRIVER` |
| 7 | Messaging service extraction (separate deployable from the same repo) | 1-2 weeks | only if messaging load or release cadence demands it |

```mermaid
flowchart LR
  subgraph Stage0[Today]
    A[1 VPS: Nginx, API x4, Worker x2, PG, Redis]
  end
  subgraph Stage1[Next]
    LB[Nginx LB] --> API1[API host 1]
    LB --> API2[API host 2]
    API1 --> PGP[(PG primary)]
    API2 --> PGP
    PGP --> PGR[(PG replica)]
    W[Worker host] --> PGP
    API1 --> R[(Redis queue)]
    API2 --> R
    W --> R
    API1 --> S3[(Object storage)]
  end
  Stage0 --> Stage1
```

Design choices that keep this path cheap: stateless API, outbox + idempotent jobs, storage and provider adapters, separate Redis roles, read-only DB URL for heavy reads, no cross-module DB joins, no filesystem assumptions beyond `StorageProvider`.

## 8. Observability

### 8.1 Logs

pino JSON to stdout -> PM2 files (`/data/logs/pm2/*.log`, logrotate daily, 14 days). Fields: `time, level, requestId, userId, deviceId, module, route, status, durationMs, jobId/queue (workers), msg`; secrets, tokens, OTPs, phone digits redacted. Nginx access/error logs with `$request_id` forwarded as `X-Request-Id`. Optional Loki/Promtail when Grafana is adopted; before that `lnav`/`grep` runbooks. Business events (escalation fired, quote submitted, message failed) logged at info with ids for traceability.

### 8.2 Metrics (Prometheus via `/metrics`, token + localhost/IP restricted)

| Group | Metrics |
|---|---|
| HTTP | `http_request_duration_seconds{route,method,status}`, `http_requests_total`, active connections, 4xx/5xx rates |
| Queues | `queue_waiting/active/delayed/failed{queue}`, `job_duration_seconds{queue,job}`, `jobs_failed_total`, oldest waiting age, timer lateness `timer_fire_delay_seconds` (actual - scheduled) |
| DB | pool usage, slow query count, `pg_stat_database` (via `postgres_exporter`), replication lag (later), table/partition sizes |
| Redis | memory, evictions (must be 0 on queue Redis), connected clients, AOF health |
| Sockets | connected clients, rooms, emit rate |
| Integrations | WhatsApp send success/fail by code, delivery latency, template quality rating, Zoho sync lag `email_sync_lag_seconds`, AI calls/cost/failures/budget used %, SMS fallback rate, Maps calls/day, breaker state per provider |
| Business | open requirements by status, overdue tasks, escalations/h, placements failed, messages cost today, vendor response rate |
| Host | `node_exporter` CPU, RAM, disk (data volumes), network, file descriptors, certificate expiry (blackbox) |

### 8.3 Traces

OpenTelemetry SDK (optional at go-live; on when needed): HTTP -> Prisma -> Redis -> outbound spans with `requestId`; BullMQ spans link producer and consumer via job `traceparent` in job opts; exported to Sentry Performance (5 % sample) or self-hosted Tempo/Jaeger later.

### 8.4 Alerts

| Alert | Condition | Channel | Severity |
|---|---|---|---|
| API down | `/health` fails > 2 min (Uptime Kuma, external) | WhatsApp + call to on-call | P1 |
| Error spike | Sentry new issue / > 20 errors in 5 min | WhatsApp + email | P2 |
| Queue lag | `messaging` oldest waiting > 60 s, `timers` delay > 30 s | WhatsApp | P2 |
| Failed jobs | `failed` > 50 in 10 min or any dead-letter in `timers` | WhatsApp | P2 |
| Timer integrity | sweeper recreated timers > 0 | email | P3 (Redis loss indicator) |
| DB | connections > 80 %, replication lag, slow queries > 20/min, disk > 80 % | WhatsApp | P2 |
| Redis | evictions on queue Redis > 0, memory > 80 % | WhatsApp | P2 |
| Backup | failed or stale > 26 h | WhatsApp + email | P1 |
| Certificate | < 14 days | email | P3 |
| WhatsApp health | failure rate > 5 % over 15 min, quality RED, budget 80/100 % | admin WhatsApp/email | P2 |
| Zoho | sync lag > 10 min, OAuth refresh failing | email | P2 |
| AI | budget 80/100 %, provider breaker open | email | P3 |
| Security | refresh-token reuse, login-failure burst, `READ_CONFIDENTIAL` outlier, new admin | WhatsApp admin | P2 |
| Business | placements past deadline unacknowledged, "rate not updated" spike | in-app + management WhatsApp digest | info |

On-call: Splicity project lead + one backend developer in rota during hypercare; escalation matrix in `docs/runbooks/oncall.md`. Support SLAs follow the agreement (annexure).

### 8.5 Dashboards

* **Operations (Grafana or Bull Board + aaPanel)**: request rate/latency, error rate, queue depth/lag, job failures, DB/Redis health, host resources, provider status tiles.
* **Business health (in-product admin screen `admin/integrations`)**: WhatsApp delivery/failure/cost today vs budget, AI usage vs budget, email sync lag and unanswered count, overdue timers, escalation counts, app adoption.
* **Sentry**: release health per app (api, worker, web, desktop, 3 mobile flavors).
* Daily admin digest (`maintenance.health-digest`) to WhatsApp/email.

## 9. Performance budgets

### 9.1 Endpoints (server time, p95, at 100 rps sustained, warm cache)

| Endpoint class | Budget | Notes |
|---|---|---|
| Auth login/refresh | 300 ms (argon2 ~ 100 ms) | OTP request 200 ms (send async) |
| `/me` | 80 ms | cached ability |
| List endpoints (indexed filters, page 25) | 150 ms | `EXPLAIN` reviewed in PR for new filters |
| Detail endpoints | 100 ms | |
| `POST /enquiries`, `/placements` (with post) | **< 2 s total**, aim 300 ms | matching async |
| `POST /quotes` (incl. benchmark from cache) | 200 ms | |
| Quote grid `GET /placements/{id}/quotes` | 200 ms (<= 100 rows) | |
| Dashboards/analytics (aggregates, cached) | 400 ms cold, 50 ms warm | |
| Vendor finder | 300 ms | MV |
| Exports | async, 30 s for 50k rows | job |
| Webhook handler | < 200 ms (store + 200) | |
| Socket event to client | < 1 s from commit | |

### 9.2 Client screens (mid-range device, office/4G network)

| Screen | Budget |
|---|---|
| Web shell + login | LCP < 2.0 s; initial JS <= 350 KB gz |
| Web list/detail | interactive < 2 s after navigation (data p95 + render) |
| Quote grid (100 rows, live updates) | render < 300 ms, update < 100 ms |
| Desktop cold start | window < 3 s, ready < 5 s |
| Mobile cold start | < 2.5 s (2 GB RAM Android); list from cache < 300 ms |
| Partner quote screen (open from push to submit-ready) | < 2 s; submit local-first instant |
| Charts (ECharts) | first paint < 800 ms for 10k points (sampling/aggregation server-side) |

CI enforcement: Lighthouse CI on web shell, bundle-size check, k6 smoke in staging deploy, Flutter startup trace on release candidates, API timing assertions in e2e for the budget-critical endpoints.

### 9.3 Load test plan (before go-live, k6)

Scenarios: (1) 50 posters creating placements concurrently; (2) 2,000-recipient burst message fan-out (mock WhatsApp with 80/s limiter) measuring first-message < 10 s and completion; (3) 100 staff sockets + 1,500 partner API users quoting within 10 min window; (4) escalation storm: 500 tasks reaching the same ladder step; (5) analytics dashboards at 30 concurrent users; (6) soak 4 h at 30 rps. Pass criteria = section 1 targets, error rate < 0.5 %, no queue lag > 60 s, DB CPU < 60 %.

## 10. Data retention and archival (summary; details in doc 02 s18)

| Data | Online | Then |
|---|---|---|
| Transactional core (enquiries, placements, quotes, rate_history) | forever | - |
| `audit_log` | 24 months | partition dump + detach |
| `messages`, `wa_messages` | 12 months | dump + detach, aggregates remain |
| `webhook_events` | 90 days payload (then payload nulled), 12 months row | delete |
| `email_messages` bodies | 24 months | body purged, headers kept |
| `ai_requests` | 12 months | totals remain |
| Files | linked to live entities; exports 30 days; imports 90 days | delete / archive |
| Backups | 30 daily + 12 monthly (local); archive dumps kept 7 years for audit partitions if ATOL requires | per policy |

Anonymisation requests (DPDP) are handled by `anonymise` jobs (doc 06 s7).

## 11. Disaster recovery runbook

**Objectives**: RPO 24 h (nightly dump) improving to 1 h with WAL archiving (Phase 2); RTO 4 h to a fresh VPS. Backup design and scripts: doc 07 s9. Keep this runbook in `docs/runbooks/restore.md` with exact commands filled after the first drill.

### 11.1 Scenarios and first response

| Scenario | First actions |
|---|---|
| App/PM2 failure | `pm2 status`; `pm2 logs`; `pm2 reload`; rollback release (`rollback.sh`) if after deploy |
| Bad migration/data corruption | stop writes (`pm2 stop atol-api atol-worker`), take immediate dump of current state, restore pre-deploy dump to a **side database**, compare, decide; PITR (Phase 2) to a timestamp |
| Redis data loss | restart Redis, run `timers.sweep` + `outbox.dispatch` (auto), verify queue counts; no restore needed |
| Disk full | free logs/old exports, extend disk, run retention jobs; never delete WAL or PG data files by hand |
| VPS lost | full rebuild (11.2) |
| Credential/token leak | revoke keys, rotate secrets (`SECRETS_ENC_KEY` rotation job), revoke all refresh tokens (`UPDATE refresh_tokens SET revoked_at=now()`), incident process (doc 06) |

### 11.2 Full rebuild to a new VPS (target 4 h)

| # | Step | Est. |
|---|---|---|
| 1 | Provision VPS (same spec), apply hardening script, install aaPanel + Nginx + PG16 + Redis + Node 20 + PM2 (doc 07 s4 steps 1-5) | 60 min |
| 2 | Fetch latest backups from the second disk/NAS: `atol_nightly_*.dump.gpg`, `files` snapshot, `config_*.tgz.gpg`; verify `sha256` | 20 min |
| 3 | Decrypt with the offline GPG key; restore config (`.env`, keys, Nginx vhost) | 15 min |
| 4 | `createdb atol; pg_restore -j4 -d atol --no-owner --role=atol_app atol_nightly_*.dump`; `ANALYZE`; run `prisma migrate status` | 40 min |
| 5 | Restore files `rsync -a snapshot/ /data/files/` (can continue in background) | 30-60 min |
| 6 | Deploy last release (`deploy.sh <sha>`), `pm2 start`, run `raw-sql-check`, `REFRESH MATERIALIZED VIEW` (non-concurrent first time), create missing partitions | 20 min |
| 7 | Redis starts empty: run `timers.sweep`, `outbox.dispatch`, re-register schedulers (automatic at worker boot) | 5 min |
| 8 | Point DNS (TTL 300 s) / floating IP; reissue Let's Encrypt; update Meta webhook URL if the IP-based allow-list changed (URL unchanged if domain same); Zoho OAuth unchanged | 20 min |
| 9 | Smoke test: health, login, create test enquiry, webhook handshake, queue round trip, sockets; check backup cron re-enabled | 20 min |
| 10 | Communicate: status banner, announcement, incident log | - |

### 11.3 Data-loss handling after restore (RPO gap)

Window = last backup to failure. Recover from: provider webhooks/WhatsApp message history (Meta retains), Zoho mailbox (re-sync from cursor reset), mobile outboxes still holding unsent items (they resend with idempotency keys), staff recollection for placements in that window (daily export of `placements` CSV to the NAS at 18:00 is an optional cheap RPO improver). Reconcile with the legacy system's token log (Phase 3). Record gap in the incident log.

### 11.4 Drills and ownership

* Quarterly restore drill to staging with timings recorded (target <= 4 h); results in `docs/runbooks/restore.md`; failures become backlog items.
* Annual tabletop for "VPS lost" and "credential leak" with ATOL IT contact.
* Owners: Splicity DevOps (execution), ATOL IT admin (access/approvals, holds offline GPG key copy), project lead (communication).
* Monitoring of the monitor: Uptime Kuma on the staging VPS watches production and vice versa; a third external ping (free tier) for DNS-level outage.
