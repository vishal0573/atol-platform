# Technical audit, December 2026

Date: 2026-12-12. Scope: web portal, API, database, security, build and deploy, CI, and the mobile apps. Two checklists were used:

- a generic Next.js production checklist (26 sections), translated to this stack (React + Vite + Ant Design web, NestJS + Prisma API, Plesk/PM2 hosting);
- a Flutter mobile checklist.

Method:

- static review of the code by area;
- a scripted walk through every admin screen at 1366 x 900 and 390 x 844 against a production-seeded database (no API errors on any of the 33 admin screens);
- the full test suites before and after the fixes.

Decisions taken are D-108 to D-111 in [07-decision-log.md](07-decision-log.md).

Status key: **Fixed** = changed in this audit. **Passed** = already correct (evidence in code). **Open** = still to do, with priority.

Priority key:

| Priority | Meaning |
| --- | --- |
| P0 | Blocks go-live |
| P1 | Before UAT sign-off |
| P2 | Next sprint |
| P3 | Backlog |

## 1. Web portal: UI, branding, forms

| Checkpoint | Status | Was | Now / action | Files | Pri |
| --- | --- | --- | --- | --- | --- |
| Sidebar scrollbar | Fixed | The browser's light scrollbar showed on the navy sidebar | Thin, translucent bar | `apps/web/src/styles.css` | P1 |
| Sidebar width | Fixed | 232 px cut labels ("Zones, regions, bran…", "Levels and designati…") | 256 px, so all EN and HI labels fit | `theme/tokens.ts`, design 01/03/08 | P1 |
| Open menu group contrast | Fixed | Blue `#0078B4` on navy (2.4:1) | White label with a lime icon | `styles.css` | P1 |
| Selected item contrast | Fixed | White on `#008CD1` (3.7:1) | White on `#0078B4` (4.9:1), plus a lime left edge | `theme/antdTheme.ts`, `app/AppLayout.tsx` | P1 |
| Brand accents | Fixed | Lime was unused in the shell | Blue-to-lime road line under the header; lime marks the current page | `styles.css` | P2 |
| Fonts | Passed | Noto Sans and Noto Sans Devanagari bundled at 400/500/700; Hindi line height 1.85 | Tabular numbers added to tables, KPI tiles and amount fields | `main.tsx`, `styles.css` | - |
| Phone inputs | Fixed | Plain text inputs | `PhoneInput`: +91 prefix, phone keyboard, "98765 43210" grouping, paste cleaning. Used in employee, vendor, contacts, driver and client forms | `components/PhoneInput.tsx` | P1 |
| Rupee inputs | Fixed | Bare number boxes | `MoneyInput`: ₹ prefix, Indian grouping (1,25,000), decimal keyboard. Used in enquiry, placement, allocation, quote, rate-draft, AI budget and settings fields | `components/MoneyInput.tsx` | P1 |
| Vehicle number | Fixed | No format check | `VehicleNoInput` (upper case, spaces removed) and a shared check for state and BH-series numbers | `components/VehicleNoInput.tsx`, `lib/validation.ts` | P1 |
| GSTIN / PAN / licence | Fixed | Mixed case allowed | `UpperInput` (upper case, trimmed); GSTIN and PAN checks unchanged | `components/UpperInput.tsx` | P2 |
| Kit deprecation warnings | Fixed | `destroyOnClose` in 17 places; `InputNumber addonBefore` | Replaced with the current API | 17 files | P3 |
| Browser tab title | Fixed | "ATOL" on every page | Page name, e.g. "Employees · ATOL" (EN and HI) | `AppLayout.tsx` | P2 |
| Focus after navigation | Fixed | Focus stayed on the menu | Focus moves to the page; visible skip link | `AppLayout.tsx`, `styles.css` | P2 |
| Focus ring contrast | Fixed | 35% brand blue halo | Action-blue halo and 2 px outline (3:1 or better) | `antdTheme.ts`, `styles.css` | P2 |
| Login keyboard | Fixed | Email keyboard for a field that also takes a mobile number | Standard keyboard | `features/auth/LoginForm.tsx` | P3 |
| Empty "Live requirements" card on the admin dashboard | Fixed | Empty card shown | Hidden for roles that see neither list | `features/dashboards/sections.tsx` | P3 |
| Search indexing | Fixed | Portal indexable | `noindex` meta, `robots.txt`, `X-Robots-Tag` | `index.html`, `public/robots.txt`, runbook | P2 |
| Source maps | Fixed | Public 7.7 MB map | Built hidden; nginx returns 404 for `*.map` | `vite.config.ts`, runbook | P1 |
| Redirect after login | Fixed | `/\host` accepted | Rejected | `app/guards.tsx` | P3 |
| UI states (loading, empty, error with retry, offline, no access, 404) | Passed | Shared components used across pages | - | `components/*State*`, `router.tsx` | - |
| Breakpoints and phone layout | Passed | Match design 08; phone screens checked | - | `theme/antdTheme.ts` | - |
| Tables on phones | Fixed | Horizontal scroll | Card list at xs, column priority at md (design 08 s3) | `components/AdminTable.tsx` | P2 |
| Main bundle size | Fixed | 2.27 MB entry chunk | Lazy-load feature routes; split antd/pro-components/icons; restore the 500 kB warning | `vite.config.ts`, `router.tsx` | P2 |
| Large components | Partly fixed | `EnquiryDetailPage` 1,124 lines; 7 more over 600 | Split into sections and a data hook | `features/enquiries/*` | P3 |
| Refresh token in sessionStorage | Fixed | Kept as a fallback next to the httpOnly cookie | Cookie only for web | `api/axios.ts`, auth API | P2 |

**System administrator menu.** The system administrator sees no Enquiries, Placements or Rates. This is by design: doc 03 defines the role as configuration only. Business screens need an MD, Director or other business role. Create those users in Administration > Employees.

## 2. API, authentication and data

| Checkpoint | Status | Was | Now / action | Files | Pri |
| --- | --- | --- | --- | --- | --- |
| OTP test code on staging | Fixed | `000000` was accepted on any non-production server | Allowed only in development and test; staging and production refuse to boot with it | `auth/otp.service.ts`, `password-reset.service.ts`, `config/env.schema.ts` | P0 |
| OTP SMS delivery | Fixed | Logged only (stub) | Sent through MSG91 Flow (`MSG91_TEMPLATE_OTP_ID`, code in VAR1). Without SMS settings the server still starts and logs a warning (staging) or an error (production); partner OTP needs them | `auth/sms-sender.ts`, `auth.module.ts` | P0 |
| OTP request and token-refresh throttle | Fixed | Global limit only | Per IP: 5 per 10 min (OTP request), 30 per min (refresh) | `auth/auth.controller.ts` | P1 |
| Proxy-aware client IP | Fixed | `TRUST_PROXY` could be 0 behind nginx | Required to be 1 or more in staging and production | `config/env.schema.ts` | P1 |
| Failed-login counter | Fixed | Read then write (parallel guesses undercount) | Atomic increment | `auth/auth.service.ts` | P2 |
| Request body limits | Fixed | Implicit 100 kB | 256 kB JSON and forms; 5 MB for webhooks | `setup-app.ts` | P2 |
| Job retention | Fixed | Jobs without options kept forever | 7 days or 1,000 completed; 30 days failed | `common/queue/queue.module.ts` | P3 |
| Log redaction | Fixed | Top-level secrets only | Nested password, token and secret paths too | `app.module.ts` | P3 |
| Dependency advisories | Fixed | 3 high (unzipper via exceljs) | unzipper and qs forced to patched versions. 0 high outside the reviewed ignore list | root `package.json` | P1 |
| Unused settings | Fixed | `SWAGGER_ENABLED`, `BULL_BOARD_*`, `FILE_MAX_MB` | Removed; 5 missing keys added to `.env.example` | `.env.example`, `env.schema.ts` | P3 |
| Validation, error format, request id, CORS, helmet | Passed | Whitelisting validation, RFC 7807, no stack leaks | - | `common/*`, `setup-app.ts` | - |
| JWT RS256, refresh rotation with reuse detection, logout revocation | Passed | - | - | `modules/auth/*` | - |
| Permission guard deny-by-default; data scope on list and by-id; confidential-field masking | Passed (spot check) | - | - | `common/guards`, `common/scope`, `common/field-mask` | - |
| Uploads: size, magic-byte check, path safety, signed links | Passed | - | Add a zip-bomb guard before Excel parsing | `modules/files/*` | P2 |
| Webhook signatures and idempotency | Passed | - | - | `modules/whatsapp/*` | - |
| Error monitoring (`SENTRY_DSN`) | Fixed | Setting exists, nothing reports | Add the SDK (catalog entry first) or drop the setting | `main.ts`, `worker.ts` | P1 |
| Unbounded `findMany` on lists | Fixed | About 299 of 384 calls have no `take` (most are lookups) | Cap list endpoints in vendors, enquiries, tasks, placements, analytics | `modules/*` | P2 |
| Scope review of rates, imports, report schedules, vendor finder | Fixed | Not spot-checked | Read the by-id endpoints; add one IDOR e2e test per model | `modules/*` | P2 |

## 3. Build, deploy and CI

| Checkpoint | Status | Was | Now / action | Files | Pri |
| --- | --- | --- | --- | --- | --- |
| Reloaded API reported the old release | Fixed | Every deploy after the first rolled back | `GIT_SHA` and `BUILD_TIME` declared in the PM2 apps | `infra/pm2/ecosystem.config.js` | P0 |
| Deploy lock held by PM2 | Fixed | A PM2 daemon started during a deploy would inherit the lock, so every later push said "already running" | Lock descriptors closed for pm2 and deploy.sh | `infra/scripts/lib/common.sh`, `plesk-deploy.sh`, `deploy.sh`, `rollback.sh` | P0 |
| Security headers on the web app | Fixed | Only `/api` had them (helmet) | CSP, HSTS, nosniff, frame deny, referrer, permissions and robots headers in both nginx page blocks | `docs/runbooks/deploy-plesk.md` | P1 |
| Upload size at nginx | Fixed | 20 MB (the API accepts 26 MB) | 30 MB | runbook | P1 |
| Runbook wording on queued pushes | Fixed | Said to press Deploy again | Queued pushes deploy automatically | runbook | P3 |
| Flutter CI job | Fixed | Would fail on 226 deprecation infos; Flutter version unpinned | Pinned to 3.50.2, `--no-fatal-infos`; warnings and errors still fail | `.github/workflows/ci.yml` | P1 |
| Health check, auto-rollback, backups, env validation at boot | Passed | - | - | `infra/scripts/*`, `config/env.schema.ts` | - |
| PM2 log rotation | Open | Not in the Plesk runbook | `pm2 install pm2-logrotate` with 20 MB / 14 files | runbook s1 | P2 |
| Monitoring task | Open | `check-system.mjs` not scheduled | 5-minute Plesk task with `--notify`; monthly restore test | runbook s7 | P2 |
| Disk and memory during builds | Open | Full `node_modules` per release; 2 API instances on a shared server | Shared pnpm store; `ATOL_API_INSTANCES=1` on UAT | `plesk-deploy.sh` | P2 |
| Browser end-to-end on pull requests | Fixed | Nightly only; 2 specs | Login, one form and the no-access smoke subset on PRs | `ci.yml`, `apps/web/e2e` | P3 |

## 4. Mobile apps (Flutter checklist)

| Checkpoint | Status | Was | Now / action | Files | Pri |
| --- | --- | --- | --- | --- | --- |
| Microphone permission for voice rates | Fixed | Missing on Android and iOS (voice input would fail or crash) | `RECORD_AUDIO`, speech-service query; iOS microphone and speech texts | `AndroidManifest.xml`, `Info.plist` | P0 |
| Notification permission (Android 13+) | Fixed | Missing | `POST_NOTIFICATIONS` | `AndroidManifest.xml` | P0 |
| Release signing | Fixed | Release signed with the debug key | Uses `android/key.properties` when present (gitignored; example committed) | `build.gradle.kts`, `key.properties.example` | P0 |
| Data on a shared phone | Fixed | Unsent work and cached answers survived logout | Logout and device revocation wipe the outbox, cache, saved profile and unsent form, with a warning when items are unsent. A session expiry keeps the person's queue (offline-first); it is removed only when a different person signs in | `session_controller.dart`, `app_database.dart`, `confirm_logout.dart` | P0 |
| Startup race | Fixed | The session restore could erase the "logged out on another device" notice | Restore never overwrites a newer state | `session_controller.dart` | P2 |
| Backups | Fixed | Android backup allowed | `allowBackup=false` and data-extraction rules | `AndroidManifest.xml`, `res/xml/data_extraction_rules.xml` | P1 |
| Blocked microphone | Fixed | Voice did nothing | "Microphone is blocked" message (EN/HI) | `rate_field.dart`, `voice_note_field.dart` | P1 |
| Global error hooks | Fixed | None | Flutter and platform errors go through one `reportError` seam | `app/error_reporting.dart`, `bootstrap.dart` | P1 |
| Insecure API address | Fixed | A non-local build could use `http://` | The app stops at start-up | `core/config/env.dart` | P1 |
| iOS deep links | Fixed | `atol://` not registered on iOS | URL type added | `Info.plist` | P2 |
| Tokens in secure storage; single-flight refresh; forced update; idempotent outbox with a "Not sent" state; EN/HI parity (952 keys); goldens at 100%/130% text | Passed | - | - | `core/*`, `test/goldens` | - |
| Code shrinking (R8) | Fixed | Off | Turn on after keep rules are verified on a release build | `build.gradle.kts` | P1 |
| Crash reporting | Fixed | Seam only | Choose a package (catalog entry) and connect it to `reportError` | `app/error_reporting.dart` | P1 |
| Privacy policy link and account deletion | Fixed | Not in the app | Profile row (store policy) | `profile_screen.dart` | P1 |
| iOS flavors, push entitlements, Hindi permission texts | Partly fixed | One iOS target | Needed only if iOS ships | `ios/` | P2 |
| Minimum OS versions | Fixed | Android min SDK and iOS 13 vs docs (Android 8 / iOS 15) | Pick one matrix and set it explicitly | `build.gradle.kts`, `project.pbxproj` | P2 |
| Integration tests on a device | Fixed | None | Login, offline quote, flush | `integration_test/` | P2 |
| Material package migration | Open (owner decision) | 228 deprecation infos | Separate change, needs approval | - | P3 |

## 5. Test results after the fixes

| Suite | Result |
| --- | --- |
| Typecheck and lint (all packages) | 8 of 8 tasks pass |
| Formatting, i18n, Hindi glossary | Pass |
| API unit | 817 pass (94 suites) |
| API end-to-end (fresh database) | 540 passed, 10 skipped, 0 failed (the oversized-body check passed after the JSON limit moved to 256 kB) |
| Web unit | Pass |
| Desktop | 27 pass |
| Mobile analyze | 0 warnings or errors (228 deprecation infos) |
| Mobile tests | 636 pass |

## 6. Summary

| Count | Number |
| --- | --- |
| Fixed in this audit (rows) | 44 |
| Passed, already correct (rows; some group several checks) | 10 |
| Open, P1 | 4 (API error monitoring, mobile R8, mobile crash reporting, privacy and account deletion) |
| Open, P2 and P3 | 14 (including the Material migration, which needs the owner's decision) |

**Production readiness:**

- **Web and API:** ready for UAT. Before production:
  - wire error monitoring;
  - configure the MSG91 OTP template on the server;
  - apply the updated nginx directives in Plesk.
- **Mobile:** ready for internal testing. Before a store release:
  - create the signing key;
  - turn on R8;
  - add crash reporting;
  - add the privacy and account-deletion row.

## 7. Follow-up on 2026-12-13 (D-112)

The open P1 and P2 items above were closed in one pass:

| Item | What was done |
| --- | --- |
| Error monitoring | API, web and mobile report crashes to Sentry or GlitchTip when a DSN is set. Request bodies, cookies, tokens, phone numbers and emails are scrubbed. 4xx errors are not sent. Failed background jobs are reported on their last attempt. |
| Account deletion | `POST/GET/DELETE /me/account-deletion`, admin list with complete and reject, 30-day due date. Completing deactivates the user, revokes sessions and devices and anonymises personal fields; business records and the audit trail stay. Public `/privacy` and `/account-deletion` pages; profile rows in all three mobile apps. The privacy contact email is a placeholder until the client confirms it. |
| Refresh token | Web uses an httpOnly, SameSite=Strict `atol_rt` cookie only. Mobile is unchanged. The packaged desktop app keeps the token in memory (it runs on its own origin). |
| Bundle | Entry chunk 2.5 MB to 437 kB; library chunks are cached across releases. |
| List caps | Detail sub-lists capped at 1,000 rows, report queries at 50,000; importers, the reporting-line check and notification recipients stay uncapped on purpose. |
| Scope review | Fixed: rate history had no data scope (now branch or own), import types leaked the latest batch of other branches, vendor finder now refuses partner tokens. New e2e `scope-review.e2e-spec.ts`. Vendor finder without a branch filter still returns company-wide aggregates, per R-27. |
| Android release | R8 and resource shrinking on, with keep rules. The build tools were also behind Flutter 3.50.2: Gradle 9.3.1, Android Gradle plugin 9.1.1 and compile SDK 37. The partner release APK builds. A smoke test on a phone (push, voice input, offline save, biometric unlock) is still to do. |
| Minimum versions | Android 8 (min SDK 26), iOS 15. |
| iOS | Hindi permission texts and the push entitlement file are in; schemes and the push capability need Xcode (see `docs/runbooks/mobile-release.md`). |
| Tests | New mobile integration test (staff sign-in; offline quote, "not sent", then flush). Browser e2e now runs on every pull request and push, with a new no-access check. |
| Large components | `EnquiryDetailPage` split from 1,123 to 47 lines plus section files. Seven files over 600 lines remain (P3). |

Still open: the Material package migration (owner decision), a release-APK smoke test on a phone, and the Xcode steps.

