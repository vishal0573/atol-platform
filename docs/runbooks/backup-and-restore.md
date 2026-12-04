# Backup and restore

Decisions: ADR-008 (local, encrypted backups, no cloud), doc 07 section 9 (scripts and schedule), doc 12 section 11 (disaster recovery). Targets: lose at most 24 hours of data (RPO), be running again within 4 hours (RTO).

**Scripts:** `infra/scripts/backup.sh` (database and uploads) and `infra/scripts/restore-test.sh` (automated restore test) exist in the repository. `backup-config.sh` (encrypted archive of `.env`, keys and site config) and the second-disk and NAS copies are still the listings of doc 07 section 9. The `maintenance.backup-status` job is not built; the stale/failed backup alert is done by `check-system.mjs` reading `status.json` ([alerts](alerts.md)).

```
/srv/atol/current/infra/scripts/backup.sh [label]      # cron 01:30 IST daily: label nightly; deploy.sh uses pre-deploy-<sha>
/srv/atol/current/infra/scripts/restore-test.sh [dump] # monthly; exit code 0 = pass
```

`backup.sh`: `pg_dump -Fc`, verified with `pg_restore --list`, optional GPG encryption (`ATOL_BACKUP_GPG_RECIPIENT`; set it in production, the script warns when it is not), SHA-256 file next to each backup, uploads folder as `tar.gz` with its own checksum, local rotation (30 daily, 14 days for pre-deploy, monthly copy of the 1st kept 12 months in `archive/`), result written to `/data/backups/status.json`. Backups stay on this server and the second disk or NAS only (ADR-008); no cloud service is used.

`restore-test.sh`: verifies the checksum and age, restores the newest dump into a scratch database `atol_restore_test_<time>`, checks migrations count, row counts of `users`, `vendors`, `enquiries`, `placements`, `quotes`, `messages`, `audit_log`, `settings`, reads the uploads archive, always drops the scratch database, and exits non-zero on any failure (also written to `status.json`). It never touches the live database. Encrypted dumps need the offline GPG key, so on production run it on the staging server with a copied backup; the role used needs CREATEDB (`ATOL_RESTORE_ADMIN_URL`).

## What is backed up

| What | How and when (IST) | Where | Kept |
|---|---|---|---|
| PostgreSQL | `backup.sh`, `pg_dump -Fc`, checked with `pg_restore --list`, `gpg`-encrypted, SHA-256 file. 01:30 daily and before each deploy | `/data/backups/db/` | 30 daily, 12 monthly, pre-deploy 14 days |
| Uploaded files | `backup-files.sh`, `rsync` hard-link snapshots, 02:15 daily | `/data/backups/files/<date>/` | 30 days |
| Config and secrets | `backup-config.sh`, encrypted archive of `.env`, keys, Nginx and aaPanel site config, weekly Sunday 02:45 and after any change | `/data/backups/config/` | per script |
| Second copies | nightly `rsync` to a second disk (03:30); the ATOL office NAS pulls `/data/backups/` over SSH with a read-only key | second disk, NAS | same |

Redis (queues) is not restored from backup: after a loss restart Redis and let the apps re-register their schedulers (see "Redis data lost" below).

The GPG **private** key is held offline by ATOL and the Splicity lead. It is not on the server. Without it backups cannot be read: confirm every quarter that both holders still have it.

## Daily check (ops, 5 minutes)

1. `cat /data/backups/status.json` shows `db`, `files` with status `ok` and a timestamp from the last 26 hours.
2. `ls -lh /data/backups/db | tail -3` shows last night's `.gpg` and `.sha256` with a sensible size (similar to yesterday).
3. `cd /data/backups/db && sha256sum -c <latest file>.gpg.sha256` prints `OK`.
4. The NAS copy is current (check on the NAS: newest file is from last night).
5. Anything missing or failed: [alerts](alerts.md) section "Backups", then tell the developer.

## Restore test (monthly one file, quarterly full drill)

Purpose: prove the backups can actually be restored. **Never test on production.** Use the staging server (or a spare machine with PostgreSQL 16 and the GPG private key) and record the result.

Monthly test, about 30 minutes. The quick way is `restore-test.sh` (steps 2 to 8 below, automated, about 2 minutes for a 25 MB database); do the manual list when you also want to start a staging API against the restored data or when the script fails:

1. Pick a backup file: a different one each month (a recent daily one, and once a quarter a monthly one). Copy it and its `.sha256` to the staging server (`scp`), never decrypt on production.
2. Verify: `sha256sum -c atol_nightly_<date>.dump.gpg.sha256`.
3. Decrypt (the key holder does this, using the offline key): `gpg -o restore.dump -d atol_nightly_<date>.dump.gpg`.
4. Check the archive is readable: `pg_restore --list restore.dump | head`.
5. Restore into a throw-away database:
   ```
   createdb atol_restore_test
   pg_restore -j4 --no-owner --role=atol_app -d atol_restore_test restore.dump
   ```
6. Sanity queries with `psql atol_restore_test`: row counts of `users`, `vendors`, `enquiries`, `placements`, `messages`; `SELECT max(created_at) FROM enquiries;` is the day of the backup (not older); the migration table matches the release: `SELECT count(*) FROM _prisma_migrations;` equals the number of folders in `apps/api/prisma/migrations` of the released version.
7. Optional but best once a quarter: point a staging API at it (`DATABASE_URL=.../atol_restore_test`), start it, log in and open a vendor and an enquiry.
8. Clean up: `dropdb atol_restore_test; shred -u restore.dump` (the decrypted file must not stay on disk).
9. Record in the ops log: date, backup file name, who did it, time taken, result (pass or what failed). A failed test is an incident: fix the backup before the next night.

Quarterly full drill (ADR-008): do the full rebuild below on a fresh staging VPS against a timer; target 4 hours. Record the timings and update this page with anything that was unclear or wrong.

## Restore into a side database (bad data, bad migration)

1. Do not stop the live system yet. Decrypt the wanted dump on the server in a protected folder: `gpg -o /data/backups/tmp/restore.dump -d <file>.gpg` (mode 700 folder).
2. `createdb atol_side; pg_restore -j4 --no-owner --role=atol_app -d atol_side /data/backups/tmp/restore.dump`.
3. Compare or copy back only the affected rows with `psql` (for example a mistakenly deleted vendor). Show the developer before changing live data.
4. Remove the decrypted file and the side database afterwards (`shred -u`, `dropdb atol_side`).

## Full restore (lost server)

Follow doc 12 section 11.2 (ten steps with estimates). In short: new VPS hardened as in doc 07 section 4, copy the latest `.gpg` dump, files snapshot and config archive from the second disk or the NAS, verify `sha256`, decrypt, restore config and keys, then:

1. `createdb atol` and `pg_restore -j4 --no-owner --role=atol_app -d atol <dump>`; `ANALYZE;`
2. From the release directory: `npx prisma migrate status` must say the database is up to date.
3. `rsync -a <files snapshot>/ /data/files/` (can run in the background).
4. Deploy the last released commit ([deploy](deploy.md)), start PM2, refresh materialized views if the analytics pages are empty.
5. Redis starts empty (below). Point DNS, request a new certificate ([certificate renewal](certificate-renewal.md)), check the Meta webhook URL, run the smoke checks.
6. Write down the data gap (last backup to the failure) and handle it as in doc 12 section 11.3.

## Redis data lost

Restart Redis, restart `atol-worker` and `atol-api` (`pm2 restart all`): job schedulers (analytics refresh, nightly scores, scheduled reports, sweepers) re-register at start. Delayed timer jobs that were pending are re-created by the sweepers over the next minutes. Check `infra/scripts/check-system.mjs` shows queues draining.
