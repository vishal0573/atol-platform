# Roll back a release

Who: developer on duty; the ATOL ops contact may run the script if the developer is unreachable and this page is followed exactly.

Use when a release is unhealthy: health check fails, errors in `pm2 logs`, or users report broken screens right after a deploy. Rolling back is safe because migrations are forward-only and backward compatible for one release (doc 07 section 8): the previous code runs on the new schema.

**Script:** `infra/scripts/rollback.sh` (target: under 5 minutes, normally 1 to 2; it prints the elapsed time and warns above 300 seconds).

```
/srv/atol/current/infra/scripts/rollback.sh                 # to the release in shared/previous_release
/srv/atol/current/infra/scripts/rollback.sh <sha> --reason "checkout broken"   # to a named release
```

It checks the target is a complete build, switches the `current` symlink atomically, reloads PM2 with the target's sha and build time, waits for `/health` (and `/version`), swaps `previous_release` so the rollback can itself be undone, and appends a line to `/srv/atol/shared/ops.log`. It needs no network, build or database access, which is why it is fast.

**Database rule (forward-only).** Migrations are never reverted. Every migration must work with the previous release's code (add columns as nullable or with a default; drop or rename in a later release, after no running code reads them). `rollback.sh` therefore never touches the database; it only reports when migrations of the live release stay applied. A database restore is a separate decision that needs the lead's approval (section below) and loses everything entered since the backup.

## Manual steps (what the script does)

1. Find the previous release: `cat /srv/atol/shared/previous_release` (written by the deploy). If missing, list `ls -1dt /srv/atol/releases/*`; the second newest is the previous one.
2. Switch back: `ln -sfn <previous release path> /srv/atol/current`.
3. Reload: `pm2 reload /srv/atol/current/infra/pm2/ecosystem.config.js --update-env`.
4. Check: `curl -fsS http://127.0.0.1:3000/api/v1/health`, `pm2 status`, then `node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env`.
5. Tell the ATOL contact, write the ops log entry, open an incident ticket with the failing release sha and the first error lines from `pm2 logs atol-api --err --lines 100`.

## If the new migration is the problem

The previous code should work with the new schema. If it does not (the migration broke a rule above), **stop and get the lead's approval** before touching data:

1. Stop writes: `pm2 stop atol-api atol-worker`.
2. Take a dump of the current state first (`/srv/atol/current/infra/scripts/backup.sh before-restore-<date>`), so nothing is lost.
3. Restore the `pre-deploy-<sha>` dump into a **side database** and compare, as in [backup and restore](backup-and-restore.md), "Restore into a side database". Only after the lead decides, restore it as the live database; everything entered since the deploy is lost, so tell ATOL which time window.
4. Switch the release back (steps 1 to 4 above) and start the apps: `pm2 start /srv/atol/current/infra/pm2/ecosystem.config.js`.

Never run `prisma migrate reset` or `db:reset` on staging or production.

## Web-only problem

The web build is just files under `apps/web/dist` of the release, so the code rollback above also rolls the web back. Browsers may hold the old `index.html`: Nginx sends it with `no-store`, so a normal refresh is enough.

## Not covered

Desktop and mobile apps are released through their own channels (see the [release process](../process/05-release-and-environments.md)); a bad app version is handled by raising the minimum version setting and shipping a fix, not by this runbook.
