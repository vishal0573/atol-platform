# 01 - System Architecture

Status: draft v0.1. Two views: the **overall system** (sections 1-6: context, containers, deployment, module boundaries, request and real-time flows) and **inside each app** (section 7: backend, web, desktop, mobile, with pointers to docs 09-11). Decisions are recorded in `docs/adr/`. Names follow the data model ([02](./02-data-model.md)); endpoints [03](./03-api-spec.md); libraries [08](./08-package-catalog.md).

## 1. Context

ATOL (30-38 branches in East/North/South/West zones) runs vehicle enquiries and placements. Marketing staff raise them; operations staff find vehicles from own fleet, lorry owners, brokers and broker-cum-owners, collect and compare rates, and confirm. The platform automates distribution, quote collection, timers, escalation, messaging, AI assistance and analytics.

```mermaid
flowchart LR
  subgraph People
    MGT[MD / Directors / CxO / GM / Zonal / RM / BM<br/>Management app + web]
    STAFF[Marketing and operations staff<br/>Desktop + web + Team app]
    VEND[Brokers / owners<br/>Partner app + WhatsApp]
    ADMIN[ATOL admin<br/>Web portal]
    CLIENT[Clients<br/>email / WhatsApp via staff - no login]
  end
  PLAT[[ATOL Transport Operations Platform]]
  subgraph External
    WA[Meta WhatsApp Cloud API]
    ZM[Zoho Mail API / IMAP-SMTP]
    AIP[Gemini / OpenAI / xAI]
    FCM[Firebase FCM / APNs]
    SMS[MSG91 SMS]
    GM[Google Maps Platform]
    PIN[India Post PIN dataset - local]
    LEG[ATOL legacy software - Phase 3]
  end
  MGT --> PLAT
  STAFF --> PLAT
  VEND --> PLAT
  ADMIN --> PLAT
  CLIENT -. emails .-> ZM
  PLAT <--> WA
  PLAT <--> ZM
  PLAT --> AIP
  PLAT --> FCM
  PLAT --> SMS
  PLAT --> GM
  PLAT -. token validate / sync / files .- LEG
  VEND <--> WA
```

| Quality goal | Target (blueprint SLAs) | Where handled |
|---|---|---|
| Post requirement < 2 s; first message out < 10 s | API write + outbox + matching job | doc 04, 12 |
| New quote on marketing screen < 5 s | Socket.IO `quote.created` | section 6 |
| 99.5 % monthly availability in business hours | PM2 cluster, health gates, monitoring | doc 07, 12 |
| Server-enforced confidentiality | permission + scope + field groups | doc 06 |
| Works on weak networks | mobile offline outbox | doc 11 |
| English + Hindi everywhere | i18n in all clients and server text | doc 09-11 |
| AI optional, never decides | adapter + kill switch + manual path | doc 05 |

## 2. Containers (runtime view)

```mermaid
flowchart TB
  subgraph Clients
    WEB[React web portal<br/>static build]
    DESK[Electron desktop<br/>loads same web build]
    MP[Flutter Partner app]
    MT[Flutter Team app]
    MM[Flutter Management app]
  end
  subgraph VPS[aaPanel VPS - single host]
    NGX[Nginx<br/>TLS, static, proxy, rate limits]
    API[NestJS API<br/>PM2 cluster x4<br/>REST + Socket.IO]
    WRK[NestJS Worker<br/>PM2 cluster x2<br/>BullMQ processors, timers, sync]
    PG[(PostgreSQL 16<br/>pg_trgm, partitions, MVs)]
    RQ[(Redis 7 - queues<br/>noeviction)]
    RC[(Redis - cache/throttle<br/>LRU)]
    FS[/Local file storage<br/>/data/files/]
    BK[/Local backups<br/>/data/backups/]
  end
  WEB --> NGX
  DESK --> NGX
  MP --> NGX
  MT --> NGX
  MM --> NGX
  NGX -->|/api, /socket.io| API
  NGX -->|static| WEB
  API --> PG
  API --> RQ
  API --> RC
  API --> FS
  WRK --> PG
  WRK --> RQ
  WRK --> RC
  WRK --> FS
  API <-->|Socket.IO Redis adapter| RQ
  PG -.pg_dump.-> BK
  FS -.rsync.-> BK
  WRK --> EXT[(External APIs)]
  API -.webhooks in.- EXT
```

| Container | Technology | Responsibility | Scaling |
|---|---|---|---|
| Nginx | aaPanel Nginx | TLS, static web build, `/api` + `/socket.io` proxy, rate limits, desktop update feed | single |
| API | NestJS 10 on Node 20, PM2 cluster | REST, auth, validation, scope/field enforcement, writes + outbox, Socket.IO gateway | vertical (instances), then second host |
| Worker | same codebase, `main.worker.ts` | all BullMQ processors, timers/escalation, matching, messaging, email sync, AI, imports, analytics refresh | more instances; separate host later |
| PostgreSQL | 16 | system of record, analytics aggregates, MVs | tuned single node -> separate DB host -> read replica |
| Redis (queue) | 7, AOF, `noeviction` | BullMQ, Socket.IO adapter pub/sub | stays single; later dedicated |
| Redis (cache) | 7, LRU | cache-manager, throttler counters | - |
| Storage | local disk behind `StorageProvider` | attachments, imports/exports, email attachments | S3/MinIO-ready |
| Web | React 18 + Vite + AntD | portal for admin/management/staff | static |
| Desktop | Electron | staff workstation: native alerts, tray, updates | per-PC |
| Mobile | Flutter, 3 flavors | partner / team / management apps (Android + iOS) | stores |

### 2.1 Deployment view

```mermaid
flowchart LR
  DEV[Developer] -->|PR| GH[GitHub Actions]
  GH -->|rsync build to releases/SHA| VPS
  subgraph VPS
    CUR[/srv/atol/current -> releases/SHA/]
    PM[PM2: atol-api x4, atol-worker x2]
    NG[Nginx + aaPanel]
    DBs[(PG + Redis)]
  end
  GH --> STORE[Play / TestFlight / installer feed]
  UPT[Uptime Kuma - staging VPS] -->|checks| NG
  SEN[Sentry] <-- errors --> PM
```

Details in doc 07.

## 3. Module boundaries (backend modular monolith)

One NestJS module per business area under `apps/api/src/modules/`. Modules talk only through exported **services** (never another module's Prisma models/repositories) and **domain events**. `M` ids match the client blueprint; `N` modules were added after the second requirement meeting.

| Id | Module (folder) | Owns (tables) | Depends on (services) | Emits (events) |
|---|---|---|---|---|
| M1 | `organisation` | zones, regions, branches, branch_*, holidays, verticals, levels, vertical_levels, designations, employees, employee_branches, delegations | access (read) | `employee.changed`, `org.changed` |
| M2 | `masters` | locations, pincodes, routes, route_stops, vehicle_types, clients, client_contacts, reason_codes, file_objects | integration/geo | `route.created` |
| M3 | `enquiries` | enquiries, enquiry_lines | masters, supply (checks), matching, tasks, rates (benchmark) | `enquiry.posted/rate_sent/closed/...` |
| M4 | `placements` | placements, placement_allocations, placement_tokens | enquiries, supply, quotes, rates, blacklist, tasks | `placement.posted/confirmed/failed` |
| M5 | `supply` | vendors, vendor_contacts, owner_broker_links, vendor_routes, vehicles, drivers, own_fleet_status_log | masters, org, blacklist | `vendor.changed` |
| M5b | `matching` | requirement_recipients | supply, org, blacklist, messaging (via events) | `matching.completed` |
| M6 | `quotes` | quotes, quote_revisions, quote_tokens | placements/enquiries (read), rates (benchmark), supply, blacklist | `quote.created/revised/withdrawn/selected` |
| M7 | `tasks` | tasks, task_escalations, task_events | org (chain), settings, messaging | `task.assigned/escalated/acknowledged` |
| M8 | `communication` | message_templates, messages, notifications, notification_preferences, quick_replies | integrations (whatsapp, sms, push, mail) | `message.status` |
| M9 | `rates` | rate_history, mv_* | placements (events) | - |
| M10 | `scorecards` | scorecards | analytics aggregates | - |
| M11 | `blacklist` | blacklist_entries | approvals | `blacklist.changed` |
| M12 | `access` | users, roles, permissions, role_*, user_roles, devices, refresh_tokens, otp_challenges, approval_rules, approval_requests | communication (OTP) | `user.permissions.changed` |
| M13 | `reports` | report_schedules, import/export jobs (files) | analytics, all read | - |
| M14 | `audit` | audit_log | - (called by interceptor/extension) | - |
| M15 | `integration` | import_batches, legacy_sync_logs, webhook_events | all (imports), legacy gateway | - |
| M16 | `config` | settings, feature_flags | - | `settings.changed` |
| M17/N4 | `wa-inbox` | wa_conversations, wa_messages | communication, supply, tasks | `wa.message.received` |
| M18/N1 | `email` | email_accounts, email_threads, email_messages, email_attachments, email_promises | ai, tasks, enquiries | `email.received/replied` |
| M19/N2 | `ai` | ai_requests, ai_usage_dailies | config | - |
| M20/N3 | `analytics` | agg_daily_*, funnels, vendor finder, Q&A | rates, scorecards, ai | - |
| M23/N5/N6 | `announcements`, `feedback` | announcements, announcement_reads, help_videos, client_feedbacks, follow_ups | communication | - |

```mermaid
flowchart TB
  subgraph Foundation
    ACC[access M12]
    CFG[config M16]
    AUD[audit M14]
    ORG[organisation M1]
    MAS[masters M2]
  end
  subgraph Core
    SUP[supply M5 + blacklist M11]
    ENQ[enquiries M3]
    PLC[placements M4]
    MAT[matching]
    QUO[quotes M6]
    TSK[tasks M7]
    RAT[rates M9]
  end
  subgraph Channels
    COM[communication M8]
    WAI[wa-inbox]
    EML[email]
    AIM[ai]
  end
  subgraph Insight
    ANA[analytics M20]
    SCO[scorecards M10]
    REP[reports M13]
  end
  ENQ --> MAT
  PLC --> MAT
  MAT --> SUP
  QUO --> PLC
  PLC --> RAT
  ENQ --> TSK
  PLC --> TSK
  TSK --> ORG
  COM --> WAI
  EML --> AIM
  WAI --> AIM
  ANA --> RAT
  SCO --> ANA
  REP --> ANA
  Core --> ACC
  Core --> AUD
  Channels --> CFG
```

Boundary rules (enforced with `eslint-plugin-boundaries` or `dependency-cruiser` in CI):

1. A module imports other modules **only via their public `*.service.ts` barrel** (`index.ts`); no deep imports, no cross-module Prisma access.
2. Cross-module side effects use `@nestjs/event-emitter` events whose listeners **enqueue outbox rows/jobs**; they never do slow or external work inline.
3. `common/` holds guards, interceptors, pipes, decorators; `integrations/` holds provider adapters; neither imports from `modules/`.
4. Foundation modules (access, config, audit, organisation, masters) may not import Core/Channels/Insight modules.
5. Dependency cycles are build failures. If two modules need each other, extract the shared concept or use an event.

## 4. Request flow

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant N as Nginx
  participant G as Guards/Pipes
  participant S as Service (tx)
  participant DB as PostgreSQL
  participant I as Interceptors
  C->>N: HTTPS POST /api/v1/quotes (JWT, Idempotency-Key)
  N->>G: proxy (limit_req, X-Forwarded-*)
  G->>G: throttler -> JwtAuthGuard -> PermissionsGuard (CASL) -> ValidationPipe (DTO)
  G->>S: handler -> application service
  S->>DB: BEGIN; domain rules; scoped Prisma writes (scope + audit extensions)
  S->>DB: INSERT quote, quote_revision, audit_log, outbox(quote.created); COMMIT
  S->>I: result entity
  I->>I: FieldMask (groups) -> response DTO mapper -> IdempotencyKey store
  I->>C: 201 JSON
  Note over DB: outbox dispatcher -> BullMQ (messaging, socket emit)
```

Pipeline order (global, in this order): request id/context (`nestjs-cls`) -> throttler -> auth (JWT/refresh/device check) -> permission guard -> **data-scope context set** -> idempotency interceptor -> validation pipe -> controller -> service transaction -> field-mask serializer -> audit (in the transaction) -> exception filter (RFC 7807 + i18n). Detail in doc 09.

Write path invariants: (1) one DB transaction per use case; (2) side effects only via outbox rows in that transaction; (3) the response is returned before any external call; (4) the same use case invoked by a worker (e.g. WhatsApp quote Flow) uses the same service with a system/vendor principal.

## 5. Background flow (timers, matching, messaging)

```mermaid
flowchart LR
  TX[(Business tx<br/>+ outbox row)] --> DISP[Outbox dispatcher]
  DISP --> QM[matching queue]
  DISP --> QT[timers queue<br/>delayed jobs]
  QM --> MS[Matching service]
  MS --> TX2[(recipients + messages)]
  TX2 --> DISP
  DISP --> QS[messaging queue]
  QS --> WA[WhatsApp / FCM / SMS / Zoho]
  WA -. webhooks .-> WH[webhooks queue] --> TX3[(status, inbound msgs, quotes)]
  QT --> ESC[Escalation processor] --> TX4[(escalation + notifications)] --> DISP
```

Full queue and job catalogue, escalation algorithm and matching pseudocode: doc 04.

## 6. Real-time flow

```mermaid
sequenceDiagram
  participant V as Vendor (app / WhatsApp Flow)
  participant API
  participant DB
  participant OB as Outbox dispatcher
  participant W as Worker
  participant IO as Socket.IO (API cluster + Redis adapter)
  participant U as Marketing client (web/desktop/Team)
  V->>API: POST /quotes
  API->>DB: tx: quote + outbox(quote.created)
  API-->>V: 201
  API->>IO: after-commit domain event -> emit 'quote.created' to requirement:{id}, branch:{id}
  OB->>W: outbox -> messaging.send (vendor confirmation) in parallel
  IO-->>U: {quoteId, requirementId, vendorId, ratePaise, revisionNo}
  U->>API: invalidate query -> GET /placements/{id}/quotes (REST is truth)
```

* Socket.IO namespace `/live`; JWT on handshake; rooms `user:`, `branch:`, `scope:`, `requirement:`, `vendor:`, `mgmt:` (doc 03 section 7).
* Emission points: API process emits after commit from event listeners; workers emit through the Redis adapter's emitter (`@socket.io/redis-emitter`) so processors (e.g. escalation) can notify clients without hosting sockets.
* Sockets are **hints**: payloads are small; clients invalidate TanStack Query keys (web/desktop) or refresh the repository stream (mobile) and always refetch on reconnect.
* Mobile apps in background rely on FCM; desktop uses the socket plus Electron notifications.

## 7. Inside each app (overview; detail in docs 09-11)

### 7.1 Backend (`apps/api`) - doc 09

```mermaid
flowchart TB
  subgraph Module [One module e.g. enquiries]
    CTRL[Controller<br/>thin: DTO in/out, decorators]
    APP[Application service<br/>use case + transaction]
    DOM[Domain rules<br/>pure functions / policies]
    REPO[Repository<br/>Prisma, scoped]
    MAP[Mappers<br/>entity -> response DTO]
  end
  CTRL --> APP --> DOM
  APP --> REPO
  APP --> MAP
  APP -->|events| EVT[(Outbox)]
  CTRL --- GUARDS[Guards - Interceptors - Pipes]
  REPO --- EXT[Prisma extensions: scope, audit, soft delete, uuid7]
```

Layers: controller -> application service -> domain rules -> repository (Prisma). Cross-cutting: guards (auth, permissions), interceptors (idempotency, field mask, audit, logging), pipes (validation), filters (errors, i18n). Process roles: `api` and `worker` started from the same codebase.

### 7.2 Web portal (`apps/web`) - doc 10

```mermaid
flowchart TB
  ROUTER[React Router<br/>lazy routes + permission guards] --> FEAT[Feature folders<br/>pages - components - hooks]
  FEAT --> HOOKS[TanStack Query hooks<br/>orval-generated]
  HOOKS --> AX[Axios instance<br/>auth refresh, error mapping]
  AX --> API[(REST /api/v1)]
  SOCK[Socket.IO provider] -->|invalidate keys| HOOKS
  FEAT --> STORE[zustand UI store]
  FEAT --> I18N[i18next EN/HI]
  FEAT --> UI[Ant Design + ProComponents + ECharts]
```

### 7.3 Desktop (`apps/desktop`) - doc 10

Electron main process (window, tray, auto-update, notifications, safeStorage) + sandboxed preload exposing a whitelisted typed IPC API; renderer = the web build with a desktop layout flag.

### 7.4 Mobile (`apps/mobile`) - doc 11

```mermaid
flowchart TB
  UI[presentation<br/>screens, widgets, Riverpod controllers] --> APPL[application<br/>use cases / notifiers]
  APPL --> DOMN[domain<br/>entities, repository interfaces]
  DOMN <--> DATA[data<br/>Dio API, drift DB, outbox, mappers]
  DATA --> NET[(REST)]
  DATA --> LDB[(SQLite via drift)]
  PUSH[FCM + local notifications] --> UI
  OUTBOX[Outbox sync engine] --> NET
  OUTBOX --- LDB
```

One Flutter project, three flavors (`partner`, `team`, `management`) with separate entry points and feature sets over a shared core.

## 8. Cross-cutting concerns

| Concern | Approach | Doc |
|---|---|---|
| Identity and access | JWT + rotating refresh, device binding, CASL RBAC, data scope, field groups | 06 |
| Audit | same-transaction `audit_log`, append-only | 06, 02 |
| Idempotency | `Idempotency-Key` + outbox + deterministic job ids | 03, 04 |
| Time | UTC in storage/API, IST in UI/working hours, `date-fns-tz` | 04 |
| Money | integer paise, `en-IN` formatting | 02 |
| i18n | keys only, EN + HI everywhere, server text by recipient language | 09-11 |
| Config | env -> settings table (cached) -> defaults; feature flags | 07, 09 |
| Observability | pino logs, Sentry, Prometheus metrics, Bull Board, Uptime Kuma | 12 |
| Resilience | adapters with timeouts, retries, circuit breakers, fallbacks (SMS, manual AI) | 05 |
| Security | OWASP checklist, DPDP notes | 06 |

## 9. Document map

| Doc | Purpose |
|---|---|
| 01 | this overview |
| 02 + `schema.draft.prisma` | data model |
| 03 | REST/Socket.IO/webhook contract |
| 04 | jobs, timers, escalation, matching |
| 05 | external integrations |
| 06 | security and permissions |
| 07 | environments, deployment, backups |
| 08 | approved package catalog |
| 09 | backend internals |
| 10 | web and desktop internals |
| 11 | mobile internals |
| 12 | NFRs, scale, observability, DR |
| `docs/adr/ADR-001..008` | decision records |
