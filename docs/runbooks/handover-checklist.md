# Handover checklist (ATOL-809, Clause 15.1)

States WHAT is handed over and where it lives. It never contains a secret value: secrets are handed over through the credentials vault, by name, with the access recorded. Signed by ATOL and Splicity at the end (below).

Format of each row: item, where, handed to, done (date, initials).

## 1. Source code

| Item | Where | Done |
|---|---|---|
| Repository with full history: `apps/api`, `apps/web`, `apps/desktop`, `apps/mobile`, `packages/shared` | ATOL-owned repository; access given to named ATOL staff | |
| Tagged release matching production (sha from `/api/v1/version`) | git tag, release notes | |
| Prisma schema and all migrations; seed scripts (reference data) | `apps/api/prisma/` | |
| Mobile signing: Android keystore, iOS certificates and provisioning, store accounts | credentials vault (names below) | |
| Third-party licences and the package catalog | `docs/architecture/08-package-catalog.md`, lockfile | |
| Confirmation that no secrets are in the history (gitleaks run) | CI log | |

## 2. Build and release scripts

| Item | Where | Done |
|---|---|---|
| pnpm and Turborepo setup, build commands for api, web, desktop, mobile | root `package.json`, `turbo.json`, `apps/*/package.json` | |
| CI workflow (`ci.yml`) and how to read it | `.github/workflows/` | |
| Server scripts: `deploy.sh`, `rollback.sh`, `backup.sh`, `restore-test.sh`, `smoke.mjs`, `check-system.mjs` | `infra/scripts/` | |
| PM2 ecosystem file | `infra/pm2/ecosystem.config.js` | |
| Load test scripts (k6) | `infra/k6/` | |
| Demonstration: ATOL's person builds and deploys a release to staging with the scripts | session record | |

## 3. Deployment and architecture documents

| Item | Where | Done |
|---|---|---|
| Architecture set (docs 01 to 12), ADRs (hosting, backups), decision log | `docs/architecture/`, `docs/adr/`, `docs/process/07-decision-log.md` | |
| Environments and deployment (server layout, `.env` reference) | `docs/architecture/07-environments-deployment.md`, `apps/api/.env.example` | |
| API specification and error codes | `docs/architecture/03-api-spec.md` | |
| Release process and hardening checklist with results | `docs/process/05-...`, `10-...` | |
| Server inventory: host, OS version, aaPanel version, PostgreSQL 16, Redis 7, Node version, Nginx sites | ops folder | |

## 4. Credentials vault (list of items, values are never written here)

Each item: exists in the vault, owner named, rotation date noted, ATOL holder confirmed.

| Item | Notes |
|---|---|
| Server: SSH key for `deploy`, root/sudo access, aaPanel admin | two holders at ATOL |
| `/srv/atol/shared/.env` content and its backup copy | mode 600, encrypted copy in vault |
| JWT private and public key files; `SECRETS_ENC_KEY` (and previous); `TOKEN_HMAC_KEY` | key rotation steps in doc 06 |
| `METRICS_TOKEN`; `ALERT_EMAIL_TO` list; Uptime Kuma login | |
| Database roles: application, migration, backup, read-only | passwords in vault |
| Redis password | |
| Backup GPG private key (offline, two holders: ATOL management and the Splicity lead) | sealed copy; confirm both holders still have it |
| Domain registrar, DNS, TLS certificate account | |
| Meta / WhatsApp Business: WABA, phone number, access token, app secret, webhook verify token, Flow private key | |
| SMS provider (MSG91) key, DLT entity and templates | |
| Firebase (push) service account; Google Maps key; Sentry DSN | |
| Zoho Mail OAuth client and mailbox consent; system SMTP account | |
| AI provider keys (if consent is recorded) | |
| Apple developer and Google Play accounts, signing keys | |
| Platform admin accounts (named, 2FA) and the smoke account | smoke password rotated after handover |

After the handover meeting Splicity's temporary access is removed and the vault access list is reviewed (see section 7).

## 5. Runbooks and operations

| Item | Where | Done |
|---|---|---|
| All runbooks: deploy, rollback, backup and restore, certificate renewal, WhatsApp template update, add a branch, alerts, cutover, smoke tests, hypercare | `docs/runbooks/` | |
| Live walkthrough of deploy, rollback and restore test by ATOL ops | session record | |
| Alert drill passed with ATOL's mail addresses | mail screenshots | |
| Latest restore test result and backup status | `status.json`, ops log | |
| Ops log and incident log kept so far | ops folder | |

## 6. Training and user material

User guides, admin guide, Hindi glossary and notification templates, training records, UAT sign-off pack and open-defect list (`docs/training`, `docs/uat`, `docs/design`).

## 7. Access changes at handover

- [ ] Repository ownership transferred; Splicity accounts reduced to the agreed support access.
- [ ] Server accounts, aaPanel and database roles reviewed; keys rotated where Splicity staff had them.
- [ ] Vendor consoles (Meta, MSG91, Firebase, Zoho) list ATOL as owner.
- [ ] Support contacts and escalation path ([hypercare](hypercare.md)) handed over.

## Sign-off

Reviewed by a second person before signing. ATOL representative (name, date, signature) and Splicity representative (name, date, signature). Open points, if any, are listed with an owner and date in the sign-off record.
