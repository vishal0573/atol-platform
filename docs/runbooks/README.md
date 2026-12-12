# Runbooks

Step-by-step procedures for the ATOL ops team and the Splicity developer on duty (ATOL-706). Each one says who does it, what you need first, the steps, how to check it worked and what to do if it did not.

Sources: [ADR-007 hosting](../adr/ADR-007-aapanel-pm2-hosting.md), [ADR-008 backups](../adr/ADR-008-local-backups.md), [doc 07 environments and deployment](../architecture/07-environments-deployment.md), [doc 12 disaster recovery](../architecture/12-nfr-scalability-observability.md), [release process](../process/05-release-and-environments.md), [hardening checklist](../process/10-security-hardening-checklist.md).

| Runbook | Who | When |
|---|---|---|
| [Deploy a release](deploy.md) | Developer | Every release to staging or production |
| [Deploy on a Plesk server](deploy-plesk.md) | Developer | UAT at atolsoftware.splicity-dynamics.com (Plesk Git, automatic) |
| [Roll back a release](rollback.md) | Developer (ops can run the script) | A release is unhealthy |
| [Backup and restore](backup-and-restore.md) | Ops, developer for restores | Daily checks, monthly restore test, real restores |
| [Certificate renewal](certificate-renewal.md) | Ops | Expiry warning, or the renewal failed |
| [Push notifications](push-notifications.md) | Developer | Setting up FCM, push not arriving |
| [WhatsApp template update](whatsapp-template-update.md) | Ops (portal), developer for seed changes | New or changed message wording |
| [Add a branch](add-a-branch.md) | ATOL admin (portal) | A new ATOL branch opens |
| [Alerts: disk, RAM and queues](alerts.md) | Ops first, developer if it persists | An alert fires; alert drill |
| [Cutover](cutover.md) | Lead, developer, ATOL coordinator | T-7 to T+7 around go-live, go/no-go, rollback rehearsal |
| [Production smoke tests](smoke-tests.md) | QA, developer | After every production deploy and at cutover |
| [Handover checklist](handover-checklist.md) | PM, lead, ATOL | End of the project, before sign-off (Clause 15.1) |
| [Hypercare](hypercare.md) | On-call developer, ops, PM | The first weeks after go-live |

## What exists in the repository and what does not

Written down in the docs but **not built yet** (each runbook says so where it matters):

- `infra/scripts/`: `deploy.sh`, `rollback.sh`, `backup.sh`, `restore-test.sh`, `smoke.mjs`, `check-system.mjs` (with `--notify`) exist. `backup-config.sh`, `status.sh` and `certcheck.sh` of doc 07 are still listings only.
- The deploy workflows (`deploy-staging.yml`, `deploy-prod.yml`) do not exist; only `ci.yml` does. Deploys run `deploy.sh` by hand on the server until they are written.
- `/api/v1/version` and `/metrics` exist (see [alerts](alerts.md), "Metrics"). `node dist/scripts/raw-sql-check.js`, `/api/v1/internal/alerts` and the `maintenance.backup-status` job are not in the code.
- `infra/pm2/ecosystem.config.js` exists.

## Conventions

- Commands run as the `deploy` user on the VPS unless a step says root. `<sha>` is the git commit of the release. `<domain>` is ATOL's domain.
- Never paste secrets, tokens, passwords or the contents of `.env` into tickets, chat or these files. Refer to them by name.
- Anything that changes production data or the server is written in the ops log (date, who, what, result).
