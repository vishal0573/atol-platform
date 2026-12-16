---
name: atol-run
description: Start the ATOL platform locally (Postgres, Redis, API, web) on Windows and sign in, to see a change working or take screenshots. Use when asked to run, start or screenshot the app, or when e2e tests fail to connect to the database or Redis.
---

# Run ATOL locally (Windows)

All paths are from `atol-platform/`. Package caches live on D: (`PUB_CACHE=D:/DevCache/pub`, `PLAYWRIGHT_BROWSERS_PATH=D:/DevCache/ms-playwright`).

## 1. Infrastructure

1. Docker Desktop must be running. If `docker ps` hangs for more than a minute, the engine is still starting; wait, do not start a second copy.
2. `docker compose up -d` starts `postgres` (5432), `redis` (6379) and `mailpit`.
3. Check both, because the Redis container can stop on its own after a Docker restart:
   - `docker exec atol-platform-postgres-1 pg_isready`
   - `docker exec atol-platform-redis-1 redis-cli ping` (expect `PONG`; `LOADING` means wait a few seconds; if it exited, `docker start atol-platform-redis-1`)
   - Symptom of a stopped Redis: every e2e test fails with `ECONNREFUSED 127.0.0.1:6379`. Symptom of a stopped Postgres: Prisma `P1001`.

## 2. Database

From `apps/api`:

- `pnpm db:deploy` applies migrations (`prisma migrate status` must say "up to date").
- `pnpm db:seed` loads reference data, plus demo users and data outside production.
- `pnpm db:create-admin` creates a real admin for a production-like run (with `NODE_ENV=production` the seed adds no demo users).
- `pnpm db:clean-demo` (dry run) / `--apply` removes demo data again.

## 3. App

- Both at once: `pnpm dev` at the repo root (turbo runs `@atol/api` and `@atol/web`).
- Or separately: `cd apps/api && pnpm dev` (NestJS on `PORT`, 3000 by default) and `cd apps/web && pnpm dev` (Vite on http://localhost:5173, proxying `/api` and `/socket.io` to the API).
- Start them as background tasks and stop only the processes you started.

## 4. Drive it

- Open http://localhost:5173 and sign in (demo users exist only after a non-production seed; never print passwords the user typed in chat).
- Screenshots and clicks: the Playwright browsers in `D:/DevCache/ms-playwright`, or the `run` skill's browser pattern. Check each screen at 1366x900 and 390x844, in English and Hindi.
- Look at the screenshot before saying it works: a blank page or an error toast is a failure.
