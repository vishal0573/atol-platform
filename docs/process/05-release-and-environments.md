# 05 - Release and Environments

## 1. Environments

| Env | Where | URL | Purpose | Data | Integrations | Deploy |
|---|---|---|---|---|---|---|
| Local | Developer machine, Docker Compose (PostgreSQL 16, Redis 7) | localhost | Development | Deterministic seed | WhatsApp, SMS, email mocked; AI free-tier key | `pnpm dev` |
| CI | GitHub Actions runners with service containers | - | Lint, tests, builds | Seed + fixtures | All mocked | On every PR |
| Staging | Small aaPanel Linux VPS | `staging.<domain>` | QA, sprint demos, UAT | Test data and anonymised copy of ATOL masters | WhatsApp test number, Zoho test mailbox, sandbox keys, Firebase staging | Automatic on merge to `develop` |
| Production | ATOL's aaPanel VPS (in ATOL's name) | `app.<domain>` | Pilot and live use | Live data, daily local backups (nightly encrypted dump to local disk and office NAS) | ATOL's live accounts | Tag `vX.Y.Z` on `main` + PM approval |

Rules: secrets only in server `.env` (chmod 600), never in git. Production data is never copied to staging unmasked. Staging mirrors production topology (Nginx, PM2 cluster, worker process, PostgreSQL, Redis). Database and Redis bind to localhost. Daily backups are local only (decision D-03); restore is tested weekly on staging.

## 2. Versioning (semantic, per app)

Each deployable has its own version `MAJOR.MINOR.PATCH` and its own tag prefix:

| App | Tag | Source of version | Notes |
|---|---|---|---|
| API + worker | `api-vX.Y.Z` | `apps/api/package.json` | MAJOR only with an incompatible API change (`/api/v2`); mobile apps declare `X-App-Version` and API enforces a minimum version |
| Web portal | `web-vX.Y.Z` | `apps/web/package.json` | Served as static files by Nginx |
| Desktop | `desktop-vX.Y.Z` | `apps/desktop/package.json` | electron-updater compares versions; also embeds the web build version |
| Mobile (partner, team, management) | `mobile-vX.Y.Z+build` | `pubspec.yaml` (`version: X.Y.Z+N`) | One version for all three flavors; build number increments every upload; store version name from `X.Y.Z` |
| Platform release | `vX.Y.Z` | Release train tag on `main` | Marks the set of app versions deployed together; release notes list each app version |

- MAJOR: breaking change (API v2, forced data migration). MINOR: new feature, backward compatible. PATCH: fixes.
- Pre-releases: `-rc.N` on staging builds. Version bumps and changelogs are generated from conventional commits.
- Go-live baseline is `v1.0.0` (all apps at 1.0.0).

## 3. Release train

- **Cadence during build:** staging deploys automatically on every merge to `develop`; a release candidate is cut at the end of each sprint (every 2 weeks) and demoed to ATOL.
- **Production cadence:** before go-live, production is updated only for rehearsals. After go-live: planned releases every 2 weeks (Tuesday or Wednesday, outside peak placement hours, after 19:00 IST for anything user-visible during hypercare); hotfixes any time.
- **Steps for a planned release:**
  1. Cut `release/vX.Y.Z` from `develop` (or tag `develop` if nothing unfinished); freeze features, fixes only.
  2. Run the release checklist (`04-test-strategy.md` section 10) on staging.
  3. PM approves; merge to `main`; tag `vX.Y.Z` and per-app tags; CI builds artifacts.
  4. Deploy production through the deploy workflow with manual approval: database migration (expand step), API and worker via PM2 reload, web static files, then flags.
  5. Smoke test, watch dashboards for 1 hour, post release notes to ATOL and the team.
  6. Back-merge `main` to `develop`.
- **Migrations:** expand, migrate, contract. A migration must be backward-compatible with the previous app version so app rollback never needs a database restore. Contract steps ship one release later.
- **Release notes:** user-facing summary in English and Hindi for management, plus technical changelog.

## 4. Mobile store release process

Apps: Partner, Team, Management, each on Android and iOS (bundle IDs per flavor, owned by ATOL's store accounts, Splicity as admin).

1. CI builds signed AAB (Android) and IPA (iOS, macOS runner) from tag `mobile-vX.Y.Z+N` using flavor-specific configs; signing keys in CI secrets and a credentials vault handed to ATOL at handover.
2. **Android:** upload to Google Play **internal testing** (up to 100 testers, immediate). After QA sign-off promote to **closed testing**, then **production** with staged rollout (10%, 50%, 100% over 3-5 days). First production release needs the store listing in English and Hindi, privacy policy, data-safety form and content rating.
3. **iOS:** upload to **TestFlight** (internal testers, then external group). Submit to App Review after QA sign-off; allow 1-3 days and time for a rejection cycle; use phased release for production.
4. Each store submission includes release notes, screenshots, test credentials for the reviewer (OTP bypass account for review), and a demo of login flow.
5. Compatibility: the API supports the current and previous mobile version (minimum-version table in config). Use force-update only for security or breaking issues; otherwise soft prompt.
6. Verify on a low-end Android and an iPhone before promoting; monitor crash-free rate (Sentry/Firebase Crashlytics) for 48 hours; halt rollout if crash-free sessions fall below 99%.
7. Android-first pilot is acceptable if iOS review slips (risk R4 in `06-raid-log.md`).
8. Keep the previous AAB/IPA and tag for rollback (see section 7).

## 5. Desktop auto-update channel

- electron-builder produces a signed Windows installer (OV code-signing certificate from ATOL's account) and update metadata; electron-updater reads from a channel on the production VPS (`/downloads/desktop/<channel>/latest.yml`), served by Nginx over HTTPS.
- Channels: `staging` (internal and UAT PCs) and `stable` (live users). Beta users may be pinned to staging.
- Flow: CI builds on a Windows runner on tag `desktop-vX.Y.Z`; publish to `staging`; test update from the previous version on a clean machine; promote the same artifacts to `stable` after sign-off.
- The app checks for updates on start and every 4 hours, downloads in the background, installs on quit or via "Restart to update"; per-user install so no admin rights are needed.
- Minimum-version rule from the API can block an outdated desktop client with an update prompt.
- Rollback: re-point `stable` to the previous version (electron-updater will not downgrade unless `allowDowngrade` is set, so publish a higher patch version containing the older code when a revert is needed).

## 6. Hotfix flow

1. Triage severity (Critical or High per Annexure D). PM and ATOL coordinator informed.
2. Branch `hotfix/ATOL-nnn-short-name` from `main`. Minimal change, test, unit + e2e for the bug.
3. PR to `main` with one reviewer (two for security or data), CI green, QA smoke on staging (deploy the hotfix branch to staging).
4. Tag `vX.Y.(Z+1)` and per-app tags; deploy with approval (PM or delegate); deploy after 19:00 IST unless Critical.
5. Back-merge to `develop` the same day; add regression test; note in decision/RAID log if root cause is systemic.
6. Mobile hotfix: expedited review request in the stores; use remote flags or server-side change where possible to avoid a store cycle.

## 7. Rollback

- **API/worker/web:** each release keeps the previous 5 builds; `rollback.sh` switches the release symlink and reloads PM2 within 2 minutes. Database migrations are forward-only and backward-compatible for one release, so rollback does not need a database restore.
- **Feature flags:** first response to a misbehaving feature is switching its flag off (no deploy).
- **Mobile:** halt the staged rollout; re-promote the previous build in Play; for iOS, remove the new version from sale or submit the previous build as a new version; raise minimum-version only forward, never backward.
- **Desktop:** publish a patch version containing the previous code to the `stable` channel.
- **Data corruption:** restore from the last nightly backup (RPO 24 hours, RTO 4 hours) into a side database first, compare, then swap; PM and ATOL coordinator decide.
- **Go-live day fallback:** if the platform is unusable for more than 2 business hours, pilot branches fall back to phone/WhatsApp for that day and enter requirements afterwards.
- After every rollback: incident note within 24 hours, RAID log entry, and a ticket for the fix.

## 8. Monitoring during and after release
Sentry error spikes, Uptime Kuma checks on `/api/health`, socket and webhooks, Bull Board failed jobs, WhatsApp failure rate, email sync lag, AI budget, disk and RAM alerts. On-call developer named for each release window; hypercare rules apply for 2-4 weeks after go-live (daily review, fixes after 19:00 IST, exit after 5 consecutive business days without Critical/High).
