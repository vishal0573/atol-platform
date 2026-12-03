# ATOL Transport Operations Platform

Private source repository of the platform Splicity Dynamics is building for **Adhunik Transport Organisation Ltd (ATOL)**. It covers vehicle enquiries and placements, the broker / lorry-owner network, quotes, branch timers and escalation, WhatsApp, email and AI assistance, and analytics at every level.

| App                              | Folder            | Users                                   | Stack                                                    |
| -------------------------------- | ----------------- | --------------------------------------- | -------------------------------------------------------- |
| API and workers                  | `apps/api`        | all apps                                | NestJS, Prisma, PostgreSQL 16, Redis + BullMQ, Socket.IO |
| Web Admin Portal                 | `apps/web`        | management, admin, finance              | React 18, Vite, Ant Design, TanStack Query, i18next      |
| Windows Desktop App              | `apps/desktop`    | marketing, branch, traffic staff        | Electron wrapping `apps/web`                             |
| ATOL Partner / Team / Management | `apps/mobile`     | brokers and owners / staff / management | Flutter (3 flavors), Android + iOS                       |
| Shared types and rules           | `packages/shared` | api + web                               | TypeScript                                               |

> **Status:** Sprint 0 — documentation and scaffolding. Application code has not been started yet.

## Documentation

Start at **[docs/00-index.md](docs/00-index.md)**. It links the product specs, architecture, design, process and backlog.

## Quick start (after scaffolding)

```bash
pnpm install
docker compose up -d   # PostgreSQL 16, Redis 7, Mailpit (:8025)
cp apps/api/.env.example apps/api/.env
pnpm --filter api prisma migrate dev
pnpm dev                                             # api + web
```

Mobile: `cd apps/mobile && flutter run --flavor partner -t lib/main_partner.dart`

## Confidentiality

Client commercial documents (the agreement, internal costing and the implementation plan with margins) are **not** kept in this repository, because the source code is handed over to ATOL at the end of the project.
