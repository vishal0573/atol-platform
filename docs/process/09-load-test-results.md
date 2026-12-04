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

## 6. After tuning (ATOL-702)

The load test was repeated after the write-path, read-path and worker changes (decisions D-82, D-83, D-84 in `07-decision-log.md`). Same scripts, same load shapes, same data volumes, a freshly built and seeded `atol_load` (about 4.2 GB), the API and the worker as separate processes with background consumers only in the worker, production environment checks on (throw-away keys, not stored anywhere). Raw output is kept outside the repo.

**This is still one Windows workstation, not staging.** The same caveats as section 1 apply, and this time they mattered more: other developers' builds ran on the machine during the session and the disk was measured 100 to 850 % busy at times. Two scenarios were therefore run twice, and both results are shown. "Run A" is the first pass in the full series, "run B" is a repeat in a quieter period. Where A and B differ by 5-10x, the gap is the machine, not the code, and the honest reading is "met when the machine is quiet, not reproducible here". Connection drops through the Docker relay (`P1001`) in the API log were 0 in every run except one (1 in the broker-peak repeat). Separate incident: the relay to Redis stalled once and the API could not start until the Redis container was restarted; that run was discarded and redone.

### 6.1 Before and after, every row of the section 2 table

| Scenario (load) | Before (section 2) | After | Target | Verdict now |
|---|---|---|---|---|
| `post-requirement`, 50 posters, think time 30 s, ramp 5 m + hold 10 m (create + post) | p50 1.4 s, p95 24 s, p99 61 s; 0.5 % errors (12 of 2,237) | **Run A:** p50 0.66 s, p95 9.5 s, p99 17 s, 0 errors in 1,217 posts. **Run B:** p50 0.48 s, **p95 0.92 s**, p99 2.0 s, max 2.9 s, 0 errors in 1,286 posts | p95 < 2 s, errors < 1 % | Met in run B, missed in run A. Errors gone in both |
| `post-requirement`, think time 2 s (stress, 5.7 posts/s) | p50 3.9 s, p95 12.9 s, p99 18 s | p50 4.7 s, p95 10.3 s, p99 21 s; 2 failed of 5,302 posts (0.04 %) | same | Missed, stress. Slightly better at the tail |
| `broadcast-burst`, 40 posts at once | first message out 5.6 s (1,690 messages) | first message out **3.8 s** (2,026 messages); all 40 posts accepted in 5.7 s at worst | first message < 10 s | **Met** |
| same | last message out 30.9 s, none left | last message out 33.0 s for 20 % more messages (about 61 per second against 55 before), none left queued or failed | drained < 60 s | **Met** |
| `quote-fanout`, 100 grids, about 300 quotes in 5 min | visible on grid p50 0.32 s, p95 1.5 s, p99 3.1 s, max 5.6 s | p50 0.37 s, **p95 0.52 s**, p99 0.60 s, max 1.1 s; 0 failures; 2,010 events delivered | p95 < 5 s | **Met**, about 3x better at p95 |
| same, REST parts | submit p95 1.07 s; grid read p95 1.05 s | submit **p95 153 ms**; grid read p95 440 ms | 200 ms; 200 ms | Submit met; grid read still missed (D-LT-3) |
| `staff-mixed`, 300 sessions, about 60 requests/s | p95: list 4.4 s, detail 5.7 s, notifications 4.3 s, grid 6.1 s; p50: 111 / 93 / 51 / 164 ms; 1.6 % errors (HTTP 500, placements list) | **Run A:** p95 0.91 s / 1.05 s / 0.74 s / 1.35 s; p50 156 / 139 / 93 / 238 ms. **Run B:** p95 **236 / 247 / 178 / 438 ms**; p50 53 / 38 / 14 / 63 ms. No HTTP 5xx in either run; 1.4 % "errors" are HTTP 403 (see D-LT-8) | list 150, detail 100, notifications 100, grid 200 ms | Still missed at p95, but 4-25x better; medians now well inside budget in run B |
| `broker-peak`, 1,000 partners in 10 min | p95: login 208 ms, list 156 ms, detail 111 ms, quote 368 ms; 0 errors | **Run A** (machine busy): login 978 ms, list 660 ms, detail 338 ms, quote 741 ms. **Run B** (quiet; worker process had not started, see D-LT-10): login 41 ms, list 25 ms, detail 15 ms, quote 37 ms; 0 errors in both | login 300, list 150, detail 100, quote 200 ms | Met in run B, missed in run A. Not comparable: the whole database was about 5x slower per query in run A (audit insert 13 ms against 2.5 ms before) |
| `dashboards`, 30 MD sessions | dashboards p95 0.81 s (p50 0.10 s, p99 5.1 s, first cold hit 28 s); funnel p95 0.28 s; vendor finder p95 2.7 s (p50 0.86 s) | dashboards **p95 124 ms** (p50 14 ms, p99 0.51 s, max 6.4 s); funnel p95 64 ms; vendor finder **p95 72 ms** (p50 28 ms); 0 errors. Postgres peak 126 % CPU against 2,180 % | p95 < 2 s; budget 400 ms | **Both met**, including the 400 ms budget and the vendor finder |
| `login`, 10 staff logins/s + 5 OTP requests/s | OTP p95 74 ms; staff login p50 298 ms, p95 2.4 s | OTP p95 63 ms; staff login p50 322 ms, p95 957 ms, p99 1.2 s | OTP 200 ms; staff login 300 ms | OTP met; staff login p95 still missed (password hashing is CPU bound; 10 logins/s is far above real use) |
| Screen load < 2 s, availability, escalation accuracy | not measured | not measured | n/a | open |

Resource use (peak, this machine): post-requirement Postgres 1,211 % CPU (A) and 171 % (B) against 875 % before, API 233 % / 123 % against 425 %, worker 18 % / 15 % against 111 %, API memory about 550 MB, worker about 280 MB. Staff-mixed Postgres 553 % / 115 % against 291 %, API about 290-360 % against 306 %. The "CPU under 75 %" criterion still cannot be judged on a shared machine.

Database effect of the write-path change, post-requirement (statement statistics): the hot `number_counters` row went from mean 92 ms and worst 7.3 s per call (50 posters) to mean 7.8 ms and worst 0.8 s (run A), and mean 7.3 ms and worst 1.2 s in the stress run. Recipient and message inserts are now one statement per post (message insert mean 0.4 ms). Matching still reads about 2,000 vendor routes per post (mean 5-10 ms, about 2.1M rows per run); it is no longer the dominant cost.

### 6.2 The three ATOL-702 targets

| Target | Result | Verdict |
|---|---|---|
| Post a requirement under 2 s p95 | Run B 0.92 s (p99 2.0 s), run A 9.5 s, stress 10.3 s; 0 errors | **Met when the machine is quiet; not reproducible on this machine.** Staging run needed to certify |
| A quote on screen under 5 s | p95 0.52 s, max 1.1 s | **Met** |
| First message out under 10 s | Burst of 40 posts: 3.8 s. Sustained 50 posters (about 70 messages/s into a send limit of 70/s): the queue grew to about 13,000 and the first message of a post went out after a median 59 s, p95 153 s, worst 169 s while the run lasted. After the run the backlog cleared in 3.5 minutes at about 63 messages/s | **Met for the burst scenario. Not met under sustained heavy posting** (D-LT-9) |

### 6.3 Status of the defects

| ID | Status | Evidence |
|---|---|---|
| D-LT-1 post requirement slow | **Improved**; target met in the quiet run only | p95 24 s to 0.92 s (B) / 9.5 s (A); errors 0.5 % to 0 |
| D-LT-1a number counter hot row | **Improved**, not removed | mean 92 ms to 7.8 ms, worst 7.3 s to 0.8-1.2 s |
| D-LT-2 staff p95 tails | **Improved, still open** | p95 list 4.4 s to 0.24 s (B); budgets still missed. The enquiries total count is still the largest database cost (mean 30.6 ms against 59 ms, 5,639 calls). The HTTP 500s on the placements list did not recur in either run |
| D-LT-3 partner quote submit | **Open, retest on staging** | quote-fanout submit p95 153 ms (met); broker-peak quote 37 ms quiet, 741 ms busy. The quote path was not changed in this ticket; results follow machine load. Grid read p95 440 ms against 200 ms |
| D-LT-4 relay drops in latency | **Open (environment)** | 0 drops in 10 of 11 runs this time, 1 in one run; one Redis relay stall and one worker start-up failure on a drop (D-LT-10) |
| D-LT-5 dashboards and vendor finder | **Closed** (locally) | dashboards p95 124 ms, vendor finder p95 72 ms, 400 ms budget met, Postgres peak 126 % against 2,180 %; first cold hit 6.4 s against 28 s |
| D-LT-6 queue drain speed | **Improved, now at its ceiling** | drain about 63-65 messages/s (was about 40), which is the 70/s send limit; the stress run still ended with a backlog of 234,000 |
| D-LT-7 analytics ids | **Closed** (fixed in section 5; not exercised by a k6 scenario) | |

New findings from this run (raised, not fixed):

| ID | Defect | Evidence | Suggested fix |
|---|---|---|---|
| D-LT-8 | **`staff-mixed` script error, not an application error.** The scenario sends the vendors list for every staff user, but marketing executives (60 of the 300 test users) have no vendor permission, so the server correctly answers 403. This is the 1.4 % "errors" in both runs. No HTTP 5xx occurred. | 717 of 3,994 vendor list calls = 403, all `GET /vendors`; 60 of 300 users are marketing | Pick the vendors list only for roles that may read vendors (or for permitted users only), then the error rate is a real signal again |
| D-LT-9 | **Messages queue up behind the send limit under sustained heavy posting.** 50 posters posting every 30 s produce about 70 messages per second, equal to the 70/s limiter; any slowdown builds a backlog. With faster posting the backlog is larger than before (13,000 against 1,900 in the first run, because posts are no longer slowed by the database). First message out is median 59 s, p95 153 s during the run. | `post-requirement` repeat: 65,048 messages, 1,286 posts; queue 13,162 at its peak, empty 3.5 min after the run; first message out per post measured from `posted_at` | Decide the real peak (posts per hour times recipients) and size the send rate for it; prioritise the first messages of each post or send them directly; show recipients "sending" status honestly. Confirm provider rate on staging |
| D-LT-10 | **The worker process exits if the database connection fails while it is starting** (Prisma `P1001`), and nothing restarted it in this setup. The broker-peak repeat therefore ran without a worker. In production the process manager restarts it; confirm this on staging. | worker log: unhandled error `P1001` at module init, exit | Retry the first database connection in the worker like the API does, or rely on and test the restart policy |

## 7. Conclusion

Met on this machine: broadcast first message and drain, quote-visible-on-grid, partner login, OTP request, dashboards p95 under 2 s. Not met: post requirement p95, staff p95 budgets, partner quote submit, vendor finder. All "not met" items are raised above; the post-requirement and staff results are heavily distorted by the shared workstation and must be repeated on production-sized staging before UAT. No security control was weakened for any run.

After ATOL-702 (section 6): on this machine the quote-on-screen target, the dashboards and vendor-finder budgets, the partner and burst paths are met, posting a requirement meets 2 s p95 when the machine is quiet (0.92 s) but not when it is busy (9.5 s), and the staff list budgets are still missed at p95 although 4-25x better. The one new real concern is the message send rate under sustained heavy posting (D-LT-9). Everything remains a local result: repeat on staging before UAT.
