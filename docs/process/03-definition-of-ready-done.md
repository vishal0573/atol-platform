# 03 - Definition of Ready and Definition of Done

## Definition of Ready (a ticket may enter a sprint)

- [ ] User story with role, action and benefit; acceptance criteria written (Given/When/Then) and traceable to `docs/product/modules/Mxx-*.md` and the Annexure A item.
- [ ] Screen design approved in Figma, with screen ID from `docs/design/` (or explicitly "no UI").
- [ ] Open questions answered: no blocking Q-xx; business rules referenced from `docs/product/04-business-rules-and-states.md`.
- [ ] Permissions and confidential fields identified (`docs/product/03-roles-permissions.md`).
- [ ] API contract sketched (endpoint, DTOs, error codes) for stories that cross api/web/mobile; data-model impact checked against `docs/architecture/02-data-model.md`.
- [ ] Dependencies are done or have an agreed contract/mock.
- [ ] Estimated by the developer; fits in one sprint (split if over 5 days).
- [ ] Test approach and test data noted (seed rows needed).
- [ ] Label set: area, module, phase, sprint milestone.

## Definition of Done (per ticket)

Code and review
- [ ] Merged to `develop` through a reviewed PR (two reviewers on auth, permissions, webhooks, uploads, migrations, timers); CI green (lint, type-check, tests, i18n keys, prisma validate, OpenAPI diff).
- [ ] `/code-review` run before merge; `/security-review` run where the PR touches auth, permissions, webhooks or uploads.
- [ ] Uses approved packages from `docs/architecture/08-package-catalog.md`, with no hand-rolled replacements; any new package justified in the PR and added to the catalog.

Behaviour and quality
- [ ] Acceptance criteria demonstrably met.
- [ ] Server-side DTO validation (class-validator) **and** client-side validation per `docs/design/10-forms-and-validation.md`, with English and Hindi messages; double-submit protection.
- [ ] Loading, empty, error (with retry), offline / "not sent" and permission-denied states implemented per `docs/design/09-ui-states-and-feedback.md`.
- [ ] Responsive check done at the breakpoints in `docs/design/08-responsive-and-layout.md`; mobile checked on a low-end Android and an iPhone where relevant.
- [ ] English and Hindi strings present (no hard-coded text; Indian number format); accessibility basics: labels, focus order, contrast, 48dp touch targets, status by icon + colour + text.
- [ ] Permissions enforced server-side with data scope; confidential fields absent from responses and exports; audit entry written for every state change; timers via BullMQ and idempotent.
- [ ] External providers (WhatsApp, Zoho, AI, SMS) via queue/adapter, logged with cost, with graceful behaviour when unavailable.

Tests and docs
- [ ] OpenAPI updated; shared types regenerated.
- [ ] Tests added: unit tests for rules (matching, timers, permissions); API e2e including a permission-denied and data-scope case; UI/integration test for the key flow; regression case added to the test-case tracker.
- [ ] Docs updated (ADR, runbook, module doc) if behaviour or operations changed.

Delivery
- [ ] Deployed to staging; verified by QA against the acceptance criteria; no open Critical/High defects linked to the ticket.
- [ ] Demo-ready (seed data and steps known); Product Owner/PM accepted.
- [ ] Feature flag state recorded if behind a flag.

## Definition of Done (sprint)
- [ ] Sprint goal met; all committed tickets Done or explicitly carried over with reason.
- [ ] Staging build demoed to the ATOL coordinator; feedback list recorded and triaged.
- [ ] Regression suite green; defect count by severity reported; no open Critical.
- [ ] Sprint exit criteria from the implementation plan met (listed in `01-sprint-backlog.md` goals and `08-meeting-and-reporting.md`).
- [ ] Risks, dependencies and decisions updated in 06 and 07; weekly report issued.

## Definition of Done (release / milestone)
- [ ] Release checklist in `04-test-strategy.md` section 10 complete.
- [ ] Release notes written; version tagged per `05-release-and-environments.md`.
- [ ] Milestone acceptance procedure in `08-meeting-and-reporting.md` started.

## Defect severities (aligned with the support SLA in Annexure D)

| Severity | Meaning | Fix before go-live | Triage |
|---|---|---|---|
| Critical | Platform down, or placements cannot be posted or quoted | Yes | Same day |
| High | Major function fails for a branch or user group; no workaround | Yes | 1 working day |
| Medium | Function fails, workaround exists | May follow in support | 3 working days |
| Low | Cosmetic, label, formatting | May follow in support | Next release |
