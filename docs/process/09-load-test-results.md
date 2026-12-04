# 09. Load test results (ATOL-639)

Targets: `04-test-strategy.md` section 8 and `docs/architecture/12-nfr-scalability-observability.md` sections 1, 2, 9.
Scripts and run steps: `infra/k6/README.md`. Hardening checklist: `10-security-hardening-checklist.md`.

## 1. Read this first: it is a local run, not a staging run

There is no staging yet. The runs were done on one Windows workstation (8 cores / 16 threads, 15.7 GB RAM) that also ran the k6 generator, the API, the worker,
Postgres 16 and Redis 7 (Docker Desktop, 4 GB VM, reached through Docker's port relay), and at times other developers' dev servers and e2e runs.
Consequences:

* CPU was shared by everything. Postgres reached 360 % (post-requirement) and 2,000 % (dashboard cold views, short peaks) CPU, the API about 3 cores. The
  "CPU under 75 %" pass criterion could not be judged.
* Every database and Redis call goes through the Docker relay, which adds latency and sometimes drops connections (Prisma `P1001`). Counts of
  `P1001` seen in the API log per run: post-requirement 7, dashboards 12, staff-mixed 7, broker-peak 9, others 0-3. Setup steps retry; the API
  boots with retries.
* Numbers are therefore **conservative for query-heavy endpoints** and are not a go/no-go sign-off. Repeat on staging (`infra/k6/README.md`) before UAT.

Setup: API built (`nest build`) and run as `NODE_ENV=production` (`dist/main.js`) plus the worker (`dist/worker.js`), RS256 keys, `TRUST_PROXY=1`, per-user client addresses
so the per-IP rate limits stay on, partner login through the real OTP verify, separate database `atol_load` (about 3.5 GB: 4,000 vendors, 300 staff
users, 26k enquiries, 24k placements, 729k recipients, 1.5M messages, 1.5M WhatsApp messages, 1.5M webhook events, 2M audit rows, 254k notifications;
about 5 months of the go-live run-rate). Raw k6 output, resource samples (CPU/memory/queue every 15 s) and `pg_stat_statements` per run are kept outside the repo
(scratchpad `k6/results/`). A sixth scenario, `timers-soak`, was not part of this ticket.

## 2. Targets vs results

Times are k6 percentiles over the whole run. "Met" means the target was met on this machine.

| Scenario (load) | Target | Result | Verdict |
|---|---|---|---|
| `post-requirement`, 50 posters, think time 30 s (realistic), ramp 5 m + hold 10 m | create+post p95 < 2 s, errors < 1 % | create+post p50 1.4 s, p95 24 s, p99 61 s; 0.5 % errors (12 of 2,237) | **Missed** (D-LT-1) |
| `post-requirement`, same, think time 2 s (stress, about 7 posts/s) | same | p50 3.9 s, p95 12.9 s, p99 18 s (after fixes); before the fixes p95 8 s but with stale extra workers draining | Missed, stress |
| `broadcast-burst`, 40 posts at once (1,690 messages) | first message out < 10 s | first message out 5.6 s | **Met** |
| same | queue drained in < 60 s | last message out 30.9 s, no leftover queued or failed | **Met** |
| `quote-fanout`, 100 Socket.IO grids, 200 quotes in 5 min (about 300 incl. revisions, 2,000 events delivered) | quote visible on grid p95 < 5 s | p95 1.5 s, p50 0.32 s, p99 3.1 s, max 5.6 s; 0 failures | **Met** |
| same, REST parts | submit p95 200 ms; grid read p95 200 ms | submit p95 1.07 s; grid read p95 1.05 s (about 1,000 quotes on the 10 hot grids, 100 sessions refreshing) | Missed (D-LT-3) |
| `staff-mixed`, 300 sessions, ramp 2 m + hold 8 m (about 57 req/s) | list p95 150 ms, detail 100 ms, notifications 100 ms, grid 200 ms (doc 12 s9.1) | p50: list 111 ms, detail 93 ms, notifications 51 ms, grid 164 ms. p95: list 4.4 s, detail 5.7 s, notifications 4.3 s, grid 6.1 s. 1.6 % errors (630, placements list) | **Missed** at p95; medians close (D-LT-2, D-LT-4) |
| `broker-peak`, 1,000 partners in 10 min (OTP login, list, detail, quote) | login 300 ms, list 150 ms, quote 200 ms, detail 100 ms | login p95 208 ms; list p95 156 ms; detail p95 111 ms; quote p95 368 ms; 0 errors | Login met; list and detail narrowly missed; quote missed (D-LT-3) |
| `dashboards`, 30 MD sessions, ramp 2 m + hold 5 m | p95 < 2 s (UAT-M13-06), budget 400 ms (doc 12 s9.3-5) | dashboards p95 0.81 s (p50 0.10 s, p99 5.1 s, first cold hit 28 s after a view refresh); funnel p95 0.28 s; vendor finder p95 2.7 s (p50 0.86 s) | Dashboards p95 under 2 s met, 400 ms budget not; vendor finder missed (D-LT-5) |
| `login`, 10 staff logins/s + 5 OTP requests/s for 3 min | staff login 300 ms, OTP request 200 ms | OTP request p95 74 ms; staff login p50 298 ms, p95 2.4 s (password hashing is CPU bound; 10/s is far above real use) | OTP met; staff login missed under this synthetic rate |
| Screen load < 2 s, availability, escalation accuracy | n/a | not measured here (Playwright/Lighthouse, Uptime Kuma, `timers-soak`) | open |

Errors: apart from the two cases below, 0 failed requests. Rate limiting was never hit by design (per-user addresses); the login limit (10/min per address) stays enforced.

## 3. What was found and changed

Fixed in this ticket (each with a test):

1. **Standalone worker could not boot.** `worker.module.ts` did not import the global `ConfigAdminModule`, so `SettingsService` failed to resolve. Fixed; the worker runs in the load runs.
2. **Dashboards computed every block of every dashboard kind on each request** (about 7x the queries) and the unused promises became unhandled rejections that crashed the API on a database error. `DashboardsService.plan()` now builds only the requested kind (lazy). Covered by the existing dashboards spec.
3. **Recipient rows were inserted one by one** on posting (about 42 round trips per post). `DistributionService.freeze()` now uses one `createManyAndReturn`. Message enqueue was fully sequential; `MessagingAdapter` now enqueues with bounded concurrency (8) and keeps failure isolation (`messaging.adapter.spec.ts`, 3 tests). Smoke test (5 users) post median 0.9 s to 0.55 s.
4. **Notification list index.** `ORDER BY created_at DESC LIMIT 25` per user could not use `(user_id, read_at, created_at)` and read about 300 heap pages (170 ms warm-cache EXPLAIN, 254k rows). New index `notifications_user_id_created_at_idx` (migration `20261205300200_notifications_user_created_idx`): 3 ms.
5. **Production config guards** (`env.schema.ts`): `TOKEN_HMAC_KEY` and `SECRETS_ENC_KEY` of at least 32 characters, no wildcard CORS in production (`env.schema.spec.ts`).

## 4. Defects raised (not fixed here)

| ID | Defect | Evidence | Suggested fix |
|---|---|---|---|
| D-LT-1 | **Posting a requirement misses 2 s p95 under 50 posters.** Each post costs about 330 queries (about 42 recipient rows, about 42 message rows and audit rows, matching that loads about 2,000 vendor rows three times) and message sending then competes for the same database. | post p50 1.4 s, p95 24 s; Postgres peaked 875 % CPU; queue backlog peaked about 1,900 and drained | Do matching once and keep the result in memory; insert messages with `createMany` and enqueue from one job; move audit writes for recipients to one summary row; re-test on real hardware first. |
| D-LT-1a | `number_counters` upsert is a hot row: mean 92 ms, max 7.3 s per call with 50 posters (40 simultaneous posts: mean 398 ms). The counter row is locked until the whole post transaction ends. | `pg_stat_statements` in `post-requirement.pgss.txt` and `broadcast-burst.pgss.txt` | Allocate the number in its own short transaction (gaps are acceptable) or use a database sequence per key. |
| D-LT-2 | **Staff p95 far above p50** with 300 sessions: tails of 4-6 s with medians near target. CPU saturation of the shared machine is the main suspect (Postgres 290 %, API 4 cores, a 47 s analytics view refresh ran inside the window). Two list queries dominate database time: the enquiries and placements `COUNT(*)` under branch scope (59 ms and 22 ms mean under load; the plan is a bitmap scan plus heap filter on `deleted_at`) and the notifications list (fixed, item 4). | `staff-mixed.pgss.txt` | Re-run on a server. Consider a partial index `WHERE deleted_at IS NULL` on `(branch_id)` and caching totals for a few seconds. 1.6 % errors on the placements list are HTTP 500 under saturation (suspected Prisma pool timeouts, pool 15) and need a retest with a larger pool. **Read-path part addressed in ATOL-702 (section 5); repeat the staff run on staging.** |
| D-LT-3 | Partner quote submit p95 368 ms (broker-peak) and 1.07 s (quote-fanout) versus 200 ms. Includes password-less OTP login in the same iteration and the Docker relay. Quote path was not profiled further. | `broker-peak.json`, `quote-fanout.json` | Profile the quote transaction on staging (idempotency row, audit rows, notification fan-out, 4+ round trips). |
| D-LT-4 | Notification and list p95 may include P1001 relay drops (7-12 per run). | api logs | Retest on staging. |
| D-LT-5 | **Dashboards and vendor finder read live views that scan whole tables.** `v_vendor_route_monthly` is a FULL JOIN with COALESCE, so no predicate reaches the base tables; EXPLAIN ANALYZE shows every call aggregating all quotes and rate history rows (about 1.5 s warm, 5 s cold). The messages cost query in `whatsapp/cost.service.ts` bitmap-scans about 104k rows (about 410 ms cold). There is no dashboard cache (doc 12 expects 400 ms cold, 50 ms warm). `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_vendor_route_monthly` took 12-47 s on this machine and its CPU shows in other runs. | vendor finder p95 2.7 s | Replace or index the live view (or read the materialized view), add a covering index for the cost query, add a 30-60 s per-user cache, schedule the refresh outside working hours. **Addressed in ATOL-702 (section 5); repeat the dashboards run on staging.** |
| D-LT-6 | The messaging queue drains only about 40 messages/s on this machine (one send is about 3 queries and 2 Redis calls). It is fine for the burst target (1,690 in 31 s) but a 2.5x year-1 volume stress run left a 260k backlog. | stress run | Batch status updates; confirm throughput on staging; the 70/s limiter is the intended ceiling (provider rate). |
| D-LT-7 | Analytics seed ids are not valid UUID version 4, so detail endpoints return 422 for seeded analytics rows. Test-data only. | | Use proper UUIDs in `seed-analytics`. **Fixed in ATOL-702 (section 5).** |

Not a defect, an observation: the first request after a materialized-view refresh or a cold cache is slow (dashboard max 28 s); after warm-up the dashboards p50 is 100 ms.

## 5. Read-path fixes (ATOL-702): D-LT-2, D-LT-5, D-LT-7

Measured on a separate database (`atol_perf_read`: 26k enquiries, 24k placements, 116k quotes, 425k messages, 869 vendors, after `VACUUM ANALYZE`), `EXPLAIN (ANALYZE, BUFFERS)`, same machine as above, so absolute milliseconds carry the same noise; buffer counts are the stable figure. Migration `20261207300200_read_path_indexes`.

| Query | Before | After |
|---|---|---|
| Enquiries list `COUNT(*)`, branch scope (5,289 rows) | bitmap heap scan + filter on `deleted_at`: 727 buffers, 1,963 ms cold | index-only scan on partial `(branch_id, created_at DESC) WHERE deleted_at IS NULL`: 25 buffers, 1.7 ms |
| Enquiries list page (25 rows, sort `-createdAt`) | index scan on `created_at`, filter on branch: 33 buffers, 17.7 ms | partial index in order: 6 buffers, 0.2 ms |
| Placements `COUNT(*)`, branch scope (4,848 rows) | 777 buffers, 2,660 ms cold | 24 buffers, 1.8 ms |
| Placements page | 42 buffers, 0.74 ms | 11 buffers, 0.13 ms |
| Vendor finder aggregation (3 months, one route) | live view FULL JOIN: whole `quotes` + `rate_history` aggregated, 5,920 buffers (disk sort), 1,138 ms | month range from `mv_vendor_route_monthly` (index) + live current month from base tables with `received_at` / `placed_at` range: 36 ms |
| Live part of enquiry funnel view (2 days, one branch) | 729 buffers, 1,069 ms | partial expression index: 0.8 ms |
| Live part of placement-failed / vehicle-source views | 1,161 and 1,414 buffers, 1,465 and 8,859 ms cold | 12 ms and 16 ms |
| Message cost report, one month (61k rows) | bitmap heap scan: 2,320 buffers, 97 ms warm | covering partial index, index-only: 653 buffers, 48 ms warm |

What changed: partial indexes on enquiries / placements by branch and by owner (the scope columns, with the default sort); the vendor finder reads the materialized view for months before the last refresh and an explicit time-bounded live query (same definitions as `v_vendor_rate_monthly` / `v_vendor_quote_monthly`; results compared row by row against the old query for 8 filter / refresh-date combinations, 0 differences); expression indexes that match the live grouped views so `day >= X` is an index range; `messages_cost_cover_idx`; the materialized views refresh once a night at 02:30 IST (cron, job scheduler `analytics-refresh-views`) instead of every 15 minutes, with the live part keeping reports current (admin refresh on demand is unchanged); dashboards are cached 45 s per user in Redis (key = user id + hash of data scope, permissions, field groups, roles, language, kind, filters and IST day; off under NODE_ENV=test). The list totals are not cached: the count is now 25 buffers, and a cached total would show a stale count right after a user creates a record. Recommended Prisma pool sizes are in doc 07. D-LT-7: `seed-analytics` ids come from `anl_uuid()` (md5 with version-4 and variant bits); re-seed an existing performance database after `--clean` because the ids changed.

## 6. Conclusion

Met on this machine: broadcast first message and drain, quote-visible-on-grid, partner login, OTP request, dashboards p95 under 2 s. Not met: post requirement p95, staff p95 budgets, partner quote submit, vendor finder. All "not met" items are raised above; the post-requirement and staff results are heavily distorted by the shared workstation and must be repeated on production-sized staging before UAT. No security control was weakened for any run.
