# 08 - Approved Package Catalog

Status: draft v0.1. **Rule: no hand-rolled code where a mature, maintained package exists** - especially auth crypto, date/timezone, phone parsing, Excel I/O, retries, validation, tables, charts and forms. Adding a package needs a one-line justification in the PR and an update to this file. Version ranges are the minimum majors targeted at project start (as of late 2026); pin exact versions via the pnpm lockfile / `pubspec.lock`, and re-verify availability and maintenance status at scaffold time (Sprint 0). "Rejected" names what we deliberately did not choose.

## 1. Decisions that need explaining

| Decision | Choice | Reasoning |
|---|---|---|
| API validation | **class-validator + class-transformer** (not zod + nestjs-zod) | Native to NestJS pipes; `@nestjs/swagger` CLI plugin derives OpenAPI from the same decorated classes (single source: DTO -> OpenAPI -> typed clients); class-transformer `groups` give us field-level masking without extra code (doc 06). nestjs-zod would split validation (zod) from serialisation (classes) and add a third-party OpenAPI path. |
| Web/mobile validation | **zod schemas generated from OpenAPI by orval**; hand-written zod only for UI-only forms | The server DTOs stay the single definition; no hand-maintained shared zod package to drift. `packages/shared` therefore holds only constants and tiny pure helpers (permission codes, error codes, enums, Indian currency formatter, working-hours types), not schemas. |
| Env validation | zod in `@nestjs/config` `validate` | Few lines, fail-fast at boot; zod is already in the web toolchain. |
| API client (web) | **orval** from `/api/docs-json` | Generates typed axios functions, TanStack Query hooks, query keys and zod schemas in one pass; `openapi-typescript` rejected (types only, we would hand-write hooks). |
| Mobile local DB | **drift** (SQLite) instead of the techdoc's Isar | Isar's upstream is no longer actively maintained; drift is mature, typed, migratable and works with SQLCipher if encryption is needed. Flagged as a deliberate deviation (ADR-004 note). |
| Dates | **date-fns 3 + date-fns-tz** (API), **dayjs** on web (Ant Design 5 ships with it) | Immutable pure functions, IST handling through IANA zone; Luxon/moment rejected (moment is legacy; Luxon would be a third library). |
| Queue scheduling | BullMQ job schedulers | `@nestjs/schedule` rejected: cron without persistence/cluster safety; we need delayed jobs anyway. |
| Authorisation | `@casl/ability` + `@casl/prisma` | Standard library for ability + Prisma `where` generation; custom ACL engine rejected. |

## 2. Backend (apps/api)

| Concern | Package | Version | Why chosen | Alternative rejected |
|---|---|---|---|---|
| Framework | `@nestjs/common`, `core`, `platform-express` | ^10.4 | modules, DI, guards/interceptors, first-class BullMQ/WebSocket | Fastify adapter (multer/passport ecosystem friction); Express kept |
| Language/runtime | TypeScript ^5.5, Node 20 LTS | - | techdoc decision | Bun/Deno (ecosystem risk on aaPanel) |
| Config | `@nestjs/config` + `zod` | ^3.2 / ^3.23 | typed env, fail-fast | joi (extra lib), dotenv by hand |
| Validation | `class-validator`, `class-transformer` | ^0.14 / ^0.5 | see section 1 | nestjs-zod, joi |
| OpenAPI | `@nestjs/swagger` (CLI plugin) | ^7 | spec from decorators | hand-written YAML |
| ORM / DB | `prisma`, `@prisma/client` | ^5.22 | techdoc decision; raw SQL for analytics | TypeORM/Drizzle (not decided) |
| Prisma extensions | `prisma-extension-soft-delete` (soft delete), in-house `audit` + `scope` extensions (about 100 lines each, built on `$extends`) | latest | soft-delete package is maintained; audit/scope are domain specific and there is no mature equivalent | `prisma-soft-delete-middleware` (deprecated style, middleware API removed) |
| UUID v7 | `uuid` | ^10 (`v7()`) | standard, time-ordered ids | custom generator |
| Request context | `nestjs-cls` | ^4 | AsyncLocalStorage per request (user, scope, requestId) for Prisma extensions and logging | passing request through every call |
| Transactions | `@nestjs-cls/transactional`, `@nestjs-cls/transactional-adapter-prisma` | ^2 / ^1 | ambient transaction so nested services join one tx without passing handles | manual `tx` threading |
| Auth strategy | `@nestjs/passport`, `passport`, `passport-jwt`, `@nestjs/jwt` | ^10 / ^0.7 / ^4 / ^10 | standard JWT guard | hand-rolled JWT parsing |
| Password hashing | `argon2` | ^0.41 | argon2id, OWASP first choice | bcrypt (older), scrypt by hand |
| TOTP / 2FA | `otplib` | ^12 | RFC 6238 for optional authenticator-app 2FA; SMS/WhatsApp OTPs use `crypto.randomInt` + HMAC | speakeasy (unmaintained) |
| Authorisation | `@casl/ability`, `@casl/prisma` | ^6 / ^1 | see section 1 | custom RBAC engine |
| Rate limiting | `@nestjs/throttler` + `@nest-lab/throttler-storage-redis` | ^6 / ^1 | Redis-backed per-route/user limits | `express-rate-limit` (not Nest-native) |
| Security headers | `helmet` | ^8 | OWASP headers | manual headers |
| Compression | `compression` | ^1.7 | gzip fallback behind Nginx | - |
| Cookies | `cookie-parser` | ^1.4 | reads the httpOnly `atol_rt` refresh cookie (web) | hand-parsing the Cookie header |
| i18n (errors/text) | `nestjs-i18n` | ^10 | Accept-Language resolution, typed keys, EN/HI files | `i18next` on server (more setup) |
| Logging | `nestjs-pino`, `pino`, `pino-pretty` (dev) | ^4 / ^9 | structured JSON, request ids, redaction | winston (slower, less structured) |
| Error tracking | `@sentry/nestjs` | ^8 | stack traces + release health | self-built alerting (GlitchTip uses the same SDK) |
| Metrics | `@willsoto/nestjs-prometheus`, `prom-client` | ^6 / ^15 | `/metrics` for node-exporter/Prometheus/Grafana | custom counters |
| Tracing (optional) | `@opentelemetry/sdk-node` + auto-instrumentations | ^0.5x | traces when we outgrow logs | - |
| Health | `@nestjs/terminus` | ^10 | DB/Redis/disk/queue indicators | hand-rolled endpoint |
| Queues | `@nestjs/bullmq`, `bullmq` | ^11 / ^5 (v12 is ESM-only; pinned to 11 for Nest 10 + jest) | delayed jobs, retries, schedulers | Agenda/pg-boss (not chosen), `bull` (legacy) |
| Queue UI | `@bull-board/nestjs`, `@bull-board/api`, `@bull-board/express` | ^9.14 (installed; mounted at `/api/v1/admin/queues`, `config.manage` only) | admin dead-letter handling | custom UI |
| Redis client | `ioredis` | ^5 | required by BullMQ, adapter, cache | `node-redis` (BullMQ needs ioredis) |
| Cache | `@nestjs/cache-manager`, `cache-manager`, `@keyv/redis` | ^2 / ^5 / ^4 | TTL cache with Redis store | manual Redis get/set |
| Version compare | `semver` | ^7 | minimum app version check (`X-App-Version`) | string compare |
| Canonical JSON | `safe-stable-stringify` | ^2 | idempotency request hash (key-sorted body) | hand-rolled sort |
| Events | `@nestjs/event-emitter` | ^2 | in-process domain events (listeners enqueue outbox/jobs) | RxJS subjects |
| WebSockets | `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`, `@socket.io/redis-adapter` | ^10 / ^4 / ^8 | rooms, reconnect, scale-out | raw `ws` |
| Socket emit from workers | `@socket.io/redis-emitter` | ^5 | workers emit to rooms through Redis without hosting sockets | second socket server |
| HTTP client | `@nestjs/axios`, `axios` | ^3 / ^1 | interceptors, same lib as web | `got` (second HTTP lib) |
| HTTP retries | `axios-retry` | ^4 | exponential backoff + jitter; no hand-written retry loops | custom loops |
| Start-up retries (database connect) | `exponential-backoff` | ^3 | bounded retry with backoff and jitter for non-HTTP calls (Prisma connect, D-LT-10) | hand-written loops |
| Circuit breaker | `opossum` | ^8 | per-provider breaker | custom state machine |
| Uploads | `multer` (via `@nestjs/platform-express`), `file-type` | ^1.4 / ^19 | multipart; MIME sniffing | trusting `Content-Type` |
| Excel / CSV | `exceljs` | ^4.4 | streaming read/write of xlsx/csv, styles; API only: audit-log export (`GET /audit/export`, ATOL-323), imports templates and error workbooks; not used in the browser | `xlsx` (SheetJS, licensing/security history) |
| Templating (messages/email) | `handlebars` | ^4 | precompiled, safe templates for EN/HI bodies | string concatenation |
| PDF reports | `pdfmake` | ^0.2 | declarative, Devanagari fonts, small memory | `puppeteer` (Chromium too heavy for one VPS), `pdfkit` (lower-level) |
| HTML sanitising | `sanitize-html` | ^2 | email HTML before storing/sending | regex stripping |
| Email parse | `mailparser` | ^3 | MIME parsing for IMAP fallback and `.eml` imports | manual parsing |
| IMAP / SMTP | `imapflow`, `nodemailer` | ^1 / ^6 | fallback transport, send | `node-imap` (unmaintained) |
| Zoho Mail API | thin typed client in `integrations/zoho-mail` over `@nestjs/axios` + `simple-oauth2` for OAuth2 token refresh | ^5 | no mature maintained Node SDK for Zoho Mail; only the REST calls are in-house, auth is the library | hand-rolled OAuth refresh |
| WhatsApp Cloud API | typed client in `integrations/whatsapp` over axios | - | Meta's Node SDK is archived; only the Graph calls are in-house; Flows crypto uses `node:crypto` per Meta's sample | `whatsapp` community SDKs (unstable) |
| Push | `firebase-admin` | ^12 | FCM + APNs via FCM | direct APNs |
| SMS (MSG91) | thin client over axios | - | no maintained official SDK | `msg91-*` community packages |
| AI - OpenAI | `openai` | ^4/5 | official SDK | raw fetch |
| AI - Gemini | `@google/genai` | ^1 | official unified SDK | `@google/generative-ai` (legacy) |
| AI - xAI (Grok) | `openai` with `baseURL=https://api.x.ai/v1` | - | API is OpenAI-compatible; no extra dependency | separate SDK |
| Maps | `@googlemaps/google-maps-services-js` | ^3 | official Distance Matrix/Geocoding client | raw HTTP |
| Phone numbers | `libphonenumber-js` | ^1.11 | parsing, validation, E.164, text search for masking | regex |
| IDs for tokens | `nanoid` | ^3 (CommonJS; v5 is ESM-only and breaks the Nest build) | custom-alphabet tokens (placement tokens) | `Math.random` |
| Dates / tz | `date-fns`, `date-fns-tz` | ^3 / ^3 | IST/working-hours arithmetic | moment, manual offset math |
| Money | integers (paise) + `Intl.NumberFormat('en-IN')`; `dinero.js` rejected | - | integer paise needs no library | decimal.js (not needed) |
| GSTIN/PAN/IFSC | validator regexes via `class-validator` `@Matches` + `validator` (`isIdentityCard`/`isIFSC` etc. where present) | ^13 | maintained validators | custom regex copies |
| GSTIN checksum | `gstin-utils` | ^1 | format and check-digit validation (used by `@IsGstin`) | `gstin-validator` (broken package: missing `./certs` module), hand-written checksum |
| Scheduling/cron | BullMQ schedulers | - | persistent, cluster safe | `@nestjs/schedule` |
| Static env/secrets scan | `gitleaks` (CI) | - | secret scanning | - |
| Unit tests | `jest`, `ts-jest`, `jest-mock-extended`, `@nestjs/testing` | ^29 | standard | vitest on backend (Nest tooling is Jest-first) |
| API e2e | `supertest` | ^7 | HTTP tests | - |
| Test DB/Redis | `@testcontainers/postgresql`, `@testcontainers/redis` | ^10 | real PG16/Redis in tests (CI uses service containers) | sqlite/mocks (differ from prod) |
| Fixtures | `@faker-js/faker` | ^9 | seed/test data | hand-written fixtures |
| Contract/OpenAPI diff | `oasdiff` (CI binary) / `openapi-diff` | latest | block breaking changes | manual review |
| Lint/format | `eslint`, `typescript-eslint`, `prettier`, `eslint-plugin-import` | ^9 / ^8 / ^3 | consistency | - |
| Architecture lint | `dependency-cruiser` (or `eslint-plugin-boundaries`) | ^16 | enforce module boundaries and no cycles (doc 01) | convention only |
| DB metrics | `postgres_exporter`, `node_exporter` (host agents) | latest | Prometheus metrics for DB/host | custom scripts |
| Git hooks | `husky`, `lint-staged`, `@commitlint/cli` | ^9 / ^15 / ^19 | conventional commits | - |

## 3. Shared (packages/shared)

| Concern | Package | Version | Why | Rejected |
|---|---|---|---|---|
| Contents | constants: permission codes, error codes, enums mirrored from Prisma (generated by a script), `formatInr()`, working-hours types | - | single import for api/web/desktop | duplicating constants |
| Build | `tsup` | ^8 | dual ESM/CJS bundle for pnpm workspace | `tsc` project refs only |
| Currency format | `Intl.NumberFormat('en-IN')` wrapper | native | Indian grouping (Rs 1,25,000) | `numeral` |
| Generated API types | orval output in `apps/web/src/api/generated` (web only); mobile generated separately | - | no shared hand-written DTOs | `packages/shared-types` hand maintained |

## 4. Web portal (apps/web) and desktop renderer

| Concern | Package | Version | Why chosen | Alternative rejected |
|---|---|---|---|---|
| Framework/build | `react`, `react-dom`, `vite`, `@vitejs/plugin-react` | ^18.3 / ^5 | techdoc decision | CRA (dead), Next.js (no SSR need) |
| UI kit | `antd`, `@ant-design/icons`, `@ant-design/pro-components` (ProLayout, ProTable, ProForm, ProDescriptions) | ^5.2x / ^2 | per CLAUDE.md; data tables/forms/date pickers out of the box | MUI, Chakra, hand-built tables |
| Routing | `react-router-dom` | ^6.26 | data router + lazy routes | TanStack Router (smaller ecosystem for AntD) |
| Server state | `@tanstack/react-query`, `@tanstack/react-query-devtools` | ^5 | caching, optimistic updates, socket invalidation | SWR, Redux Toolkit Query |
| API client | `orval` (+ `axios`) | ^7 / ^1 | see section 1 | openapi-typescript + hand hooks |
| Auth refresh | `axios` interceptors + `axios-auth-refresh` | ^3 | single-flight 401 refresh | hand-rolled queue |
| Client state | `zustand` | ^5 | tiny store for UI state (tabs, filters, theme, socket status) | Redux, Context sprawl |
| Forms | `react-hook-form`, `@hookform/resolvers`, `zod` | ^7 / ^3 / ^3 | typed forms; ProForm for simple CRUD | Formik |
| Tables | AntD `Table` / ProTable; `@tanstack/react-virtual` for 1k+ row grids | ^3 | server-side pagination, column chooser; virtualisation for quote grid | ag-Grid (license), custom |
| Charts | `echarts`, `echarts-for-react` | ^5.5 / ^3 | funnels, heatmaps, maps, big data | Recharts (no heatmap/funnel depth), Chart.js |
| Maps | `@vis.gl/react-google-maps` | ^1 | official-ish Google Maps React wrapper | `google-map-react`, Leaflet (Google chosen) |
| Map marker clustering | `@googlemaps/markerclusterer`, `@types/google.maps` (types only) | ^2 / ^3 | Google's official clusterer, the pattern documented for `@vis.gl/react-google-maps`; groups ~1,000 pins into counted clusters that zoom in on click | hand-rolled grouping, `supercluster` directly |
| i18n | `i18next`, `react-i18next`, `i18next-http-backend`, `i18next-browser-languagedetector`, `i18next-parser` (CI key check) | ^23 / ^14 | EN/HI namespaces lazy loaded | `react-intl` |
| Dates | `dayjs` (+ `utc`, `timezone`, `relativeTime`) | ^1.11 | AntD native | moment |
| Phone input | `libphonenumber-js` | ^1.11 | same as API | - |
| Realtime | `socket.io-client` | ^4 | matches server | native WebSocket |
| Error handling | `react-error-boundary`, `@sentry/react` | ^4 / ^8 | boundaries + reporting | custom class components |
| Sanitising | `dompurify` | ^3 | render email HTML safely | - |
| Rich text (email compose) | `@tiptap/react` + starter-kit | ^2 | light editor, HTML output | `react-quill` (stale), Draft.js (dead) |
| Excel preview | none (server validates; preview rows returned as JSON) | - | no client parsing | `xlsx` in browser |
| Voice (web) | Web Speech API via `react-speech-recognition` | ^3 | optional dictation for remarks | custom |
| Testing | `vitest`, `@testing-library/react`, `@testing-library/user-event`, `msw`, `@playwright/test` | ^2 / ^16 / ^2 / ^7... | unit, component, e2e | Jest (slower with Vite) |
| Offline queue (desktop, Phase 2) | `idb-keyval` | ^6 | tiny IndexedDB wrapper for assisted-quote outbox | hand-written IndexedDB |
| Fonts | `@fontsource/noto-sans`, `@fontsource/noto-sans-devanagari` | ^5 | self-hosted EN/HI fonts | Google Fonts CDN |
| ICU plurals | `i18next-icu` | ^2 | plural/select in EN/HI | manual plural code |
| Cache persistence (reference data only) | `@tanstack/query-sync-storage-persister` + `@tanstack/react-query-persist-client` | ^5 | persist masters to speed startup | custom storage |
| Lint | `eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y` | - | accessibility lint | - |
| Bundle analysis | `rollup-plugin-visualizer` | ^5 | budget checks | - |

## 5. Desktop (apps/desktop, Electron)

| Concern | Package | Version | Why | Rejected |
|---|---|---|---|---|
| Runtime | `electron` | ^32+ (latest stable at scaffold) | techdoc | Tauri (team skills, Windows-only need) |
| Packaging | `electron-builder` (NSIS) | ^25 | installer + updater metadata | `electron-forge` |
| Auto-update | `electron-updater` | ^6 | generic provider on our VPS (`/desktop/latest.yml`) | custom updater |
| Dev bundling | `electron-vite` or `vite-plugin-electron` | latest | main/preload TS builds | webpack |
| Logging | `electron-log` | ^5 | file logs, crash context | console |
| Crash/error | `@sentry/electron` | ^8 | main-process + native crashes (renderer JS errors via the web app's @sentry/react) | - |
| Secure storage | Electron `safeStorage` (built in) | - | OS-encrypted refresh token | `keytar` (archived) |
| Settings | `electron-store` | ^10 | window state, preferences | manual JSON |
| Notifications | Electron `Notification` + tray | built in | persistent critical alerts | `node-notifier` |
| Single instance / deep links | Electron app APIs (`requestSingleInstanceLock`, `setAsDefaultProtocolClient`) | built in | - | - |
| Code signing | OV certificate (+ `signtool` via electron-builder) | - | avoid SmartScreen | unsigned |
| Tests | `@playwright/test` (`_electron`) | ^1.4x | smoke tests | Spectron (dead) |
| Unit tests | `vitest` | ^2 | same runner as web; tests the main-process security helpers | Jest |
| IPC payload validation | `zod` | ^3 | validates every IPC payload in main (already used by web) | hand-written checks |
| Icon generation | `sharp` (already used) | - | brand pack in `assets/brand/generated` resized and placed by `scripts/brand/apply-brand-assets.mjs`; the .ico comes ready-made in the pack (`icon-gen` removed 2026-12-12) | hand-rolled ICO writer |
| Image processing (build-time) | `sharp` | ^0.33 | upscales the logo, renders tray and taskbar badge PNGs | hand-drawn PNGs |

## 6. Mobile (apps/mobile, Flutter 3.22+ / Dart 3.4+)

| Concern | Package | Version | Why | Rejected |
|---|---|---|---|---|
| State management | `flutter_riverpod`, `riverpod_annotation`, `riverpod_generator` | ^2.5 | testable providers, async, codegen | Bloc (more boilerplate), Provider |
| Routing / deep links | `go_router` | ^14 | declarative, guards, deep links | auto_route, Navigator 1 |
| Networking | `dio` | ^5 | interceptors (auth/refresh/retry/error mapping) | `http` |
| API client codegen | `retrofit` + `retrofit_generator` (typed endpoints from our OpenAPI by hand-listing; DTOs via `freezed`/`json_serializable`) or `openapi_generator` (dart-dio) | ^4 | typed calls; contract test against the OpenAPI snapshot | hand `Map<String,dynamic>` |
| Retry | `dio_smart_retry` | ^6 | backoff on idempotent calls | custom |
| Models/codegen | `freezed`, `freezed_annotation`, `json_serializable`, `json_annotation`, `build_runner` | ^2.5 / ^6 / ^2 | immutable models, unions | hand-written copyWith |
| Local DB | `drift`, `drift_dev`, `sqlite3_flutter_libs` (+ `sqlcipher_flutter_libs` if encryption required) | ^2.2 | typed SQLite, streams, migrations; offline cache + outbox | Isar (stale upstream), Hive |
| Outbox / background | `workmanager` (Android WorkManager / iOS BGTask) + app-resume sync | ^0.5 | send queued actions when online | custom isolates |
| Secure storage | `flutter_secure_storage` | ^9 | Keychain/Keystore refresh tokens | shared_preferences |
| Preferences | `shared_preferences` | ^2 | language, flags | - |
| Push | `firebase_core`, `firebase_messaging` | ^5 / ^17 | FCM/APNs | OneSignal |
| Local notifications | `flutter_local_notifications` | ^22 | channels, foreground display, critical sound; ^23 needs compileSdk 37 and AGP 9.1 | - |
| Voice input | `speech_to_text` | ^7 | on-device STT for rates/remarks (en-IN, hi-IN) | cloud STT |
| Voice output | `flutter_tts` | ^4 | read requirement details aloud | - |
| Connectivity | `connectivity_plus`, `internet_connection_checker_plus` | ^6 / ^2 | online detection + reachability | polling |
| OTP input | `pinput` (+ `sms_autofill` on Android) | ^5 / ^0.4 | accessible 6-box OTP, autofill | custom fields |
| Biometrics | `local_auth` | ^3 | Management app unlock | - |
| Image caching | `cached_network_image` | ^3 | cache vendor/help images | `Image.network` |
| Charts | `fl_chart` | ^0.69 | KPI charts in Management app | Syncfusion (license) |
| URL launching | `url_launcher` | ^6 | `tel:`, `https://wa.me/`, maps | intents by hand |
| Sharing / files | `share_plus`, `file_picker`, `image_picker`, `open_filex` | latest | attachments, exports | - |
| Localisation | `flutter_localizations`, `intl` (ARB + `flutter gen-l10n`) | SDK | EN/HI generated l10n | `easy_localization` |
| Realtime (foreground) | `socket_io_client` | ^3 | live grid refresh for team/management | polling |
| Typed routes | `go_router_builder` | ^2 | compile-time safe routes | string paths |
| App/universal links | `app_links` | ^6 | `https://app.<domain>/m/...` deep links | custom platform channels |
| Time zones | `timezone` | ^0.9 | IST conversions from UTC | manual offsets |
| Badge count | `flutter_app_badger` | ^1 | icon badge for unread | - |
| Custom lints | `custom_lint` | ^0.6 | flavor-import and no-hardcoded-string rules | review only |
| App info/update | `package_info_plus`, `in_app_update` (Android), `upgrader` (store prompt, iOS) | ^8 / ^4 / ^7 | force/soft update prompts with `X-Min-App-Version` | custom |
| Version compare | `pub_semver` | ^2 | minimum app version check on the phone (`X-Min-App-Version`) | hand-written split |
| Device info | `device_info_plus` | ^10 | device name for device list | - |
| Permissions | `permission_handler` | ^11 | mic/notification permissions | - |
| Error tracking | `sentry_flutter` | ^10 | crashes, breadcrumbs, release health | Crashlytics only |
| Logging | `logger` | ^2 | dev logging | print |
| Flavors | `flutter_flavorizr` | ^2 | generate partner/team/management flavors | manual gradle/xcconfig |
| Lints | `very_good_analysis` | ^6 | strict lints | `flutter_lints` only |
| Testing | `flutter_test`, `mocktail`, `integration_test`, `patrol` (optional), `golden_toolkit` | - | unit/widget/integration | mockito codegen |
| Dates/numbers | `intl` (`NumberFormat.currency(locale:'en_IN', symbol:'Rs ')`) | - | Indian formats | manual |

## 7. Repo, CI and release tooling

| Concern | Tool | Notes |
|---|---|---|
| Monorepo | `pnpm` 9 workspaces + `turbo` ^2 | cached builds; Flutter outside Turbo (own pipeline) |
| Versioning/changelog | `release-please` or `changesets` | conventional commits -> tags `vX.Y.Z` |
| CI | GitHub Actions + `actions/setup-node`, `pnpm/action-setup`, `subosito/flutter-action`, `ruby/setup-ruby` + `fastlane` | |
| Mobile release | `fastlane` (supply/pilot) | AAB to Play, IPA to TestFlight; signing keys in CI secrets |
| Dependency updates | Dependabot (npm, pub, github-actions) | weekly grouped PRs |
| Container for local infra | Docker Compose (Postgres 16, Redis 7, MailHog) | doc 07 |
| API docs | Swagger UI on staging/local only | generated spec also stored as CI artifact |
