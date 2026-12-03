# 07 - Decision Log

Record every decision that changes behaviour, stack, scope, plan or standards. Architectural decisions also get an ADR in `docs/adr/NNN-title.md`. If code and docs disagree, raise it and log the outcome here. Client-facing commercial content stays outside this repo.

## Template

```
### D-nn - Title
- Date / week:
- Status: Proposed | Accepted | Superseded by D-nn
- Decided by:
- Context: why a decision was needed (link Q-xx, ticket, RAID item)
- Options considered:
- Decision:
- Consequences / affects (modules, tickets, docs):
- Review date (if any):
```

## Decisions already taken

| ID | Decision | Status | Decided by | Context and consequences |
|---|---|---|---|---|
| D-01 | **Stack:** NestJS modular monolith, Prisma, PostgreSQL 16, Redis 7 with BullMQ, Socket.IO; React + Vite + Ant Design 5 (web, desktop renderer); Electron; Flutter (3 flavors); pnpm + Turborepo; GitHub Actions | Accepted | Owner / tech lead | One team, TypeScript end to end except mobile; modular monolith over microservices for speed and ops simplicity. Any change needs an ADR. |
| D-02 | **Hosting on an aaPanel Linux VPS** in ATOL's name (Nginx, PM2, Let's Encrypt), production plus small staging VPS | Accepted | Owner / ATOL | No container skills needed on ATOL side; simple panel for ops. Single-server risk covered by backups and restore runbook (RAID R-14). |
| D-03 | **Backups are local only:** nightly encrypted dump to local disk plus copy to ATOL office NAS; no cloud storage | Accepted | Owner / ATOL | RPO 24 h, RTO 4 h; restore tested weekly on staging. |
| D-04 | **Email via ATOL's existing Zoho Mail** (Zoho Mail API with OAuth, IMAP/SMTP fallback) | Accepted | Owner / ATOL | Needs admin approval for API client (dependency D-11); mailbox list from Q-25. |
| D-05 | **WhatsApp Cloud API directly (Meta), no business solution provider**; approved templates outside the 24-hour window; Flows for one-tap quote | Accepted | Owner | Lowest cost; ATOL owns Meta Business account; every message logged with status and cost. |
| D-06 | **AI providers on free tier for pilot** (Gemini default, OpenAI, Grok/xAI) behind an adapter; masking, monthly cap, suggestions only (AI never sends or decides) | Accepted | Owner | Provider switch in admin; features degrade to manual; consent per Q-26. Claude is not a current provider. |
| D-07 | **Languages: Hindi and English** throughout (UI, templates, help videos, guides); no other languages in Phase 1 (Q-14) | Accepted | Owner / ATOL | Every string via i18n with both languages; Indian number format. |
| D-08 | **Three mobile apps (Partner, Team, Management) on Android and iOS in Phase 1** from one Flutter codebase with flavors | Accepted | Owner / ATOL | Requires Apple and Google organisation accounts early (D-U-N-S). Mobile effort is the one stream with slack. |
| D-09 | **Monorepo** `atol-platform` (apps/api, web, desktop, mobile; packages/shared) on GitHub (private, Splicity-owned until handover) | Accepted | Owner | Shared types and one CI; Flutter keeps its own toolchain inside the repo. |
| D-10 | **Client documents kept outside the repo** (`../docs`: blueprint, agreement, deck, kickoff pack); no commercial or costing content in the repo | Accepted | Owner | Repo docs reference module docs and ticket IDs only. |
| D-11 | **Branching:** `main` (production), `develop` (staging), `feature/ATOL-nnn-name`; conventional commits; squash-merge; tags per app | Accepted | Tech lead | See 02 and 05. |
| D-12 | **Sprint rhythm:** eight 2-week sprints plus Sprint 0; demo to ATOL each sprint; weekly report on Saturdays; fortnightly review call | Accepted | Owner | See 08. |
| D-13 | **Use proven packages, not custom code** (catalog in `docs/architecture/08-package-catalog.md`) | Accepted | Owner | PR must justify new packages; catalog kept up to date. |
| D-14 | **Phase 1 scope (A1-A18) is never cut;** if capacity falls short, Phase 2 extras are re-sequenced only with ATOL's written agreement | Accepted | Owner | Protects the go-live line (RAID R-01). |
| D-15 | **Phase 3 path** (API or file-based exchange) decided by week 10, status confirmed by week 6 | Accepted | Owner / ATOL | Depends on legacy provider (Clause 4.24). |
| D-16 | **Shared UI and Flutter foundations are built in Sprint 0** (AntD Pro shell, theme tokens, state components, form wrapper, global error handler and toasts, i18n; Flutter theme, router, Dio error mapping, skeletons, outbox, l10n) | Accepted | Owner | Added after original estimate; overlap with F0/M21 to be trimmed (R-21). |
| D-17 | **Error format** RFC 7807 `{ type, title, status, code, detail, requestId, errors[] }` with stable codes; money in paise; dates ISO UTC shown in IST | Accepted | Tech lead | Used by web global handler and Flutter Dio mapping. |
| D-18 | **Runtime and tooling**: Node 22 LTS and pnpm 10 (docs said Node 20 / pnpm 9; Node 20 reaches end of life before go-live); Mailpit replaces the unmaintained MailHog for local SMTP | Accepted | Tech lead | Sprint 0 scaffold, 3 Dec 2026. |
| D-19 | **Client error i18n keys**: web uses `err.<lowercase code>` (shared `errorI18nKey`), Flutter uses `err_<lowercase code>` (ARB keys cannot contain dots), API server files use nestjs-i18n keys per code. Docs 04/09/11 to be aligned to this | Accepted | Tech lead | Supersedes the differing spellings in design/04, design/09 and architecture/11. |
| D-20 | **Web refresh token**: kept in sessionStorage and sent in the body until the API issues an httpOnly refresh cookie (doc 10 target); the web client already sends `withCredentials` so the switch is server-side only | Accepted (interim) | Tech lead | Follow-up ticket before UAT. |
| D-21 | **Web shell layout**: ProLayout `mix` (top header + side menu) instead of `side`, so the language toggle and user menu stay readable | Accepted | Design lead | Deviation from design/08. |
| D-22 | **Locale files**: web keeps EN/HI JSON in `apps/web/src/locales`; Flutter keeps ARB in `apps/mobile/l10n`; moving shared copy to `packages/shared` later is a path change only | Accepted | Tech lead | design/04 suggested packages/shared. |
| D-23 | **Mobile versions**: Flutter 3.44 / Riverpod 3 (catalog listed 3.22 / 2.5); `pinput` pinned to ^5 because v7 breaks inside the Material 3 tree; mobile outbox table named `outbox` | Accepted | Mobile lead | Sprint 0 scaffold. |
| D-24 | **Login payload**: `platform` is the OS family (ANDROID, IOS, WINDOWS, WEB); the client app goes in `appFlavor` (web, desktop, partner, team, management) | Accepted | Tech lead | Caught by the first end-to-end login test. |
| D-25 | **Data scope is applied in services through `ScopeService`** (`scoped()` / `requireVisible()` AND a per-model scope rule into the Prisma `where`; unregistered models throw, unmatched scopes match nothing) instead of a global Prisma `$allOperations` extension. Out-of-scope by id is 404. A client extension can still be layered on later | Accepted | Tech lead | ATOL-206..209, built with M12. |
| D-26 | **Confidential fields are stripped by a global `FieldMaskInterceptor`** that walks the response (`maskConfidential`): properties tagged `@Confidential(group)` plus a name safety net (`clientRatePaise`, `marginPaise`, `outstanding...`). Used instead of class-transformer `@Expose({groups})` because services return Prisma rows and Decimal/Date values, not DTO instances. The same function masks socket payloads (always with no groups) | Accepted | Tech lead | ATOL-206..209, built with M12. |
| D-27 | **Access-control permissions**: `PUT /roles/{id}/field-groups` needs `access.field_groups` (doc product/03), the other role routes `access.roles`, device and session routes `access.sessions` (doc architecture/03 lists `access.roles` for all) | Accepted | Tech lead | ATOL-206..209, built with M12. |
| D-28 | **Sprint 3 follow-ups**: (a) the error catalogue is checked by `pnpm i18n:check` (shared `ERROR_CODES` and `FIELD_ERROR_CODES` vs API `errors.json` vs web `err.*` / `val.*` vs mobile `err_*`); `INVALID_TRANSITION` was dead and is removed (the business code is `INVALID_STATE_TRANSITION`). (b) Staff pickers read `/lookups/*` (no masters / org permission); route find-or-create is `POST /routes/resolve`. (c) Seed follows doc 03 s4.3: `supply.view_eligible_vendors` for MD, DIR, CMO, VP, GM, ZH, RM and `ownfleet.update` for ZH and RM; the doc gives neither to Admin or MD for `ownfleet.update`, so the own-fleet board stays hidden for them. (d) Hindi day periods (सुबह, दोपहर, शाम, रात) replace am/pm in both apps. | Accepted | Tech lead | Follow-up pass after Sprint 3. |

## Pending decisions (open questions to log answers for)

Blueprint questions Q-01 to Q-26 are answered at the week-1 discovery workshop. Add each answer as D-18 onward, referencing the Q-ID. Known pending technical choices: changelog tool (release-please vs changesets), Sentry cloud vs GlitchTip, Firebase Test Lab vs local device farm, desktop update host (VPS Nginx vs object storage).
