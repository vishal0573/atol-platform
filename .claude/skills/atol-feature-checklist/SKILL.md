---
name: atol-feature-checklist
description: Checklist for any ATOL feature, screen, endpoint or fix in this repo (API, web, desktop, mobile). Use before writing code and again before saying the work is done, so permissions, confidential fields, audit, i18n (EN + HI), UI states and gates are not missed.
---

# ATOL feature checklist

The rules come from `CLAUDE.md` and `docs/`. This list is the order to check them in. Each line names the place to look.

## Before writing code

1. Find the story in `docs/product/modules/Mxx-*.md` and the rule in `docs/product/04-business-rules-and-states.md`. Build what they say; if code and docs disagree, note it and log the decision in `docs/process/07-decision-log.md` (next free `D-` number).
2. Look for what exists: a helper, service, component or pattern already in `apps/api/src/common`, the module itself, `packages/shared` or `apps/web/src/components`. Reuse it the way nearby code does.
3. New package? Check `docs/architecture/08-package-catalog.md` first, and add it there with one line of reason.

## API (NestJS, `apps/api`)

- **Scope:** every list/detail query is filtered by the caller's data scope (company / zone / region / branch / own). Detail reads go through the module's `loadVisible`-style check, never a bare `findUnique`.
- **Permission:** each route has the permission guard the module uses; codes come from `packages/shared/src/permissions.ts`.
- **Confidential fields** (client sell rate, margin, outstanding, vendor rate where gated) are removed in the response for callers without the right; never rely on the UI hiding them.
- **Validation:** DTO with class-validator at the edge; business rules as pure functions in `domain/` with a unit test. Errors are RFC 7807 via `AppException` / `fieldError`; a new field error code must also go into `packages/shared/src/errors.ts` (`FIELD_ERROR_CODES`, then rebuild `@atol/shared`) and `apps/api/src/i18n/{en,hi}/errors.json`.
- **Audit:** every state change writes an audit entry (`prisma.audited`, `audit.transition`, or the module's audit service). Nothing used in history is hard-deleted.
- **Timers / escalation:** only BullMQ delayed jobs, idempotent, respecting branch working hours.
- **Settings:** a tunable value goes in `apps/api/src/modules/config/settings.registry.ts` (registry entry + `SettingValues` type + spec) and gets a card in `apps/web/src/features/settings/panels.tsx` so admins can change it.
- **Admin-managed values:** dropdown values belong in Masters > Lists (`list_options`), not in code, unless the code depends on the value.
- **Schema change:** edit `apps/api/prisma/schema.prisma`, add a hand-written migration folder `prisma/migrations/<yyyymmddhhmmss>_<name>/migration.sql`, run `pnpm db:deploy` locally, then check drift with `prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script` (only the known trigram-index / rate_history FK lines may show).
- **AI:** suggestions only, masked personal data, logged, capped; the feature must work with AI off.
- **WhatsApp:** approved templates outside the 24-hour window; log status and cost.

## Web / desktop (`apps/web`, AntD 5 + pro-components)

- Every string through i18n with English **and** Hindi in `apps/web/src/locales/{en,hi}/*.json`; Hindi terms follow the glossary (`docs/design/04-i18n-and-hindi-glossary.md`). Money as ₹1,25,000 with `formatInr` from `@atol/shared`.
- Every screen has: loading skeleton, empty state, error with retry, offline / "not sent", permission-denied, responsive layout, client + server validation messages (EN + HI), double-submit protection, toast or inline feedback.
- Statuses use the colour, icon and Hindi label of the master status table (`docs/design/03-design-system.md`); never colour alone. Buttons use `#0078B4`, not the brand blue.
- Charts and KPI tiles: use the `dataviz` skill and the design-system palettes.

## Mobile (`apps/mobile`, Flutter flavors partner / team / management)

- One job per screen, touch targets of 48dp or more, icon + colour + text, voice input on rate fields.
- Offline-first for quotes and status updates: outbox queue and a clear "not sent" state.
- Strings in the ARB files for EN and HI.

## Gates before "done" (run them, quote the result)

From `atol-platform/`:

1. `cd apps/api && npx tsc --noEmit -p tsconfig.json` and `cd apps/web && npx tsc --noEmit -p tsconfig.json`
2. ESLint and Prettier on the changed files (`npx eslint <files>`, `npx prettier --write <files>`)
3. `pnpm i18n:check` (EN/HI key sync, error-code drift, Hindi glossary, status map)
4. Unit tests for the touched modules: `cd apps/api && npx jest <paths>`; `cd apps/web && npx vitest run <paths>`
5. E2E for each endpoint group touched, with Postgres and Redis up: `cd apps/api && npx jest --config test/jest-e2e.json --runInBand test/<group>.e2e-spec.ts`. If every test fails with `ECONNREFUSED 127.0.0.1:6379`, the Redis container stopped: `docker start atol-platform-redis-1`.
6. Review: `/ponytail-review` on the diff, `/code-review` before merging, `/security-review` for auth, permissions, webhooks or uploads.

Then commit on `main` with a conventional message (`feat(module): …`), no secrets, no `.env`, no client commercial content.
