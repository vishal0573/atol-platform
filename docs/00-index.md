# Documentation index

| Area | File | Use it for |
|---|---|---|
| **Product** | [product/01-product-overview.md](product/01-product-overview.md) | What we are building, users, apps, phases, glossary |
| | [product/02-requirements-traceability.md](product/02-requirements-traceability.md) | Every client requirement R-01…R-67 mapped to modules and stories |
| | [product/03-roles-permissions.md](product/03-roles-permissions.md) | 9-level hierarchy, data scopes, permission and confidential-field matrix |
| | [product/04-business-rules-and-states.md](product/04-business-rules-and-states.md) | Status machines, timers, escalation, matching, exceptions |
| | [product/modules/](product/modules/) | One spec per module M01–M23: stories and acceptance criteria |
| | [product/05-open-questions.md](product/05-open-questions.md) | Q-01…Q-26 with the default to build with until answered |
| **Architecture** | [architecture/01-system-architecture.md](architecture/01-system-architecture.md) | Containers, module boundaries, flows |
| | [architecture/02-data-model.md](architecture/02-data-model.md) and [schema.draft.prisma](architecture/schema.draft.prisma) | Entities, fields, relations |
| | [architecture/03-api-spec.md](architecture/03-api-spec.md) | REST endpoints, Socket.IO events, webhooks |
| | [architecture/04-jobs-timers-escalation.md](architecture/04-jobs-timers-escalation.md) | Queues, timer and escalation algorithm, matching pseudocode |
| | [architecture/05-integrations.md](architecture/05-integrations.md) | WhatsApp, Zoho Mail, AI adapter, PIN/maps, legacy link, push, SMS |
| | [architecture/06-security-and-permissions.md](architecture/06-security-and-permissions.md) | Auth, RBAC, data scope, field-level confidentiality, audit |
| | [architecture/07-environments-deployment.md](architecture/07-environments-deployment.md) | .env, local dev, aaPanel staging and production, backups |
| | [architecture/08-package-catalog.md](architecture/08-package-catalog.md) | Approved packages per app — use these, don't hand-roll |
| | [architecture/09-backend-internal-architecture.md](architecture/09-backend-internal-architecture.md) | NestJS layering, module template, guards/interceptors, outbox, adapters |
| | [architecture/10-web-desktop-architecture.md](architecture/10-web-desktop-architecture.md) | Web/Electron structure, typed API client, query cache, real-time sync |
| | [architecture/11-mobile-architecture.md](architecture/11-mobile-architecture.md) | Flutter clean architecture, flavors, offline outbox, push, l10n |
| | [architecture/12-nfr-scalability-observability.md](architecture/12-nfr-scalability-observability.md) | Capacity, caching, scaling path, monitoring, performance budgets, DR |
| | [adr/](adr/) | Architecture decision records |
| **Design** | [design/01-ux-principles.md](design/01-ux-principles.md) | Low-literacy UX rules |
| | [design/02-screen-inventory.md](design/02-screen-inventory.md) | Every screen in every app, with IDs |
| | [design/03-design-system.md](design/03-design-system.md) | Tokens, components, AntD and Flutter themes |
| | [design/04-i18n-and-hindi-glossary.md](design/04-i18n-and-hindi-glossary.md) | i18n keys, formats, English–Hindi glossary |
| | [design/05-notification-catalog.md](design/05-notification-catalog.md) | Events × channels; WhatsApp templates in English and Hindi |
| | [design/06-ai-prompts.md](design/06-ai-prompts.md) | Prompt specs and output schemas for each AI feature |
| | [design/07-help-content-plan.md](design/07-help-content-plan.md) | Guided tours and help-video scripts |
| | [design/08-responsive-and-layout.md](design/08-responsive-and-layout.md) | Breakpoints, grids, table behaviour on small screens |
| | [design/09-ui-states-and-feedback.md](design/09-ui-states-and-feedback.md) | Loading, empty, error, offline and permission states; toasts and confirms |
| | [design/10-forms-and-validation.md](design/10-forms-and-validation.md) | Field rules for every form, Indian formats, Hindi/English messages |
| **Brand** | [../assets/brand/](../assets/brand/) | ATOL logo (high-resolution version requested from ATOL) |
| **Process** | [process/01-sprint-backlog.md](process/01-sprint-backlog.md) | Sprint 0–8 tickets (ATOL-xxx); CSV and import script |
| | [process/02-workflow-and-standards.md](process/02-workflow-and-standards.md) | Branching, commits, PRs, code standards |
| | [process/03-definition-of-ready-done.md](process/03-definition-of-ready-done.md) | Definition of Ready and Definition of Done |
| | [process/04-test-strategy.md](process/04-test-strategy.md) | Test levels, UAT catalogue, load and security tests |
| | [process/uat/README.md](process/uat/README.md) | UAT scripts in English and Hindi per module, logins, assignment table, cases not ready for round 1 |
| | [process/05-release-and-environments.md](process/05-release-and-environments.md) | Versioning, store releases, hotfix, rollback |
| | [process/06-raid-log.md](process/06-raid-log.md) | Risks, assumptions, issues, dependencies |
| | [process/07-decision-log.md](process/07-decision-log.md) | Decisions taken |
| | [process/08-meeting-and-reporting.md](process/08-meeting-and-reporting.md) | Weekly report, reviews, milestone acceptance, change requests |

| | [process/10-security-hardening-checklist.md](process/10-security-hardening-checklist.md) | Go-live hardening checks, gaps found, accepted dependency advisories with review dates |
| **Runbooks** | [runbooks/README.md](runbooks/README.md) | Ops and developer procedures: [deploy](runbooks/deploy.md), [rollback](runbooks/rollback.md), [backup and restore](runbooks/backup-and-restore.md) (with the restore test), [certificate renewal](runbooks/certificate-renewal.md), [WhatsApp template update](runbooks/whatsapp-template-update.md), [add a branch](runbooks/add-a-branch.md), [alerts for disk, RAM and queues](runbooks/alerts.md) |
