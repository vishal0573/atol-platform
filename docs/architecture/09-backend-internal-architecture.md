# 09 - Backend Internal Architecture (apps/api)

Status: draft v0.1. NestJS 10 modular monolith, one codebase, two process roles (`api`, `worker`). Overview in [01](./01-system-architecture.md); jobs in [04](./04-jobs-timers-escalation.md); security design in [06](./06-security-and-permissions.md); libraries in [08](./08-package-catalog.md).

## 1. Layering inside a module

```mermaid
flowchart LR
  HTTP[HTTP / Socket / Job / Webhook] --> CTRL[Controller<br/>adapter in]
  CTRL -->|DTO validated| APP[Application service<br/>use case, transaction, orchestration]
  APP --> DOM[Domain rules<br/>pure TS: policies, state machines, calculators]
  APP --> REPO[Repository<br/>Prisma, only place with queries]
  APP --> PORTS[Other modules' services / integration ports]
  APP --> OUT[(Outbox events)]
  APP --> MAP[Mapper -> response DTO]
```

| Layer | Responsibility | May depend on | Must not |
|---|---|---|---|
| Controller | route, HTTP status, decorators (`@RequirePermission`, `@ApiTags`), DTO in, DTO out | application service | contain business logic, call Prisma |
| Application service | one method per use case (`postEnquiry`, `selectQuote`); opens the transaction (`prisma.$transaction` via `TransactionHost`), calls domain rules, repositories, other modules' services; writes outbox rows | domain, repositories, exported services of other modules | know HTTP, import another module's repository |
| Domain rules | pure functions/classes: state machines (`enquiry.state.ts`), policies (`can-post.policy.ts`), calculators (`variance.ts`), value objects (`Paise`) - **no Nest, no Prisma** | other domain code, `packages/shared` | do I/O (unit tested with plain Jest) |
| Repository | Prisma queries (scoped client), `select` lists that respect field groups, raw SQL for analytics | Prisma client (extended) | contain rules; return Prisma types out of the module (maps to entities/read models) |
| Mapper | entity/read-model -> response DTO (class instances for class-transformer groups) | DTOs | query the DB |

Transaction rule: the application service owns it; repositories receive a `tx` handle (`PrismaTx`) from `nestjs-cls` transactional context (`@nestjs-cls/transactional` with the Prisma adapter) so nested service calls join the same transaction without passing `tx` explicitly.

## 2. Module folder template (worked example: `enquiries`)

```
apps/api/src/modules/enquiries/
  enquiries.module.ts                  # imports, providers, exports ONLY EnquiriesService (barrel)
  index.ts                             # public API of the module: services, event types, DTO types used by others
  enquiries.controller.ts              # /api/v1/enquiries ... (thin)
  enquiry-recipients.controller.ts     # /enquiries/:id/recipients
  application/
    enquiries.service.ts               # facade used by other modules (read APIs, getForMatching)
    post-enquiry.use-case.ts           # one class per significant use case
    create-enquiry.use-case.ts
    mark-rate-sent.use-case.ts
    close-enquiry.use-case.ts
    convert-to-placement.use-case.ts
  domain/
    enquiry.state.ts                   # allowed status transitions (DRAFT->POSTED->...), guards
    enquiry-distribution.policy.ts     # type gate: contract/RFQ never to brokers (R-06..R-09)
    enquiry-numbering.ts               # ENQ-YYYY-NNNNNN generation (DB sequence)
    rate-due.calculator.ts             # rate_due_at from quote deadline + working time
    duplicate-detector.ts              # same client/route/vehicle/date
    __tests__/*.spec.ts                # pure unit tests
  infrastructure/
    enquiries.repository.ts            # Prisma access (scoped), list queries with filters
    enquiries.queries.ts               # filter DTO -> Prisma where/orderBy
  dto/
    create-enquiry.dto.ts              # class-validator + @ApiProperty
    update-enquiry.dto.ts
    list-enquiries.query.dto.ts        # extends PageQueryDto
    post-enquiry.dto.ts
    enquiry.response.dto.ts            # @Expose({groups:['client_rate']}) on confidential fields
    enquiry-line.response.dto.ts
  mappers/
    enquiry.mapper.ts                  # Prisma row -> EnquiryResponseDto
  events/
    enquiry.events.ts                  # EnquiryPosted, EnquiryRateSent, ... (typed payloads)
    enquiry.listeners.ts               # reactions to other modules' events (e.g. QuoteCreated -> status QUOTING)
  jobs/
    enquiry-timers.processor.ts        # worker-side processors owned by this module (registered only in worker)
  enquiries.permissions.ts             # permission code constants: ENQUIRIES_POST = 'enquiries.post'
  enquiries.scope.ts                   # SCOPE_MAP entry: { branch:'branchId', owner:'ownerId' }
  enquiries.e2e-spec.ts                # Supertest: happy path, validation, permission + scope + IDOR
```

Conventions: files kebab-case; classes PascalCase; one exported class per file; DTOs never reused as entities; `dto/` classes are the OpenAPI source of truth; module `index.ts` is the only import path other modules may use (`import { EnquiriesService } from '@/modules/enquiries'`).

Example use case skeleton:

```ts
// application/post-enquiry.use-case.ts
@Injectable()
export class PostEnquiryUseCase {
  constructor(
    private readonly repo: EnquiriesRepository,
    private readonly outbox: OutboxService,
    private readonly tasks: TasksService,           // other module via barrel
    private readonly clock: Clock,                  // injectable now()
    @InjectTransactionHost() private readonly tx: TransactionHost,
  ) {}

  @Transactional()                                 // joins ambient tx; commits/rolls back as a unit
  async execute(id: string, dto: PostEnquiryDto, actor: AuthUser): Promise<Enquiry> {
    const enquiry = await this.repo.getForUpdate(id);                    // scoped; SELECT ... FOR UPDATE
    EnquiryState.assertCanPost(enquiry, actor);                           // domain: throws DomainError('INVALID_STATE_TRANSITION')
    const plan = EnquiryDistributionPolicy.decide(enquiry);              // brokers allowed? branches only?
    const posted = await this.repo.markPosted(enquiry.id, {
      postedAt: this.clock.now(),
      quoteDeadlineAt: dto.quoteDeadlineAt ?? defaultDeadline(enquiry, this.clock.now()),
      expectedVersion: enquiry.version,                                   // optimistic concurrency
    });
    await this.tasks.createForEnquiry(posted, actor);                    // same tx
    await this.outbox.publish(new EnquiryPosted({ id: posted.id, version: posted.version, plan }));
    return posted;                                                        // controller maps to DTO
  }
}
```

## 3. DTOs, entities and mappers

| Kind | Where | Rule |
|---|---|---|
| Request DTO | `dto/*.dto.ts` | class-validator + class-transformer (`@Type`, `@Transform` trim); `@ApiProperty` via the Swagger CLI plugin; no business logic |
| Query DTO | `dto/*.query.dto.ts` | extends `PageQueryDto`/`CursorQueryDto`, `SortQueryDto`, validated `@IsIn` sort fields |
| Domain entity / read model | `domain/` types (plain interfaces) | derived from Prisma payload types with `Prisma.EnquiryGetPayload<...>`; no Nest decorators |
| Response DTO | `dto/*.response.dto.ts` | class with `@Expose()` on every property (`excludeExtraneousValues`), `@Expose({groups:[...]})` for confidential groups, `@Transform` for BigInt -> number/string and dates -> ISO |
| Mapper | `mappers/*.mapper.ts` | `plainToInstance(EnquiryResponseDto, row, {groups})`; hand mapping only where shape changes |

BigInt: Prisma returns `bigint` for paise; a global serializer converts to JSON `number` when `<= Number.MAX_SAFE_INTEGER` (always true for rupee amounts here), else string. `Decimal` to string.

## 4. Request pipeline (guards, interceptors, pipes, filters)

Registered globally in `app.module.ts` via `APP_GUARD/APP_INTERCEPTOR/APP_PIPE/APP_FILTER` in this order:

| # | Component | Type | What it does |
|---|---|---|---|
| 1 | `ClsMiddleware` (`nestjs-cls`) | middleware | request id (`X-Request-Id`), opens AsyncLocalStorage context |
| 2 | `PinoLoggerMiddleware` (`nestjs-pino`) | middleware | request logging with `requestId`, redacts `authorization`, `password`, `otp`, tokens, phone digits |
| 3 | `ThrottlerGuard` | guard | Redis throttling with per-route overrides (`@Throttle`) |
| 4 | `JwtAuthGuard` (`passport-jwt`) | guard | validates access token, device not revoked (Redis set), permission version; `@Public()` skips |
| 5 | `AppVersionGuard` | guard | reads `X-App-Version/X-App-Flavor`, returns 426 below min |
| 6 | `PermissionsGuard` | guard | reads `@RequirePermission(...)`; builds CASL ability (cached 60 s); denies by default (route without metadata fails the inventory test); `@VendorOnly()` / `@StaffOnly()` principal checks |
| 7 | `ScopeContextInterceptor` | interceptor | resolves `ResolvedScope` into CLS (used by the Prisma scope extension); no query is executed before this |
| 8 | `IdempotencyInterceptor` | interceptor | for POST with `Idempotency-Key`: dedupe/replay (doc 03 s5) |
| 9 | `ValidationPipe` | pipe | `whitelist`, `forbidNonWhitelisted`, `transform`, `stopAtFirstError:false`; maps errors to `errors[]` |
| 10 | `AuditInterceptor` | interceptor | sets audit context (actor/role/branch/ip/device/reason from `X-Action-Reason` header or DTO) for the Prisma audit extension |
| 11 | Controller/handler | - | - |
| 12 | `FieldMaskInterceptor` | interceptor (response phase) | `instanceToPlain` with the user's field groups; strips everything not exposed |
| 13 | `ResponseEnvelopeInterceptor` | interceptor | wraps `{data, meta}` for lists |
| 14 | `AllExceptionsFilter` | filter | maps `DomainError`, `HttpException`, Prisma errors (P2002 -> 409 `DUPLICATE`, P2025 -> 404), validation to RFC 7807; localises with `nestjs-i18n` using `Accept-Language`; logs 5xx + Sentry |

Domain errors: `class DomainError extends Error { constructor(code: ErrorCode, params?, http=422) }`; codes declared once in `packages/shared/errors.ts`; i18n keys `errors.<CODE>` in `apps/api/src/i18n/{en,hi}/errors.json`; CI checks every code has both languages.

## 5. Prisma client extensions (the "scoped client")

```ts
// common/prisma/prisma.service.ts
const base = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] });
export const prisma = base
  .$extends(uuid7Extension())                   // sets id on create/createMany when absent
  .$extends(softDeleteExtension(SOFT_MODELS))   // prisma-extension-soft-delete
  .$extends(scopeExtension(SCOPE_MAP, cls))     // ANDs scope where from ResolvedScope; verifies membership on id reads/writes
  .$extends(auditExtension(AUDITED_MODELS, cls))// before/after capture -> audit_log in same tx
  .$extends(createdByExtension(cls));           // created_by from ClsStore
```

* A `SystemPrisma` provider (no scope extension, audit actor = SYSTEM) is injected only into workers/processors that explicitly need it; usage is lint-restricted to `jobs/` and `integrations/`.
* CI test `scope-registry.spec.ts` fails if a Prisma model with `branchId`/`ownerId` is neither in `SCOPE_MAP` nor in an `UNSCOPED_ALLOWLIST` with a reason.

## 6. Domain events and the transactional outbox

| Aspect | Design |
|---|---|
| In-process events | `@nestjs/event-emitter` for **same-transaction, same-process** reactions that must not fail the request (e.g. update denormalised counters) - listeners must be idempotent and fast. |
| Outbox events | `OutboxService.publish(event)` inserts into `outboxes` **inside the ambient transaction** (`topic`, `aggregate_type/id`, `payload`). After commit the dispatcher (worker, doc 04 s3.1) reads rows `FOR UPDATE SKIP LOCKED`, calls the registered **outbox handlers**, which enqueue BullMQ jobs and/or emit socket events, then marks `DISPATCHED`. At-least-once delivery -> every handler idempotent. |
| Typed events | `class EnquiryPosted implements DomainEvent { static topic = 'enquiry.posted'; constructor(readonly payload: {...}) {} }`; registry maps `topic -> handlers[]` via `@OnOutbox('enquiry.posted')`. |
| Socket fan-out | an outbox handler (or after-commit listener in the API process) emits through Socket.IO; workers use `@socket.io/redis-emitter`. |
| After-commit hooks | `afterCommit(fn)` helper (CLS-scoped) for optional non-critical work (cache invalidation, socket emit) - runs only if the tx commits. |
| Ordering | per aggregate by `(aggregate_id, id)`; handlers must tolerate reordering using entity `version`. |
| Failure | handler failure keeps the row `PENDING` with exponential `available_at`; after 8 attempts `FAILED` + Sentry alert. |

Transaction boundaries (rules): one use case = one transaction; no HTTP/provider calls inside a transaction (they happen from jobs); long loops (matching 500 vendors) use chunked inserts in one transaction (< 2 s) or per-chunk transactions with idempotent keys; `SELECT ... FOR UPDATE` for state transitions (`getForUpdate`) plus the `version` check; deadlocks retried once with jitter; isolation default READ COMMITTED, `SERIALIZABLE` only for token issuance and quote uniqueness fallback.

## 7. Process roles: API vs worker

```
apps/api/src/
  main.ts            # HTTP + Socket.IO bootstrap (PROCESS_ROLE=api): app.listen(), process.send('ready')
  main.worker.ts     # NestFactory.createApplicationContext(WorkerModule) (no HTTP): processors + schedulers
  app.module.ts      # imports ApiModule (controllers, gateways)  + CoreModule
  worker.module.ts   # imports CoreModule + all *.processors + JobSchedulersModule
  core.module.ts     # config, prisma, redis, cls, logger, outbox, integrations, i18n, all domain modules (services only)
```

| Aspect | API process | Worker process |
|---|---|---|
| Controllers/gateways | yes | no |
| Queue producers | yes (via outbox mostly) | yes |
| Processors / schedulers | no (`BullModule.registerQueue` only) | yes (`@Processor`, `upsertJobScheduler` at boot) |
| Socket.IO | server + Redis adapter | `redis-emitter` only |
| Prisma | scoped client per request | `SystemPrisma` + explicit scopes |
| Shutdown | stop accepting, drain 15 s | `worker.close()` waits for jobs 30 s |
| Env | `PROCESS_ROLE=api` | `PROCESS_ROLE=worker` |

A module declares processors in a `*.jobs.module.ts` imported only by `WorkerModule`, so business code is shared but the API never consumes queues. Local `pnpm dev` runs both with `turbo` (`dev:api`, `dev:worker`).

## 8. Configuration modules and feature flags

| Concern | Design |
|---|---|
| Static config | `ConfigModule.forRoot({ isGlobal: true, validate: envSchema.parse })`; typed `AppConfigService` with namespaced getters (`config.whatsapp.phoneNumberId`); no `process.env` outside `config/`. |
| Runtime settings | `SettingsService` over `settings` rows: typed registry `SETTINGS = { 'timers.escalation.placement.NORMAL': z.object(...) , ... }` (zod schema per key, default, description, scope support); reads cached in `cache-manager` (TTL 60 s) with invalidation on `settings.changed` events (published via Redis pub/sub so all PM2 instances refresh); writes validated, audited, secrets encrypted. |
| Feature flags | `FeatureFlagService.isEnabled('email.ai-triage', ctx?)` backed by `feature_flags` (+ rollout json: by role/branch/% user hash); `@FeatureFlag('wa.flows')` guard for routes; `/me` returns flags for clients. Defaults in code; flags removed after rollout (tracked in the decision log). No third-party flag SaaS in v1. |
| Provider selection | `settings.ai.features.<key>.provider`, `settings.wa.enabled`, `LEGACY_MODE` choose adapter implementations at runtime via a `ProviderRegistry`. |

## 9. Integration adapter pattern

All outbound integrations use ports (interfaces) with a DI token, a real adapter, a mock adapter and a contract test suite that both must pass (`*.contract.spec.ts` run against the mock always, against the real adapter in sandbox when keys exist). A `ProviderRegistry` resolves the implementation by config; every adapter is wrapped by a resilience decorator (timeout, retry, circuit breaker, metrics, redaction).

```ts
// integrations/whatsapp/whatsapp.port.ts
export const WHATSAPP = Symbol('WHATSAPP');
export interface WhatsAppProvider {
  sendTemplate(i: { to: string; template: string; language: 'en' | 'hi'; components: TemplateComponent[]; idempotencyKey: string }): Promise<SendResult>;
  sendText(i: { to: string; body: string; replyTo?: string; idempotencyKey: string }): Promise<SendResult>;
  sendInteractive(i: InteractiveMessage): Promise<SendResult>;
  markRead(providerMsgId: string): Promise<void>;
  downloadMedia(mediaId: string): Promise<{ stream: Readable; mime: string; size: number }>;
  listTemplates(): Promise<ProviderTemplate[]>;
  submitTemplate(t: TemplateSubmission): Promise<{ providerTemplateId: string }>;
  verifyWebhook(rawBody: Buffer, signature: string): boolean;
  decryptFlowRequest(body: EncryptedFlowBody): Promise<{ payload: FlowPayload; respond(r: FlowResponse): EncryptedFlowReply }>;
}
export interface SendResult { providerMsgId: string; status: 'ACCEPTED'; raw?: unknown }

// integrations/mail/mail.port.ts
export const MAIL = Symbol('MAIL');
export interface MailProvider {
  listMessages(a: { accountId: string; folder: 'INBOX' | 'SENT'; sinceCursor?: Cursor; limit: number }): Promise<{ items: ProviderMailSummary[]; nextCursor: Cursor }>;
  getMessage(a: { accountId: string; id: string }): Promise<ProviderMail>;        // headers + body + attachments meta
  getAttachment(a: { accountId: string; messageId: string; attachmentId: string }): Promise<Readable>;
  send(a: { accountId: string; from: string; to: string[]; cc?: string[]; subject: string; html: string; text?: string; inReplyTo?: string; references?: string[]; attachments?: MailAttachment[] }): Promise<{ providerMsgId: string }>;
  refreshAuth(accountId: string): Promise<void>;
}

// integrations/sms/sms.port.ts
export interface SmsProvider { send(i: { to: string; templateId: string; vars: Record<string, string> }): Promise<{ providerMsgId: string }>; }

// integrations/push/push.port.ts
export interface PushProvider { send(i: { tokens: string[]; title: string; body: string; data: Record<string, string>; channel: 'critical' | 'requirements' | 'info'; collapseKey?: string; ttlSec?: number }): Promise<{ invalidTokens: string[] }>; }

// integrations/maps/geo.port.ts
export interface GeoProvider { distanceKm(o: LatLngOrText, d: LatLngOrText): Promise<{ km: number; source: 'GOOGLE' }>; geocode(q: string): Promise<LatLng | null>; }

// integrations/storage/storage.port.ts
export interface StorageProvider { put(key: string, data: Buffer | Readable, meta: { mime: string }): Promise<void>; get(key: string): Promise<Readable>; delete(key: string): Promise<void>; signedUrl(key: string, ttlSec: number): Promise<string>; }

// integrations/ai/ai.port.ts  -> AiProvider (see doc 05 section 4)
// integrations/legacy/legacy.port.ts
export interface LegacyGateway { validateToken(t: string): Promise<TokenValidation>; pushOutcomes(b: OutcomeBatch): Promise<void>; pullChanges(entity: string, since?: string): Promise<LegacyRecord[]>; }
```

Resilience wrapper (decorator factory around each adapter method): `withResilience({ name:'whatsapp', timeoutMs:10_000, retry:{ attempts:3, retryOn:[429,500,502,503,504,'ECONNRESET'] }, breaker:{ failureRatio:0.5, window:20, resetMs:30_000 }, redact:['to','body'] })` built from `axios-retry` + `opossum` + `pino`. Adapters never throw raw vendor errors; they map to `ProviderError { retryable, code, vendorCode }` so queue processors decide retry vs fallback uniformly.

## 10. Messaging module (communication) internals

* `NotificationService.notify(event, recipients, vars)` is the **only** API other modules use to send anything. It resolves templates by recipient language, chooses channels by policy (push first for active app users, WhatsApp for others/critical, SMS fallback), creates `messages` rows with idempotency keys, writes `notifications` for in-app inbox, emits outbox `message.queued` -> `messaging.send` jobs.
* Template rendering: stored `body` with `{{var}}` placeholders rendered with `mustache`-style engine (`handlebars` precompiled templates for email HTML); WhatsApp templates map variables to ordered components.
* All sends respect user `notification_preferences` (non-critical only), quiet hours, and per-vendor reminder caps.

## 11. Pagination, filtering, exports

`PageQueryDto`, `CursorQueryDto`, `buildWhere(filterDto, FILTER_MAP)` and `buildOrderBy(sort, SORT_WHITELIST)` live in `common/query/`; list repositories return `{ rows, total }`. Exports stream via `exceljs` `WorkbookWriter` straight to the storage adapter in the `reports` queue with the requester's scope and groups snapshot, never from the request thread.

## 12. Error handling and logging

* Never swallow errors: domain errors -> 4xx with `code`; unexpected -> 500 + Sentry + log with `requestId`; worker failures -> BullMQ retry + Sentry on final failure.
* Logs are JSON (pino): `{level, time, requestId, userId, module, msg, ...}`; secrets/PII redacted by path list; log levels per env; no `console.log` (lint).
* i18n: all user-visible server text keys (`errors.*`, `notifications.*`, template ids); never concatenate sentences; Hindi files maintained with ATOL review.

## 13. Testing layout

| Level | Location | Tools |
|---|---|---|
| Domain unit | `modules/*/domain/__tests__` | Jest, no Nest |
| Service/use-case | `modules/*/application/*.spec.ts` | Jest + `@nestjs/testing`, in-memory fakes of ports |
| Repository/integration | `*.int-spec.ts` | Testcontainers PG16 + real Prisma migrations |
| API e2e | `*.e2e-spec.ts` | Supertest, per endpoint group: happy, validation, permission, scope, IDOR, idempotency |
| Jobs | `jobs/*.spec.ts` | BullMQ with real Redis (Testcontainers) + fake clock; timer -> escalation sequence |
| Contracts | `integrations/*/*.contract.spec.ts` | adapters vs mock; OpenAPI snapshot test |
| Security | `security/*.spec.ts` | route inventory, field-group DTO scan, role x endpoint matrix |

Coverage gate: 80 % on `domain/` and `application/`. Test data via builders (`EnquiryBuilder`) + `@faker-js/faker` with fixed seeds.

## 14. Application startup sequence

1. Load/validate env (zod) -> fail fast.
2. Connect Prisma, Redis (queue, cache), check migrations applied (`_prisma_migrations` matches) and raw SQL objects present.
3. Register global pipeline (section 4), Swagger (non-prod), Bull Board (admin).
4. API: start HTTP+Socket.IO, `process.send('ready')`. Worker: register processors and schedulers, start outbox dispatcher.
5. Health: `/health/ready` reports DB, Redis, queue connection, provider breakers.
