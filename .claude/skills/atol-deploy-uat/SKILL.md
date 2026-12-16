---
name: atol-deploy-uat
description: Ship ATOL to the UAT (Plesk) server and check it is live, load or remove demo data there, or roll back. Use when the user asks "is it live", "make it live", "deploy", "add demo data", "remove demo data" or pastes a deploy log.
---

# ATOL UAT deploy

The full setup is in `docs/runbooks/deploy-plesk.md`; rollback in `docs/runbooks/rollback.md`. This skill is the short path for a release. Claude has no SSH access: it prepares the push and gives the user the server commands, then reads the logs the user pastes back.

## Release

1. Gates pass (see the `atol-feature-checklist` skill). Commit on `main` and push. Plesk Git pulls `main` and runs `infra/scripts/plesk-deploy.sh` in the background: build, pre-deploy DB backup, `prisma migrate deploy`, switch `atol/current`, reload PM2 (`atol-api` x2, `atol-worker`), automatic rollback when the health check fails.
2. A dependency used at runtime must be in `apps/*/package.json` and `pnpm-lock.yaml`; the server installs clean, so a package present only in a local `node_modules` breaks the build (`Cannot find module ...`).
3. Give the user these commands (SSH as the site user, from the site folder):
   - follow the build: `tail -f atol/logs/deploy.log`
   - check what is live: `readlink atol/current` (ends in `-<short sha>` of the pushed commit) and `curl -s https://<uat-host>/version` (`gitSha`, `environment: staging`)
   - redeploy the same commit on purpose: `ATOL_FORCE=1 bash source/infra/scripts/plesk-deploy.sh`
4. A push during a running deploy is queued and deployed after it. Read the pasted log for `TS2307`, migration errors or `rollback`.

## Demo data (UAT only, never APP_ENV=production)

Run from `atol/current/apps/api` once the release with the scripts is live:

- Load: `SEED_DEMO=yes DEMO_PASSWORD='<12+ chars, chosen by the user>' pnpm db:seed`, then `pnpm db:seed-analytics` for chart history. The seed refuses `APP_ENV=production`. Never print or reuse a password the user typed in chat; tell them to change it after the demo.
- Remove: `pnpm db:clean-demo` (dry run, review the list), then `pnpm db:clean-demo --apply`. It keeps reference data and the user's own admin account.

## Rules

- Never change data or permissions directly in the database as a workaround: seed, migration or script only.
- Backups stay local (pre-deploy dump plus the scheduled `backup.sh`); no off-site upload.
- No secrets, `.env` or keys in git or in messages.
