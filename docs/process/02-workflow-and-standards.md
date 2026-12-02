# 02 - Workflow and Standards

How we work day to day in the `atol-platform` monorepo. Read with `CLAUDE.md` (non-negotiable rules), `03-definition-of-ready-done.md` and `05-release-and-environments.md`.

## 1. Branching

| Branch | Purpose | Deploys to | Rules |
|---|---|---|---|
| `main` | Production-ready code. Every commit on `main` is a release candidate. | Production, only from a `vX.Y.Z` tag with PM approval | Protected. No direct push. Merged only from `develop` (release) or `hotfix/*`. |
| `develop` | Integration branch. | Staging (automatic on merge) | Protected. PR with 1 review (2 for sensitive areas) and green CI. Squash-merge. |
| `feature/ATOL-123-short-name` | One ticket. Branch from `develop`. | Local / PR preview | Short-lived (target under 3 days). Rebase on `develop` before review. |
| `fix/ATOL-123-short-name` | Non-urgent bug fix, branched from `develop`. | | Same as feature. |
| `hotfix/ATOL-123-short-name` | Production emergency, branched from `main`. | Production via patch tag | Merged to `main` and back-merged to `develop`. See file 05. |
| `release/vX.Y.Z` (optional) | Stabilisation of a release train when `develop` has unfinished work. | Staging | Only fixes. Merge to `main`, tag, back-merge. |

Rules: one ticket per branch and per PR. The ticket ID (`ATOL-nnn`, see `01-sprint-backlog.md`) is in the branch name, the PR title and the commit footer. Never edit a merged Prisma migration; add a new one.

## 2. Conventional commits

Format: `type(scope): imperative summary` (max 72 chars), blank line, optional body, footer `Refs: ATOL-123`.

- Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `build`, `ci`, `revert`.
- Scope = module or app: `enquiry`, `placement`, `quotes`, `matching`, `tasks`, `whatsapp`, `email`, `ai`, `access`, `audit`, `web`, `mobile`, `desktop`, `infra`.
- Breaking change: `feat(api)!:` plus a `BREAKING CHANGE:` footer.
- Examples: `feat(quotes): add Excel quote import`, `fix(tasks): skip vacant levels in escalation`, `chore(infra): rotate backup key`.
- commitlint and Husky run on commit; CI re-checks PR titles (squash-merge uses the PR title, so the PR title must also be a conventional commit).
- The changelog and release notes are generated from commits (release-please or changesets, decision in 07).

## 3. Pull requests

### Rules
1. Open a draft PR early; mark ready when CI is green and the checklist below is complete.
2. Size: aim for under 400 changed lines excluding generated files and migrations. Split larger work.
3. Review within 1 working day. Reviewer cannot be the author. Two reviewers (one is the backend lead or tech lead) for: auth, permissions/data scope, confidential fields, webhooks, file uploads, Prisma migrations, timers/escalation.
4. All review comments resolved. Squash-merge only. Delete the branch after merge.
5. Run `/code-review` before requesting review and again before merge; run `/security-review` on the sensitive areas above (see section 9).
6. UI changes include screenshots (English and Hindi, desktop and a narrow width) or a short screen recording.
7. Schema changes include migration notes (expand, migrate, contract; backward-compatible for one release).
8. New package: one-line justification in the PR and an update to `docs/architecture/08-package-catalog.md`.

### PR checklist (mirrors `.github/PULL_REQUEST_TEMPLATE.md`)
- [ ] Ticket linked (`ATOL-nnn`); PR title is a conventional commit.
- [ ] Uses approved packages from `docs/architecture/08-package-catalog.md`; no hand-rolled replacements (crypto, dates/timezones, phone/GSTIN, Excel, retries, validation, tables, charts, forms).
- [ ] Server-side DTO validation (class-validator) and client-side validation per `docs/design/10-forms-and-validation.md`.
- [ ] Loading, empty, error (with retry), offline / "not sent" and permission-denied states per `docs/design/09-ui-states-and-feedback.md`.
- [ ] Responsive check at the breakpoints in `docs/design/08-responsive-and-layout.md`.
- [ ] English and Hindi strings present (no hard-coded text); accessibility basics checked (labels, focus order, contrast, 48dp targets on mobile, status never by colour alone).
- [ ] OpenAPI updated; DTOs and shared types regenerated.
- [ ] Tests added: unit for rules; API e2e including a permission-denied and data-scope case; UI/integration test for the key flow.
- [ ] Permissions enforced server-side; confidential fields stripped from API responses and exports.
- [ ] Audit log entry written for every state change.
- [ ] No secrets; `.env.example` updated if config changed.
- [ ] Lint, typecheck and tests pass locally; CI green.
- [ ] `/code-review` run (and `/security-review` where required); findings addressed.

### Reviewer checklist
1. Does the change match the module doc in `docs/product/modules/` and the business rules in `docs/product/04-business-rules-and-states.md`?
2. Could a user outside the data scope reach this record by id or list (IDOR)? Are field groups respected?
3. State changes: audit entry, valid transitions only, idempotent jobs, working-hours-aware timers?
4. External calls (WhatsApp, Zoho, AI, SMS): through the queue and adapter, masked, logged with cost, and the feature still works when the provider is down?
5. Errors: stable `code`, translated message; no stack traces or SQL leaked to clients.
6. Performance: N+1 queries, missing indexes, unbounded lists, heavy work in request handlers.
7. UI: all states, responsive, Hindi text length, touch targets, double-submit protection.
8. Tests prove the acceptance criteria, not just the happy path.
9. Is a simpler or catalogued package available? Is any dead code or duplicated logic left?

## 4. Code standards

### 4.1 TypeScript and NestJS (`apps/api`, shared packages)
- TypeScript `strict`; no `any` without a comment explaining why; no non-null assertion on external input.
- Structure: `src/modules/<module>/{controller,service,dto,entities,events,jobs}`; `src/common` (guards, interceptors, filters, decorators); `src/integrations/<provider>`; jobs run in the worker process. Controllers are thin (validate DTO, call service, map response DTO). No business logic in controllers.
- A module exposes a service interface; other modules never read its Prisma models directly. Cross-module effects use domain events (`placement.confirmed`); listeners enqueue jobs.
- DTOs use class-validator and class-transformer; whitelist and forbid unknown properties globally. Response DTOs are explicit so confidential fields cannot leak.
- Every query goes through the data-scope layer (company / zone / region / branch / own). Never bypass with raw SQL unless reviewed; raw SQL uses tagged templates only.
- Money in paise (integers); dates ISO 8601 UTC, shown in IST; display amounts with Indian grouping.
- Prisma: migrations reviewed by the backend lead; additive first (expand, migrate, contract); seed scripts idempotent.
- Timers and escalation only via BullMQ delayed jobs; jobs idempotent, with job ids derived from entity and step; delays respect branch working hours and holidays.
- Naming: files kebab-case (`quote-comparison.service.ts`), classes PascalCase, functions/variables camelCase, constants UPPER_SNAKE, DB tables snake_case plural, enums UPPER_SNAKE, event names `entity.action`.
- API: `/api/v1/...`, plural kebab-case nouns, actions as sub-resources (`POST /placements/{id}/confirm`), pagination `page/pageSize` or cursor, `Idempotency-Key` on mobile POSTs. Error body `{ code, message, details }` with a stable machine `code` used for translation.

### 4.2 React / Vite / Ant Design (`apps/web`, also the desktop renderer)
- Ant Design 5 + `@ant-design/pro-components` (ProLayout, ProTable, ProForm). Custom components only when no kit component fits; note why in the PR.
- Feature folders `src/features/<module>/{api,components,hooks,pages,schemas}` mirroring API modules; shared UI in `src/components`; i18n in `src/i18n/{en,hi}.json`.
- Server state with TanStack Query (no ad-hoc fetch in components); forms with react-hook-form + zod through the shared form wrapper; charts with ECharts palettes from the design system.
- Every list/detail screen uses the shared state components (skeleton, empty, error with retry, offline, permission denied).
- No hard-coded text, colours or spacing; use i18n keys and theme tokens. Numbers and currency through the shared formatter (`₹1,25,000`).
- Components PascalCase files; hooks `useThing`; one component per file; props typed; no default exports except pages.
- Accessibility: labelled controls, keyboard operation, visible focus, contrast per design system, status shown by icon + colour + text.

### 4.3 Flutter / Dart (`apps/mobile`)
- Flavors `partner`, `team`, `management`; shared code in `lib/core` and `lib/features/shared`; flavor-specific features in `lib/features/<flavor>`.
- State: Riverpod; HTTP: Dio with the shared interceptor (refresh, app version, idempotency key, error mapping); offline: drift (SQLite) cache plus outbox queue for quotes and status updates; routing: go_router.
- `flutter_lints`, `dart format`, `flutter analyze` clean. Files `snake_case.dart`, classes UpperCamelCase.
- Low-literacy UX: one job per screen, 48dp minimum touch targets, icon + colour + text, voice input option on rate fields, text scale up to 130% without overflow.
- All strings from ARB (`app_en.arb`, `app_hi.arb`); never inline text. Show a clear "not sent" state for outbox items.
- Test on a low-end Android device and an iPhone before each release train.

## 5. Lint, format and tooling

| Area | Tools | Enforced by |
|---|---|---|
| TS/JS | ESLint (shared `packages/eslint-config`), Prettier, `tsc --noEmit` | Husky pre-commit (lint-staged), CI |
| Commits | commitlint (conventional), Husky | commit-msg hook, CI on PR title |
| Dart | `flutter analyze`, `dart format --set-exit-if-changed` | pre-commit, CI |
| Prisma | `prisma validate`, `prisma format`, migration lint | CI |
| i18n | Missing-key checker (en vs hi) for web and ARB | CI |
| API contract | OpenAPI generated on build; diff check for breaking changes | CI |
| Dependencies | Dependabot weekly, `pnpm audit` | CI (fails on High/Critical) |
| Secrets | gitleaks | pre-commit, CI |

## 6. Folder conventions

```
atol-platform/
  apps/api      src/modules, src/common, src/integrations, src/jobs, prisma/, test/
  apps/web      src/features, src/components, src/i18n
  apps/desktop  Electron main + preload (loads apps/web build)
  apps/mobile   lib/core, lib/features/{partner,team,management,shared}, l10n/
  packages/     shared (types, constants), eslint-config, tsconfig
  infra/        nginx, pm2, scripts (deploy.sh, rollback.sh, backup.sh)
  docs/         architecture, product, design, process, adr, runbooks
  .github/      workflows, PULL_REQUEST_TEMPLATE.md, ISSUE_TEMPLATE
```

Client-facing commercial documents (blueprint, agreement, deck, costing) live outside the repo in `../docs` and are never copied in.

## 7. Error handling and logging

- Errors: throw typed domain exceptions in services; one global filter maps them to RFC 7807 `{ type, title, status, code, detail, requestId, errors[] }` (content type `application/problem+json`) with the right HTTP status. Validation errors list field paths in `errors[]`. Clients map `code` to translated messages (web global handler and Flutter Dio interceptor).
- Never swallow errors; never log and rethrow at every layer. Unexpected errors go to Sentry with request id and user id (no personal data in payloads).
- External provider failures (WhatsApp, Zoho, AI, SMS, Maps) never break the main flow: retry with backoff in jobs, then show a degraded state and alert the admin. AI unavailable means manual paths still work.
- Logging: pino JSON with request id, user id, module, latency; levels error/warn/info/debug; no secrets, OTPs, tokens or full phone numbers; rotate daily, keep 14 days.
- Audit log is separate from application logs: every state change writes an append-only audit entry (actor, entity, before/after diff).
- Every WhatsApp, SMS, email and AI call is logged with status and cost.

## 8. Feature flags

- Flags live in the config module (M16), cached in Redis, changed in the admin screen, audited. Naming `area.feature` (for example `ai.vendor_suggestions`, `whatsapp.flows_quote`, `phase3.legacy_sync`).
- Use flags for: Phase 2 extras, Phase 3 integration, AI features, provider switches, anything that may need to be switched off in production without a release.
- Flags default OFF in production until UAT sign-off of that feature. Each flag has an owner and a removal ticket; remove within one release after stable. Tests cover both states.
- Mobile: flags arrive with remote config at app start, with last-known values offline. Never gate security rules behind a flag.

## 9. Claude Code skills to use during development

| Skill | When to use it |
|---|---|
| `/code-review` | Before each PR merge (and before requesting review on non-trivial PRs). Fix real findings; note rejected ones in the PR. |
| `/security-review` | On every PR touching auth, permissions and data scope, confidential fields, webhooks (WhatsApp, Zoho), file uploads, OTP/session logic, or secrets handling. |
| `/simplify` | After a feature lands (all tickets of a module story merged) to remove duplication and over-engineering; then re-run tests. |
| `dataviz` skill | Whenever building any chart, KPI tile, dashboard or heatmap (use the design-system analytics palettes and accessible, status-not-by-colour-alone rules). |
| `web-perf` skill | To audit the web portal (Core Web Vitals, bundle, render-blocking) before UAT, in sprint S6 and again before go-live. |
| `run` skill | To launch the app locally and verify a change works in the real app, not just in tests (API + web, Flutter flavor, Electron). |
| `claude-api` skill | Only if Claude is added as an AI provider. The current providers are Gemini, OpenAI and Grok (xAI); do not use it for them. |

These skills assist the author; they do not replace human review. A skill's findings never override `CLAUDE.md` or the module docs.

## 10. Working agreements

- Daily stand-up 15 min; sprint planning day 1; refinement mid-sprint; demo and retro on the last day (see 08).
- Blockers are raised the same day. Anything blocked on ATOL goes into the RAID log (06) with a due date.
- Decisions that change behaviour, stack or scope are recorded in `07-decision-log.md` and, if architectural, as an ADR in `docs/adr/`.
- If code and docs disagree, raise it; do not silently diverge.
