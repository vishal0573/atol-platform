# 03 - API Specification

Status: draft v0.1. Base URL `https://app.<domain>/api/v1`. OpenAPI 3 is generated from NestJS decorators on every build (`@nestjs/swagger` CLI plugin) and served at `/api/docs` on staging/local only. The generated spec is the contract: web/desktop clients and zod schemas are generated from it with orval; mobile DTOs are generated from it with `openapi-generator` or hand-mapped `freezed` classes checked by a contract test (doc 11). Entity names follow [02-data-model](./02-data-model.md); packages follow [08-package-catalog](./08-package-catalog.md).

## 1. Conventions

| Topic | Rule |
|---|---|
| Versioning | URL prefix `/api/v1`. Breaking change = `/api/v2` running side-by-side. Mobile sends `X-App-Version` (semver) and `X-App-Flavor` (`partner`/`team`/`management`); API answers `426 APP_UPGRADE_REQUIRED` below `settings.app.minVersion.<flavor>` and adds `X-Min-App-Version`. |
| Naming | Plural kebab-case nouns (`/vehicle-types`); JSON keys `camelCase`; enum values as in Prisma; actions are sub-resources with POST (`POST /placements/{id}/confirm`). |
| Content | `application/json; charset=utf-8`. Uploads `multipart/form-data`. Errors `application/problem+json`. |
| Auth | `Authorization: Bearer <JWT>`; webhook endpoints use signatures instead. Other headers: `X-Device-Id` (required on mobile/desktop), `Accept-Language: en|hi` (error messages and server-rendered text), `X-Request-Id` (echoed; generated if absent). |
| Dates | ISO 8601 with offset, stored/returned UTC (`2026-12-03T09:30:00.000Z`); date-only fields `YYYY-MM-DD` (IST calendar day). |
| Money | Integer **paise** in fields named `*Paise`. Never decimals. |
| IDs | UUID strings. Human numbers (`ENQ-2026-000123`) are separate `number` fields and are also accepted in `GET /enquiries/by-number/{number}`. |
| IDs in URLs | Ownership/scope checked on every `:id` route (IDOR tests mandatory, doc 06). A resource outside the caller's data scope returns **404**, not 403, unless the caller has the permission but is blocked by state (409/422). |
| Concurrency | `enquiries`, `placements` return `version`; mutating calls require `If-Match: "<version>"` (or `version` in body); stale = `409 VERSION_CONFLICT`. |
| Idempotency | See section 4. |
| Rate limiting | Redis-backed throttler. Headers `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`; `429` with `Retry-After`. Defaults: 300 req/min/user, 60/min/IP unauthenticated; login 10/min/IP, OTP request 3/10 min/mobile, quote submit 30/min/vendor, webhooks 600/min/IP. |
| Soft-deleted / inactive | Hidden unless `includeInactive=true` (needs `<module>.manage`). |

## 2. Pagination, filtering, sorting

| Style | Used for | Request | Response |
|---|---|---|---|
| Offset | tables, registers, masters | `?page=1&pageSize=25` (max 100) | `{ "data": [...], "meta": { "page": 1, "pageSize": 25, "total": 483, "totalPages": 20 } }` |
| Cursor | feeds: notifications, WhatsApp inbox, emails, audit, messages | `?limit=30&cursor=<opaque>` (max 100) | `{ "data": [...], "meta": { "nextCursor": "eyJ..." | null, "limit": 30 } }` |

* Filtering: flat query params named after fields: `?status=OPEN,POSTED&branchId=<uuid>&from=2026-12-01&to=2026-12-03&q=mumbai`. Comma = OR within a field; multiple params = AND. `from/to` apply to the resource's primary date (documented per endpoint). `q` is a trigram search over the resource's search columns.
* Sorting: `?sort=-createdAt,number` (leading `-` = descending); only whitelisted fields (400 `INVALID_SORT` otherwise).
* Totals for large tables (messages, audit) are omitted (`total: null`) unless `?withTotal=true`.
* Exports use `POST /exports/{report}` (job, section 5.19) - never `?pageSize=100000`.

## 3. Error format (RFC 7807)

```json
{
  "type": "https://api.atol.example/problems/validation-failed",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "detail": "One or more fields are invalid.",
  "requestId": "01JH...",
  "errors": [
    { "field": "lines[0].qty", "code": "MAX", "message": "Quantity must be at most 500", "params": { "max": 500 } }
  ]
}
```

* `message`/`title`/`detail` are localised from `Accept-Language` (nestjs-i18n, files `i18n/{en,hi}/errors.json`); clients prefer to localise from `code` + `params` themselves (mobile does, so offline-queued errors render in the current language).
* `code` is a stable machine key (UPPER_SNAKE). `errors[].code` mirrors class-validator constraint names mapped to short codes (`REQUIRED`, `MIN`, `MAX`, `PATTERN`, `ENUM`, `UNIQUE`, `INVALID_FORMAT`).
* 5xx never leak internals; `detail` is generic and `requestId` is the support handle (also in Sentry).

| HTTP | `code` examples |
|---|---|
| 400 | `MALFORMED_JSON`, `INVALID_QUERY`, `INVALID_SORT`, `IDEMPOTENCY_KEY_REQUIRED` |
| 401 | `UNAUTHENTICATED`, `TOKEN_EXPIRED`, `REFRESH_REUSED` (family revoked), `DEVICE_REVOKED`, `OTP_INVALID`, `OTP_EXPIRED` |
| 403 | `FORBIDDEN` (missing permission), `FIELD_NOT_ALLOWED`, `ACCOUNT_LOCKED`, `PASSWORD_CHANGE_REQUIRED` (administrator temporary password still in force: only `GET /me`, `POST /me/password`, logout and refresh answer), `VENDOR_BLACKLISTED` |
| 404 | `NOT_FOUND` (also out-of-scope) |
| 409 | `VERSION_CONFLICT`, `DUPLICATE` (unique violation, `errors[].field` set), `IDEMPOTENCY_IN_PROGRESS`, `QUOTE_LOCKED`, `ALREADY_ACKNOWLEDGED` |
| 410 | `LINK_EXPIRED`, `LINK_USED` (quote links) |
| 413/415 | `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` |
| 422 | `VALIDATION_FAILED`, `QUOTE_DEADLINE_PASSED`, `REQUIREMENT_CLOSED`, `BROKERS_NOT_ALLOWED_FOR_TYPE`, `VEHICLE_BLACKLISTED`, `DRIVER_BLACKLISTED`, `MISSING_VEHICLE_DETAILS`, `INVALID_STATE_TRANSITION`, `IDEMPOTENCY_KEY_REUSED` |
| 426 | `APP_UPGRADE_REQUIRED` |
| 429 | `RATE_LIMITED`, `OTP_THROTTLED` |
| 503 | `PROVIDER_UNAVAILABLE` (e.g. AI budget exhausted: `AI_BUDGET_EXHAUSTED` is 503 with `retryable:false`) |

## 4. Validation rules (class-validator, enforced server-side for every DTO)

All strings are trimmed (`@Transform`), `whitelist: true` + `forbidNonWhitelisted: true` in the global `ValidationPipe` (unknown fields rejected), `transform: true` with `enableImplicitConversion: false` (explicit `@Type`).

| Field type | Rule |
|---|---|
| Mobile | Parsed by `libphonenumber-js`, default region `IN`; stored E.164-without-plus digits (`919876543210`); `@IsIndianMobile()` custom decorator wrapping `isValidPhoneNumber` + mobile type check |
| Email | `@IsEmail()`, lower-cased, max 120 |
| PIN | `^[1-9][0-9]{5}$` |
| GSTIN | `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` (checksum optional validator) |
| PAN | `^[A-Z]{5}[0-9]{4}[A-Z]$` |
| Vehicle reg no | upper-case, spaces/hyphens stripped, `^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$` (BH series accepted) |
| Rate | integer paise, `1 <= ratePaise <= settings.quote.maxRatePaise` (default 5,00,00,000 = Rs 5,00,000) |
| Quantity | integer `1..500` (settings-driven) |
| Deadlines | `quoteDeadlineAt` must be in the future at post time and `<= deadlineAt`; enquiry `rateDueAt >= postedAt` |
| Free text | max 2,000 chars (remarks), 150 (names); control characters stripped; HTML not allowed (stored as plain text, escaped on output) |
| Enums | `@IsEnum`; unknown value = `ENUM` error |
| Collections | `@ArrayMaxSize` (lines <= 50, recipients <= 500 per call) |
| Files | MIME sniffed with `file-type` (not trusted from header); allow-list: pdf, xlsx, xls, csv, png, jpg, webp, docx, msg/eml; max 15 MB (attachments), 25 MB (enquiry customer email / RFQ files, M03-US-03), 10 MB (imports), 5 MB (images); AV scan optional via `clamscan` job |
| Business rules | Run in domain layer, not DTOs: contract/RFQ enquiries cannot be distributed to brokers (`BROKERS_NOT_ALLOWED_FOR_TYPE`); blacklisted entities rejected at every entry point; vehicle number + driver mobile mandatory before `CONFIRMED` (setting `placement.requireVehicleDetails`, Q-07) |

## 5. Idempotency

* Header `Idempotency-Key: <uuid>`. **Required** (400 `IDEMPOTENCY_KEY_REQUIRED`) on: `POST /quotes`, `POST /quotes/assisted`, `POST /placements`, `POST /enquiries`, `POST /placements/{id}/confirm`, `POST /placements/{id}/allocations`, `POST /tasks/{id}/acknowledge`, all `POST /public/quote-links/*`. Optional elsewhere. Mobile outbox uses the action's client UUID as the key (doc 11).
* Storage: `idempotency_keys(scope, key)` where `scope` = user id (or token id for public links). Stored 24 h with `request_hash` (sha256 of method+path+canonical body) and the stored response.
* Behaviour: first call executes and stores the response; replay with same key + same hash returns the stored status/body with header `Idempotent-Replay: true`; same key + different hash = 422 `IDEMPOTENCY_KEY_REUSED`; same key while first still running = 409 `IDEMPOTENCY_IN_PROGRESS` (client retries after `Retry-After: 1`). Implemented as a Nest interceptor over the `idempotency_keys` table (unique insert wins the race).
* Webhooks dedupe by `webhook_events(provider, event_id)` instead.

## 6. Endpoints

Permission column: `public` = no token, `auth` = any authenticated user, `vendor` = partner-app user, otherwise a permission code (`module.action`). Every list endpoint applies **data scope** automatically (doc 06); every response passes the **field masking** serializer. "->" shows the response; all responses are wrapped as in section 2/3 unless noted. Reads of confidential groups add `READ_CONFIDENTIAL` audit rows.

### 6.1 Auth and session (`auth`)

**Refresh token delivery.** Mobile clients keep the refresh token in the JSON body (secure storage). The web portal and the desktop shell send `X-Client: web` on every request; for those clients `POST /auth/login` and `POST /auth/refresh` omit `refreshToken` from the body and set an httpOnly cookie instead: `atol_rt=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=<refresh TTL>` (`Secure` is dropped only when `NODE_ENV` is `development` or `test`). `POST /auth/refresh` and `POST /auth/logout` read the cookie, and logout (or a failed refresh) clears it. CORS allows credentials for the origins in `CORS_ORIGINS`, and `X-Client` is an allowed request header. Partner OTP verify always returns the token in the body (mobile only).

| Method | Path | Permission | Request -> Response |
|---|---|---|---|
| POST | /auth/login | public | `{identifier (mobile or email), password, deviceId, platform, appFlavor?, fcmToken?}` -> `{accessToken, refreshToken, expiresIn, user, requires2fa?:true, challengeId?}` |
| POST | /auth/2fa/verify | public | `{challengeId, code}` -> tokens |
| POST | /auth/otp/request | public | `{mobile, purpose:'LOGIN', deviceId}` -> `{challengeId, resendAfterSec, expiresInSec}`; sends WhatsApp AUTHENTICATION template, SMS fallback; always 200 (no account enumeration) |
| POST | /auth/otp/verify | public | `{challengeId, code, deviceId, platform, appFlavor, fcmToken?}` -> tokens (vendor 90-day refresh) |
| POST | /auth/refresh | public | `{refreshToken?, deviceId}` -> new token pair (rotation; reuse revokes family). The token comes from the body or, if absent, the `atol_rt` cookie (body wins). 401 `UNAUTHENTICATED` if neither is present |
| POST | /auth/logout | auth | `{refreshToken?, allDevices?}` -> 204; also clears the `atol_rt` cookie (the cookie token is used when the body has none) |
| POST | /auth/password/change | auth | `{currentPassword, newPassword}` -> 204 |
| POST | /auth/password/forgot | public | `{identifier (staff mobile or email)}` -> `200 {challengeId, resendAfterSec, expiresInSec}`. If an ACTIVE, unlocked staff user matches, a 6-digit OTP (purpose `PASSWORD_RESET`) is sent to the user's registered mobile; the answer is the same 200 shape for unknown, vendor, inactive or locked identifiers (no account enumeration). Limits: `THROTTLE_OTP_PER_10MIN` per IP and `OTP_RESENDS_PER_HOUR` per account (429 `OTP_THROTTLED`, `Retry-After`). OTP uses `OTP_TTL_SEC` and `OTP_MAX_ATTEMPTS` |
| POST | /auth/password/reset | public | `{identifier, code (6 digits), newPassword}` -> `204`. Password policy: 10-128 characters with at least one lower-case letter, one upper-case letter and one digit (422 `VALIDATION_FAILED`, `errors[]` on `newPassword`). Errors: 401 `OTP_INVALID` (wrong code, unknown identifier, no pending code), 401 `OTP_EXPIRED`, 429 `OTP_THROTTLED` (attempts exhausted, 5 per code). On success all refresh tokens and devices of the user are revoked (every session ends), the failed-login counter and lock are cleared, the user gets an in-app notification `password.changed`, and must log in again with the new password. Audit: `UPDATE User` with reason `PASSWORD_RESET_REQUESTED` / `PASSWORD_RESET` (never the code or the password) |
| GET | /me | auth | profile, roles, permission codes, `canDecideApprovals` (may decide any approval kind: menu flag), field groups, data scope (resolved ids), language, feature flags, min app version |
| PATCH | /me | auth | `{language?, name?}` -> profile |
| PUT | /me/devices/current | auth | `{fcmToken, appVersion, name}` -> 204 (token refresh) |
| GET | /me/devices | auth | list own devices |
| DELETE | /me/devices/{id} | auth | revoke own device |
| POST | /me/account-deletion | auth | `{reason?: string<=500}` -> `201 {id, status:'REQUESTED', requestedAt}`; idempotent: if one is already REQUESTED it is returned with `200`. Notifies administrators (`account.deletion_requested`). Audit `CREATE AccountDeletionRequest` |
| GET | /me/account-deletion | auth | latest request `{id, status, requestedAt, reason, processedAt, note}` or `204` when none |
| DELETE | /me/account-deletion | auth | cancel while REQUESTED -> `204`; `404` when nothing is pending. Audit `UPDATE` |
| GET | /admin/account-deletion-requests | `access.sessions` | offset page; `?status=REQUESTED\|CANCELLED\|COMPLETED\|REJECTED`; rows `{id, status, reason, requestedAt, dueBy (requestedAt + 30 days), processedAt, processedById, note, user:{id, type, name, mobile, email, status}}` |
| GET | /admin/integrations | config.manage | read-only status of WhatsApp, SMS (MSG91), Zoho, system SMTP, Google Maps, Firebase push, AI providers, Sentry, legacy link and storage: `[{key, enabled, configured, fields:[{name, secret, set, hint}]}]`. `hint` is `••••` plus the last 4 characters for secrets (nothing for short ones) and the plain value for non-secret settings. No reveal by design; keys change in the server settings file. `no-store`. D-113 |
| POST | /admin/account-deletion-requests/{id}/complete | `access.sessions` | `{note?}` -> `200 {id, status:'COMPLETED', processedAt}`. Deactivates the user, revokes all sessions, refresh tokens and devices, anonymises name / mobile / email / password and push tokens (employee or vendor contact too); business history and audit are kept. Personal files are removed: files owned by the person (`FileObject.entityType` User / Employee / VendorContact with their id, e.g. profile photo or selfie) and identity documents (`docType` KYC, DL, PAN) the person uploaded or owns that are linked to no vendor and no client. Their `FileObject` rows get `deletedAt`, those documents are archived, and the stored bytes are deleted after the transaction commits (best effort; a failure is logged by key and never undoes the anonymisation). Documents linked to a vendor or client (RC, insurance, permit, GST, agreements), enquiry attachments, imports, email attachments, WhatsApp media and reports stay. The audit entry carries `personalFilesRemoved`. 422 `INVALID_STATE_TRANSITION` if not REQUESTED; 403 on your own request; last administrator / last MD or Director cannot be removed. Audit `DEACTIVATE` |
| POST | /admin/account-deletion-requests/{id}/reject | `access.sessions` | `{note}` (required, <=500) -> `200 {id, status:'REJECTED', processedAt}`. Audit `REJECT` |
| GET | /me/notifications | auth | cursor feed; `?unread=true` |
| POST | /me/notifications/{id}/read, /me/notifications/read-all, /me/notifications/{id}/ack | auth | 204 |
| GET/PUT | /me/notification-preferences | auth | mute non-critical per channel (critical cannot be muted) |

### 6.2 Organisation (`org`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | /zones, /regions, /branches | org.view / org.manage | filter `zoneId`, `regionId`, `q`; branch detail includes working hours, coverage |
| GET/PATCH | /zones/{id}, /regions/{id}, /branches/{id} | org.view / org.manage | PATCH `isActive` to deactivate |
| PUT | /branches/{id}/working-hours | org.manage | 7-row array |
| GET/PUT | /branches/{id}/coverage | org.view / org.manage | locations + `SERVICE`/`RETURN_HUB` |
| GET/POST/DELETE | /holidays | org.view / org.manage | scope zone/branch/company |
| GET | /verticals, /levels | org.view | read-only reference |
| GET/PUT | /vertical-levels | org.view / org.manage | switch level on/off per vertical (R-43) |
| GET/POST/PATCH | /designations | org.view / org.manage | |
| GET/POST | /employees | org.view / employees.manage | filter `branchId`, `verticalId`, `designationId`, `status`, `q`; scope-limited |
| GET/PATCH | /employees/{id} | org.view / employees.manage | PATCH manager/backup/delegate; reassign triggers task reassignment job |
| POST | /employees/{id}/deactivate | employees.manage | `{reassignToEmployeeId}` -> open tasks reassigned, sessions revoked |
| PUT | /employees/{id}/branches | employees.manage | extra branch mappings |
| GET/POST/DELETE | /employees/{id}/delegations | employees.manage / auth (self) | leave delegation |
| GET | /org/tree | org.view | zone > region > branch > employee tree (scope-limited) |
| GET | /org/escalation-chain/{employeeId} | org.view | resolved chain with skipped levels (diagnostic) |

### 6.3 Access control (`access`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | /users | access.roles / access.roles | link employee or vendor contact; create sends invite |
| GET/PATCH | /users/{id} | access.roles / access.roles | lock/unlock, reset 2FA |
| GET/POST/PATCH | /roles | access.roles / access.roles | `dataScope`, permissions[], fieldGroups[] |
| PUT | /roles/{id}/permissions, /roles/{id}/field-groups | access.roles | replace sets (audited) |
| GET | /permissions, /field-groups | access.roles | catalogue |
| PUT | /users/{id}/roles | access.roles | with optional scope override |
| GET | /users/{id}/devices | access.roles | |
| DELETE | /users/{id}/devices/{deviceId} | access.roles | remote logout |
| POST | /users/{id}/sessions/revoke | access.roles | revoke all refresh tokens |
| GET | /approvals | access.approvals | `?status=PENDING&type=` (my approvals queue) |
| GET/POST | /approvals/{id}, /approvals | access.approvals / auth | request approvals (deadline extension, costlier selection) |
| POST | /approvals/{id}/approve, /approvals/{id}/reject | access.approvals | `{note}` |
| GET/PUT | /approval-rules | access.roles | |

### 6.4 Masters (`masters`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /locations, /locations/{id} | masters.view | `q` trigram incl. aliases |
| POST/PATCH | /locations | masters.manage | duplicates warn on (name,state) |
| GET | /pincodes/{pin} | auth | -> `{pin, city, district, state, offices[]}` (local table; Redis-cached) |
| GET/POST/PATCH | /routes | masters.view / masters.manage | `originId`, `destinationId`; POST auto-creates return route if `createReturn:true`; distance resolved by job |
| POST | /routes/resolve | staff with masters.manage, enquiries.create or placements.create | `{originId, destinationId}` find-or-create (with return route, audited); returns the route plus `created` |
| GET | /lookups/{branches,regions,vehicle-types,locations,routes,reason-codes} | any staff user | light picker rows `{id, code, name, nameHi, ...}`; branches/regions follow the data scope; active rows only unless `isActive=false` |
| GET | /audit/actors | audit.view | `?q=` (2+ chars) people for the actor filter |
| GET | /audit/export | audit.view + export.run | xlsx of the filtered log, max 5000 entries, masked like the list, writes an EXPORT audit row |
| GET | /routes/{id}/distance | masters.view | cached Google distance (refresh `?refresh=true` needs manage) |
| GET/PUT | /routes/{id}/stops | masters.view / manage | |
| GET/POST/PATCH | /vehicle-types | masters.view / manage | |
| GET/POST/PATCH | /clients | clients.view / clients.manage | `outstandingPaise` only with field group `outstanding` |
| GET/POST/PATCH/DELETE | /clients/{id}/contacts | clients.view / manage | |
| GET/POST/PATCH | /reason-codes | masters.view / manage | `?type=` |
| GET/PATCH | /settings, /settings/{key} | config.manage / config.manage | secrets returned masked; changes audited; Redis-cached |
| GET/PUT | /escalation-ladder, GET /escalation-ladder/chain?branchId | config.manage | escalation ladder (US-M16-05): PUT validates offsets (422 `OFFSET_ORDER` etc.), 409 `VERSION_CONFLICT` on a stale `expectedVersion`, audited, raises version; chain = branch escalation names from reporting lines |
| GET/PUT | /feature-flags | config.manage | |

### 6.5 Supply network (`supply`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /vendors | vendors.view | filter `type,status,appStatus,baseLocationId,routeId,q`; scope: all authorised staff see eligible vendors of live requirements (R-27) via `/placements/{id}/recipients`; the master list is branch-scoped |
| POST | /vendors | vendors.create | status `PENDING_APPROVAL`; creates approval request |
| GET/PATCH | /vendors/{id} | vendors.view / vendors.manage | |
| POST | /vendors/{id}/approve, /reject, /suspend, /reactivate | vendors.approve | `{reasonCodeId?, note}` |
| POST | /vendors/{id}/invite | vendors.manage | sends WhatsApp invitation template with app link; sets `appStatus=INVITED` |
| GET/POST/PATCH/DELETE | /vendors/{id}/contacts | vendors.view / manage | mobile unique platform-wide (409 `DUPLICATE`) |
| GET/PUT | /vendors/{id}/routes | vendors.view / manage | vendor_routes; bulk replace |
| GET/PUT | /vendors/{id}/owners | vendors.manage | owner_broker_links (for brokers) |
| GET | /vendors/{id}/scorecard | vendors.view | scorecard + trend |
| GET | /vendors/{id}/activity | vendors.view | quotes, placements, messages summary |
| GET/POST/PATCH | /vehicles | vendors.view / vendors.manage | `?ownerVendorId&isOwnFleet&status&regNo` |
| GET/POST/PATCH | /drivers | vendors.view / manage | |
| GET | /vendor/vehicles | partner (vendor session) | my own vehicles (`ownerVendorId` = my vendor) with `availability` {state, availableFrom, pin, placeName}; US-M21-04 |
| POST | /vendor/vehicles/{id}/availability | partner, Idempotency-Key | `{available, pin?, availableFrom?}`: free from a date at a PIN (city from M22) or not available; another vendor's vehicle is 404, a blacklisted one `VEHICLE_BLACKLISTED`; audited. Staff read `availability` in `/vehicles` |
| GET | /fleet/own | ownfleet.update | own fleet board (availability, location, driver) |
| POST | /fleet/own/{vehicleId}/status | ownfleet.update | `{status, locationId?, driverId?}` writes `own_fleet_status_log` |
| GET | /blacklist | blacklist.view | `?entityType&kind&status&active` |
| POST | /blacklist | blacklist.request | `{entityType: VENDOR|OWNER|VEHICLE|DRIVER, entityId, kind: BLACKLIST|SUSPENSION, reasonCodeId, remarks, evidenceFileId?, effectiveFrom?, until?}` -> `REQUESTED` |
| POST | /blacklist/{id}/approve | blacklist.approve | -> `ACTIVE` (or `APPROVED_SCHEDULED` when `effectiveFrom` is in the future) |
| POST | /blacklist/{id}/reject | blacklist.approve | -> `REJECTED` |
| POST | /blacklist/{id}/request-reinstatement | blacklist.request | `ACTIVE -> REINSTATEMENT_REQUESTED` (still blocks) |
| POST | /blacklist/{id}/reinstate, /reinstate/reject | blacklist.approve | -> `REINSTATED` / back to `ACTIVE` |
| GET | /blacklist/check | auth | `?entityType=&entityId=` -> `{blocked, entryId?}` (used by app forms) |

### 6.6 Enquiries (`enquiries`)

| Method | Path | Permission | Request -> Response |
|---|---|---|---|
| GET | /enquiries | enquiries.view | filters `status,type,branchId,ownerId,clientId,from,to,q`; `clientRatePaise` masked unless `client_rate` |
| POST | /enquiries | enquiries.create | `{type, duration, priority, clientId, clientContactId?, branchId?, lines[{routeId,vehicleTypeId,qty,loadingAt,material?,weightT?,stops?,targetRatePaise?}], contract?{months,monthlyQty,startOn}, remarks?, internalRemarks?, quoteDeadlineAt?, rateDueAt?, attachmentFileIds[], sourceEmailThreadId?, schedule?:{postAt}}` -> enquiry (status DRAFT) |
| GET | /enquiries/{id} | enquiries.view | detail with lines, attachments, recipients summary |
| GET | /enquiries/by-number/{number} | enquiries.view | |
| DELETE | /enquiries/{id} | enquiries.create | discards a draft that was never posted (the Team app calls it when a copied draft is abandoned); only its creator, only `DRAFT`; soft delete, audited `draft_discarded` |
| PATCH | /enquiries/{id} | enquiries.create | needs `If-Match`; edits after posting create `version+1` and notify recipients |
| POST | /enquiries/{id}/post | enquiries.post | runs matching (immediate types) or branch-only distribution (RFQ/contract); returns recipients preview if `?dryRun=true` |
| POST | /enquiries/{id}/pause, /resume | enquiries.post | `{reasonCodeId}` pauses clock |
| POST | /enquiries/{id}/extend-deadline | enquiries.post | `{quoteDeadlineAt}`; beyond limit creates approval (`DEADLINE_EXTENSION`) |
| POST | /enquiries/{id}/rate-sent | enquiries.rate_sent | `{clientRatePaise?, sentAt?, note?}` sets `rateSentAt`, status `RATE_SENT_TO_CLIENT`, completes the RATE_TO_CLIENT task |
| POST | /enquiries/{id}/convert | placements.create | `{lines:[...]}` -> placements created, status `CONVERTED` |
| POST | /enquiries/{id}/close | enquiries.close | `{outcome, reasonCodeId, remarks}` |
| POST | /enquiries/{id}/reopen | enquiries.close | approval-gated |
| POST | /enquiries/{id}/cancel | enquiries.close | `{reasonCodeId}` |
| GET | /enquiries/{id}/recipients | enquiries.view | recipients with delivery/contact status |
| POST/DELETE | /enquiries/{id}/recipients | enquiries.post | add/remove vendor or branch before/after posting |
| GET | /enquiries/{id}/quotes | quotes.view_all | grid + benchmarks |
| GET | /enquiries/{id}/timeline | enquiries.view | tasks, escalations, messages, status changes |
| POST | /enquiries/duplicate-check | enquiries.create | `{clientId, routeId, vehicleTypeId, date}` -> `{data: likely duplicates in scope, hidden: count outside scope}` (same client, open status, same route and vehicle type, loading within 12 h of the date) |
| POST | /enquiries/{id}/copy | enquiries.create | new DRAFT with every field except dates (loading, quote deadline, contract start), status, quotes, recipients and attachments; needs `Idempotency-Key`; an enquiry outside the caller scope is 404; a caller who only sees it as a recipient branch gets the copy in their home branch |
| POST | /enquiries/attachments | enquiries.create | multipart `file` (PDF, XLSX, XLS, DOCX, MSG, EML, JPG, PNG; up to 25 MB; content sniffed) -> `{id, fileName, mime, sizeBytes}`; pass the id in `attachmentFileIds`; an id can be claimed only by the user who uploaded it |
| GET | /enquiries/{id}/attachments/{fileId}/link | enquiries.view | scope-checked signed, expiring download link (audited); 404 outside scope, 403 for partners |
| DELETE | /enquiries/{id}/attachments/{fileId} | enquiries.create | removes the file from an editable enquiry (soft delete, audited) |
| POST | /enquiries/parse | enquiries.create | `{text|fileId}` -> AI-filled draft (`wa.extract/ email.triage` path; never saved) |

### 6.7 Placements (`placements`)

| Method | Path | Permission | Request -> Response |
|---|---|---|---|
| GET | /placements | placements.view | filters `status,branchId,ownerId,clientId,routeId,from,to,q,mine=true` |
| POST | /placements | placements.create | `{enquiryId?, clientId, branchId, routeId, vehicleTypeId, qtyRequired, priority, loadingAt, loadingPoint?, unloadingPoint?, quoteDeadlineAt?, deadlineAt, clientRatePaise?, remarks?, internalRemarks?, attachmentFileIds[], postNow?:true}` -> placement; `postNow` triggers `matching.distribute-requirement` job; response includes `jobId` |
| GET | /placements/{id} | placements.view | detail, allocations, token(s) |
| PATCH | /placements/{id} | placements.create | `If-Match`; recipients informed of changes |
| POST | /placements/{id}/post | placements.create | when created as draft |
| GET | /placements/{id}/recipients | placements.view | **R-27**: any authorised internal user sees eligible vendor names/numbers for a live requirement; includes matchTrace, contactStatus |
| POST | /placements/{id}/recipients | placements.create | `{vendorIds[]}` manual add (+ sends) |
| DELETE | /placements/{id}/recipients/{recipientId} | placements.create | |
| POST | /placements/{id}/recipients/{recipientId}/call-note | quotes.assist | `{contactStatus: CALLED|NOT_REACHABLE|DECLINED, note}` |
| GET | /placements/{id}/quotes | quotes.view_all | quote grid with benchmark chips |
| GET | /placements/{id}/allocations | placements.view | |
| POST | /placements/{id}/allocations | placements.allocate | `{source, vendorId?, quoteId?, vehicleId?, vehicleRegNo?, driverId?, driverName?, driverMobile?, ratePaise?, reportingAt?}`; own fleet: `source:'OWN_FLEET', vehicleId, driverId, ratePaise (internal)`; blacklist/vehicle checks; costlier-than-benchmark may require approval |
| PATCH | /placements/{id}/allocations/{lineNo} | placements.allocate | vehicle/driver details, reporting time |
| POST | /placements/{id}/allocations/{lineNo}/confirm | placements.confirm | requires vehicle number + driver mobile; `SELECTED -> CONFIRMED`; updates `qtyConfirmed` and placement status (`PARTIALLY_PLACED`/`FULLY_PLACED`) |
| POST | /placements/{id}/allocations/{lineNo}/back-out | placements.allocate | `{reasonCodeId}`; line returns `PENDING`, suggests next best quote; vendor score updated |
| POST | /placements/{id}/confirm | placements.confirm | convenience: confirm all `SELECTED` lines atomically (placement becomes `PARTIALLY_PLACED`/`FULLY_PLACED`) |
| POST | /placements/{id}/complete | placements.confirm | vehicles reported for loading: placement `COMPLETED`, lines `CONFIRMED -> COMPLETED`; **writes `rate_history` rows from the CONFIRMED lines and issues `placement_tokens`** (product 04 s1.2); partial completion needs a reason |
| POST | /placements/{id}/fail, /cancel | placements.fail | `{reasonCodeId, remarks}`; fail escalates |
| POST | /placements/{id}/extend-deadline | placements.create | |
| GET | /placements/{id}/timeline | placements.view | |
| GET | /placements/{id}/tokens | placements.view | issued tokens with the masked `hint` only (never the full token). Status ISSUED / CONSUMED / REVOKED / EXPIRED |
| POST | /placements/{id}/tokens/{tokenId}/reveal | placements.view (same data scope; 404 outside it) | `200 {token}` for an ISSUED, unexpired token; else 422 `SECRET_NOT_REVEALABLE`. `Cache-Control: no-store`, throttled 30 per 10 min, audit `READ_CONFIDENTIAL PlacementToken` with reason `REVEAL_SECRET` (no token in the log). D-113 |
| POST | /placements/{id}/feedback-request | placements.view | sends client feedback WhatsApp (Phase 2) |

### 6.8 Quotes (`quotes`)

| Method | Path | Permission | Request -> Response |
|---|---|---|---|
| POST | /quotes | vendor | partner submits: `{placementId|enquiryId, enquiryLineId?, vehicleTypeId?, ratePaise, rate2Paise?, qtyAvailable, availability, availableAt?, remarks?, clientRequestId}` -> quote with revisionNo. Checks: vendor is a recipient, deadline (late flagged/blocked by setting), not blacklisted, one live quote per line (second = revision). Vendors never receive other vendors' rates |
| PATCH | /quotes/{id} | vendor | edit before deadline -> new `quote_revisions` row |
| POST | /quotes/{id}/withdraw | vendor | |
| POST | /quotes/{id}/decline | vendor | `{reason?}` "not available" |
| GET | /quotes/mine | vendor | partner "my quotes" cursor feed, statuses SUBMITTED/SELECTED/REJECTED |
| POST | /quotes/assisted | quotes.assist | staff on behalf: `{placementId|enquiryId, vendorId, ratePaise, ..., source:'PHONE'|'WA_REPLY'|'EXCEL', note}`; sets `isAssisted`, `enteredBy`; sends confirmation WhatsApp to vendor |
| GET | /quotes/{id} | quotes.view_all | includes revisions (staff), benchmark snapshot |
| GET | /quotes/{id}/revisions | quotes.view_all | |
| POST | /quotes/{id}/select | quotes.select | marks `SELECTED` (other live quotes of that line become `NOT_SELECTED`), locks, moves allocation line to `SELECTED`; approval if above benchmark variance threshold |
| POST | /quotes/from-whatsapp | quotes.assist | `{waMessageId}` -> creates quote from AI extract after human confirm |
| POST | /quotes/import | quotes.assist | `{placementId, fileId}` -> `ImportBatch` (preview), see 6.18 |

### 6.9 Public quote links (no login; signed single-use token) (`public`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /public/quote-links/{token} | public | requirement summary (route, vehicle, qty, loading time, deadline, staff contact) -> `410 LINK_EXPIRED/LINK_USED`; rate-limited by IP and token |
| POST | /public/quote-links/{token}/quotes | public | `{ratePaise, qtyAvailable, availability, availableAt?, remarks?}` + `Idempotency-Key`; token consumed on first success (`used_at`); `source=LINK` |
| POST | /public/quote-links/{token}/decline | public | |

### 6.10 Tasks, timers, escalation (`tasks`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /tasks | tasks.view | `mine=true`, `status`, `type`, `branchId`, `overdue=true`; each row includes `dueAt`, `ackDueAt`, `escalationLevel`, `overdue`, `remainingSec` (working-hours aware) |
| GET | /tasks/{id} | tasks.view | with escalations and events |
| POST | /tasks/{id}/acknowledge | tasks.ack | stops ack timer; cancels pending ack escalation jobs; `Idempotency-Key` |
| POST | /tasks/{id}/complete | tasks.ack | |
| POST | /tasks/{id}/reassign | tasks.reassign | `{assigneeId, backupId?, reason}`; history kept |
| POST | /tasks/{id}/pause, /resume | tasks.ack | `{reasonCodeId}`; paused time excluded |
| POST | /tasks/{id}/escalate | tasks.ack | manual "need help" / escalate now |
| POST | /tasks/{id}/escalations/{level}/acknowledge | tasks.ack | acknowledges an escalation notice |
| GET | /escalations | tasks.view | management view of fired escalations, filter by level/branch/period |
| GET/PUT | /settings/timers | config.manage | timer matrix by type x priority (stored in `settings`) |

### 6.11 Rates and intelligence (`rates`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /rates/benchmark | rates.view | `?routeId&vehicleTypeId` -> last, MTD, 1/3/6/12-month avg, same-month-LY, min/max/median, sample size |
| GET | /rates/history | rates.view | cursor; `routeId,vehicleTypeId,vendorId,from,to,sourceVehicle` |
| GET | /rates/route-trend | rates.view | monthly averages (seasonal view), `years=2` |
| GET | /rates/exceptions | rates.view | placements above benchmark with selector |
| GET | /rates/variance | rates.view | by branch/employee |
| POST | /imports/rates | import.run + rates.import | Implemented (Sprint 6, ATOL-633). Historical rates (12 to 24 months) through the import centre (upload, preview, `POST /imports/{id}/approve`); columns `date, origin, origin_state, destination, destination_state, vehicle_type, vendor, branch, rate_rupees, qty`; route, vehicle type or branch not found = error row, vendor not found = warning (row imported with no vendor); rows land in `rate_history` flagged `is_imported` |
| GET | /rates/import/{batchId}/unresolved | rates.import | Implemented. Rows of a rates import that did not resolve, grouped by unresolved value |
| GET | /rates/analysis/seasonal | rates.analysis + rates.view | Implemented. `routeId,vehicleTypeId,years=1..3,includeInternal`; monthly `{month,avgPaise,minPaise,maxPaise,n}` and the seasonal index by calendar month |
| GET | /rates/analysis/summary | rates.analysis + rates.view | Implemented. `by=region|zone|branch|broker|route`, `from,to`; `{key,label,n,avgPaise,medianPaise,minPaise,maxPaise,stdPaise}`; scope-filtered, own fleet excluded unless `includeInternal` |
| GET | /rates/analysis/exceptions | rates.analysis + rates.view | Implemented. Rates beyond `sigma` (default setting, 2) sample standard deviations of their route and vehicle type (groups of at least 5); `{ratedPaise,meanPaise,stdPaise,z,direction=ABOVE|BELOW,sample,imported}`; paged |

### 6.12 Scorecards and analytics (`analytics`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /scorecards | scores.view | Implemented (Sprint 6, ATOL-601). `subjectType=VENDOR|BRANCH|EMPLOYEE`, `periodType=DAY|WEEK|MONTH` + `periodStart`, or a custom `from,to` (computed live), `branchId`, `q`; ranked inside the viewer's scope; row `{subjectId,name,score,rank,sampleSize,noActivity,lowVolume,metrics}`; `source=SNAPSHOT|LIVE`, `asOf` |
| GET | /scorecards/{subjectType}/{subjectId} | scores.view | Implemented. One scorecard with the per-measure `metrics`, `trend[]` (`history` periods) and the paused-time footnote; vendors add `vendor{status,blacklisted,blacklistReason}` (reason needs `blacklist.view`); 404 outside the scope |
| GET | /vendors/{id}/scorecard | vendors.view + scores.view | Implemented. Same as the vendor detail above |
| POST | /scorecards/{subjectType}/{subjectId}/refresh | scores.view | Implemented. On-demand recompute of one entity, 1 per minute per user (`RATE_LIMITED`), updates the stored snapshot |
| POST | /scorecards/refresh | scores.config | Implemented. Runs the nightly job now (all snapshots; idempotent) |
| GET | /scorecards/config | staff | Implemented. Measures, current and default weights, thresholds |
| PUT | /scorecards/config | scores.config | Implemented. `{subject: employee|branch|vendor, weights:{measure:n}}`, must total 100; audited |
| GET | /scorecards/league | scores.league | Implemented (ATOL-602). `level=branch|region|zone|employee`, period as above; `{rank,id,name,score,sampleSize,noActivity,trend=up|down|flat|none,previousScore,drill}`; region and zone rows are the sample-weighted mean of their branches |
| GET | /scorecards/inactive-brokers | scores.view + vendors.view | Implemented. `days` (default setting 180), `q`; brokers with no quote or activity, inside the viewer's scope |
| GET | /scorecards/me | partner | Implemented. Own score, rank and quote speed for the month |
| GET | /leaderboard/vendors | auth (vendor/staff with scores.league) | Implemented (ATOL-615). `month=YYYY-MM`; top 10 vendors, blacklisted excluded, vendors under 5 trips listed as not ranked; no rates |
| POST | /placements/{id}/feedback-request | placements.confirm | Implemented (ATOL-615). COMPLETED placements only; returns `{requestId,token,path,expiresAt}` (token stored as SHA-256, valid 14 days, a newer link voids the older one) |
| GET, POST | /public/feedback/{token} | public (throttled) | Implemented. GET shows placement number, route and client; POST `{rating:1..5,comment?}`; second use `LINK_USED` (410), expired `LINK_EXPIRED` (410). A rating of 2 or less alerts the placement owner |
| GET | /feedback | feedback.view | Implemented. Inside the placement scope; `branchId,clientId,maxRating,from,to`; `summary{count,average,byRating}` |
| GET | /analytics/drill | analytics.advanced | Implemented (ATOL-609). `level=zone|branch|executive` (`zoneId` / `branchId` parents), period as the funnels, `compare=none|previous|yearAgo|custom` (+ `compareFrom,compareTo`); `rows[]` and `total` with enquiry and placement counts, `comparison{delta}` and a `reconciliation` block proving child sums equal the total |
| GET | /analytics/trend-alerts | analytics.advanced | Implemented (ATOL-610). `days`; rate moves beyond the threshold in routes the viewer has history for; averages only with `rates.view` |
| GET, PUT | /analytics/trend-alerts/config | analytics.advanced / analytics.config | Implemented. `{enabled,thresholdPct,windowDays,baselineDays,minSamples,roles[]}` |
| GET | /analytics/summary | dashboards.view | KPI tiles for scope |
| GET | /analytics/funnel/enquiries, /analytics/funnel/placements | analytics.funnels | Implemented (Sprint 5). `period=today|week|mtd|last7|last30|lastMonth|ytd` or `from,to` (IST days, max 24 months), `groupBy=none|branch|region|zone|employee`, `branchId,regionId,zoneId,ownerId`, placements `unit=placements|vehicles`. `total` and `data[]` rows carry `counts`, `stages[]` (each with a `drill` = register + filter params), rates and target markers; `freshness` per view |
| GET | /analytics/vehicle-share | analytics.funnels | Implemented. Confirmed and completed allocation lines by source, `groupBy=none|branch`, `sources[]` ordered by share with `drill` |
| GET | /analytics/lost-business | analytics.funnels | Implemented. `by=reason|client|month`, `kind=ENQUIRY_LOST|PLACEMENT_FAILED`; whole months |
| GET, PUT | /analytics/targets | analytics.funnels / analytics.config | Funnel targets (`enquiryConversionPct`, `placementSuccessPct`, `rateSentInTimePct`), company or `branchId` override, stored in the settings registry; `null` clears |
| GET | /analytics/refresh-status | analytics.config | last refresh of each materialized view |
| POST | /analytics/refresh | analytics.config | refresh the views now (the BullMQ job `analytics` does it every 15 minutes) |
| GET | /analytics/heatmap | analytics.advanced | Implemented (ATOL-610). Route x month matrix, `kind=volume|rate` (rate needs `rates.view` and `vehicleTypeId`), `months` up to 24, `routes` busiest (default 30), `branchId`; `{months[],routes[],data[[monthIdx,routeIdx,value]],cells[],min,max}` (ECharts shape) |
| GET | /analytics/communication-cost | comms.cost | Implemented. `from,to` as `YYYY-MM` (max 24 months), `branchId`; rows per month, branch and channel with messages, billable and cost in paise, GST shown separately; scope-filtered |
| GET | /analytics/app-adoption | dashboards.view | |
| GET | /analytics/vendor-finder | finder.view | Implemented. `?routeId&vehicleTypeId&months=0|1|3|6|12&vendorType&q&branchId&nearby&includeBlacklisted&rank=lowest|average|last|trips|score|name` -> ranked rows `{rank,vendorId,firm,type,trips,sampleSize,lowSample,lastTripAt,quotes,wins,winRatePct,blacklisted,nearby,lowestPaise,averagePaise,lastPaise,contact}`. Rates from completed placements only; the three rate fields and rate ranking need `rates.view` or `placements.allocate`, `contact` needs `finder.contact`; blacklisted vendors are hidden unless `includeBlacklisted` and `blacklist.view`; empty result returns `fallback: MATCHING` |
| POST | /analytics/vendor-finder/{vendorId}/contact | finder.contact | `{channel: CALL|WHATSAPP}` -> number to use; audited (READ_CONFIDENTIAL) |
| POST | /analytics/ask | ai.ask | `{question}` -> `{answer, tables[], sources[]}`; AI maps to a whitelist of aggregate queries (never raw SQL) |
| GET | /dashboards, /dashboards/{kind} | dashboards.view | Implemented. The caller's own dashboard, or `md, cmo, cfo, marketing, branch, ops, zonal, management-app`; `tiles[]` (value, unit, target marker, `drill`), `sections`, `redItems[]`; widgets the role may not see are absent. `partner` stays with the vendor app API |
| GET | /registers/{name} | reports.registers | Implemented. `name` = `enquiries, placements, failed-placements, lost-business, quotes`; paged, scope-filtered, `columns[]` lists what the role may see |
| GET | /registers/{name}/export | reports.registers + reports.export | Implemented as a synchronous export: `format=xlsx|csv`, same filters, max 10,000 rows, 3 at a time per user, audited as EXPORT. The asynchronous `/exports/{report}` below stays for bigger sets |
| GET | /reports | reports.registers | catalogue |
| POST | /exports/{report} | reports.export | `{format:'xlsx'|'csv'|'pdf', filters}` -> `202 {exportId}`; export honours field groups |
| GET | /exports/{id} | reports.export | status + signed download URL |
| GET, POST | /report-schedules | reports.schedule | Implemented (ATOL-607). POST `{name,report,frequency=DAILY|WEEKLY|MONTHLY,time,weekday,dayOfMonth,window=yesterday|last7|last30|lastMonth,roles[],branchId?,zoneId?,regionId?}`; IST cron; the caller must hold the report's own permissions; company scope lists all, others their own |
| GET | /report-schedules/kinds | reports.schedule | Report kinds the caller may schedule |
| PATCH, DELETE | /report-schedules/{id} | reports.schedule | Change or deactivate (history kept) |
| POST | /report-schedules/{id}/run | reports.schedule | Send now (manual slot) |
| GET | /report-schedules/{id}/runs | reports.schedule | Run log, per recipient sent, skipped (`NO_PERMISSION`, `NO_EMAIL`, `NO_SMTP`, `EMAIL_DISABLED`) or failed. Each recipient's report is built with their own permissions and scope; the Excel attachment only with `reports.registers` + `reports.export`

### 6.13 Communication (`comms`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST/PATCH | /message-templates | comms.templates / comms.templates | per code+language |
| POST | /message-templates/{id}/submit | comms.templates | submit to Meta; status synced by webhook/job |
| POST | /message-templates/{id}/preview | comms.templates | render with sample vars |
| GET | /messages | comms.cost | delivery log; filter `channel,status,entity,from,to` |
| GET | /messages/{id} | comms.cost | |
| POST | /messages/{id}/retry | wa.reply | |
| POST | /messages/{id}/seen | signed in | 204, idempotent. The recipient's own push only (404 otherwise); sets READ and cancels the waiting WhatsApp copy (D-87) |
| GET | /messages/cost-summary | comms.cost | budget vs usage |
| GET | /wa/conversations | wa.inbox | cursor; `status,assignedTo=me,branchId,unread=true,q`; row has `windowOpen` (<24h since `lastInboundAt`) and SLA clock |
| GET | /wa/conversations/{id} | wa.inbox | with linked vendor/requirement |
| GET | /wa/conversations/{id}/messages | wa.inbox | cursor |
| POST | /wa/conversations/{id}/messages | wa.reply | `{text|templateCode+vars|mediaFileId}`; free text only inside window else `422 WA_WINDOW_CLOSED`; `Idempotency-Key` |
| POST | /wa/conversations/{id}/assign | wa.inbox | `{employeeId}` |
| POST | /wa/conversations/{id}/resolve, /reopen | wa.reply | |
| POST | /wa/conversations/{id}/link | wa.reply | `{enquiryId|placementId|vendorId}` |
| POST | /wa/messages/{id}/extract-rate | wa.reply | runs AI extract; returns suggestion (never creates a quote) |
| GET/POST/PATCH | /quick-replies | wa.inbox / comms.templates | |
| POST | /wa/media/{providerMediaId}/download | wa.inbox | fetch-and-store job, returns `fileId` |
| GET | /announcements | auth | for current user's audience |
| POST/PATCH | /announcements | announce.send | audience filter; publishes push + WhatsApp |
| POST | /announcements/{id}/read | auth | |
| GET | /announcements/{id}/reads | announce.send | |
| GET/POST/PATCH | /help-videos | auth / announce.send | `?screenKey&language` |
| GET/POST | /follow-ups | tasks.view / create | calendar |
| POST | /follow-ups/{id}/done | tasks.view | |
| GET | /feedback | feedback.view | |
| POST | /public/feedback/{token} | public | client WhatsApp rating link |

### 6.14 Email (`email`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST/PATCH | /email/accounts | email.connect | connect mailbox: `POST` returns Zoho OAuth consent URL |
| GET | /email/accounts/oauth/callback | public (state-verified) | exchanges code, stores encrypted tokens |
| POST | /email/accounts/{id}/sync | email.connect | force sync |
| POST | /email/accounts/{id}/reveal-secret | email.connect, staff | `{currentPassword}` -> `200 {secret}`: the stored IMAP/SMTP password. The caller's own password is verified with the login verifier; a wrong one is `422 REAUTH_FAILED` and counts toward the login lockout (`403 ACCOUNT_LOCKED` once locked). Zoho / OAuth mailboxes: `422 SECRET_NOT_REVEALABLE` (tokens are never shown). `Cache-Control: no-store`, throttled 5 per 10 min, audit `READ_CONFIDENTIAL EmailAccount` with reason `REVEAL_SECRET` (no secret or password in the log; pino redacts `secret` and `currentPassword`). D-113 |
| GET | /email/threads | email.inbox | cursor; `accountId,status,assignedTo=me,clientId,overdue=true,q,category`; scope by mailbox access |
| GET | /email/threads/{id} | email.inbox | thread + messages + attachments + AI summary |
| POST | /email/threads/{id}/assign | email.inbox | `{employeeId, slaMinutes?}` |
| POST | /email/threads/{id}/status | email.reply | `IN_PROGRESS|CLOSED` (thread machine NEW/IN_PROGRESS/REPLIED/CLOSED) |
| POST | /email/threads/{id}/link | email.reply | client/enquiry/placement/vendor |
| POST | /email/threads/{id}/create-enquiry | enquiries.create | uses AI-extracted fields (confirmed by user) |
| POST | /email/threads/{id}/draft | email.reply | AI draft reply `{language, tone?}` -> `{draftId, body}` (a draft `EmailMessage`, not sent) |
| PATCH | /email/messages/{id} | email.reply | edit draft |
| POST | /email/messages/{id}/send | email.reply | sends via Zoho (send-as mailbox); `Idempotency-Key` |
| POST | /email/threads/{id}/summarise | email.reply | AI summary |
| GET | /email/attachments/{id}/download | email.inbox | signed URL |
| GET | /email/promises | email.inbox | `mine=true,status` |
| POST | /email/promises/{id}/done | email.reply | |
| GET | /email/digest | email.inbox | daily digest preview |

### 6.15 AI (`ai`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | /ai/translate | ai.use | `{text, from, to}` |
| POST | /ai/extract-rate | ai.use | `{text}` -> structured suggestion |
| POST | /ai/briefing | ai.use | daily briefing for current scope |
| POST | /ai/vendor-suggest | ai.use | `{placementId}` -> ranked vendors with reasons |
| POST | /ai/requests/{id}/outcome | ai.use | `{outcome: ACCEPTED|EDITED|REJECTED}` feedback logging |
| GET | /ai/usage | config.ai | usage/cost by feature/day vs budget |
| GET/PUT | /ai/settings | config.ai | provider+model per feature, budget, quotas, kill switch |

### 6.16 Maps and PIN (`geo`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /geo/pin/{pin} | auth | alias of `/pincodes/{pin}` |
| GET | /geo/distance | maps.view | `?routeId` cached route distance; `refresh=true` needs masters.manage; 503 until Google Maps is enabled |
| GET | /geo/map-points | maps.view | vendors by base location, open requirements with coordinates, `notOnMap` list; scoped; no vendor rates |

### 6.16a Sprint 6 additions

| Method | Path | Permission | Notes |
|---|---|---|---|
| POST/GET/PATCH/DELETE | /documents, /documents/{id} | docs.manage (staff) / own vendor | multipart upload (sniffed), list with `expiringInDays`, archive |
| GET | /documents/{id}/link | as above | signed 5-minute URL, audited |
| GET | /files/signed/{token} | public | HMAC token; 403 when invalid or expired |
| GET/POST/PATCH | /follow-ups, /follow-ups/{id} | tasks.view | past due needs `confirmPast` (409 CONFIRMATION_REQUIRED) |
| POST | /follow-ups/{id}/done, /cancel | tasks.view | |
| POST/GET/PATCH | /announcements, /announcements/manage, /announcements/{id} | announce.send (create, manage); auth (feed) | EN+HI, audience frozen at publish, schedule via `publishAt` |
| POST | /announcements/{id}/read | auth | read receipt (idempotent) |
| GET/POST | /announcements/{id}/reads, /remind, /withdraw, /attachment | announce.send | attachment download is auth |
| GET/POST/PATCH | /help-videos, /help-videos/all, /help-videos/{id}, /help-videos/{id}/file | auth (list, file) / announce.send | |
| GET/POST | /help/tour, /help/tour/{code}/finish, /help/helpdesk | auth | `GET /help/tour?app=partner\|team\|management\|web[&lang=en\|hi][&force=true]`. `web` is the portal tour (role `all`). `lang` picks the step text; it defaults to the user's profile language, and the web sends its current UI language |
| POST | /quote-links | quotes.assist | issue one-time link (vendor must be a recipient) |
| GET | /wa/rate-drafts | wa.inbox | |
| POST | /wa/messages/{id}/extract-rate, /wa/rate-drafts/{id}/dismiss | wa.reply | |
| POST | /quotes/from-whatsapp | quotes.assist | confirm a draft (`confirmOutlier` for strong outliers) |
| GET | /ai/vendor-suggestions | ai.ask | flag `ai.extras.vendorSuggest` |
| POST | /analytics/ask | ai.ask | flag `ai.extras.ask`; four allow-listed metrics |
| POST | /ai/promises/detect, /ai/promises/confirm | ai.use | flag `ai.extras.promises` |
| GET | /rates/outlook | rates.view | flag `ai.extras.rateOutlook`; seasonal, indicative |
| POST | /webhooks/msg91 | public (shared secret header) | SMS delivery reports |

### 6.17 Files (`files`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | /files | auth | multipart `file`, `kind`, `entityType?`, `entityId?` -> `{id, fileName, mime, sizeBytes}`; sniff + size checks |
| GET | /files/{id} | auth | metadata (permission follows owning entity) |
| GET | /files/{id}/download | auth | 302 to short-lived signed URL (`/files/signed/{token}`, 5 min) |
| DELETE | /files/{id} | docs.manage | soft delete |
| GET | /files/expiring | vendors.manage | vendor documents expiring soon |

### 6.18 Import / export and legacy integration (`integration`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /imports/templates/{type} | import.run | downloadable Excel template (`vendors`, `locations`, `routes`, `employees`, `vehicles`, `drivers`, `clients`, `own-fleet`, `rates`, `vendor-routes`) |
| POST | /imports/{type} | import.run | multipart upload -> `ImportBatch` validated by job; `202` |
| GET | /imports/{id} | import.run | status, counts, first 50 errors, preview rows, `errorFileId` |
| POST | /imports/{id}/approve | import.run | commits all-or-nothing (job) |
| POST | /imports/{id}/reject | import.run | |
| POST | /integration/legacy/tokens/validate | service token (`X-Api-Key`) | `{token, entryRef?, consume?:true}` -> `{valid, placement:{number, route, vehicleType, vendor, vehicleRegNo, driverMobile, qty}, status}`; idempotent consume; IP allow-listed, rate-limited |
| POST | /integration/legacy/tokens/consume | service token | `{token, legacyRef}`; marks `CONSUMED` (token in the body, never in the path: ADR-009, D-68) |
| POST | /integration/legacy/sync/{entity} | service token | push of vendors/vehicles/customers/outstanding (batch, idempotent per `externalId`) |
| GET | /integration/legacy/sync/{entity} | service token | `?since=` outcomes/placements for legacy to pull |
| POST | /integration/legacy/files | service token | file-based fallback: upload CSV/XLSX drop (see doc 05) |
| GET | /integration/legacy/sync-logs | integration.view | |

### 6.19 Platform / admin

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | /health, /health/live, /health/ready | public | terminus: DB, Redis, disk, queues, provider breakers; `/health` is minimal for Nginx/Uptime Kuma |
| GET | /version | public | git sha, build time |
| GET | /audit | audit.view | cursor; `actorId,entity,entityId,action,from,to,branchId` |
| GET | /audit/{id} | audit.view | before/after diff |
| GET | /admin/queues | admin | Bull Board mounted at `/admin/queues` behind admin session + IP allow-list |
| GET | /admin/jobs/failed | admin | dead letters; `POST /admin/jobs/{queue}/{id}/retry` |
| GET | /admin/integrations/status | admin | WA quality rating, Zoho sync lag, AI budget, SMS balance, Maps usage |
| GET/POST/PATCH | /admin/webhook-events | admin | inspect/replay `webhook_events` |

## 7. Socket.IO (namespace `/live`)

Handshake: `io('/live', { auth: { token: <JWT access> }, transports: ['websocket'] })`; server validates the JWT (same strategy as REST) and `deviceId`; on token expiry the client reconnects with the refreshed token. Redis adapter (`@socket.io/redis-adapter`) so API cluster instances and workers can all emit. **Sockets are hints; REST is the truth**: payloads carry ids + minimal fields, clients invalidate TanStack Query keys / refetch, and always refetch on reconnect. Payloads never contain confidential field groups (`client_rate`, `margin`, `outstanding`).

| Room | Joined when | Receives |
|---|---|---|
| `user:{userId}` | on connect | personal notifications, task assignment, WhatsApp/email assignment |
| `branch:{branchId}` | on connect for each of the user's branches | branch-level requirement/task events |
| `scope:{zone|region}:{id}` | management users, per scope | rolled-up escalation/critical events |
| `requirement:{enquiry|placement}:{id}` | client emits `join` when opening a screen (server checks scope) | quote and allocation events |
| `mgmt:company` | MD/Directors | critical items |
| `vendor:{vendorId}` | partner app | requirement, quote status events for that vendor only |

| Event (server -> client) | Payload | Room |
|---|---|---|
| `requirement.created`, `requirement.updated` | `{kind, id, number, status, version}` | branch, vendor |
| `requirement.status` | `{kind, id, status}` | requirement |
| `recipient.updated` | `{requirementId, vendorId, contactStatus, deliveryStatus}` | requirement |
| `quote.created`, `quote.revised`, `quote.withdrawn` | `{quoteId, requirementId, vendorId, ratePaise, revisionNo}` (vendor rooms receive only the vendor's own quote events) | requirement |
| `quote.selected` | `{quoteId, requirementId}` | requirement, vendor |
| `allocation.updated` | `{placementId, lineNo, status}` | requirement |
| `task.assigned`, `task.updated`, `task.escalated` | `{taskId, escalationLevel, status, dueAt}` | user, branch, scope |
| `notification.new` | `{id, type, severity, titleKey, params}` | user |
| `wa.message` | `{conversationId, messageId, direction}` | user (assignee), branch |
| `wa.conversation.assigned` | `{conversationId, assignedTo}` | user |
| `email.assigned`, `email.received` | `{threadId, accountId}` | user |
| `import.progress`, `export.ready` | `{id, status, counts?}` | user |
| `session.revoked` | `{reason}` | user (client logs out) |
| `announcement.new` | `{id}` | user |

Client -> server: `join {room}`, `leave {room}`, `ping`. Rooms are authorised server-side; a denied join emits `error {code:'FORBIDDEN'}`. Delivery is at-most-once; reconnect + refetch heals gaps. Desktop app raises native notifications from `notification.new` where `severity=CRITICAL`.

## 8. Webhook endpoints

All under `/api/v1/webhooks/{provider}`; always respond **200 within 2 seconds** after verification and persisting a `webhook_events` row; processing is a BullMQ job (`webhooks` queue). Dedupe on `(provider,event_id)`.

| Endpoint | Provider | Verification | Events handled |
|---|---|---|---|
| GET `/webhooks/whatsapp` | Meta | `hub.mode=subscribe`, `hub.verify_token` equals `WHATSAPP_VERIFY_TOKEN`; echo `hub.challenge` | subscription handshake |
| POST `/webhooks/whatsapp` | Meta | `X-Hub-Signature-256` HMAC-SHA256 of raw body with app secret (raw body preserved; `crypto.timingSafeEqual`) | `messages` (inbound text/media/interactive/flow response), `statuses` (sent/delivered/read/failed + pricing), `message_template_status_update`, `phone_number_quality_update`, `account_update` |
| POST `/webhooks/whatsapp/flows` | Meta Flows | Flow request signature + RSA-OAEP/AES-GCM decryption of body (private key in env) | `INIT`, `data_exchange`, `BACK`, `complete`, `ping`; responds with encrypted next screen; creates quote with `source=FLOW` |
| POST `/webhooks/msg91` | MSG91 | shared secret header + IP allow-list | SMS delivery reports (updates `messages`) |
| POST `/webhooks/zoho-mail` | Zoho | token header (if push notification enabled; polling remains the baseline) | new-mail hint -> enqueue immediate `poll-mailbox` |
| GET `/email/accounts/oauth/callback` | Zoho OAuth | signed `state` (HMAC, 10 min) | code exchange |
| POST `/integration/legacy/*` | Legacy software | `X-Api-Key` (hashed in settings) + IP allow-list | see 6.18 |
| POST `/public/feedback/{token}` | Client WhatsApp link | signed token | client rating |

Webhook failures after verification are never surfaced as 5xx to providers (they would retry-storm); failures are retried in-job and alert via Sentry.

## 9. Contract rules

1. No endpoint ships without DTO classes carrying `@ApiProperty` (CLI plugin) and a response DTO; CI runs `openapi-diff` against `main` and fails on breaking changes without a version bump.
2. Every list/detail response DTO marks confidential fields with `@Expose({ groups: ['client_rate'] })` etc.; a unit test enumerates DTOs and asserts no confidential field lacks a group (doc 06).
3. Every `:id` endpoint has a Supertest IDOR test (other branch, other vendor).
4. Error `code` values are declared once in `packages/shared/errors.ts` and imported by API, web and (generated) mobile constants.
