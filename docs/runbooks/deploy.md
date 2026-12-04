# Deploy a release

Who: developer, with the ATOL ops contact informed. Production deploys need the manual approval described in [release process](../process/05-release-and-environments.md). Always deploy to staging first.

Layout on the server (doc 07): releases in `/srv/atol/releases/<sha>`, the live one is the symlink `/srv/atol/current`, secrets in `/srv/atol/shared/.env` (mode 600), PM2 apps `atol-api` (HTTP, timers consumer) and `atol-worker` (all other queue consumers and schedulers), defined in `infra/pm2/ecosystem.config.js`.

**Script:** `infra/scripts/deploy.sh` does everything below in order and rolls back by itself when the new release is not healthy. Use it; the manual steps further down are what it does, for when it cannot run.

```
# artifact built by CI: tar.gz of the repo with apps/api/dist and apps/web/dist
/srv/atol/current/infra/scripts/deploy.sh <sha> --artifact /srv/atol/incoming/<sha>.tar.gz
# or build on the server from the clone in /srv/atol/repo
/srv/atol/current/infra/scripts/deploy.sh <sha> --git
# rehearse without changing anything
/srv/atol/current/infra/scripts/deploy.sh <sha> --artifact ... --dry-run
```

What the script does: lock (one deploy at a time), unpack or export the release to `/srv/atol/releases/<sha>`, `pnpm install --frozen-lockfile` (and the build when the release carries none), link the shared `.env`, write `.release-info` (sha, build time), take the `pre-deploy-<sha>` backup (stops if it fails), `prisma migrate deploy` with the migration role (`ATOL_MIGRATE_DATABASE_URL`), remember the previous release in `/srv/atol/shared/previous_release`, switch the `current` symlink atomically, `pm2 reload --update-env` (zero downtime: the API waits for its ready signal), then wait up to 90 seconds for `/api/v1/health` **and** for `/api/v1/version` to report the new `gitSha`. If that fails it calls `rollback.sh` on its own and exits 1. It keeps the last 5 releases. Afterwards run the [smoke tests](smoke-tests.md).

## Before you start

1. The commit is green in CI (`ci.yml`: format, lint, typecheck, i18n check, unit tests, API e2e, build, dependency audit) and was deployed and smoke-tested on staging.
2. Read the migrations in the release (`apps/api/prisma/migrations/`). They must be **forward-only and backward compatible**: add columns as nullable or with a default, never drop or rename a column the previous release still reads. If a migration is not, stop and ask the lead.
3. Note the current release so you can roll back: `readlink -f /srv/atol/current`.
4. Tell the ATOL contact a release is starting. Avoid ATOL's busiest hours.

## Steps

1. Build on the CI runner or a build machine, not on the server: `pnpm install --frozen-lockfile`, then `pnpm --filter @atol/api build` and `pnpm --filter @atol/web build`. The API output is `apps/api/dist` (it contains `main.js` and `worker.js`); the web output is `apps/web/dist`.
2. Copy the build to `/srv/atol/releases/<sha>` (`rsync -a --delete`). Include `apps/api/dist`, `apps/api/package.json`, `apps/api/prisma`, `apps/web/dist`, `infra/`, the root `package.json`, `pnpm-lock.yaml`, then run `pnpm install --prod --frozen-lockfile` inside the release directory and `pnpm --filter @atol/api exec prisma generate`.
3. Link the shared env file: `ln -sfn /srv/atol/shared/.env /srv/atol/releases/<sha>/apps/api/.env`.
4. Take a database backup labelled for this release: `/srv/atol/current/infra/scripts/backup.sh pre-deploy-<sha>` (see [backup and restore](backup-and-restore.md)). Do not continue if it failed.
5. Apply migrations from `apps/api` with the migration role URL (never the app role): `DATABASE_URL="<migrate role url>" npx prisma migrate deploy`. Check `npx prisma migrate status` says the database is up to date.
6. Record the previous release (`readlink -f /srv/atol/current > /srv/atol/shared/previous_release`), then switch: `ln -sfn /srv/atol/releases/<sha> /srv/atol/current`.
7. Reload without downtime: `pm2 reload /srv/atol/current/infra/pm2/ecosystem.config.js --update-env`. The API app waits for the `ready` signal before the old instance stops. The worker app gets 30 seconds (`kill_timeout`) to finish running jobs.
8. Run `pm2 save` if the app list changed.

## Check it worked

1. `curl -fsS http://127.0.0.1:3000/api/v1/health` returns `status: ok` with database and Redis up. Retry for up to a minute.
2. `pm2 status` shows `atol-api` and `atol-worker` online with no growing restart count; `pm2 logs atol-worker --lines 50` shows `worker started`, `messaging worker started`, `webhook processor started` (when WhatsApp is on).
3. `curl -fsS http://127.0.0.1:3000/api/v1/version` shows the new `gitSha` and the latest migration; `node /srv/atol/current/infra/scripts/smoke.mjs` passes; `node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env` prints `OK` for every line (see [alerts](alerts.md)).
4. Log in on the web portal, open a requirement list, send a test WhatsApp message on a test branch (staging) and check it appears in the message log.
5. Web files are served from `/srv/atol/current/apps/web/dist` by Nginx.

## If something is wrong

Roll back straight away: [rollback.md](rollback.md). Do not try to fix forward on production during working hours unless the fix is a one-line config change.

## After

- Keep the last 5 releases: `ls -1dt /srv/atol/releases/* | tail -n +6 | xargs -r rm -rf`.
- Write the ops log entry and tell the ATOL contact the release is done.
- Environment variables added in this release go into `/srv/atol/shared/.env` **before** step 7 (compare with `apps/api/.env.example`; the API refuses to boot with an invalid or missing required value and the error names the variable).

## Worker and API rules to remember

- Start scripts: `pnpm --filter @atol/api start:prod` is the API only and `start:worker` is the worker; in production use PM2 and the ecosystem file so both run. A production API with no worker means webhooks, messages and reports queue up unprocessed: the check script reports a queue with no consumer.
- `atol-api` must run with `WORKERS_ENABLED=false` and `atol-worker` with `PROCESS_ROLE=worker` (both set in the ecosystem file). If the API is started with workers on while the worker app is also running, queue consumers run in both processes. Check `pm2 env <id>` if unsure.
- Only the `timers` queue consumer (escalation and reminder timers, the sweepers) still runs inside `atol-api`; do not stop the API for long without knowing that timers pause while it is down (they catch up when it returns).
