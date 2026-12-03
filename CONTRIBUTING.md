# Contributing to atol-platform

Splicity Dynamics team guide for the ATOL Transport Operations Platform. Read `CLAUDE.md` for the non-negotiable rules first.

## Quick start

1. Pick a ticket from `docs/process/01-sprint-backlog.md` (GitHub issue `[ATOL-nnn]`) that meets the Definition of Ready.
2. Branch from `develop`: `feature/ATOL-123-short-name` (or `fix/...`; `hotfix/...` from `main`).
3. Build against the module docs in `docs/product/modules/` and the design docs in `docs/design/`.
4. Use packages from `docs/architecture/08-package-catalog.md`; do not hand-roll replacements.
5. Commit with conventional commits: `feat(quotes): add Excel quote import` and `Refs: ATOL-123`.
6. Run lint, typecheck and tests locally; run `/code-review` (and `/security-review` for auth, permissions, webhooks, uploads).
7. Open a PR to `develop` using the template; one ticket per PR; review within 1 working day; squash-merge.

## Process documents

| Topic                                           | File                                          |
| ----------------------------------------------- | --------------------------------------------- |
| Sprint backlog and tickets                      | `docs/process/01-sprint-backlog.md`           |
| Workflow, branching, code standards, skills     | `docs/process/02-workflow-and-standards.md`   |
| Definition of Ready and Done                    | `docs/process/03-definition-of-ready-done.md` |
| Test strategy, UAT catalogue, release checklist | `docs/process/04-test-strategy.md`            |
| Releases and environments                       | `docs/process/05-release-and-environments.md` |
| RAID log                                        | `docs/process/06-raid-log.md`                 |
| Decision log                                    | `docs/process/07-decision-log.md`             |
| Meetings, reporting, change requests            | `docs/process/08-meeting-and-reporting.md`    |

## Rules in short

- Permissions and confidential fields are enforced on the server; every state change writes an audit entry.
- Every user-facing string in English and Hindi via i18n; every screen has loading, empty, error, offline and permission-denied states.
- Every new endpoint: DTO validation, OpenAPI, e2e tests including a permission-denied case.
- No secrets in git; keep `.env.example` current.
- Client-facing commercial documents stay outside this repository.
- If code and docs disagree, raise it and log the decision in `docs/process/07-decision-log.md`.

## Reporting problems

Use the issue templates in `.github/ISSUE_TEMPLATE` (bug, feature/story, change request). Include severity per Annexure D definitions (Critical, High, Medium, Low).
