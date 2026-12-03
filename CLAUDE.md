# CLAUDE.md — working rules for this repo

## What this is

This repo holds the ATOL Transport Operations Platform, built by Splicity Dynamics for Adhunik Transport Organisation Ltd. It is a pnpm + Turborepo monorepo:

- `apps/api`: NestJS modular monolith
- `apps/web`: React + Vite + Ant Design
- `apps/desktop`: Electron
- `apps/mobile`: Flutter, with flavors `partner`, `team` and `management`
- `packages/shared`: shared code

## Sources of truth (read before building a feature)

1. `docs/product/modules/Mxx-*.md`: user stories and acceptance criteria. Build exactly these.
2. `docs/product/04-business-rules-and-states.md`: status machines, timers, matching and escalation.
3. `docs/product/03-roles-permissions.md`: permission and confidential-field matrix.
4. `docs/architecture/02-data-model.md` and `schema.draft.prisma`: entity names and fields.
5. `docs/architecture/03-api-spec.md`: endpoint paths and conventions.
6. `docs/design/`: screen IDs, design tokens, Hindi glossary, notification templates and AI prompts.
7. `docs/process/01-sprint-backlog.md`: ticket IDs (ATOL-xxx) and sprint scope.

If code and docs disagree, raise it. Don't silently diverge. Record decisions in `docs/process/07-decision-log.md`.

## Non-negotiable rules

- **Permissions are enforced on the server.** Every query is filtered by the user's data scope (company / zone / region / branch / own). Confidential fields (client sell rate, margin, outstanding) are removed in the API response, not hidden in the UI.
- **Every state change writes an audit log entry.** Nothing used in history is hard-deleted.
- **Timers and escalation run only through BullMQ delayed jobs.** Jobs must be idempotent, and their delays must respect branch working hours.
- **AI never sends or decides.** It produces suggestions only. Mask personal data before calls, log every call, and respect the monthly cap. Everything must keep working when AI is unavailable.
- **WhatsApp:** only approved templates are used outside the 24-hour window. Log every message with its status and cost.
- **Every user-facing string goes through i18n**, with English and Hindi provided together. Never hard-code text. Use the Indian number format (₹1,25,000).
- **Low-literacy UX on mobile:** one job per screen, touch targets of at least 48dp, icon + colour + text, and a voice-input option on rate fields.
- **Mobile is offline-first** for quotes and status updates. Use an outbox queue, and show a clear "not sent" state.
- No secrets in git. Use `.env` files with `.env.example` kept up to date.

## Use proven packages, not custom code

- Before writing any utility, component or integration, check `docs/architecture/08-package-catalog.md`. If a mature, maintained package exists, use it. Never hand-roll crypto, date/timezone handling, phone or GSTIN parsing, Excel I/O, retries, validation, tables, charts or forms.
- UI kits:
  - Web/desktop: **Ant Design 5 + @ant-design/pro-components** (ProLayout, ProTable, ProForm), @ant-design/icons, echarts-for-react.
  - Mobile: **Material 3** plus the vetted Flutter packages in the catalog.
  - Build a custom component only if no kit component fits, and note why in the PR.
- Adding a new package needs a one-line justification in the PR, and an update to the catalog.

## Brand and colour

- The ATOL logo is in `assets/brand/`. The brand colours come from the logo: **ATOL blue `#008CD1`** (brand). For buttons and primary actions, use `#0078B4`: the brand blue is only 3.7:1 on white and fails AA. **lime `#B5CC3A`** (accent; use the darker lime for text), and dark `#292927`.
- Every status uses the colour, icon and Hindi label from the master status table in `docs/design/03-design-system.md`. Never pick colours ad hoc, and never show status by colour alone.
- Charts use the analytics palettes from the design system, with fixed colours for vehicle sources and zones.

## Complete UI, every time

Every screen ships with:

- loading skeletons;
- empty, error (with retry), offline / "not sent", and permission-denied states;
- responsive layout at the defined breakpoints;
- client-side and server-side validation with English and Hindi messages;
- double-submit protection;
- toasts or inline feedback.

See `docs/design/08-…`, `09-…` and `10-…`.

## Claude Code skills to use

| When                                      | Skill              |
| ----------------------------------------- | ------------------ |
| Before merging any PR                     | `/code-review`     |
| Auth, permissions, webhooks, file uploads | `/security-review` |
| After a feature lands                     | `/simplify`        |
| Any chart, KPI tile or dashboard          | `dataviz`          |
| Web portal performance, before UAT        | `web-perf`         |
| Launching and verifying the app           | `run`              |

## Conventions

- Conventional commits (`feat(enquiry): …`). Branch from `develop` as `feature/ATOL-123-short-name`.
- TypeScript strict. Use DTOs with class-validator. Return errors as RFC 7807 problem+json `{ type, title, status, code, detail, requestId, errors[] }` (`errors[]` items: `{ field, code, message, params }`).
- Tests: write unit tests for rules (matching, timers, permissions) and e2e tests for each endpoint group.
- Run lint, typecheck and tests before saying a task is done.

## Client documents

Client-facing documents (the blueprint, agreement, deck and kickoff pack) live outside this repo, in `../docs`. Don't copy commercial or costing content into this repo.
