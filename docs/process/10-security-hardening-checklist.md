# 10 - Security hardening checklist (ATOL-639)

Status: reviewed 4 Dec 2026 against `develop` (API `apps/api`). Companion documents: [06 security and permissions](../architecture/06-security-and-permissions.md),
[07 environments and deployment](../architecture/07-environments-deployment.md) (ADR-007 aaPanel, ADR-008 local backups), [04 test strategy](./04-test-strategy.md) section 9.

Legend: **[x]** verified in code or configuration (file reference given) and, where noted, covered by a test; **[ ]** open: either a defect
(listed in section 3) or a deployment item that cannot be seen from the repository and must be checked on the real server (**verify at go-live**).
Paths are relative to `apps/api/` unless stated.

IDOR / permission matrix tests and the OWASP ZAP baseline are tracked separately (`test/idor*`, `.zap/`, `infra/security/`) and are not repeated here.

## 1. Application (verified in the repository)

### 1.1 Transport and headers

- [x] **helmet** on every response: HSTS (`max-age=31536000; includeSubDomains`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`,
      COOP/CORP `same-origin`, no `X-Powered-By`. `src/setup-app.ts` (`helmet(...)`). Test: `test/hardening.e2e-spec.ts` (headers).
- [x] **CSP** is on in production and off in development/test (`src/setup-app.ts`: `contentSecurityPolicy: production ? undefined : false`, helmet default policy: `default-src 'self'`,
      `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`). Observed on the production-mode load-test build (response headers of `/api/v1/health`).
- [x] **Swagger UI is never served in production** (`src/setup-app.ts: setupSwagger`).
- [x] **CORS is an allow-list** from `CORS_ORIGINS` with credentials; unlisted origins get no `Access-Control-Allow-Origin`, headers list is explicit
      (`src/setup-app.ts`). Test: `test/hardening.e2e-spec.ts` (echo, unlisted origin, preflight). A wildcard origin is refused in production
      (`src/config/env.schema.ts`, test `src/config/env.schema.spec.ts`).
- [x] **trust proxy** is explicit (`TRUST_PROXY`, number of proxies; `src/setup-app.ts`), so `req.ip` (rate limits, audit IP) is the nginx-supplied client address, not a spoofable
      header on a direct connection. Default is `0` (no proxy trusted). Set `TRUST_PROXY=1` behind nginx (verify at go-live, section 2).
- [x] **Request body limits**: JSON bodies use the Express default (100 KB; 413 above it); file uploads set per-route multer limits
      (`documents.controller.ts` HARD_LIMIT, `imports.controller.ts` IMPORT_MAX_BYTES, `help.controller.ts`, `announcements.controller.ts`). Test: oversized JSON in `test/hardening.e2e-spec.ts`.
- [x] **Input validation**: global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted` (`src/common/pipes/validation.pipe.ts`); unknown fields give a 422. Test: `test/hardening.e2e-spec.ts`.
- [x] **Errors** are RFC 7807 problem+json with a request id and no stack traces or driver messages (`src/common/filters/all-exceptions.filter.ts`). Test: `test/hardening.e2e-spec.ts`.

### 1.2 Authentication and sessions

- [x] **JWT**: algorithm pinned on sign and verify (`HS256` local, **`RS256` required in production**), `ignoreExpiration: false`, key id in the header
      (`src/modules/auth/auth.module.ts`, `jwt.strategy.ts`, `src/config/env.schema.ts`). Sockets and Bull Board verify with the same pinned algorithm
      (`realtime-auth.service.ts`, `admin-queues/bull-board.guard.ts`). Test: `alg=none` token refused (`test/hardening.e2e-spec.ts`).
- [x] **Access token 15 min; refresh token opaque, stored as SHA-256, rotated on every use with family reuse detection** (reuse revokes the whole family, audited)
      (`token.service.ts`, `auth.service.ts: refresh`). Test: `test/auth.e2e-spec.ts` (refresh reuse).
- [x] **Password hashing**: argon2id, 64 MB, t=3, p=1, rehash when parameters change (`password.service.ts`). Login ~140 ms per attempt measured in the load test.
- [x] **Login lockout and throttling**: 5 failures lock the account for 15 min (`LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES`); `POST /auth/login` and `/auth/otp/verify` limited to 10/min per client
      address; global default 300/min per address, Redis-backed storage (`app.module.ts` `ThrottlerModule`, `auth.controller.ts`, `src/config/throttle-limits.ts`).
      The limits were left ON during the load test (per-user client addresses via `X-Forwarded-For`, see `infra/k6/README.md`).
- [x] **OTP**: 6 digits, HMAC-SHA256 with `TOKEN_HMAC_KEY` (never stored in clear), 5 min expiry, 5 attempts counted atomically before comparing, 3 requests per hour per number,
      generic responses (no account enumeration), single active challenge per number (`otp.service.ts`).
- [x] **The OTP dev bypass cannot work in production**: refused by the env schema (`OTP_DEV_BYPASS must be empty in production`) and ignored by the service when `NODE_ENV=production`
      (`env.schema.ts`, `otp.service.ts`). Test: `src/config/env.schema.spec.ts`; the production-mode build refused to boot with the dev `.env` value during the load test.
- [x] **Key strength**: in production `TOKEN_HMAC_KEY` and `SECRETS_ENC_KEY` must be at least 32 characters (added in this ticket, `src/config/env.schema.ts`; test `env.schema.spec.ts`).
- [x] **Device binding / session revocation**: tokens carry the device id; revoked devices are refused on REST and sockets (`access.service.ts`, `jwt.strategy.ts`, `realtime-auth.service.ts`).

### 1.3 Requests, data and files

- [x] **Idempotency**: `Idempotency-Key` is mandatory on creating/posting endpoints (400 without it), the stored response is replayed on retry, and the response stored is the already-masked one
      (`src/common/idempotency/idempotency.interceptor.ts`, `IdempotencyRequired` decorators; tests `idempotency.interceptor.spec.ts`, `test/access.e2e-spec.ts`).
- [x] **File uploads**: size limit per route, content decided by magic bytes (the client's extension and mime are ignored), allow-list of kinds per feature, stored mime comes from the sniffing
      (`modules/files/sniff.ts`, `file-store.service.ts: validate`, `modules/imports/excel-io.ts: sniffKind`); stored path checked against the storage root (path-traversal guard, `file-store.service.ts: read`). Tests: `modules/files/files.spec.ts`.
- [x] **Signed download links**: HMAC-SHA256 over document, file, user and expiry; constant-time compare; expiry enforced; archived documents refused; every use audited
      (`modules/files/signed-url.ts`, `modules/documents/documents.service.ts: link/download`). TTL is the runtime setting `docs.limits.signedUrlTtlSec` (the `.env.example` key `STORAGE_SIGNED_URL_TTL_SEC` is not read by code: see defect D-6).
- [x] **Secret box (secrets at rest)**: AES-256-GCM with random 96-bit IV and auth tag, key id prefix `SECRETS_ENC_KEY_ID` for rotation, `node:crypto` only
      (`modules/email/secret-box.ts`); mailbox tokens and passwords are stored only through it. Key comes from the environment, never from the database or git.
- [x] **Webhook authenticity**: WhatsApp webhooks verified with HMAC-SHA256 over the raw body, constant time (`modules/whatsapp/domain/signature.ts`, `webhooks.controller.ts`); webhook throttle 600/min;
      MSG91 webhook refused while its shared secret is empty (`env.schema.ts`); legacy integration needs a key hash match (timing-safe) plus optional IP allow-list (`modules/legacy/legacy-key.guard.ts`).
- [x] **Audit**: every state change and every confidential read/export writes `audit_log` (actor, role, entity, before/after, IP, device, request id) through `AuditService`
      (`src/common/audit/audit.service.ts`; `test/audit.e2e-spec.ts`). Tokens, OTPs and passwords are redacted in logs (pino redact, `app.module.ts` `LoggerModule`).
- [x] **PII masking before AI**: every provider call goes through `PiiMasker` and is logged in `ai_requests` with a prompt hash (`modules/ai/ai.service.ts`, `domain/pii-masker.ts`; `pii-masker.spec.ts`).
- [x] **Spreadsheet formula injection**: every string written to an exported cell is prefixed when it starts with `= + - @` or a control character (`modules/imports/excel-io.ts: safeCell`;
      `modules/legacy/legacy-csv.ts`). Tests: `imports.spec.ts`, `legacy-csv.spec.ts`.
- [x] **Raw SQL**: no `$queryRawUnsafe` / `$executeRawUnsafe` anywhere in `src`. Dynamic fragments are built from constants and whitelisted identifiers: scope filters go through
      `fragmentToSql` (identifier regex, fails closed) in `modules/analytics/scope-sql.ts`; `Prisma.raw` is only used with constant column and view names
      (`aggregates.service.ts`, `refresh.service.ts`, `score.queries.ts`, `rate-analysis.service.ts`); values are always bound parameters. Tests: `scope-sql.spec.ts`.
- [x] **Queue dashboard** (`/api/v1/admin/queues`): needs `config.manage`, cookie-scoped, optional IP allow-list (`modules/admin-queues/bull-board.guard.ts`).
- [x] **Authorisation on the server for every route** (`JwtAuthGuard` then `PermissionsGuard` as global guards, `app.module.ts`); data scope and confidential-field masking in the service layer and `FieldMaskInterceptor`.

### 1.4 Configuration, secrets and dependencies

- [x] **No secrets in git**: `.env`, `.env.*` ignored (`.gitignore`, `apps/api/.gitignore`), `apps/api/.env.example` holds placeholders only; CI runs gitleaks (`.github/workflows/ci.yml`, job using `gitleaks/gitleaks-action`).
- [x] **Env is validated at boot** (zod, fails fast) with production-only rules: RS256 keys, empty OTP bypass, 32-character key material, no wildcard CORS (`src/config/env.schema.ts`; `env.schema.spec.ts`).
- [x] **Throw-away keys for tests**: the load test used generated RS256 keys outside the repository; nothing from the load test (env file, keys, tokens) is in git.
- [ ] **Dependency audit** (`pnpm audit --prod`, 4 Dec 2026): **0 critical, 22 high, 40 moderate, 3 low**. High items are denial-of-service class in `multer`, `body-parser`, `nodemailer`
      (also an OAuth2 TLS-validation advisory), `js-yaml` (swagger), `lodash` (`_.template` injection, not used by our code), `path-to-regexp`, `decode-uri-component`, `zod`, and in the web app
      `react-router`, `ws`. Not fixed here (major-version bumps of NestJS platform packages and nodemailer need a regression run): **defect D-3**.
- [x] **CI runs `pnpm audit --prod --audit-level=high`** on every PR, push and the nightly run (job `node`, step "Dependency audit"). Accepted exceptions are only those in `pnpm.auditConfig.ignoreGhsas` (root `package.json`) and listed in section 4 with a review date (**defect D-4, fixed**).
- [ ] **Postgres least privilege**: `atol_ro` exists (`infra/docker/postgres-init.sql`) and `DATABASE_URL_RO` is in the env schema, but **no code reads it** (analytics/export reads use the app role): **defect D-5**. On the server the app role must not be a
      superuser or the owner used for migrations (**verify at go-live**).

## 2. Deployment (cannot be verified from the repository: verify at go-live)

Source of the intended configuration: `docs/architecture/07-environments-deployment.md` sections 4 to 9.

- [ ] **TLS** on `app.<domain>` and `staging.<domain>`: Let's Encrypt via aaPanel, Force HTTPS, TLS 1.2/1.3 only, auto-renew cron and Uptime Kuma certificate alert at 14 days (doc 07 s6, s9). Check with `curl -vI` and an SSL Labs run.
- [ ] **nginx headers and limits** per doc 07 s6: HSTS (after the first full-site test), `X-Content-Type-Options`, CSP for the web app, `limit_req` zones (20 r/s API, 10 r/min login, 600 r/min webhooks), `client_max_body_size 20m`,
      `X-Request-Id` forwarded, `/metrics` and `/api/docs` blocked or basic-auth protected. Note the API (helmet) and nginx both set `X-Frame-Options`; nginx sends `DENY`, helmet `SAMEORIGIN`: make sure only one value reaches the browser.
- [ ] **`TRUST_PROXY=1`** in the PM2 environment and nginx sets `X-Forwarded-For` from `$remote_addr` (not appending a client-supplied value); otherwise every user shares one rate-limit bucket or a client can spoof its address.
- [ ] **PM2**: apps `atol-api` (cluster) and `atol-worker` run as the unprivileged `deploy` user, `NODE_ENV=production`, `PROCESS_ROLE`, log rotation (`pm2-logrotate`), `kill_timeout` for graceful BullMQ shutdown.
      The real file is `infra/pm2/ecosystem.config.js` (script `dist/worker.js`; `WORKERS_ENABLED=false` on the API app). Check `pm2 env` of each app after deploy (**defect D-2, fixed**).
- [ ] **Host**: ufw (22/80/443 only; aaPanel port restricted to office IPs), SSH key only and no root login, fail2ban, unattended security upgrades, aaPanel panel on a changed port with SSL, 2FA and a custom admin path (doc 07 s4 steps 2-3).
- [ ] **Postgres**: listens on 127.0.0.1 only, separate roles `atol_app` (DML only, not superuser), `atol_ro` (SELECT) and a migration role, `pg_hba.conf` with `scram-sha-256`, strong passwords from the server secret store, `shared_preload_libraries=pg_stat_statements`.
- [ ] **Redis**: bind 127.0.0.1, `requirepass`, `appendonly yes`, `maxmemory-policy noeviction` for the queue instance and a second `allkeys-lru` instance for cache and throttler (doc 07 s4 step 5); set `REDIS_URL` / `REDIS_CACHE_URL` with the password. The development compose file runs Redis without a password (local only).
- [ ] **Production secrets**: RS256 key pair (`JWT_PRIVATE_KEY_PATH` mode 600, owned by `deploy`), `SECRETS_ENC_KEY` and `TOKEN_HMAC_KEY` generated with `openssl rand -base64 32`, `OTP_DEV_BYPASS` empty, `METRICS_TOKEN` and Bull Board credentials changed, `.env` mode 600 and outside the release directory.
- [ ] **Backups (ADR-008, local only)**: nightly `pg_dump -Fc` (01:30 IST) checked with `pg_restore --list`, `gpg`-encrypted with a SHA-256 file, retention 30 dailies and 12 monthlies, weekly config archive, files archive to `/data/backups` (doc 07 s9 scripts), `status.json` checked by Uptime Kuma, **one restore test per month** with a recorded result, backup directory mode 700 and the gpg private key held off the server. The backups are on the same host, so a disk loss loses both: accept in writing (ADR-008) or add an off-box copy.
- [ ] **Staging protections**: basic auth plus `X-Robots-Tag noindex`, anonymised data only, WhatsApp test number (doc 07 s6).
- [ ] **Monitoring/alerts**: Sentry DSN set, uptime checks (health, WebSocket, webhook GET, certificate), disk alert at 80 %, failed-login and 5xx alerts. Disk, RAM and queue checks: `infra/scripts/check-system.mjs` on a 5-minute cron, thresholds and responses in `docs/runbooks/alerts.md`.

## 3. Gaps found and what was done

| # | Finding | Severity | Action |
|---|---|---|---|
| D-1 | Production env accepted weak key material (`TOKEN_HMAC_KEY` from 16 characters, any `SECRETS_ENC_KEY`) and a wildcard `CORS_ORIGINS` with credentials | Low | **Fixed**: production rules in `src/config/env.schema.ts`, tests in `src/config/env.schema.spec.ts` |
| D-2 | Standalone worker (`dist/worker.js`) did not boot (`SettingsService` missing), ran only messaging and the analytics refresh, and the WhatsApp **webhook processor** and the **scheduled-report worker** were not part of `WorkerModule`; doc 07 named a script that is not built | High for the PM2 split deployment | **Fixed**: `WorkerModule` now also loads `WhatsAppModule` (webhook consumer) and `ReportsSchedulerModule` (reports, nightly scores, trend check), with a headless Socket.IO emitter so realtime hints reach the API's clients; the webhook consumer obeys `workersEnabled()` like the others (it used to run in the API regardless); the `timers` consumer stays in the API and is skipped in the worker so nothing runs twice. Doc 07 section 5 lists every queue and where it runs. Remaining: the `timers` consumer is still in the API (its handlers live in request-path services) |
| D-3 | `pnpm audit --prod`: 22 high (DoS class, nodemailer OAuth2 TLS validation) | Medium | **Fixed** except one (section 4): `multer`, `body-parser`, `path-to-regexp`, `lodash`, `js-yaml`, `decode-uri-component`, `ws` through `pnpm.overrides`; `nodemailer` 6 to 10 and web `react-router-dom` 6 to 7 as direct upgrades; `zod` is accepted with a review date |
| D-4 | No dependency audit in CI | Low | **Fixed**: CI step `pnpm audit --prod --audit-level=high` |
| D-5 | `DATABASE_URL_RO` is configured but unused; analytics and exports read with the write role | Low | **Raised** |
| D-6 | Config drift: `STORAGE_SIGNED_URL_TTL_SEC` and `METRICS_TOKEN` are in `.env.example`, but the first is not read (TTL is a runtime setting) and there is no `/metrics` endpoint in the API (doc 07 and 12 expect one) | Low | **Raised** |
| D-7 | `audit_log` is a single table; doc 12 s3 expects monthly range partitions (2M rows loaded in the load test, queries were still fast; matters for archival) | Low | **Raised** |
| D-8 | Hardening headers not covered by any test before this ticket | Info | **Fixed**: `test/hardening.e2e-spec.ts` |

## 4. Dependency advisories not fixed (review every month, next review 2027-01-15)

CI audits **production** dependencies only (`pnpm audit --prod --audit-level=high`): build tools and test runners are not shipped, and a full audit would fail on advisories that only a major upgrade of the desktop toolchain can clear. Those are listed here so they are not forgotten. To accept a production advisory, add its GHSA id to `pnpm.auditConfig.ignoreGhsas` in the root `package.json` and add a row below in the same pull request; nothing else may be ignored and the audit level stays at `high`.

Fixed on 2026-12-04 (production): multer 2.0.2 to 2.5.x, body-parser 1.20.4 to 1.20.9, path-to-regexp 8.2.0 to 8.4.x, lodash 4.17.21 to 4.18.x, js-yaml 4.1.0 to 4.3.2, ws 8.21.3 to 8.23.x (all by override, patch or minor), nodemailer 6.10.1 to 10.x (used only through `createTransport`/`sendMail`), react-router-dom 6.30 to 7.18 (web). Also fixed in dev tooling: vitest 2 to 3.2.7 (critical advisory, web, desktop, shared), tinypool, picomatch, tmp, glob (overrides).

| Advisory | Where | Severity | Why not fixed | Review |
|---|---|---|---|---|
| GHSA-mrhx-c7xc-m3w5 `zod` memory exhaustion on very large arrays without a length limit (affects all zod below 4.6.6, including 3.25.x) | production: api, web, desktop | High | Fix exists only in zod 4, a major upgrade of every schema in the API (env, AI outputs, settings), the web forms and `@hookform/resolvers`. Exposure is low: the API uses zod for its own env, admin settings and AI output (public request bodies are validated by class-validator DTOs, not zod); in the web and desktop apps it only validates the user's own form input. Migrate to zod 4 as a planned task | 2027-01-15 |
| GHSA-qr28-fpjm-wq7f `decode-uri-component` quadratic time on malformed percent-encoded input | production: api (via `@googlemaps/google-maps-services-js` > `query-string` 7) | High | The only fix is 0.5.1, which is ES-module only; `query-string` 7 loads it with `require`, so the override broke Jest and is not safe for CommonJS builds (tried and reverted). The input is URLs that our own code builds for Google Maps requests, never user-supplied strings. Remove when `@googlemaps/google-maps-services-js` moves off `query-string` 7 or we call the Distance Matrix API directly | 2027-01-15 |
| `electron` 32.x, 12 advisories (high) | desktop app runtime (devDependency, so not in the prod audit) | High | Needs Electron 41/42, several major versions: renderer sandbox, `electron-updater`, `electron-vite` and installer changes. The app loads only the ATOL web origin (navigation and permission rules are unit-tested in `apps/desktop/src/main/security.test.ts`). Plan the Electron upgrade before the desktop release is distributed | 2027-01-15 |
| `tar` (19 advisories, one critical) via `electron-builder` / `app-builder-lib`; `app-builder-lib`, `builder-util-runtime` (electron-updater) | desktop build tooling | High / critical | Fix is `electron-builder` 26 plus `tar` 8 (major). Build-time only, runs on trusted CI input; do together with the Electron upgrade | 2027-01-15 |
| `sharp` 0.33 (3 advisories, image libraries) | desktop devDependency (`apps/desktop/scripts/gen-icons.mjs`) | High | Fix is sharp 0.35; used offline on our own brand images only | 2027-01-15 |
| `extract-zip` (2), `vite` 5 (1, dev server file check) via `electron` / `electron-vite` | desktop tooling | High | No patched `extract-zip` exists; vite 5 is pinned by `electron-vite` 2. Dev machine only | 2027-01-15 |
