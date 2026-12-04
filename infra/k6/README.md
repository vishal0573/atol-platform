# ATOL load tests (k6)

Scenarios for the performance targets in `docs/process/04-test-strategy.md` section 8 and `docs/architecture/12-nfr-scalability-observability.md`
sections 1, 2, 9. Results of the last run: `docs/process/09-load-test-results.md`.

| Script                                           | Scenario (test strategy name)                      | Load                                                              | Targets                                                               |
| ------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `post-requirement.js`                            | `post-requirement`                                 | 50 posters, ramp 5 min, hold 10 min                               | create + post p95 < 2 s, errors < 1 %                                 |
| `broadcast-burst.js` + `sql/broadcast-burst.sql` | `broadcast-burst`                                  | 40 posters at once (~2,000 recipients)                            | first message out < 10 s, drained < 60 s                              |
| `quote-fanout.js`                                | `quote-fanout`                                     | 100 open grids (Socket.IO), 200 quotes in 5 min                   | quote visible on the grid p95 < 5 s                                   |
| `staff-mixed.js`                                 | `staff-mixed`                                      | 300 staff sessions, ramp 2 min, hold 8 min                        | list p95 150 ms, detail 100 ms, grid 200 ms (doc 12 s9.1), screen 2 s |
| `broker-peak.js`                                 | `broker-peak`                                      | 1,000 partner sessions (OTP login, list, detail, quote) in 10 min | login 300 ms, list 150 ms, quote 200 ms                               |
| `dashboards.js`                                  | analytics dashboards at 30 viewers (doc 12 s9.3-5) | 30 MD sessions, ramp 2 min, hold 5 min                            | p95 < 2 s (UAT-M13-06), budget 400 ms                                 |
| `login.js`                                       | auth budgets (doc 12 s9.1)                         | 10 staff logins/s + 5 OTP requests/s                              | login 300 ms, OTP request 200 ms                                      |
| `timers-soak.js`                                 | `timers-soak` (not part of ATOL-639 run)           | 500 placements, compares due vs fired                             | 100 % within 60 s                                                     |
| `warmup.js`                                      | not a test                                         | 15 VUs for 20 s                                                   | fills the DB pool and caches before a run                             |

The "screen load < 2 s on office internet" target is measured with Playwright/Lighthouse (not k6) and the availability target with
Uptime Kuma after go-live; both are outside these scripts. Run these scripts **only against a dedicated load/staging environment.**

## 1. Production-sized database (separate from dev)

The data is generated in its own database so the dev `atol` database is not bloated. `db:seed-load` refuses to run unless the
database name contains `load`, `perf` or `staging`.

```bash
# Postgres is the project's docker container (docker compose up -d postgres redis)
docker exec atol-platform-postgres-1 psql -U atol_app -d postgres -c "CREATE DATABASE atol_load OWNER atol_app"
for e in pg_stat_statements pg_trgm citext; do
  docker exec atol-platform-postgres-1 psql -U atol_app -d atol_load -c "CREATE EXTENSION IF NOT EXISTS $e"; done

cd apps/api
export DATABASE_URL='postgresql://atol_app:atol_dev@127.0.0.1:5432/atol_load?schema=public&connection_limit=15&pool_timeout=10'
pnpm exec prisma migrate deploy
pnpm db:seed              # reference data, roles, demo users (admin/md/bm/exec/mkt@atol.local)
pnpm db:seed-analytics    # 24 months: ~26k enquiries, ~16k placements, 116k quotes, 36k rate rows, 125k messages
pnpm db:seed-load         # vendors/staff/recipients + message/webhook/audit volume (about 4 minutes)
```

`db:seed-load` adds (defaults, flags in `prisma/seed-load.ts`): 4,000 vendors with contacts, partner users and 3 routes each
(about 1,000 candidate vendors per route), 300 staff users cloned from the demo staff (all use `Demo@12345`), 30 vendor recipients per
historical placement (730k), 1.5M `messages`, 1.5M `wa_messages`, 1.5M `webhook_events`, 2M `audit_log`, 172k notifications.
That is about 5 months of the go-live run-rate of doc 12 section 2 (year 1 is about 2.5x): database about 3.5 GB. Idempotent; `--clean`
removes it. Drop the whole database when finished: `DROP DATABASE atol_load WITH (FORCE)`.

## 2. Run the API like production

```bash
cd apps/api
pnpm exec nest build            # or pnpm build (prisma generate + nest build)
```

Environment file (keep it outside the repo, never commit): `NODE_ENV=production` with RS256 keys (generate a throw-away pair with
`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048`), `PORT=3100`, `TRUST_PROXY=1`, the `atol_load` `DATABASE_URL`, its own Redis
logical DBs and `BULL_PREFIX=atol-load` (so dev queues are untouched), `OTP_DEV_BYPASS=` empty (production refuses it), `JWT_SECRET=` empty,
`WORKERS_ENABLED=false`, and **`JWT_ACCESS_TTL=2h`** (the runs last longer than the 15-minute production TTL and tokens are created once at
setup; this is configuration, not a security switch).

```bash
node --env-file=load.env dist/main.js      # API   (PM2 app atol-api)
node --env-file=load.env dist/worker.js    # worker (PM2 app atol-worker): messaging, timers, analytics refresh
```

Security stays ON during the tests (nothing is disabled or bypassed):

- **Rate limits**: the API runs with `TRUST_PROXY=1`, like behind nginx, and every virtual user sends its own `X-Forwarded-For`
  address (`lib/common.js: ipOf`), so each simulated user is throttled separately (300 requests/min and 10 logins/min per address).
  The login limit is never relaxed.
- **Logins**: staff tokens are created once in `setup()` with real password logins. Partner OTP: `pnpm db:seed-load -- --prepare` inserts
  one OTP challenge per partner with a known code, hashed exactly as the API stores it (HMAC with `TOKEN_HMAC_KEY`), and the scripts
  verify it through the real `POST /auth/otp/verify`. Nothing in the API knows about the load test; there is no bypass to disable.

Per run (challenges are single use and quote deadlines expire):

```bash
TOKEN_HMAC_KEY=<same as the API> pnpm db:seed-load -- --prepare --out /path/load-data.json   # 100 open requirements, 1,000 OTP challenges
curl -X POST .../api/v1/analytics/refresh -H "authorization: Bearer <admin token>"          # once after seeding: refresh the dashboard views
k6 run -e DATA_FILE=/path/load-data.json infra/k6/warmup.js
k6 run -e DATA_FILE=/path/load-data.json infra/k6/post-requirement.js
```

`BASE_URL` defaults to `http://localhost:3100/api/v1`. With Docker instead of a local k6:
`docker run --rm -i -v "$PWD/infra/k6:/k6" -e BASE_URL=http://host.docker.internal:3100/api/v1 grafana/k6 run /k6/post-requirement.js`
(mount the data file too and pass `-e DATA_FILE=`).

Shorter smoke runs: `-e VUS=5 -e RAMP=10s -e HOLD=30s` (post-requirement, staff-mixed, dashboards); `-e WINDOW=2m -e PARTNERS=200`
(broker-peak).

## 3. Reading the results

- k6 prints p50/p90/p95 per metric; thresholds encode the targets, so a failed threshold is a missed target.
- Database: `pg_stat_statements` (reset before the run) and `EXPLAIN (ANALYZE, BUFFERS)` on the slowest statements.
- Queues: `redis-cli -n 5 llen atol-load:messaging:wait` (backlog must not grow after a burst); delivery timing with
  `sql/broadcast-burst.sql`.
- Host: CPU under 75 % and RAM under 80 % (test strategy pass criteria).

## Known environment effects (local runs)

- **Windows + Docker port relay.** Postgres/Redis are reached through Docker Desktop's relay, which adds latency to every query and
  sometimes drops connections when many are opened at once (Prisma `P1001 Can't reach database server`, a few seconds of stall). The
  `warmup.js` step opens the pool before measuring; remaining drops are counted in the results document. A server with local sockets is
  faster per query; treat local numbers as conservative for query-heavy endpoints.
- The load generator, API, worker, Postgres and Redis share one workstation, so CPU figures include the generator.
