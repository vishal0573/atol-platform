# Cutover runbook (ATOL-804)

Goal: move ATOL from the current way of working to the platform at the head office and the first 2 to 3 branches (pilot), with a tested way back. Owners: **Lead** (Splicity technical lead), **Dev** (developer on duty), **Ops** (ATOL ops contact), **PM**, **ATOL** (coordinator). Times are IST. Replace `<go-live>` with the agreed date.

## Go / no-go criteria (decided at T-1, recorded in the decision log)

All must be yes:

1. UAT sign-off pack accepted; no open Critical or High defect ([severities](../process/03-definition-of-ready-done.md)).
2. Production configuration complete: `.env` has no `OTP_DEV_BYPASS`, real key material (the API refuses to start otherwise), a real `METRICS_TOKEN`, `SYSTEM_SMTP_URL` and `ALERT_EMAIL_TO` set; WhatsApp templates approved; Swagger returns 404.
3. [Smoke tests](smoke-tests.md) green on staging with the same release.
4. Last `backup.sh` ok within 26 hours **and** `restore-test.sh` passed within the last 7 days on the release's schema.
5. Alert drill done in the last 7 days: disk, RAM, queue and backup mails arrived ([alerts](alerts.md)).
6. Rollback rehearsed on staging in under 5 minutes (T-3 below).
7. Pilot users trained, on-call roster published ([hypercare](hypercare.md)), ATOL coordinator available on go-live day.
8. Load test (k6) passed against staging.

Any "no": postpone, name an owner and a new date. A go decision is made by PM and ATOL coordinator together on the advice of the Lead.

## Timeline

| When | Who | Step |
|---|---|---|
| **T-7** | Dev, Ops | Freeze scope: only fixes for UAT defects after this. Production server hardened and the [hardening checklist](../process/10-security-hardening-checklist.md) ticked; DNS and certificate in place; PM2 startup and logrotate installed. |
| T-7 | Dev | Create `/srv/atol/shared/.env` (mode 600) from `apps/api/.env.example`; keys generated on the server; secrets recorded in the credentials vault (names only here). |
| T-6 | Dev | First production deploy of the release candidate: `deploy.sh <sha> --artifact ...` with an empty database; reference seed; create the smoke account and the real admin accounts (2FA on). |
| T-5 | Dev, Ops | Cron lines in place: `backup.sh nightly` 01:30, `check-system.mjs --notify` every 5 minutes. Run the alert drill. Uptime Kuma monitors on `/api/v1/health`, certificate, and the keyword check on `/api/v1/version`. |
| T-4 | Dev | Data load: masters, branches, users, vendors from ATOL's files via the import screens; ATOL coordinator checks counts. Take `backup.sh manual-pre-pilot`. |
| T-3 | Dev, Lead | **Rollback rehearsal on staging** (below). Record the time. |
| T-3 | Dev | `restore-test.sh` on staging against the latest production backup; record the result. |
| T-2 | QA | Full [smoke tests](smoke-tests.md) on production; fix or log findings. |
| **T-1** | PM, Lead, ATOL | **Go/no-go meeting** against the criteria above. Announce the go-live time to branches. Final production backup after the last data load. |
| T-0 morning | Dev, Ops | Check `check-system.mjs` all OK; `deploy.sh` the approved sha if it changed (expected: no change since T-2); automated smoke; manual smoke rows 1 to 10. |
| T-0 | ATOL, PM | Pilot users sign in; WhatsApp numbers switched on for the pilot branches; first live requirement observed by the developer. |
| T-0 evening | Dev | Day-0 review: errors in `pm2 logs`, failed jobs, queue lag; ops log entry. Confirm tonight's backup ran. |
| **T+1** | PM, Dev, ATOL | Day-1 review (30 minutes): [hypercare](hypercare.md) daily checklist, defects by severity, usage numbers. |
| T+3 | PM, Dev, ATOL | Review; decide on adding more branches. |
| T+5 | Dev | First weekly restore test on staging with a production backup. |
| **T+7** | PM, Lead, ATOL | Week-1 review and pilot KPIs; decide to continue, widen the pilot, or pause. Close the cutover record. |

## Rollback rehearsal (T-3, staging, target under 5 minutes)

Purpose: prove that the way back works and measure it. Staging runs the same scripts and PM2 file as production.

1. Note the live release: `readlink -f /srv/atol/current`. Deploy a second release: `deploy.sh <sha2> ...`. Check `/api/v1/version` shows `<sha2>`.
2. Start a stopwatch. Run `/srv/atol/current/infra/scripts/rollback.sh --reason "rehearsal"`.
3. Stop when the script prints `rollback complete in Ns`. Check `/api/v1/version` shows the first release, `pm2 status` is online, and the smoke script passes.
4. Pass: N is 300 or less and smoke is green. Write N, date and who in the cutover record. Fail: fix the cause (usually a missing `node_modules` in the old release or a slow PM2 reload) and repeat.
5. Rehearse the failure path once: deploy a release whose start fails (set an invalid required variable in a copy of the env file) and confirm `deploy.sh` rolls back by itself and exits 1.
6. Remember the rule: the database is **not** rolled back, migrations are forward-only; the previous code must run on the new schema. The restore path (side database, lead approval) is only read through, not run, in this rehearsal.

## If it goes wrong on go-live day

- API down or Critical defect in the first hours: Dev runs `rollback.sh` (a second person watches), tells ATOL, opens an incident. Rolling the **code** back does not remove data pilot users entered.
- If the pilot must stop altogether: PM and ATOL decide; ATOL branches return to their current process for the day, the platform stays up read-only for investigation (disable broadcast: switch `WHATSAPP_ENABLED=false`, `pm2 reload`).
- Database restore: only with the Lead's approval and a stated data-loss window ([rollback](rollback.md)).

## Evidence to keep (cutover record)

Go/no-go minutes, smoke sheets (T-2 and T-0), rollback rehearsal time, restore test output, alert drill mails received, backup status, release sha, ops log.
