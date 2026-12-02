# 06 - Security and Permissions

Status: draft v0.1. Business rules for roles and confidential fields come from the client blueprint (R-30, R-36, R-37, Q-08) and `docs/product/03-roles-permissions.md`; this document is the **enforcement design**. Packages: [08-package-catalog](./08-package-catalog.md). Entities: [02-data-model](./02-data-model.md). Endpoints: [03-api-spec](./03-api-spec.md).

## 1. Principles

1. The server is the only authority. The UI hides things for convenience; it never protects them.
2. Three independent layers on every request: **permission (RBAC)** -> **data scope** -> **field-level confidentiality**. All three must pass; failing a layer returns 403/404 or strips the field.
3. Deny by default: a route without `@RequirePermission(...)` or an explicit `@Public()` / `@VendorOnly()` fails the CI route-inventory test.
4. Every state change is audited in the same transaction; secrets never appear in logs, audit rows or AI prompts.
5. No hand-rolled crypto: argon2, `jose`/`@nestjs/jwt`, `node:crypto` primitives (AES-256-GCM, HMAC, randomInt), otplib.

## 2. Authentication flows

| Actor | Method | Notes |
|---|---|---|
| Staff (web, desktop, Team app) | mobile or email + password; optional OTP second factor | argon2id hashes (`argon2` package, memory 64 MB, t=3, p=1); lock after 5 failures for 15 min (`failed_logins`, `locked_until`); 2FA mandatory for roles flagged `requires2fa` (MD, Directors, CFO, admins) |
| Management app | same + biometric unlock | refresh token in Keychain/Keystore; `local_auth` gate on app resume (not a server credential) |
| Partner (broker/owner) | mobile number + OTP | WhatsApp AUTHENTICATION template first, SMS fallback; no password |
| Quote link / WhatsApp Flow | signed single-use token | `QuoteToken` (hash stored), scoped to one requirement + vendor |
| Legacy integration | `X-Api-Key` + IP allow-list | key hashed, rotatable, per-integration; only `/integration/legacy/*` |
| Webhooks | provider signatures | HMAC SHA-256 raw body (WhatsApp), shared secret + allow-list (MSG91) |

```mermaid
sequenceDiagram
  autonumber
  participant C as Client app
  participant A as API
  participant R as Redis
  participant DB
  rect rgb(240,248,255)
  Note over C,A: Staff login
  C->>A: POST /auth/login {identifier,password,deviceId}
  A->>DB: user + argon2.verify; lockout counters
  alt 2FA required
    A->>C: 200 {requires2fa, challengeId}
    A-->>C: OTP via WhatsApp/SMS (hashed in otp_challenges)
    C->>A: POST /auth/2fa/verify
  end
  A->>DB: upsert device, create refresh token (family)
  A->>C: accessToken (15 min) + refreshToken (30 d)
  end
  rect rgb(245,255,240)
  Note over C,A: Vendor OTP login
  C->>A: POST /auth/otp/request {mobile}
  A->>A: throttle (3/10 min), create challenge (HMAC hash, 5 min, 5 attempts)
  A-->>C: always 200 (no enumeration); OTP sent via WA then SMS
  C->>A: POST /auth/otp/verify {challengeId, code, deviceId}
  A->>C: tokens (refresh 90 d, one active device)
  end
```

### 2.1 Tokens

| Token | Format | Lifetime | Storage |
|---|---|---|---|
| Access | JWT (`@nestjs/jwt`, HS256 -> RS256 when keys are mounted; `kid` header for rotation) | 15 min | memory (web), secure storage (mobile) |
| Refresh | opaque 256-bit random (`crypto.randomBytes`), sha256 stored in `refresh_tokens.token_hash` | staff 30 d, management 30 d, vendor 90 d | web: `httpOnly; Secure; SameSite=Strict` cookie path `/api/v1/auth`; mobile: Keychain/Keystore; desktop: OS keychain via `keytar`-class safeStorage |
| OTP | 6 digits, HMAC-SHA256 hash | 5 min, 5 attempts | `otp_challenges` |
| Quote link | 192-bit random, sha256 stored (`quote_tokens`) | until quote deadline (max 48 h) | link only |
| Signed file URL | HMAC-signed path + expiry | 5 min | URL |
| Service API key | 256-bit random, shown once, sha256 stored | until rotated (90 d reminder) | secret manager (env) |

JWT claims: `sub` (userId), `typ` (`STAFF`/`VENDOR`), `empId`/`vendorId`, `roles[]` (codes), `did` (device id), `ver` (user permission version), `iat/exp/jti`. **Permissions are not embedded** (they change); `ver` is compared with `users` cached version in Redis (`perm_ver:{userId}`); mismatch -> ability rebuilt from DB (cached 60 s). Role/permission edits bump the version for affected users, taking effect within 60 s without forced logout.

**Refresh rotation with reuse detection**: each refresh consumes the token (`used_at`) and issues a new one in the same `family_id`. Presenting an already-used token revokes the entire family and all its access (`REFRESH_REUSED`, audit + notification to the user). Concurrent refresh from one client is serialised client-side (single-flight interceptor) with a 10 s grace window server-side that returns the successor token for the same device.

### 2.2 Device binding and sessions

* `devices(user_id, device_id)` created at login; `device_id` is a random UUID generated at first install and stored in secure storage (web: `localStorage` + cookie fingerprint hash; desktop: machine id + app id).
* Refresh requires the matching `deviceId`; tokens are bound to the device row. Partner users keep **one active device** (new OTP login on another device revokes the old one; re-verification after phone change per blueprint exception table).
* Staff can have several devices; `GET /me/devices` lists them; admins revoke any device (`DELETE /users/{id}/devices/{id}` -> refresh tokens revoked, socket `session.revoked`, access token rejected through a Redis `revoked_did:{deviceId}` set checked on every request for 15 min).
* Idle timeouts: desktop auto-logout after idle (setting, default 30 min); management app biometric re-prompt after 5 min in background; refresh failure = login screen.
* New-device login for staff triggers a notification to the user (and to admin for CFO/MD).

## 3. Authorisation design

### 3.1 Permission catalogue (RBAC)

Permission code = `<resource>.<action>`; mapped to CASL `action` + `subject`. Stored in `permissions`, bundled in `roles` (`role_permissions`), assigned via `user_roles`. System roles are seeded and editable by admin (`is_system` rows cannot be deleted).

| Module | Codes |
|---|---|
| org | `org.view`, `org.manage`, `org.view`, `employees.manage` |
| access | `access.roles`, `access.roles`, `access.approvals`, `access.approvals` |
| masters | `masters.view`, `masters.manage`, `clients.view`, `clients.manage`, `config.manage`, `config.flags`, `docs.manage` |
| supply | `vendors.view`, `vendors.create`, `vendors.manage`, `vendors.approve`, `finder.view`, `finder.contact`, `supply.edit_recipients`, `supply.view_eligible_vendors`, `ownfleet.update`, `blacklist.view`, `blacklist.request`, `blacklist.approve` |
| enquiries | `enquiries.view`, `enquiries.create` (create and edit), `enquiries.post`, `enquiries.rate_sent`, `enquiries.convert`, `enquiries.close` (close, cancel, reopen), `enquiries.client_rate` (field group) |
| placements | `placements.view`, `placements.create` (create, edit, post), `placements.allocate`, `placements.own_fleet`, `placements.confirm` (confirm, complete), `placements.fail` (fail, cancel) |
| quotes | `quotes.view_all`, `quotes.submit`, `quotes.assist`, `quotes.select`, `quotes.late`, `quotes.approve_variance`, `quotes.adoption` |
| tasks | `tasks.view`, `tasks.ack`, `tasks.pause`, `tasks.reassign`, `tasks.escalate`, `tasks.sla_report` |
| rates/analytics | `rates.view`, `rates.import`, `rates.analysis`, `scores.view`, `scores.league`, `scores.config`, `dashboards.view`, `analytics.advanced`, `analytics.funnels`, `analytics.config`, `reports.registers`, `reports.export`, `reports.schedule`, `export.run` |
| comms | `comms.templates`, `comms.cost`, `comms.preferences`, `wa.inbox`, `wa.reply`, `wa.report`, `announce.read`, `announce.send`, `feedback.view` |
| email/ai | `email.inbox`, `email.reply`, `email.connect`, `email.report`, `ai.use`, `ai.ask`, `ai.briefing`, `config.ai` |
| platform | `import.run`, `audit.view`, `audit.record_history`, `integration.view`, `maps.view`, `config.manage` |

Starting role matrix (proposal; ATOL admin edits it in the portal - Q-08/Q-12). Y = granted; scope shows default `data_scope`.

| Role | Default scope | Key permissions |
|---|---|---|
| ADMIN (IT) | COMPANY | access.*, org.manage, masters.manage, config.manage, comms.templates, email.connect, config.ai, import.run, audit.view, admin; no business-data edits |
| MD, DIRECTOR | COMPANY | all `.view`, access.approvals, analytics.advanced, dashboards.view, reports.export, audit.view (MD), requires2fa |
| CMO | COMPANY (Marketing vertical) | enquiries.*, clients.*, analytics.advanced, reports.*, scores.view, email.inbox |
| CFO / FINANCE | COMPANY (FINANCE) | views + client_rate/margin/outstanding groups, reports.export; no operational edits |
| VP, GM | VERTICAL / ZONE (assigned) | views, access.approvals, dashboards.view, tasks.reassign, tasks.view |
| ZONAL_HEAD | ZONE | placements/enquiries view, tasks.reassign, vendors.approve (zone), blacklist.approve, dashboards.view |
| RM | REGION | same at region scope |
| BRANCH_MANAGER | BRANCH | placements/enquiries `.view/.create`, tasks.reassign, vendors.approve, blacklist.request/approve (first step), ownfleet.update, access.approvals |
| OPS_EXEC | BRANCH + OWN | placements.view/allocate/confirm, quotes.assist, vendors.view/create, ownfleet.update, tasks.ack, wa.inbox/reply, email.inbox (assigned) |
| MKT_EXEC | OWN + TEAM | enquiries.create/post/rate_sent/close, placements.create, quotes.select, clients.view, feedback.view |
| FIN_EXEC | per config | reports.registers, outstanding group |
| VENDOR (partner) | own vendor | no permission codes; guarded by `@VendorOnly()` and ownership |

### 3.2 Data scope enforcement

`role.data_scope` (`OWN`, `TEAM`, `BRANCH`, `REGION`, `ZONE`, `VERTICAL`, `COMPANY`) with optional per-assignment override on `user_roles`. The effective scope of a user is the **union (widest) across roles**, resolved once per request (cached `scope:{userId}:{ver}` 60 s) into:

```ts
interface ResolvedScope {
  kind: 'STAFF' | 'VENDOR';
  company: boolean;
  zoneIds: string[]; regionIds: string[]; branchIds: string[];   // expanded from zone -> region -> branch and employee_branches
  employeeIds: string[];     // OWN = [self], TEAM = self + recursive reports (manager tree, CTE cached)
  verticalId?: string;
  vendorId?: string;         // partner users only
}
```

Enforcement mechanics:

| Mechanism | Detail |
|---|---|
| Scope registry | `SCOPE_MAP` lists, per Prisma model, the columns carrying scope: e.g. `Enquiry: {branch:'branchId', owner:'ownerId'}`, `Placement`, `Task: {branch, assignee}`, `Quote` (via placement/enquiry branch), `WaConversation`, `EmailThread` (account mailbox grant), `AggDaily*` (`branchId`), `Client: {owner:'accountOwnerId'}` (clients visible company-wide to marketing; configurable), `Employee`, `Scorecard`. |
| Query injection | Prisma client extension `$allOperations` on registered models ANDs the scope `where` (`OR` of the allowed clauses) for `findMany/findFirst/count/aggregate/groupBy/update/delete`, and verifies row membership for `findUnique/update/delete` by id (otherwise `NOT_FOUND`). Context comes from `nestjs-cls` (request-scoped AsyncLocalStorage). Workers and system tasks run with `SystemScope` (explicit `runAsSystem()`; audited). |
| Raw SQL | `$queryRaw` only through `ScopedSql` helpers that require a `ResolvedScope` parameter (lint rule forbids bare `$queryRaw` outside `analytics/` repositories; those use `scopeFragment(scope, 'branch_id')`). |
| CASL | `@casl/ability` + `@casl/prisma` build an ability from permission codes + scope conditions so services can ask `ability.can('post', subject('Enquiry', row))` for state-dependent decisions and use `accessibleBy(ability).Enquiry` for lists. |
| Exceptions | **R-27**: for a *live* requirement, any authorised internal user may see its matched vendors' names/numbers and enter assisted rates (`GET /placements/{id}/recipients`, `POST /quotes/assisted`) even from another branch - implemented as an explicit `LiveRequirementAccess` rule (requirement `status in (POSTED..BROKER_SELECTED)`), not by widening branch scope; branch performance and client_rate stay scoped. Vendor master list is branch-scoped; vendor finder reads aggregates company-wide only for `finder.view` holders. |
| Partners | Every partner endpoint filters by `vendorId` from the token: requirements via `requirement_recipients.vendor_id`, quotes via `quotes.vendor_id`. A partner can never see other vendors' rates or client information. |
| Sockets | Room joins re-check scope (`requirement:*` -> requirement visible to user; `vendor:{id}` only equals own vendor). Payloads follow the field rules below. |
| Files / exports / AI | Download permission follows the owning entity; export jobs run with the requester's scope and groups snapshot; AI prompt builder uses the same `ResolvedScope` and groups. |

### 3.3 Field-level confidentiality

Field groups (`field_groups` / `role_field_groups`): `client_rate` (client/sell rate, target rate), `margin`, `outstanding`, `other_branch_perf`. (Vendor buy rates are visible to all operational roles per R-36/R-37 matrix.) Financial company data (earnings, P&L, FDs, assets) does not exist in the platform at all.

Starting matrix (Q-08 proposal; "Config" = off by default, switch on per role):

| Group | Ops staff | Marketing | BM/RM/Zonal | GM/VP | CMO | CFO/Finance | MD/Directors |
|---|---|---|---|---|---|---|---|
| Vendor (buy) rates | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| `client_rate` | No | Yes | Config | Config | Yes | Yes | Yes |
| `margin` | No | Config | No | Config | Yes | Yes | Yes |
| `outstanding` | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| `other_branch_perf` | own only | Yes | own area | own vertical | Yes | No | Yes |

Implementation:

1. Response DTO classes tag properties: `@Expose({ groups: ['client_rate'] }) clientRatePaise`. Un-tagged properties are exposed to everyone; tagged ones only when the group is in the request's `groups` option.
2. A global `ClassSerializerInterceptor` variant (`FieldMaskInterceptor`) calls `instanceToPlain(dto, { groups: userGroups, strategy: 'excludeAll'... })` with `excludeExtraneousValues`, so only whitelisted properties leave the server. Nested DTOs and arrays handled by class-transformer `@Type`.
3. **Query-level**: confidential columns are not selected when the group is missing (`select` is built by the repository from `groups`), so the data never leaves the DB for such requests; this also prevents leaking through generic JSON blobs. Aggregate/analytics endpoints never join confidential columns for unauthorised users (separate query branches).
4. **Writes**: a user without the group cannot set the field (DTO validation `@RequireFieldGroup('client_rate')` guard on the property -> `403 FIELD_NOT_ALLOWED`).
5. **Search/sort/filter** on a confidential field is rejected without the group (prevents inference).
6. Exports, reports, scheduled digests, socket payloads, push/WhatsApp text, AI prompts and audit-log views use the same group set. Audit `before/after` JSON stored in full; **viewing** audit rows applies masking by group again.
7. `READ_CONFIDENTIAL` audit row written (user, entity, group) when a response includes a tagged field (sampled per list request: one row per request per group, with entity ids count).
8. Tests: a reflection test enumerates all response DTOs and fails if a property named like `*clientRate*|*margin*|*outstanding*` lacks a group; an e2e matrix test runs each role x endpoint and asserts absence of tagged keys in JSON (deep scan) and in exports.

### 3.4 Approvals

`approval_rules` select the approver role by type (vendor onboarding -> Branch Manager/admin; blacklist -> BM then RM/head office; costlier-than-benchmark selection above variance threshold -> RM; deadline extension beyond limit; reopen). The requester cannot approve their own request. Decisions are audited and notify requester.

## 4. Audit

| Aspect | Design |
|---|---|
| What | Every mutating request (CREATE/UPDATE/DEACTIVATE), approvals, logins/logouts/failed logins, exports, reads of confidential groups, admin/config changes, permission changes, AI acceptance, device revocations, system-actor actions (escalations) |
| How | Prisma extension captures `before/after` diffs for audited models; `AuditInterceptor` adds `actor`, `role`, `branch`, `ip`, `device`, `requestId`, `reason` (required for reason-coded actions); written **in the same DB transaction** as the change so there is no change without audit |
| Storage | `audit_log` append-only, monthly partitions, `REVOKE UPDATE, DELETE`; hash chain optional later (`prev_hash`) if tamper-evidence is required by ATOL |
| Viewing | `GET /audit` with `audit.view`; before/after masked by field group; no edit/delete API exists |
| Retention | 24 months online, then archived (doc 02 s18) |
| Alerting | burst of `LOGIN_FAILED`, `REFRESH_REUSED`, `READ_CONFIDENTIAL` outliers, export spikes -> Sentry/WhatsApp alert to admin |

## 5. OWASP Top 10 (2021) checklist

| # | Risk | Control | Verification |
|---|---|---|---|
| A01 | Broken access control | deny-by-default guards, scope extension, field groups, IDOR tests on every `:id`, 404 for out-of-scope, vendor ownership filters, socket room checks, signed file URLs | Supertest role x endpoint matrix, route-inventory test, `/security-review` before auth/webhook/upload PRs |
| A02 | Cryptographic failures | TLS 1.2+/HSTS, argon2id, AES-256-GCM for tokens at rest (random IV, key from env, key id for rotation), HMAC for OTP, `node:crypto` only, secrets never logged | config tests, secret scanning (gitleaks in CI) |
| A03 | Injection | Prisma parameterised queries; raw SQL only via tagged templates (`Prisma.sql`) in reviewed repositories; DTO whitelist validation; no `eval`; Excel import cell values treated as data; CSV/Excel **formula injection** neutralised on export (prefix `'` for cells starting `= + - @`) | lint rule, import/export tests |
| A04 | Insecure design | threat model per integration; rate limits on OTP/login/quote; quote links single-use; "AI never sends" invariant; idempotency | design review (this doc) |
| A05 | Security misconfiguration | `helmet` (CSP for web build served by Nginx, `frame-ancestors none`), CORS allow-list (`app.<domain>`, `staging.<domain>`, Electron `app://`), Swagger off in prod, no stack traces, aaPanel port restricted, DB/Redis on localhost, `NODE_ENV=production`, least-privilege DB roles | deployment checklist (doc 07) |
| A06 | Vulnerable components | Dependabot, `pnpm audit --prod` gate in CI, lockfile committed, pinned Docker/Node versions, Flutter `dart pub outdated` monthly | CI |
| A07 | Identification and authentication failures | argon2id, lockout, OTP throttling, MFA for privileged, refresh rotation + reuse detection, device binding, session revocation, no account enumeration | auth e2e tests |
| A08 | Software and data integrity | lockfiles, CI-only builds for releases, signed Electron installer and Android/iOS builds, webhook signature verification, Excel import validation preview, outbox idempotency | release checklist |
| A09 | Logging and monitoring failures | pino structured logs with request id, audit log, Sentry, Uptime Kuma, failed-login/refresh-reuse alerts | observability doc 12 |
| A10 | SSRF | no user-controlled URLs fetched server-side; outbound calls only to allow-listed provider hosts (axios `baseURL` fixed); WhatsApp media fetched by id via Graph API, not by URL from payload | code review rule |

Additional controls: Nginx `limit_req` + `@nestjs/throttler` (Redis), request body limit 1 MB JSON (15 MB uploads on the file route only), file uploads sniffed by content (`file-type`), stored outside web root with random keys, served through permission-checked signed URLs with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`; React output encoding (no `dangerouslySetInnerHTML` except sanitised email HTML via `dompurify`); CSRF is not applicable to Bearer tokens, and the refresh cookie is `SameSite=Strict` scoped to `/api/v1/auth`; Electron `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP, navigation locked to the app origin; mobile: certificate validation default, no secrets in the bundle, root/jailbreak detection **not** enforced (low value, poor UX), screenshot blocking on Management app (`FLAG_SECURE`) as an option.

## 6. Secrets and key management

* `.env` per environment on the server only (`chmod 600`, owner `deploy`), never in git; `.env.example` is maintained. Provider tokens saved by admins via the portal land in `settings` encrypted with AES-256-GCM (`SECRETS_ENC_KEY`, 32 bytes base64; `key id` prefix supports rotation: re-encrypt job `maintenance.rotate-secrets`).
* JWT signing keys: `JWT_PRIVATE_KEY/JWT_PUBLIC_KEY` (RS256 recommended) with `kid`; rotation keeps previous public key for 20 min.
* Backups encrypted with `gpg` (public key on server, private key held offline by ATOL and Splicity lead).
* Dev uses throwaway keys; staging uses separate provider accounts/numbers; production secrets are never copied to staging; staging data is anonymised.

## 7. DPDP Act (India, Digital Personal Data Protection Act 2023) notes

Not legal advice; ATOL (data fiduciary) confirms with counsel. Design hooks provided:

| DPDP area | Platform design |
|---|---|
| Personal data in scope | staff (name, mobile, email), vendor/driver (name, mobile, licence, GSTIN/PAN of proprietors), client contacts, WhatsApp/email content, device ids |
| Notice and consent | in-app privacy notice at first launch (EN/HI) with timestamp; vendor consent captured at onboarding (`waOptInAt`; app OTP flow records consent version); email AI processing consent per mailbox (`ai_consent`, Q-26); client contact data processed for the contracted purpose (legitimate use/contract) |
| Purpose limitation | data used for transport operations only; AI prompts mask PII; analytics aggregates contain no contact data |
| Data minimisation | partners see only their own data; confidential groups; masked phone digits in admin lists for non-privileged roles; no Aadhaar collection (do **not** add it) |
| Accuracy and correction | edit screens + audit; vendors can request corrections through staff |
| Retention and erasure | retention table (doc 02 s18); `anonymise(vendorContact|driver|employee)` admin job replaces name/mobile/email with tokens while keeping aggregates and financial history (needed for audit/legal); erasure requests tracked as approvals |
| Security safeguards | sections 2-6; encryption in transit and at rest for secrets; encrypted backups; access logging |
| Breach response | runbook: detect (alerts), contain (revoke sessions/keys), assess, **notify Data Protection Board and affected persons** as per rules, record in an incident log (template in `docs/runbooks/incident.md`); 72-hour internal target |
| Children | not applicable (business users) |
| Cross-border transfer | AI providers (Gemini/OpenAI/xAI) and Meta process data outside India; mitigated by masking, consent, DPAs; Zoho `zoho.in` DC keeps mail in India; list sub-processors in privacy notice |
| Grievance / data principal rights | grievance contact configured in settings and shown in app About screen; export-my-data endpoint is a manual admin process in v1 |
| Roles | ATOL = data fiduciary; Splicity Dynamics = data processor during development/support (contractual clauses; staff access logged; production access via audited accounts only) |
