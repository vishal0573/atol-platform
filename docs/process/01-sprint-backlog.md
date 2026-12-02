# 01 - Sprint Backlog (Sprint 0 and S1-S8)

Source of truth for the ticket list. `backlog.csv` holds the same tickets and is imported with `create-issues.ps1` (not yet run). GitHub issue titles are prefixed with the ticket ID, for example `[ATOL-101] ...`.

- **Estimate** = person-days of effort for that ticket, before the 15% buffer. Development tickets (api, web, desktop, mobile) add up to the module totals of the implementation plan work breakdown. Tickets labelled `type:buffer` hold the 15% fix allowance.
- **Area** = api (NestJS), web (React), desktop (Electron), mobile (Flutter), devops, qa, design, pm (owner/PM/ATOL actions), data (migration dry runs), training.
- **Module** = M1-M23 from the blueprint; F0 = foundation and platform shell.
- **Annex A** = Annexure A item of the agreement (A1-A18 Phase 1, A19-A22 Phase 2, A23 Phase 3, A24 deployment, training, handover). Phase 1 tickets are never cut; they are the go-live line.
- Tickets follow `03-definition-of-ready-done.md`. "Depends on" lists tickets that must be done (or at least the API contract agreed) first.

## S0 - Setup and foundations (before week 1)

**Goal:** Repository, CI, staging, design foundations and shared UI/Flutter foundations ready; ATOL accounts requested.

Tickets: 22. Estimate: 28 days (development 14, other 14).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-001 | Monorepo scaffold: pnpm workspaces, Turborepo, apps/api, apps/web, apps/desktop, apps/mobile, packages/shared | devops | F0 | 2 | - | pnpm install and turbo build succeed on an empty scaffold; each app has a hello-world entry; README documents setup. | A24 |
| ATOL-002 | GitHub Actions CI: install, lint, typecheck, i18n key check, prisma validate, unit tests, build | devops | F0 | 1.5 | ATOL-001 | CI is green on an empty build; fails on a lint error; pnpm and Flutter caches work; run time under 8 minutes. | A24 |
| ATOL-003 | GitHub set-up: branch protection (main, develop), CODEOWNERS, labels, Projects board S1-S8 | devops | F0 | 0.5 | ATOL-001 | Direct push to main/develop blocked; PR needs 1 review and green CI; labels and milestones created by create-issues.ps1; board has sprint columns. | A24 |
| ATOL-004 | Local development: Docker Compose for PostgreSQL 16 and Redis 7, .env.example, seed skeleton | devops | F0 | 1 | ATOL-001 | pnpm dev starts the API against local Postgres/Redis in under 10 minutes on a clean machine; seed script runs. | A24 |
| ATOL-005 | Staging VPS: aaPanel, Nginx, PostgreSQL, Redis, PM2, deploy script, daily local backup | devops | F0 | 2 | ATOL-009 | develop merge deploys to staging.<domain> over HTTPS; /api/health returns 200; nightly backup file appears; rollback.sh keeps last 5 builds. | A24 |
| ATOL-006 | Sentry (or GlitchTip) projects and Uptime Kuma checks for staging | devops | F0 | 0.5 | ATOL-005 | A forced test error shows in Sentry for api and web; Uptime Kuma alerts on a stopped API within 2 minutes. | A24 |
| ATOL-007 | Figma: design tokens, base components (large buttons, status chips, rate cell), mobile and desktop grids, Hindi typography check | design | F0 | 3 | - | Tokens and components published in the Figma library; Devanagari renders correctly in all text styles; dev-mode specs available. | A15 |
| ATOL-008 | Excel templates for masters (branches, employees, routes, vehicle types, vendors, vehicles, drivers, own fleet, clients) sent to ATOL on day 1 | pm | M2 | 1 | - | Nine templates with sample rows and data-rule notes sent to the ATOL coordinator; receipt confirmed. | A4 |
| ATOL-009 | Third-party account tracker: VPS, DNS, Meta Business + WhatsApp, D-U-N-S, Firebase, Play, Apple, Zoho API, AI keys, Maps, MSG91 DLT, code-signing | pm | F0 | 1 | - | Tracker lists each account with owner, lead time, needed-by week and status; requests for week 1-2 items (VPS, DNS, Meta verification, D-U-N-S) sent. | A24 |
| ATOL-010 | Test plan draft and test-case template (aligned with docs/process/04-test-strategy.md) | qa | F0 | 1.5 | - | Plan reviewed by PM and leads; template used for the first 10 cases of the UAT catalogue. | A24 |
| ATOL-011 | Shared UI foundation: AntD Pro layout shell (ProLayout), permission-driven menu, breadcrumbs, responsive breakpoints per docs/design/08-responsive-and-layout.md | web | F0 | 1.5 | ATOL-001 | Shell renders menu from /me permissions; collapses correctly at every documented breakpoint; used by every feature screen. | A14 |
| ATOL-012 | Shared UI foundation: theme tokens (AntD ConfigProvider) from Figma tokens, Devanagari-safe font stack, dark/light readiness | web | F0 | 1 | ATOL-007 | Tokens live in one file; no hard-coded colours in feature code (lint rule); Hindi text renders correctly. | A15 |
| ATOL-013 | Shared UI foundation: skeleton, empty, error, offline and permission-denied components per docs/design/09-ui-states-and-feedback.md | web | F0 | 1.5 | ATOL-012 | Each component has EN/HI copy and a retry action; a list screen can swap states with one wrapper; accessibility checked. | A15 |
| ATOL-014 | Shared UI foundation: form wrapper (react-hook-form + zod + AntD) with field validation per docs/design/10-forms-and-validation.md and server-error mapping | web | F0 | 1.5 | ATOL-012 | Server 422 field errors appear under the right field; zod schema shared with API DTO where possible; submit disabled while pending; unsaved-changes guard. | A15 |
| ATOL-015 | Shared UI foundation: global API error handler (Axios interceptor, error code to i18n message, 401 refresh/redirect) and toast/notification system | web | F0 | 1 | ATOL-012 | Every API error code in the catalogue shows a translated toast; 401 refreshes once then redirects; duplicate toasts suppressed. | A15 |
| ATOL-016 | Shared UI foundation: i18next set-up (EN/HI namespaces, language persistence, missing-key check script in CI, date/number/INR formatting) | web | F0 | 1 | ATOL-002 | CI fails on missing Hindi keys; language switch needs no reload; amounts use Indian digit grouping. | A15 |
| ATOL-017 | Flutter foundation: theme (Material 3 from design tokens), typography with Devanagari, text scale support, flavor accent colours | mobile | F0 | 1 | ATOL-007 | Three flavors share one theme with per-flavor accents; screens pass 130% text scale. | A15 |
| ATOL-018 | Flutter foundation: router (go_router) with auth redirect, flavor-specific routes and deep-link handling | mobile | F0 | 1 | ATOL-001 | Unauthenticated user is redirected to login; deep link opens a target screen after login. | A14 |
| ATOL-019 | Flutter foundation: Dio client with interceptors (auth refresh, X-App-Version, Idempotency-Key) and error mapping to typed failures and localized messages | mobile | F0 | 1.5 | ATOL-001 | Each API error code maps to a localized message; network failure maps to an offline state; refresh happens once under concurrent calls. | A15 |
| ATOL-020 | Flutter foundation: skeleton loaders and shared state widgets (empty, error, offline, permission) per docs/design/09-ui-states-and-feedback.md | mobile | F0 | 1 | ATOL-017 | List and detail screens use the shared widgets; retry action wired; screen reader labels present. | A15 |
| ATOL-021 | Flutter foundation: offline outbox interface and drift (SQLite) schema (queued writes, retry state, idempotency keys); full behaviour completed in ATOL-225/m21_outbox | mobile | F0 | 1.5 | ATOL-019 | Interface and storage schema reviewed and unit-tested; sample write survives restart. | A15 |
| ATOL-022 | Flutter foundation: l10n set-up (ARB EN/HI, gen-l10n, missing-key CI check, INR and date formatting) | mobile | F0 | 0.5 | ATOL-001 | CI fails on a missing Hindi key; language switch rebuilds UI instantly. | A15 |

## S1 - Discovery and foundation start (weeks 1-2)

**Goal:** Scope Baseline signed; skeleton running on staging; login on all apps; designs for core screens.

Tickets: 14. Estimate: 26.5 days (development 17, other 9.5).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-101 | Staff login: email/password (argon2), JWT access 15 min + rotating refresh 30 days with reuse detection | api | F0 | 2 | ATOL-001 | Valid login returns tokens; reused refresh token revokes the family; 5 failed logins lock the account for 15 minutes; Swagger lists the endpoints. | A2 |
| ATOL-102 | Partner OTP login: request/verify by mobile number, 6 digits, 5-minute expiry, 5 attempts, resend throttle (SMS provider stubbed) | api | F0 | 1.5 | ATOL-101 | OTP verified within 5 minutes logs in; 6th attempt blocked; resend limited to 3 per hour; unknown number gets a generic response. | A14 |
| ATOL-103 | Base Prisma schema (user, role, org stubs); common layer: RFC 7807 error filter ({type,title,status,code,detail,requestId,errors[]}), pagination, Idempotency-Key, OpenAPI + shared types generation | api | F0 | 1.5 | ATOL-001 | Errors use RFC 7807 problem+json with code and errors[] (CLAUDE.md convention); OpenAPI published at /api/docs on staging; packages/shared types regenerate on build. | A24 |
| ATOL-104 | Socket.IO gateway with Redis adapter, JWT handshake, room naming (requirement, branch) | api | F0 | 1 | ATOL-101 | Two API instances deliver an event to a client joined to a room; an unauthenticated socket is rejected. | A8 |
| ATOL-105 | Web app shell: Vite + React + AntD, routing, layout, auth store, token refresh, login screen, i18next EN/HI | web | F0 | 3 | ATOL-101, ATOL-011, ATOL-016, ATOL-015 | Staff can log in and see an empty dashboard; language toggle switches shell text to Hindi; unauthenticated routes redirect to login. | A14 |
| ATOL-106 | Design-system components from Figma: BigButton, StatusChip, RateCell, DataTable wrapper, empty/error states | web | F0 | 2 | ATOL-007, ATOL-013, ATOL-014 | Components documented on a showcase page; each passes keyboard and contrast checks; Hindi labels do not truncate. | A15 |
| ATOL-107 | Flutter project with 3 flavors (partner, team, management): theme, ARB EN/HI l10n, navigation shell | mobile | F0 | 2 | ATOL-017, ATOL-018, ATOL-022 | flutter run --flavor works for each flavor with distinct app id and name; language switch works; flutter analyze clean. | A14 |
| ATOL-108 | OTP login screen, Dio API client with token refresh interceptor, secure token storage | mobile | F0 | 2 | ATOL-102, ATOL-107, ATOL-019 | Partner logs in with OTP against staging; an expired access token refreshes silently; tokens held in secure storage. | A14 |
| ATOL-109 | Audit interceptor: append-only audit table with before/after diff for create/update/delete and sensitive reads | api | M14 | 2 | ATOL-103 | Updating any entity writes a row with actor, entity, diff, IP and request id; the app role cannot UPDATE or DELETE audit rows. | A13 |
| ATOL-110 | Discovery workshop (2 half-days): Q-01 to Q-26, permission matrix, timer table, escalation chain | pm | F0 | 2 | - | All 26 questions answered or owned with a date; decisions recorded in the decision log; permission matrix and timer table drafted. | A1 |
| ATOL-111 | Scope Baseline (blueprint v1.x) issued for ATOL sign-off by end of week 2 | pm | F0 | 1.5 | ATOL-110 | Signed by the ATOL decision-maker; later changes follow the change-request procedure. | A24 |
| ATOL-112 | User flows and clickable prototype: post placement, quote grid, partner quote, escalation view | design | F0 | 5 | ATOL-007, ATOL-110 | Prototype walkthrough with ATOL coordinator; feedback captured; screens approved for S2/S3 stories. | A15 |
| ATOL-113 | Environment checklist, smoke checklist for staging, defect template and severity guide | qa | F0 | 0.5 | ATOL-010 | Checklist executed on staging; severity guide matches Annexure D. | A24 |
| ATOL-114 | Start Meta Business verification and D-U-N-S application (ATOL accounts) | pm | M17 | 0.5 | ATOL-009 | Meta verification submitted; D-U-N-S requested; evidence in tracker. | A10 |

## S2 - Foundation: organisation, access, masters (weeks 3-4)

**Goal:** ATOL organisation, access control and masters loaded and secured; Excel import working.

Tickets: 32. Estimate: 76.8 days (development 62, other 14.8).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-201 | Organisation model: company, zones (E/N/S/W), regions, branches, verticals; CRUD and validation | api | M1 | 3 | ATOL-103 | Every branch has a region and zone; codes unique; a branch with employees cannot be deleted; audit rows written. | A1 |
| ATOL-202 | Hierarchy levels (9, switchable per vertical), designations, employees, reporting lines (no cycles) | api | M1 | 3 | ATOL-201 | Switching a level off keeps data; a reporting-line cycle is rejected; resolver returns the next active superior, skipping off/vacant levels. | A1 |
| ATOL-203 | Delegates and backup assignments with date ranges | api | M1 | 2 | ATOL-202 | A delegate acts only inside the date range; expired delegation stops automatically. | A1 |
| ATOL-204 | Admin screens: org chart, zone/region/branch maintenance, employee list and form, level switches | web | M1 | 5 | ATOL-201, ATOL-105 | Admin creates a branch and employee and sees them in the org chart; an invalid reporting line shows an inline error in the selected language. | A1 |
| ATOL-205 | Profile screen: own details, language switch, reporting manager, delegate status (Team and Management flavors) | mobile | M1 | 1 | ATOL-108, ATOL-202 | Profile shows values from /me; language change persists across restart. | A1 |
| ATOL-206 | Roles and permissions: permission catalogue, RolesGuard, role-permission admin API | api | M12 | 3 | ATOL-202 | An endpoint without permission returns 403 PERMISSION_DENIED; role changes take effect on next token refresh. | A2 |
| ATOL-207 | Data scope (company/zone/region/branch) enforced by Prisma middleware on every scoped model | api | M12 | 3 | ATOL-206 | A branch user cannot read another branch record by id (404) or in lists; a zonal head sees only the own zone. | A2 |
| ATOL-208 | Confidential field groups (client rate, margin, outstanding) removed server-side from responses and exports | api | M12 | 2 | ATOL-206 | Operations role never receives client rate or margin in any response or export; verified by an automated test across endpoints. | A2 |
| ATOL-209 | Sessions and devices: device list, remote logout, force logout on role change | api | M12 | 1 | ATOL-101 | Remote logout invalidates the refresh token within one request; device list shows last seen. | A2 |
| ATOL-210 | Role and permission admin screens, user-role assignment, confidential field matrix view | web | M12 | 3 | ATOL-206, ATOL-105 | Admin edits a role and sees the number of affected users; matrix matches the Q-08 decision. | A2 |
| ATOL-211 | Active devices screen with logout of other devices | mobile | M12 | 1 | ATOL-209, ATOL-108 | User sees own devices and logs one out; that device is signed out on its next request. | A2 |
| ATOL-212 | Locations with PIN and aliases (Bangalore = Bengaluru), pg_trgm fuzzy search | api | M2 | 2.5 | ATOL-103 | Searching an alias returns the canonical location; duplicate alias rejected. | A3 |
| ATOL-213 | Routes, vehicle categories and types | api | M2 | 2 | ATOL-212 | A route requires both ends to exist; duplicate vehicle types ("32ft" vs "32 ft") flagged on create. | A3 |
| ATOL-214 | Clients with account owners, reason codes, holidays, working hours | api | M2 | 2 | ATOL-202 | Client owner must be a marketing employee; holidays feed the working-hours calendar API. | A3 |
| ATOL-215 | Excel import framework: upload, row validation, preview, error file download, approve to commit; export templates | api | M2 | 3.5 | ATOL-212 | A file with 3 bad rows in 100 returns an error file with row numbers and reasons; commit is transactional; import is audited. | A4 |
| ATOL-216 | Masters screens: locations, routes, vehicle types, clients, reason codes, holidays | web | M2 | 4 | ATOL-213, ATOL-214, ATOL-106 | Admin can add, edit and deactivate every master; list search and filter work; Hindi labels shown. | A3 |
| ATOL-217 | Import wizard: upload, validation preview, error file, approve, history | web | M2 | 4 | ATOL-215, ATOL-106 | Admin uploads a masters Excel, reviews errors, fixes and re-uploads, approves; history lists each run with counts. | A4 |
| ATOL-218 | PIN table load (India Post dataset) and lookup endpoint | api | M22 | 2 | ATOL-212 | A PIN returns city/district/state in under 100 ms; unknown PIN returns a clear code. | A18 |
| ATOL-219 | PIN auto-fill component on location, branch and client forms | web | M22 | 1 | ATOL-218, ATOL-106 | Typing a valid PIN fills city, district and state. | A18 |
| ATOL-220 | Settings service: timers, matching limits, working hours; cached in Redis; audited | api | M16 | 2 | ATOL-103 | Changing a timer value applies without release within 1 minute; each change has an audit row. | A9 |
| ATOL-221 | Settings screens for timers, limits and working hours | web | M16 | 2 | ATOL-220, ATOL-105 | Admin edits a timer; validation prevents values outside the allowed range. | A9 |
| ATOL-222 | Remote config and minimum-version check on app start | mobile | M16 | 1 | ATOL-223 | An app below minimum version shows a blocking update screen; config falls back to last known values offline. | A14 |
| ATOL-223 | App version header handling, force-update rule, device push-token registration endpoints | api | M21 | 2 | ATOL-103 | X-App-Version below the minimum returns UPGRADE_REQUIRED; push token stored per device. | A14 |
| ATOL-224 | Shared Flutter components and flavor configuration (BigButton, StatusChip, RateCell, error and empty states) | mobile | M21 | 3 | ATOL-107, ATOL-007, ATOL-020 | Components match Figma; text scales to 130% without overflow; works on a 4-inch low-end Android emulator. | A15 |
| ATOL-225 | drift (SQLite) offline cache and outbox skeleton (queued write with idempotency key) | mobile | M21 | 4 | ATOL-108, ATOL-021 | A write made offline is stored in the outbox and survives app restart; model supports retry state. | A15 |
| ATOL-226 | Production VPS ordered in ATOL name and hardened (SSH keys, UFW, fail2ban, timezone); DNS and SSL for app.<domain> | devops | F0 | 1.8 | ATOL-005 | Hardening checklist ticked; HTTPS works with auto-renew; aaPanel port restricted. | A24 |
| ATOL-227 | Backup scripts: nightly encrypted pg_dump and files to local disk and office NAS; restore script | devops | F0 | 1 | ATOL-226 | Backup file created and copied; restore on staging succeeds and passes a row-count check. | A24 |
| ATOL-228 | Permission test matrix (role x endpoint x scope) and import validation tests | qa | M12 | 5 | ATOL-207, ATOL-215 | Matrix automated and run in CI; all confidential-field cases pass. | A2 |
| ATOL-229 | First regression suite skeleton and test-data seed (org, masters, roles) | qa | F0 | 2 | ATOL-215 | Seed loads in under 2 minutes; regression suite runs nightly in CI. | A24 |
| ATOL-230 | Screens: org and masters admin, import wizard, role matrix | design | M1 | 3 | ATOL-112 | Screens approved by PM and ATOL coordinator before story start. | A1 |
| ATOL-231 | Data dry run 1 (week 4): masters 1-9 imported on staging from ATOL files; reconciliation report | data | M2 | 1.5 | ATOL-215, ATOL-008 | Rejected rows below 5%; counts reconciled; error files returned to ATOL. | A4 |
| ATOL-232 | Meta verification follow-up; WhatsApp number decision (Q-15); Firebase project created in ATOL account (week 4) | pm | M17 | 0.5 | ATOL-114 | Verification status known; Firebase project exists. | A10 |

## S3 - Supply network, enquiries, placements (M2 milestone) (weeks 5-6)

**Goal:** Requirements can be posted and matched to supply; Foundation milestone (M2, week 6) delivered.

Tickets: 30. Estimate: 68.5 days (development 60, other 8.5).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-301 | Vendors (owner / broker / broker-cum-owner) with contacts, GST, WhatsApp number and consent | api | M5 | 2.5 | ATOL-215 | Mobile unique per vendor type; GST format validated; consent flag required before messaging. | A3 |
| ATOL-302 | Owner-broker links and vendor-route mapping (both ends and return route) | api | M5 | 2 | ATOL-301, ATOL-213 | A vendor maps to many routes; an owner can link to several brokers; an unknown route is rejected. | A7 |
| ATOL-303 | Vehicles, drivers and own fleet with availability | api | M5 | 2.5 | ATOL-301 | Registration unique and format-checked; own-fleet availability change is audited and visible to matching. | A3 |
| ATOL-304 | Matching engine: own fleet first, then owners, brokers, broker-cum-owner; filter by route ends, vehicle type, approved list; blacklist hook | api | M5 | 3 | ATOL-302, ATOL-303 | For a seeded placement the engine returns the expected ordered recipient list; own fleet always first; excluded vendors never appear. | A7 |
| ATOL-305 | Vendor, vehicle and driver master screens with route mapping | web | M5 | 3 | ATOL-302, ATOL-106 | Ops adds a broker with 5 routes and links an owner; list filters by route and type. | A3 |
| ATOL-306 | Own fleet availability screen | web | M5 | 2 | ATOL-303, ATOL-106 | Branch marks a vehicle unavailable for a date range; matching ignores it. | A3 |
| ATOL-307 | Team app: own fleet availability update | mobile | M5 | 1 | ATOL-303, ATOL-224 | Branch executive toggles availability in under 3 taps. | A3 |
| ATOL-308 | Enquiries: single, multiple, large/RFQ, contractual; lifecycle (draft, schedule, edit, extend, pause, cancel, close, reopen, convert to placement) | api | M3 | 4 | ATOL-214, ATOL-207 | Each transition allowed only from valid states; convert creates a linked placement; every change audited. | A5 |
| ATOL-309 | Distribution rules: RFQ and contractual are internal-only; branch visibility | api | M3 | 1.5 | ATOL-308 | An RFQ is visible only to branches in scope and never to brokers. | A5 |
| ATOL-310 | Rate sent to client and rate-not-updated flag with timer | api | M3 | 2.5 | ATOL-308, ATOL-220 | Marking rate sent records time and user; an enquiry beyond the limit gets the flag and appears in the funnel. | A5 |
| ATOL-311 | Enquiry post and list screens (all four types) | web | M3 | 3.5 | ATOL-308, ATOL-106 | Marketing posts an RFQ in under 2 minutes; list filters by status, branch, client. | A5 |
| ATOL-312 | Enquiry lifecycle actions and rate-sent UI | web | M3 | 2.5 | ATOL-310 | Pause, extend, close and reopen work with reason codes; rate-not-updated badge shows. | A5 |
| ATOL-313 | Team app: enquiry list and quick post | mobile | M3 | 3 | ATOL-308, ATOL-224 | Executive posts a single enquiry from the phone; list syncs. | A5 |
| ATOL-314 | Placement: multi-vehicle, multi-broker, partial fulfilment; status model | api | M4 | 3 | ATOL-308, ATOL-304 | A placement for 5 vehicles can be filled 3 now and 2 later; status derived correctly. | A6 |
| ATOL-315 | Allocation lines with source tracking (own fleet / owner / broker / direct) | api | M4 | 2.5 | ATOL-314 | Each line stores source, vendor, rate (confidential) and vehicle; lines reconcile to the placement. | A6 |
| ATOL-316 | Vehicle and driver capture; outcomes (completed, failed, lost) with reason codes | api | M4 | 2.5 | ATOL-315 | Confirmation blocked without vehicle and driver if rule is on (Q-07); failed placement requires a reason. | A6 |
| ATOL-317 | Post placement one-screen form with recipient review | web | M4 | 4 | ATOL-314, ATOL-304 | Ops posts a 2-vehicle placement; recipient list visible before send; recipients can be removed. | A6 |
| ATOL-318 | Allocation and outcome screens | web | M4 | 2 | ATOL-315, ATOL-316 | User allocates lines and sets outcome; confidential rate hidden for roles without access. | A6 |
| ATOL-319 | Partner app: requirement list and detail | mobile | M4 | 2 | ATOL-314, ATOL-224 | Broker sees requirements for his routes in Hindi or English; list loads in under 2 seconds on 4G. | A6 |
| ATOL-320 | Team app: my requirements list | mobile | M4 | 1 | ATOL-314, ATOL-224 | Executive sees own branch requirements with status chips. | A6 |
| ATOL-321 | Messaging queue (BullMQ) with provider abstraction and push (FCM) sender; retries and rate limits | api | M8 | 3 | ATOL-223 | Posting a requirement enqueues messages; the first message leaves within 10 seconds under test load; failed sends retry with backoff. | A10 |
| ATOL-322 | Audit log query API (filters by entity, actor, date) | api | M14 | 1 | ATOL-109 | Admin queries who changed a rate; a non-admin gets 403. | A13 |
| ATOL-323 | Audit log viewer with diff display | web | M14 | 2 | ATOL-322 | Diff shows old and new values; export to Excel; respects confidential fields. | A13 |
| ATOL-324 | Push notifications: FCM + APNs registration, foreground/background handling, deep links | mobile | M21 | 3 | ATOL-321, ATOL-223 | A push opens the correct requirement; permission prompt explained in Hindi and English. | A10 |
| ATOL-325 | PIN auto-fill component in forms | mobile | M22 | 1 | ATOL-218, ATOL-224 | PIN fills the city from the cached table, also offline. | A18 |
| ATOL-326 | WhatsApp Cloud API app and webhook on staging; EN/HI utility template drafts submitted | devops | M17 | 1 | ATOL-232 | Test number sends a template to a test phone; webhook receives delivery status; templates submitted. | A10 |
| ATOL-327 | Matching rules test cases (own fleet first, both route ends, return route, blacklist, unavailable) | qa | M5 | 3 | ATOL-304 | Automated cases cover all rules; mismatches raise defects. | A7 |
| ATOL-328 | Screens: enquiry, placement, vendor and own fleet, partner requirement list | design | M3 | 3 | ATOL-230 | Approved before story start. | A5 |
| ATOL-329 | M2 Foundation milestone pack (week 6): login, roles, organisation, masters, Excel import on staging | pm | M2 | 1 | ATOL-217, ATOL-210, ATOL-204 | Demo given; ATOL review started within 3 Business Days; milestone acceptance recorded. | A24 |
| ATOL-330 | Confirm Phase 3 status (week 6): existing-software provider, API docs and contact | pm | M15 | 0.5 | - | Decision recorded: API available or file-based fallback per Clause 4.24. | A23 |

## S4 - Quotes, escalation, WhatsApp centre (weeks 7-8)

**Goal:** End to end: post, notify, quote, compare, confirm, with escalation and WhatsApp centre.

Tickets: 37. Estimate: 90.5 days (development 74.5, other 16).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-401 | Quote submit, edit, withdraw with sources (app, staff-assisted, WhatsApp reply); on_behalf_of and entered_by | api | M6 | 3 | ATOL-314 | Staff enters a phoned rate on behalf of a broker with source recorded; broker edits own quote until the deadline. | A8 |
| ATOL-402 | Quote revisions history and deadlines | api | M6 | 1.5 | ATOL-401 | Every revision kept with timestamp; a quote after the deadline is rejected with QUOTE_DEADLINE_PASSED. | A8 |
| ATOL-403 | Excel quote import | api | M6 | 1.5 | ATOL-401, ATOL-215 | Sheet with 20 quotes imported with an error file for unmatched vendors. | A8 |
| ATOL-404 | Comparison grid endpoint with benchmarks attached at write time; socket event on new quote | api | M6 | 1.5 | ATOL-411, ATOL-104 | Grid returns quotes sorted by rate with last and average benchmarks; a new quote reaches open grids in under 5 seconds. | A8 |
| ATOL-405 | Quote comparison grid with live updates and benchmark columns | web | M6 | 3 | ATOL-404 | Marketing sees a new quote appear without refresh; benchmark and variance visible; confidential columns by role. | A8 |
| ATOL-406 | Assisted quote entry (phone, WhatsApp copy) and Excel quote upload | web | M6 | 3 | ATOL-401, ATOL-403 | Ops enters a phoned rate in under 30 seconds; upload shows row errors. | A8 |
| ATOL-407 | Quote confirm action, revision timeline and comparison export | web | M6 | 1 | ATOL-405 | Confirming a quote writes the allocation line; timeline shows revisions. | A8 |
| ATOL-408 | Partner app: one-screen quote with last-rate hint and offline save | mobile | M6 | 3 | ATOL-401, ATOL-225 | Broker quotes in one screen; on a weak network the quote is saved and sent later. | A8 |
| ATOL-409 | Partner app: edit/withdraw quote and My quotes list | mobile | M6 | 2 | ATOL-408 | Quote editable until the deadline; status shown. | A8 |
| ATOL-410 | Team app: assisted quote entry | mobile | M6 | 1 | ATOL-401, ATOL-224 | Executive enters a phoned quote from mobile. | A8 |
| ATOL-411 | Rate benchmarks: last, month-to-date, 1/3/6/12-month averages, variance, sample size (completed placements only) | api | M9 | 2.5 | ATOL-316 | Benchmarks match seeded data to the rupee; sample size shown; no data returns an explicit empty state. | A11 |
| ATOL-412 | Benchmark display on quote grid and rate history screen | web | M9 | 2 | ATOL-411 | Last and average rate visible on each quote; history filters by route and vehicle type. | A11 |
| ATOL-413 | Tasks: model, assignment with backup, acknowledgement | api | M7 | 3 | ATOL-202, ATOL-314 | Posting a placement creates a task for executive and backup; acknowledge stops the ack timer. | A9 |
| ATOL-414 | Timers on BullMQ delayed jobs using working hours and holidays; pause and resume | api | M7 | 3 | ATOL-413, ATOL-220 | A 30-minute timer set at 17:50 runs into the next working day; fake-clock test verifies. | A9 |
| ATOL-415 | Escalation chain: executive + backup, Branch Manager, RM, Zonal Head, GM/VP; skip off or vacant levels | api | M7 | 2.5 | ATOL-414, ATOL-202 | A missed timer escalates one step at a time; an off level is skipped; every step is audited and notified. | A9 |
| ATOL-416 | Reassignment, task pause and manual escalation | api | M7 | 1.5 | ATOL-415 | Branch Manager reassigns; history retained. | A9 |
| ATOL-417 | Task views, escalation view, reassignment | web | M7 | 4 | ATOL-415 | BM sees overdue tasks of the team in red; reassigns in two clicks. | A9 |
| ATOL-418 | Team app: tasks list and acknowledge | mobile | M7 | 3 | ATOL-413, ATOL-324 | Executive acknowledges from a push; overdue tasks highlighted. | A9 |
| ATOL-419 | Blacklist for vendor, owner, vehicle, driver with approval, reason and reinstatement; hooks in matching and quote acceptance | api | M11 | 3 | ATOL-304 | A blacklisted driver is excluded from matching and cannot be accepted; reinstatement needs approval. | A12 |
| ATOL-420 | Blacklist request, approval and reinstatement screens | web | M11 | 2 | ATOL-419 | BM requests; Zonal Head approves; list shows reason and history. | A12 |
| ATOL-421 | WhatsApp Cloud API client: EN/HI template send, consent and opt-out handling, cost log | api | M17 | 3 | ATOL-321, ATOL-326 | Template sent to a consenting vendor; opted-out vendor skipped; one cost row per message. | A10 |
| ATOL-422 | Webhooks: signature verification, delivery status, inbound messages (respond 200 fast, process in job) | api | M17 | 2.5 | ATOL-421 | Invalid signature rejected; status updates visible within 5 seconds; inbound stored. | A10 |
| ATOL-423 | WhatsApp Flows one-tap quote endpoint (encrypted payload) | api | M17 | 3 | ATOL-422, ATOL-401 | Broker submits a quote inside WhatsApp; it appears on the grid with source WHATSAPP_FLOW. | A10 |
| ATOL-424 | Shared inbox API: conversations, assignment, quick replies, link to vendor and requirement | api | M17 | 2 | ATOL-422 | Reply from the inbox sends within the 24h session or as a template; conversation linked to the requirement. | A10 |
| ATOL-425 | Quality rating, message cost and budget alert | api | M17 | 1.5 | ATOL-421 | Budget threshold alert reaches admin; cost per branch visible. | A10 |
| ATOL-426 | WhatsApp shared inbox UI | web | M17 | 4 | ATOL-424 | Staff assign a conversation, reply and link it to a requirement. | A10 |
| ATOL-427 | Template admin screen (EN/HI) with approval status | web | M17 | 2 | ATOL-421 | Admin sees template state from Meta; an unapproved template cannot be sent. | A10 |
| ATOL-428 | Team app: WhatsApp conversations and reply | mobile | M17 | 3 | ATOL-424, ATOL-224 | Executive replies from the phone; assigned conversations listed. | A10 |
| ATOL-429 | Delivery and cost logs; notification inbox API | api | M8 | 3 | ATOL-321 | Admin lists cost per branch per month; inbox marks items read. | A10 |
| ATOL-430 | Notification inbox and desktop alert hooks | web | M8 | 1.5 | ATOL-429 | A new notification appears within 5 seconds; mark all read. | A10 |
| ATOL-431 | Notification inbox with deep links | mobile | M8 | 2 | ATOL-429, ATOL-324 | Tapping an item opens the target screen. | A10 |
| ATOL-432 | Bull Board (admin only) and k6 load-test scripts drafted | devops | F0 | 1 | ATOL-321 | Queue dashboard reachable by admin only; k6 script for post-requirement runs against staging. | A24 |
| ATOL-433 | Playwright set-up and first critical flow (post placement to confirm) | qa | F0 | 3 | ATOL-405 | Flow runs nightly on staging with trace on failure. | A24 |
| ATOL-434 | End-to-end flow tests; timer and escalation scenarios with fake clocks | qa | M7 | 7 | ATOL-415, ATOL-404 | Scenarios from docs/process/04-test-strategy.md run green; escalation tests cover off-level skip. | A9 |
| ATOL-435 | WhatsApp sandbox tests (template, status, Flow, inbound) | qa | M17 | 2 | ATOL-423 | All cases pass on the test number. | A10 |
| ATOL-436 | Screens: quote grid, WhatsApp inbox, escalation views, partner quote | design | M6 | 2.5 | ATOL-328 | Approved before story start. | A8 |
| ATOL-437 | Utility templates EN/HI approved by Meta; core-flow defect review (sprint exit: no Critical/High open) | pm | M17 | 0.5 | ATOL-326 | Templates in APPROVED state; defect list reviewed at demo. | A10 |

## S5 - Apps, email, analytics; Phase 2 starts (weeks 9-10)

**Goal:** Management app and email management working; core dashboards and vendor finder; Phase 2 analytics underway.

Tickets: 41. Estimate: 98.2 days (development 84, other 14.2).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-501 | Zoho Mail OAuth (zoho.in) and mailbox sync with threading; IMAP/SMTP fallback | api | M18 | 3.5 | ATOL-220, ATOL-534 | Test mailbox mail appears as a thread within 2 minutes; token refresh works; fallback switch documented. | A16 |
| ATOL-502 | Thread owners, assignment, internal notes | api | M18 | 2.5 | ATOL-501, ATOL-413 | A thread assigned to an executive creates a task; ownership change audited. | A16 |
| ATOL-503 | Reply SLA timers and escalation | api | M18 | 2.5 | ATOL-502, ATOL-415 | An email unanswered for 4 hours escalates to the GM per configuration. | A16 |
| ATOL-504 | Daily summary and email scorecard | api | M18 | 2 | ATOL-503 | Summary email lists unanswered mails and SLA breaches; scorecard per owner computed nightly. | A16 |
| ATOL-505 | Create enquiry from email (extraction with review) | api | M18 | 1.5 | ATOL-502, ATOL-308 | One click creates a draft enquiry pre-filled from the email; user confirms. | A16 |
| ATOL-506 | Email shared inbox: threads, assignment, filters | web | M18 | 3.5 | ATOL-502 | Staff see own and team threads; SLA badge visible. | A16 |
| ATOL-507 | Reply composer with AI draft approval and send | web | M18 | 2.5 | ATOL-506, ATOL-511 | Manager approves an AI-drafted reply and sends it from the ATOL mailbox. | A16 |
| ATOL-508 | Email SLA dashboard and scorecard view | web | M18 | 2 | ATOL-504 | GM sees emails unanswered for 4 hours by owner. | A16 |
| ATOL-509 | Management app: unanswered emails and red items | mobile | M18 | 2 | ATOL-503, ATOL-224 | Tapping an item opens the thread summary. | A16 |
| ATOL-510 | AI adapter (Gemini default, OpenAI, xAI), PII masking, monthly budget guard, usage log | api | M19 | 3.5 | ATOL-220, ATOL-535 | Switching provider in settings changes the next call; a masked prompt contains no phone or name; exhausted budget returns the fallback. | A17 |
| ATOL-511 | Email triage, enquiry extraction prompts and draft replies | api | M19 | 3 | ATOL-510, ATOL-501 | Sample ATOL emails classified with at least 90% agreement with QA labels; drafts never auto-send. | A17 |
| ATOL-512 | Translation (EN/HI) and daily briefing | api | M19 | 2.5 | ATOL-510 | Hindi translation of a message returned in under 5 seconds; briefing generated for the MD by 08:00. | A17 |
| ATOL-513 | AI usage and budget admin screen, briefing widget, translate action | web | M19 | 4 | ATOL-510 | Admin sets the monthly limit and sees usage; briefing card on dashboard. | A17 |
| ATOL-514 | Management app daily briefing card and Hindi translate on messages | mobile | M19 | 3 | ATOL-512 | Briefing shown after login; translate toggle works. | A17 |
| ATOL-515 | Role dashboards and enquiry/placement funnels with targets | api | M13 | 4 | ATOL-310, ATOL-316, ATOL-404 | CMO sees the funnel by branch; figures reconcile with seeded data. | A13 |
| ATOL-516 | Registers (enquiry, placement, failed placement, lost business, quote) and Excel/CSV exports | api | M13 | 2.5 | ATOL-515 | Exports exclude confidential fields for restricted roles. | A13 |
| ATOL-517 | Role dashboards and funnel charts (ECharts) | web | M13 | 4 | ATOL-515 | Dashboards load under 2 seconds; drill from funnel to register. | A13 |
| ATOL-518 | Registers with filters and export | web | M13 | 2.5 | ATOL-516 | A filtered register exports to Excel. | A13 |
| ATOL-519 | Management app: KPIs and red items | mobile | M13 | 2 | ATOL-515 | MD sees funnel summary and red items on one screen. | A13 |
| ATOL-520 | Analytics aggregates and materialized views with refresh jobs | api | M20 | 3 | ATOL-411 | Aggregate refresh completes within 5 minutes on seeded 24 months of data. | A18 |
| ATOL-521 | Vendor finder: lowest, average and last rate per route and vehicle type with one-tap contact | api | M20 | 3 | ATOL-520, ATOL-302 | For a route the finder lists past vendors ranked by lowest rate with last rate and phone. | A18 |
| ATOL-522 | Vendor finder screen | web | M20 | 3 | ATOL-521 | Ops finds the cheapest past vendor in under 30 seconds and calls from the screen. | A18 |
| ATOL-523 | Team app: vendor finder with one-tap call and WhatsApp | mobile | M20 | 3 | ATOL-521 | Executive finds and calls a vendor from the phone. | A18 |
| ATOL-524 | Channel and AI settings and budgets in the config module | api | M16 | 2 | ATOL-220 | Admin sets WhatsApp and AI budgets; limits enforced. | A17 |
| ATOL-525 | Channel, AI and budget settings screens | web | M16 | 1 | ATOL-524 | Admin changes limits without a release. | A17 |
| ATOL-526 | Phase 3 design: placement token model, sync contract, file-based fallback decision (due week 10) | api | M15 | 1 | ATOL-330 | Decision and design note recorded as an ADR; ATOL informed per Clause 4.24. | A23 |
| ATOL-527 | Communication cost per branch per month report | web | M8 | 1.5 | ATOL-429, ATOL-425 | Admin sees cost per branch and channel for any month. | A10 |
| ATOL-528 | Electron shell: main/preload, contextIsolation, loads web build, secure defaults | desktop | M21 | 2 | ATOL-105 | App opens the web build; Node integration disabled; external links open in the browser. | A14 |
| ATOL-529 | Native notifications and tray for task and quote alerts | desktop | M21 | 1 | ATOL-528, ATOL-430 | An alert shows even when the window is minimised; click focuses the item. | A14 |
| ATOL-530 | electron-updater auto-update channel (staging and stable) | desktop | M21 | 1.5 | ATOL-528 | Installing 1.0.0 updates to 1.0.1 from the channel without admin rights. | A14 |
| ATOL-531 | Voice input (speech-to-text) for rates and notes, EN/HI | mobile | M21 | 3 | ATOL-224 | A spoken rate fills the field; user can edit. | A15 |
| ATOL-532 | Offline outbox complete: idempotent retry, status chips, conflict handling | mobile | M21 | 3 | ATOL-225, ATOL-408 | An airplane-mode quote sends on reconnect exactly once. | A15 |
| ATOL-533 | iOS and Android signed builds; Play internal testing and TestFlight pipeline | mobile | M21 | 3 | ATOL-536 | Each flavor reaches testers via Play internal testing and TestFlight from a CI tag. | A14 |
| ATOL-534 | Zoho Mail API client approval and mailbox list (Q-25) from ATOL | pm | M18 | 0.5 | ATOL-009 | Client ID/secret issued; mailbox list agreed. | A16 |
| ATOL-535 | AI provider keys and consent decision (Q-26) | pm | M19 | 0.5 | ATOL-009 | Keys stored on the server; consent recorded in the decision log. | A17 |
| ATOL-536 | Apple Developer (organisation) and Google Play Console accounts active (needed week 6) | pm | M21 | 0.5 | ATOL-009 | Both consoles accessible to Splicity as admin. | A14 |
| ATOL-537 | Production stack installed (Nginx, PostgreSQL 16, Redis 7, PM2); staging-to-production deploy rehearsal | devops | F0 | 2.2 | ATOL-226 | Rehearsal deploy and rollback timed under 5 minutes. | A24 |
| ATOL-538 | Email/AI test set from sample ATOL emails | qa | M19 | 3 | ATOL-511 | Labelled set of 100 emails; accuracy report. | A16 |
| ATOL-539 | Dashboard figures reconciled against seeded data | qa | M13 | 3 | ATOL-515 | All KPIs match hand-calculated values. | A13 |
| ATOL-540 | Screens: email inbox and draft approval, dashboards, management app | design | M18 | 3 | ATOL-436 | Approved before story start. | A16 |
| ATOL-541 | Data dry run 2 (week 10): full set including history; reconcile counts | data | M2 | 1.5 | ATOL-231, ATOL-303 | Reject rate under 3%; reconciliation report signed by the ATOL coordinator. | A4 |

## S6 - Phase 2 completion and Phase 3 build (weeks 11-12)

**Goal:** All features code-complete (Phase 1, 2, 3); stores submitted; feature freeze end of week 12.

Tickets: 48. Estimate: 104.5 days (development 80.5, other 24).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-601 | Scorecards: employee, branch and vendor scores (nightly job + on-demand) | api | M10 | 3 | ATOL-415, ATOL-411 | Score formula documented; seeded data produces the expected ranks. | A20 |
| ATOL-602 | League tables and inactive-broker review list | api | M10 | 2 | ATOL-601 | Inactive brokers (no quote in N days) listed; table respects data scope. | A20 |
| ATOL-603 | Scorecards and league table screens | web | M10 | 3 | ATOL-602 | MD sees the branch league table; drill to a branch scorecard. | A20 |
| ATOL-604 | Partner app: own scorecard | mobile | M10 | 1 | ATOL-601 | Broker sees own rank and quote speed. | A20 |
| ATOL-605 | Seasonal, regional, broker and branch rate analysis; exceptions list | api | M9 | 2 | ATOL-520 | Analysis for a route matches seeded months; exceptions flag rates beyond 2 standard deviations. | A19 |
| ATOL-606 | Rate analysis screens | web | M9 | 3 | ATOL-605 | Marketing views seasonal and regional charts. | A19 |
| ATOL-607 | Scheduled reports (job + email delivery) | api | M13 | 1.5 | ATOL-516, ATOL-429 | Weekly report delivered to named roles on schedule. | A21 |
| ATOL-608 | Scheduled report configuration UI | web | M13 | 1.5 | ATOL-607 | Admin creates a schedule with recipients. | A21 |
| ATOL-609 | Drill-down (company to branch to executive) and period comparison | api | M20 | 2 | ATOL-520 | Drill totals reconcile at every level. | A19 |
| ATOL-610 | Heatmaps and trend alerts | api | M20 | 2 | ATOL-609 | A trend alert fires when a route average moves beyond the threshold. | A19 |
| ATOL-611 | Drill-down analytics screens | web | M20 | 3 | ATOL-609 | User drills from zone to branch in 3 clicks. | A19 |
| ATOL-612 | Heatmaps (ECharts) | web | M20 | 2 | ATOL-610 | Route-by-month heatmap renders 24 months in under 2 seconds. | A19 |
| ATOL-613 | Period comparison and trend alert settings | web | M20 | 2 | ATOL-610 | Two periods compared side by side. | A19 |
| ATOL-614 | Announcements (EN/HI) with read receipts; help-video and guided-tour content API | api | M23 | 2 | ATOL-429 | MD posts an announcement in Hindi to all brokers; read count visible. | A15 |
| ATOL-615 | Client feedback after placement and vendor leaderboard | api | M23 | 2 | ATOL-601 | Feedback feeds the scorecard; leaderboard ranks brokers. | A22 |
| ATOL-616 | Document store (signed URLs) and follow-up calendar | api | M23 | 2 | ATOL-207 | A document is visible only to permitted roles; follow-up reminder fires. | A22 |
| ATOL-617 | Announcements, help videos and guided tour | web | M23 | 2 | ATOL-614 | Tour runs on first login; videos linked from each screen. | A15 |
| ATOL-618 | Feedback, leaderboard, document store and follow-up calendar screens | web | M23 | 2 | ATOL-615, ATOL-616 | Users upload, find and share documents within scope. | A22 |
| ATOL-619 | Announcements inbox, help videos and guided tour in all three apps | mobile | M23 | 3 | ATOL-614, ATOL-224 | Partner sees an announcement in Hindi; tour skippable. | A15 |
| ATOL-620 | WhatsApp rate reading and quote check (flag rates far from benchmark) | api | M19 | 2 | ATOL-510, ATOL-422, ATOL-411 | A WhatsApp reply "rate 42000 loading extra" becomes a draft quote needing human confirmation; an outlier is flagged. | A17 |
| ATOL-621 | AI P2 extras: vendor suggestions, plain-language questions, promise tracking, rate trend outlook | api | M19 | 1 | ATOL-510, ATOL-520 | Each feature behind a feature flag and the budget guard; limitations documented. | A22 |
| ATOL-622 | SMS fallback via MSG91 (DLT templates) and WhatsApp-failure fallback rule | api | M8 | 2 | ATOL-425, ATOL-636 | A failed critical WhatsApp alert falls back to SMS once; cost logged. | A21 |
| ATOL-623 | One-time WhatsApp quote link (no app required) | api | M6 | 1.5 | ATOL-401, ATOL-421 | Link works once, expires at the deadline, records source LINK. | A21 |
| ATOL-624 | Placement token issue and validation endpoints (token-secured REST) | api | M15 | 3 | ATOL-316, ATOL-526 | A legacy test accepts an entry only with a valid token; an invalid token is rejected and logged. | A23 |
| ATOL-625 | Data sync with logs and retries (API route) or scheduled file exchange | api | M15 | 3 | ATOL-624 | Sync runs on schedule; failure retries 3 times then alerts the admin. | A23 |
| ATOL-626 | Outstanding display feed and sync status | api | M15 | 1.5 | ATOL-625 | Outstanding shows read-only; stale flag when sync is older than 24 hours. | A23 |
| ATOL-627 | File-based exchange fallback (Clause 4.24) | api | M15 | 1.5 | ATOL-526 | CSV exchange round trip validated against a legacy sample. | A23 |
| ATOL-628 | Sync log viewer and outstanding display | web | M15 | 2 | ATOL-625 | Admin retries a failed sync item. | A23 |
| ATOL-629 | Google Maps route distance with cache | api | M22 | 2 | ATOL-213, ATOL-637 | Distance cached per route; cost stays within the free credit in testing. | A18 |
| ATOL-630 | Map view of vendors and requirements | web | M22 | 2 | ATOL-629 | Map loads with markers and filters. | A22 |
| ATOL-631 | Map view of placements in Team app | mobile | M22 | 1 | ATOL-629 | Executive sees nearby own fleet and vendors. | A22 |
| ATOL-632 | Hindi review and accessibility pass across all three apps (text scale, contrast, large touch targets) | mobile | M16 | 1 | ATOL-224 | Reviewer signs off Hindi on key screens; no overflow at 130% text. | A15 |
| ATOL-633 | Historical rate import (12-24 months) with route/vendor resolution | api | M9 | 1.5 | ATOL-215 | Imported history visible in benchmarks; unresolved rows listed. | A22 |
| ATOL-634 | Signed Windows installer (OV certificate) and release pipeline | desktop | M21 | 1.5 | ATOL-530, ATOL-638 | Installer shows the publisher name; signature verifies with signtool; update channel serves it. | A14 |
| ATOL-635 | Store listings (EN/HI), screenshots, privacy forms; Play and App Store submissions for all three apps | mobile | M21 | 3 | ATOL-533 | All three apps submitted to both stores. | A14 |
| ATOL-636 | MSG91 DLT entity and templates approved (needed week 10) | pm | M8 | 0.5 | ATOL-009 | DLT header and OTP template approved. | A21 |
| ATOL-637 | Google Cloud billing account and Maps key provided by ATOL | pm | M22 | 0.5 | ATOL-009 | Key restricted by app and API. | A18 |
| ATOL-638 | Windows code-signing certificate validated and delivered | pm | M21 | 0.5 | ATOL-009 | Certificate available to CI. | A14 |
| ATOL-639 | Load test (k6) on production-sized staging; security hardening checklist | devops | F0 | 2.5 | ATOL-432, ATOL-537 | Targets in docs/process/04-test-strategy.md met or defects raised; hardening checklist ticked. | A24 |
| ATOL-640 | Full regression (web, desktop, API) | qa | F0 | 5 | ATOL-518 | No open Critical; Highs have fix dates. | A24 |
| ATOL-641 | Permission and IDOR suite across all :id routes; ZAP baseline | qa | M12 | 4 | ATOL-207 | Zero IDOR findings; ZAP baseline clean of High. | A2 |
| ATOL-642 | Device matrix (low-end Android, iPhone) manual pass for the three apps | qa | M21 | 3 | ATOL-635 | Matrix results filed; blockers raised. | A14 |
| ATOL-643 | Screens: analytics, map, scorecards; Hindi typography review | design | M20 | 2.5 | ATOL-540 | Approved before story start. | A19 |
| ATOL-644 | Data dry run 3 (week 12): cutover rehearsal with timings | data | M2 | 1.5 | ATOL-541 | Rehearsal completed within the planned window; reject rate under 2%. | A4 |
| ATOL-645 | Write about 60 UAT scenario scripts in Hindi and English from the UAT catalogue | qa | F0 | 4 | ATOL-640 | Scripts reviewed with ATOL coordinator; users assigned. | A24 |
| ATOL-646 | Stabilisation and regression fixes (buffer) | api | F0 | 4 | ATOL-640 | Defects from regression closed. | A24 |
| ATOL-647 | Stabilisation and regression fixes (buffer) | web | F0 | 4 | ATOL-640 | Defects from regression closed. | A24 |
| ATOL-648 | Stabilisation and device-matrix fixes (buffer) | mobile | F0 | 2 | ATOL-642 | Device-matrix defects closed. | A24 |

## S7 - Hardening and UAT (M3 milestone) (weeks 13-14)

**Goal:** UAT round 1 with ATOL users; defects fixed; Workflows and apps milestone (M3, week 13) delivered.

Tickets: 12. Estimate: 50.2 days (development 28, other 22.2).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-701 | UAT round 1 defect fixes (buffer) | api | F0 | 10 | ATOL-645 | All Critical and High from UAT round 1 closed; fixes verified by QA. | A24 |
| ATOL-702 | Performance tuning: indexes, query plans, caching against k6 results (buffer) | api | F0 | 5 | ATOL-639 | Post under 2 s, quote on screen under 5 s, first message out under 10 s. | A24 |
| ATOL-703 | UAT round 1 defect and UX fixes (buffer) | web | F0 | 8 | ATOL-645 | All Critical and High UI defects closed. | A24 |
| ATOL-704 | UAT defect fixes, store review responses, production builds (buffer) | mobile | F0 | 5 | ATOL-635 | Apps approved in stores; production builds tagged. | A14 |
| ATOL-705 | Production final configuration, restore test, monitoring alerts | devops | F0 | 1.7 | ATOL-537 | Restore test passes; alerts fire on disk, RAM and queue failures. | A24 |
| ATOL-706 | Runbooks: deploy, rollback, backup/restore, certificate renewal, WhatsApp template update, add a branch | devops | F0 | 1 | ATOL-705 | Runbooks in docs/runbooks reviewed by a second person. | A24 |
| ATOL-707 | UAT support and daily defect triage | qa | F0 | 8 | ATOL-645 | Daily triage held; one consolidated defect list per round. | A24 |
| ATOL-708 | Regression after each fix batch | qa | F0 | 4 | ATOL-701 | Regression green before each staging promotion. | A24 |
| ATOL-709 | Training material and Hindi/English help videos (about 15 videos, guides per role) | training | M23 | 3 | ATOL-617 | Videos recorded and linked in apps; guides per role (4-8 pages) in English and Hindi. | A24 |
| ATOL-710 | UAT round 1 with ATOL users (weeks 13-14); consolidated defect list | pm | F0 | 2 | ATOL-645, ATOL-644 | All scripts executed; consolidated defect list issued within 2 Business Days. | A24 |
| ATOL-711 | M3 Workflows and apps milestone pack (week 13) | pm | F0 | 1 | ATOL-710 | Acceptance review started; milestone acceptance recorded. | A24 |
| ATOL-712 | UX fixes from UAT round 1 | design | F0 | 1.5 | ATOL-710 | Approved changes handed to developers. | A15 |

## S8 - Pilot and go-live (M4 milestone) (weeks 15-16)

**Goal:** Pilot at head office and 2-3 branches live; handover; Go-Live milestone (M4, week 16).

Tickets: 10. Estimate: 32.5 days (development 17, other 15.5).

| ID | Title | Area | Module | Est (d) | Depends on | Acceptance criteria | Annex A |
|---|---|---|---|---|---|---|---|
| ATOL-801 | Final data load, go-live and hypercare readiness fixes (buffer) | api | F0 | 8 | ATOL-701 | Production data loaded and reconciled; no open Critical. | A24 |
| ATOL-802 | Go-live fixes; desktop installer rolled to pilot PCs (buffer) | web | F0 | 6 | ATOL-703 | Installer on all pilot PCs; defects closed. | A14 |
| ATOL-803 | Go-live fixes; broker onboarding support at pilot branches (buffer) | mobile | F0 | 3 | ATOL-704 | Apps live in both stores; pilot brokers can log in. | A14 |
| ATOL-804 | Cutover runbook execution, production monitoring, backup verification, rollback rehearsal | devops | F0 | 2 | ATOL-706 | T-7 to T+7 cutover steps completed; rollback rehearsed in under 5 minutes. | A24 |
| ATOL-805 | Production smoke tests | qa | F0 | 2 | ATOL-804 | Smoke checklist green in production. | A24 |
| ATOL-806 | UAT round 2 and UAT sign-off pack | qa | F0 | 2 | ATOL-710 | Written UAT sign-off by ATOL (email). | A24 |
| ATOL-807 | Training delivery: admins, management, RM/BM, marketing, operations, brokers at pilot branches | training | F0 | 4 | ATOL-709 | Attendance recorded; quick cards distributed. | A24 |
| ATOL-808 | Pilot go-live at head office and 2-3 branches; T+1, T+3, T+7 reviews | pm | F0 | 3 | ATOL-804, ATOL-806 | Go/no-go meeting held; day-1 review done; pilot KPIs captured. | A24 |
| ATOL-809 | Handover: source code, build scripts, deployment docs, credentials vault, runbooks | pm | F0 | 2 | ATOL-706 | Handover checklist signed by ATOL (Clause 15.1). | A24 |
| ATOL-810 | M4 Go-Live milestone acceptance; start hypercare and the 6-month support period | pm | F0 | 0.5 | ATOL-808, ATOL-809 | Milestone accepted; hypercare on-call roster published. | A24 |

## Totals and capacity

| Stream | Module tickets (d) | Foundation add-on (d) | Buffer tickets (d) | Total (d) | Capacity 16 wks (d) | Balance (d) |
|---|---|---|---|---|---|---|
| Backend | 183 | 0 | 27 | 210 | 140.8 | -69.2 |
| Web + desktop | 118 | 7.5 | 18 | 143.5 | 70.4 | -73.1 |
| Mobile | 67 | 6.5 | 10 | 83.5 | 123.2 | +39.7 |
| **All development** | | | | **437** | **334.4** | **-102.6** |

Non-development effort (outside developer capacity): devops 21.7 d, qa 62 d, design 23.5 d, pm 20 d, data 4.5 d, training 7 d.

Capacity = FTE-weeks x 5.5 days x 80% focus: backend 2 FTE x 16 weeks, web+desktop 1 FTE x 16 weeks, mobile 1 FTE weeks 1-4 then 2 FTE weeks 5-16. The Sprint 0 foundation add-on (shared UI and Flutter foundation tickets) was requested after the original estimate and overlaps part of F0 and M21 scope; trim the overlap at the first refinement. **The backlog exceeds capacity.** Mitigation options are in `06-raid-log.md` (R1).
