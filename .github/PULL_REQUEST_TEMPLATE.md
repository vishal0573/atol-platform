## Summary

<!-- What and why. Link the ticket. -->

Closes #__ / ATOL-___

## Type

- [ ] feat - [ ] fix - [ ] refactor - [ ] perf - [ ] test - [ ] docs - [ ] chore - [ ] hotfix

## Screenshots / recording (UI changes)

<!-- English and Hindi, desktop and narrow width / mobile. Delete if no UI. -->

## Migration / config notes

<!-- Prisma migration (expand, migrate, contract), new env vars, feature flags, new packages with one-line justification and catalog update. -->

## Checklist

- [ ] PR title is a conventional commit; branch is `feature/ATOL-nnn-...`; one ticket per PR
- [ ] Uses approved packages from `docs/architecture/08-package-catalog.md`; no hand-rolled replacements
- [ ] Server-side DTO validation and client-side validation per `docs/design/10-forms-and-validation.md`
- [ ] Loading, empty, error (retry), offline / not-sent and permission-denied states per `docs/design/09-ui-states-and-feedback.md`
- [ ] Responsive check at the breakpoints in `docs/design/08-responsive-and-layout.md`
- [ ] English and Hindi strings present; no hard-coded text; accessibility basics (labels, focus, contrast, 48dp targets, status not by colour alone)
- [ ] OpenAPI updated; shared types regenerated
- [ ] Tests added: unit for rules; API e2e incl. permission-denied and data-scope case; UI/integration test for key flow
- [ ] Permissions enforced server-side; confidential fields stripped from responses and exports
- [ ] Audit entry written for every state change; timers via BullMQ and idempotent
- [ ] No secrets committed; `.env.example` updated if needed
- [ ] Lint, typecheck and tests pass locally; CI green
- [ ] `/code-review` run; `/security-review` run if auth, permissions, webhooks or uploads are touched
- [ ] Docs updated (ADR, runbook, decision log) if behaviour changed

## Notes for reviewers

<!-- Risky areas, trade-offs, follow-up tickets. Two reviewers needed for auth, permissions, webhooks, uploads, migrations, timers. -->
