# 05 - Integrations

Status: draft v0.1. Every external service sits behind an **adapter interface** in `apps/api/src/integrations/<name>/` with a real implementation, a sandbox/mock implementation (local and staging), and contract tests (doc 09 section 9). Feature code never imports a vendor SDK. Packages are in [08-package-catalog](./08-package-catalog.md). Account ownership and costs: client-side documents (not repeated here).

| Integration | Adapter interface | Real impl | Mock/local | Failure mode |
|---|---|---|---|---|
| WhatsApp | `WhatsAppProvider` | Meta Cloud API via axios (Graph v20+) | in-memory recorder + webhook simulator | queue retry -> SMS fallback -> "not reached" |
| Email | `MailProvider` | Zoho Mail API (OAuth2) / IMAP+SMTP | MailHog + fixture mailbox | polling lag alert; send retries |
| AI | `AiProvider` | Gemini / OpenAI / xAI | deterministic stub | feature disabled, manual path |
| SMS | `SmsProvider` | MSG91 | console/log recorder | WhatsApp-only; alert |
| Push | `PushProvider` | firebase-admin (FCM; APNs via FCM) | log recorder | WhatsApp for critical |
| Maps | `GeoProvider` | Google Distance Matrix | haversine x 1.3 stub | cached/manual distance |
| PIN | `PincodeRepository` | local `pincodes` table | same | n/a |
| Storage | `StorageProvider` | local disk (`/data/files`) | tmp dir | n/a (S3/MinIO-ready) |
| Legacy | `LegacyGateway` | REST validate/sync, or file exchange | fixture files | file fallback, queue, retry |

Common behaviours for all HTTP adapters: 10 s timeout, `axios-retry` (idempotent verbs / providers with idempotency keys, exponential backoff, 3 tries, retry on 429/5xx/network), `opossum` circuit breaker per provider (opens at 50 % failures over 20 calls, half-open after 30 s; state in `/health/ready` and admin status), request/response logging with secrets and phone numbers redacted by `pino` redact paths, and Sentry breadcrumbs.

## 1. WhatsApp (Meta WhatsApp Cloud API, direct)

### 1.1 Setup (ATOL-owned Meta Business account)

| Item | Value |
|---|---|
| Objects | Meta Business Manager (verified) -> WhatsApp Business Account (WABA) -> phone number id (`WHATSAPP_PHONE_NUMBER_ID`) |
| Token | Permanent **System User** token (`whatsapp_business_messaging`, `whatsapp_business_management`), stored in `settings` (`is_secret`) and env fallback; rotated yearly |
| Webhook | `https://app.<domain>/api/v1/webhooks/whatsapp`; subscribe fields `messages`, `message_template_status_update`, `phone_number_quality_update`, `account_update`; verify token env `WHATSAPP_VERIFY_TOKEN`; HMAC with `WHATSAPP_APP_SECRET` |
| Flows | Flow created in Meta Business Suite (JSON), endpoint `/webhooks/whatsapp/flows`, RSA key pair (`WHATSAPP_FLOW_PRIVATE_KEY`) |
| Number | One production number (existing verified number or new, Q-15); a separate **test number** for staging |
| Limits | Business-initiated messaging tier (1K -> 10K -> 100K / 24 h) tracked from `account_update`/quality webhooks; throughput default 80 msg/s (queue limiter 70/s) |

### 1.2 Message sending rules

```
sendToVendor(contact, intent, vars):
  if contact.wa_opt_out_at: -> SUPPRESSED (log)
  window = conversation(contact).last_inbound_at > now() - 24h
  if intent is session-style (reply typed by staff) and window: sendText / sendInteractive / sendMedia (free)
  else: sendTemplate(template = byIntent[intent][contact.language], vars)   # must be APPROVED
  record messages row (QUEUED) first, then provider call; webhook statuses finish the lifecycle
```

* Outside the window **only approved templates** (CLAUDE.md rule). A free-text send outside the window returns `422 WA_WINDOW_CLOSED` to the UI, which offers "send template".
* Staff replies inside the window are free (service conversation) and are logged in `wa_messages` + `messages` (cost 0).
* Conversation id of the 24 h window is also inferred from status webhooks (`conversation.expiration_timestamp`).

### 1.3 Template catalogue (EN + HI each; `message_templates` rows; submitted via Graph `POST /{waba}/message_templates`)

| Code | Category | Purpose | Variables | Buttons |
|---|---|---|---|---|
| `REQ_NEW_PLACEMENT` | UTILITY | new placement to matched vendors | route, vehicle type, qty, loading time, quote-by time, staff name, staff phone | URL "Quote" (signed link), Quick reply "Not available" |
| `REQ_NEW_ENQUIRY` | UTILITY | immediate enquiry to vendors | same + valid-till | URL, quick reply |
| `REQ_UPDATED` | UTILITY | requirement edited | route, change summary | URL |
| `REQ_REMINDER` | UTILITY | reminder before deadline | route, minutes left | URL |
| `REQ_CANCELLED` | UTILITY | cancelled/closed | route, number | - |
| `QUOTE_RECORDED` | UTILITY | assisted quote confirmation | route, rate, staff name | Quick reply "Wrong rate" |
| `QUOTE_SELECTED` | UTILITY | vendor selected - give vehicle/driver | route, rate, reporting time | URL (vehicle details) |
| `QUOTE_NOT_SELECTED` | UTILITY | closure | route | - |
| `VEHICLE_DETAILS_REQ` | UTILITY | ask vehicle + driver | placement no. | URL / Flow |
| `PLACEMENT_FAILED_STAFF` | UTILITY | internal alert | placement no., reason | URL (deep link) |
| `TASK_ASSIGNED` | UTILITY | staff task | task, due | URL |
| `ESCALATION_L1..L6` | UTILITY | escalation notices | task, branch, overdue by, owner | URL (ack) |
| `EMAIL_UNANSWERED` | UTILITY | staff email reminder | client, subject, age | URL |
| `DAILY_SUMMARY` | UTILITY | management digest | counts | URL |
| `VENDOR_INVITE` | UTILITY | invite to Partner app | name, link | URL |
| `OTP_LOGIN` | AUTHENTICATION | OTP | code | copy-code |
| `CLIENT_FEEDBACK` | UTILITY | client rating link | placement no. | URL |
| `ANNOUNCEMENT` | MARKETING | broadcasts / re-engagement | title | URL |

Rules: utility templates always reference a concrete requirement/task (qualifies for the lower rate; Meta may recategorise - monitor `message_template_status_update.category`); no promotional wording; Hindi copy reviewed by ATOL; each template tracked `DRAFT -> PENDING -> APPROVED/REJECTED/PAUSED`, rejection reason stored; seed script submits them; CI blocks code that references a template code missing from the seed.

### 1.4 WhatsApp Flows - one-tap quote

* Flow "Quote": screen 1 summary (route, vehicle, qty - text from `INIT`), screen 2 fields `rate` (number, validated server-side), `qty_available`, `availability` (dropdown Now / From time / Not available), `remarks`, screen 3 confirm.
* Template `REQ_NEW_*` carries a **Flow button**; `flow_token` = `QuoteToken` value (`purpose=WA_FLOW`, 24 h or deadline).
* Endpoint processing: decrypt (RSA-OAEP-SHA256 for the AES key, AES-128-GCM payload; use `node:crypto`, Meta's reference implementation), verify `flow_token` -> vendor + requirement, `data_exchange` returns next screen or validation errors, on `complete` create the quote (`source=FLOW`, `client_request_id = flow_token + ':' + message id`), respond with the encrypted success screen. `ping` returns health. Response must be < 3 s.
* Failure: invalid/expired token -> terminal screen "This requirement is closed".

### 1.5 Inbound webhooks and shared inbox

1. Verify signature on the raw body; insert `webhook_events` (dedupe on message id); return 200.
2. `process-whatsapp` job: for each inbound message -> find/create `wa_conversations(phone_number_id, contact_phone)`; link `vendor/vendor_contact` by normalised phone, else unknown contact (assignable); insert `wa_messages` (media: queue `download-wa-media`); set `last_inbound_at`, `unread_count++`, `status` NEW then ASSIGNED by rule (vendor's last requirement owner -> account owner -> branch inbox), set `first_response_due_at` (setting), create `WA_REPLY` task + SLA timer.
3. Text that looks like a rate (regex pre-filter `\d{4,6}` + route/vehicle words) -> `ai.extract-rate` -> `wa_messages.ai_extract` -> UI chip "Create quote?" (human confirms -> `POST /quotes/from-whatsapp`). Never automatic.
4. Interactive replies from template buttons ("Not available") create `DECLINED` recipient status directly.
5. Status events: `sent/delivered/read/failed` update `messages` and `requirement_recipients.delivery_status`; failed codes mapped (131047 re-engagement window, 131026 undeliverable, 130429 rate limit, 132xxx template issues).
6. Inbox UI: list by status, assignee, unread, window indicator (green < 24 h with countdown, grey closed), quick replies (bilingual `quick_replies`), attach to requirement, resolve; sockets `wa.message`.

### 1.6 Cost logging

* Per `statuses` webhook with `pricing: { billable, pricing_model, category }` -> `messages.billable`, `cost_category` (`utility`/`authentication`/`marketing`/`service`).
* `cost_paise` = rate card from `settings.wa.rateCard` (INR per category, versioned with effective date; seeded: utility 0.115, authentication 0.115, marketing 0.8631 as indicative, to be re-confirmed) x 100 paise; GST kept separate in reports. Service conversations are free (`billable=false`).
* `analytics.communication-cost` aggregates `messages` by channel/template/branch/month; `maintenance.health-digest` compares month-to-date to `settings.wa.monthlyBudgetPaise` and alerts at 80 / 100 %.
* Cost controls applied before sending: recipient cap per requirement, reminder cap per vendor, push-first for active app users, no WhatsApp for contract enquiries.

### 1.7 Opt-in, quality, safety

* Vendors opt in at onboarding (`vendor_contacts.wa_opt_in_at`; invitation template is the first contact); "STOP" keyword or button sets `wa_opt_out_at`.
* Quality rating (`phone_number_quality_update`): YELLOW -> alert admin; RED -> halve throughput and block MARKETING category.
* PII: message bodies stay in DB; admin screens mask phone digits for non-privileged roles.

## 2. Email (Zoho Mail)

### 2.1 Connection

| Item | Design |
|---|---|
| Auth | Zoho API Console "Server-based Application", **data centre `zoho.in`** (`accounts.zoho.in`, `mail.zoho.in`), scopes `ZohoMail.accounts.READ`, `ZohoMail.messages.ALL`, `ZohoMail.folders.READ` (verify at build against current Zoho docs). Admin clicks "Connect mailbox" -> consent -> callback with signed `state` -> `email_accounts.refresh_token_enc` (AES-GCM). Access token cached in memory/Redis (~1 h) and refreshed by `refresh-oauth` job. |
| Mailboxes | Shared (enquiries@, ops@) and opted-in personal mailboxes; each mapped to branch/vertical/owner; `ai_consent` and `auto_ack` flags from Q-26/Q-25. |
| Fallback | `provider=IMAP_SMTP` using `imapflow` (IDLE else 60 s poll) + `mailparser` + `nodemailer` with app passwords, used if API limits or scopes block. Same `MailProvider` interface. |

### 2.2 Sync

```
poll-mailbox(accountId):                      # every ~90 s, serialised per account
  cursor = account.sync_cursor                # { folderId: lastReceivedTimeMs/lastMessageId }
  list = zoho.messages.list(folder=INBOX, since=cursor, limit=100)   # also SENT folder to catch replies sent from Zoho UI
  for m in list (oldest first):
     if exists(email_messages.account_id, provider_msg_id): continue
     full = zoho.messages.get(m.id) (headers + content) ; attachments metadata
     headers = Message-ID, In-Reply-To, References, From/To/Cc, Date
     thread = findThread(account, headers) or createThread
     insert email_message (+ attachments -> storage -> file_objects)
     if inbound and from external: 
        thread.status NEW (or reopen), assign owner (rule), sla_due_at = now + sla (working time), schedule email-sla-due,
        create EMAIL_REPLY task; if account.ai_consent: enqueue ai.triage-email
     if outbound (sent from Zoho client by staff): set first_responded_at, cancel SLA timer, enqueue ai.detect-promises
  save cursor (same tx) ; account.last_sync_at
```

* **Threading**: normalised `Message-ID` chain: thread key = sha256 of the root Message-ID, found by looking up `In-Reply-To` then any `References` against `email_messages.message_id_header`; fallback: same normalised subject (strip `Re:/Fwd:/RE:/Fw:`), same participant set, within 7 days. Client auto-link: sender domain/address against `client_contacts.email` and `clients`.
* Idempotency: unique `(account_id, provider_msg_id)`. Rate limits: Zoho returns 429/`URL_RULE_LIMIT`; back off, increase interval (adaptive 90 -> 300 s), lag metric `email_sync_lag_seconds`.
* Large attachments streamed to disk; antivirus optional; inline images stored with `content_id`.

### 2.3 Sending and send-as

* `send-reply` uses Zoho "send email" with `fromAddress` = the mailbox address chosen in the compose (shared mailbox or the user's own, if permitted); in Zoho the message appears in Sent. `inReplyTo`/`references` set for threading; HTML sanitised (`sanitize-html`), signature appended per mailbox.
* Permission: `email.reply` on the mailbox; "send-as" list per account (`email_accounts` owner + users with mailbox grant, stored in `settings.email.sendAs.<accountId>`).
* Drafts: AI drafts are saved as `EmailMessage(is_draft=true, ai_request_id)`; only a human-initiated `POST /email/messages/{id}/send` sends. Outbound is never auto-sent; optional `auto_ack` sends a templated acknowledgement only when ATOL enabled it (Q-25) and the sender is a known client.

### 2.4 AI over email

`triage-email` extracts `{category, urgency, client match, route, vehicle, qty, date}`; staff click "Create enquiry" -> prefilled form (`POST /enquiries` with `sourceEmailThreadId`). `detect-promises` finds commitments ("will share rate by 5 pm") -> `email_promises` + follow-up task + reminder. Daily digest per manager at 08:30. All prompts masked (section 4).

## 3. SMS (MSG91) and OTP

* Flow API (`POST https://control.msg91.com/api/v5/flow/`) with DLT-registered `template_id`, `sender` header ids; OTP template and critical-alert template; authkey `MSG91_AUTH_KEY`. Delivery reports -> `/webhooks/msg91`.
* OTP policy: 6 digits generated with `crypto.randomInt`, HMAC-SHA256 stored (`otp_challenges.code_hash`), 5-min expiry, 5 attempts, resend 30 s then 60/120 s, max 5 OTPs/hour/mobile; delivery: **WhatsApp AUTHENTICATION template first, SMS fallback after 20 s** without delivery or on failure. Dev/staging: fixed OTP via `OTP_DEV_BYPASS` only when `NODE_ENV!=production`.
* DLT: entity id, header, templates (OTP, escalation fallback, vendor invite) registered in ATOL's name before SMS goes live (1-3 weeks).

## 4. AI adapter

All AI usage goes through `AiService.run(featureKey, input, opts)`; providers implement `AiProvider`. Feature code never sees a provider SDK.

```ts
// apps/api/src/integrations/ai/ai.types.ts
export type AiProviderName = 'gemini' | 'openai' | 'grok';

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export interface AiCompletionRequest {
  system: string;
  messages: ChatMessage[];
  jsonSchema?: Record<string, unknown>; // JSON Schema for structured output
  maxTokens: number;
  temperature?: number;                 // default 0.2
  timeoutMs?: number;                   // default 20_000
}

export interface AiCompletionResult {
  text: string;
  json?: unknown;                       // parsed when jsonSchema supplied
  tokensIn: number;
  tokensOut: number;
  model: string;
  finishReason: 'stop' | 'length' | 'content_filter' | 'error';
}

export interface AiProvider {
  readonly name: AiProviderName;
  complete(req: AiCompletionRequest, ctx: { requestId: string; signal?: AbortSignal }): Promise<AiCompletionResult>;
  /** Estimated cost in paise for budget accounting (price table in settings.ai.prices). */
  estimateCostPaise(model: string, tokensIn: number, tokensOut: number): number;
  healthCheck(): Promise<boolean>;
}

export interface AiFeature<TIn, TOut> {
  key: string;                          // 'email.triage'
  buildPrompt(input: TIn, ctx: AiContext): { system: string; messages: ChatMessage[] };
  schema: import('zod').ZodType<TOut>;  // output validation
  maxTokens: number;
  contextPolicy: (user: AuthUser) => ContextPolicy; // what data may be put in the prompt
}

export interface AiService {
  run<TIn, TOut>(feature: AiFeature<TIn, TOut>, input: TIn, opts: { user: AuthUser; entity?: EntityRef }): Promise<AiResult<TOut>>;
}
export type AiResult<T> =
  | { ok: true; data: T; requestId: string; provider: AiProviderName }
  | { ok: false; reason: 'BUDGET' | 'DISABLED' | 'PROVIDER_DOWN' | 'INVALID_OUTPUT' | 'NO_CONSENT'; requestId?: string };
```

Implementations: `GeminiProvider` (`@google/genai`), `OpenAiProvider` (`openai`), `GrokProvider` (the `openai` client with `baseURL: 'https://api.x.ai/v1'`). Structured output uses each provider's native JSON mode/response schema; output is always re-validated with the feature's zod schema.

Pipeline (every call, in this order):

| Step | Behaviour |
|---|---|
| 1 Gate | feature enabled in `settings.ai.features`? global kill switch? mailbox/entity `ai_consent`? else `{ok:false}` |
| 2 Budget | Redis counters + `ai_usage_dailies`: monthly cap (`settings.ai.monthlyBudgetPaise`) and per-feature daily quota; over cap -> `BUDGET`; alerts at 80 % |
| 3 Context | Prompt builder takes data through the **same permission/scope/field-group checks as the API** (`contextPolicy(user)`); confidential fields removed unless the user holds the group |
| 4 Mask | PII masker replaces phone numbers (`libphonenumber-js` `findPhoneNumbersInText`), emails, GSTIN/PAN/bank/IFSC/Aadhaar patterns with stable tokens (`<PHONE_1>`); mapping kept in memory for the request and used to **restore** tokens in output where the feature needs them (draft replies). Client names and rates are not masked unless feature says so |
| 5 Call | provider per feature from settings (`gemini` default), timeout 20 s, one retry on 429/5xx |
| 6 Validate | parse JSON, zod-validate; on failure retry once with a repair prompt; then `INVALID_OUTPUT` -> manual |
| 7 Fallback | if provider errors twice and `settings.ai.fallbackProvider` set (e.g. openai), try it once; `used_fallback=true`; circuit breaker marks provider down for 60 s |
| 8 Log | `ai_requests`: feature, provider, model, user, entity, tokens, `cost_paise`, latency, `masked_prompt_hash` (sha256 of masked prompt; raw prompt/response are **not** stored), `schema_valid`, `retries`, `used_fallback`, `outcome=PENDING`; client later POSTs `ACCEPTED/EDITED/REJECTED` |
| 9 Return | `AiResult`; never throws into business flows. UI shows "AI busy - please do it manually" for non-ok |

Safety invariants: AI never sends, selects a vendor, or changes a rate; results are suggestions persisted only as drafts/`ai_extract`; production uses ATOL's paid keys (free tiers pilot-only: low limits, possible training use); consent (Q-26) is per mailbox and a global switch; WhatsApp numbers/PII masking is verified by unit tests with golden fixtures.

| Feature key | Input | Output schema (zod) | Provider default |
|---|---|---|---|
| `email.triage` | masked email body + headers | `{category, urgency, clientHint, lines[], dateHints}` | gemini-flash class |
| `email.draft` | thread + permitted context | `{subject?, body, language}` | openai/gemini |
| `email.promises` | outbound email | `{promises[{text, dueAt}]}` | gemini |
| `wa.extract_rate` | message text | `{ratePaise?, vehicleText?, routeText?, qty?, availability?, confidence}` | gemini |
| `text.translate` | text | `{text}` | gemini |
| `summary.daily` | counts + red items for scope | `{bullets[]}` | gemini |
| `analytics.ask` | question | `{intent, params}` (maps to whitelisted aggregate query) | openai |
| `vendor.suggest` | requirement + history | `{ranked[{vendorId, reason}]}` | openai |
| `rate.anomaly` | quote + benchmark | `{flag, reason}` (rule-based pre-check first; AI optional) | rules/gemini |

## 5. PIN codes and Google Maps

| Aspect | Design |
|---|---|
| PIN dataset | India Post "All India Pincode Directory" (data.gov.in CSV) imported by `pnpm db:seed:pincodes` into `pincodes` (`dataset_version`); refreshed manually twice a year. `GET /pincodes/{pin}` returns offices; the city picked = most frequent `district` office; Redis cache `pin:{pin}` TTL 30 d. Aliases (Bengaluru/Bangalore) via `locations.aliases`. |
| Distance | Google Distance Matrix (or Routes API) called **only by the `integration.distance-fetch` job** when a route is created/edited or `?refresh=true`; result stored on `routes` (`distance_km`, `distance_source`, `distance_fetched_at`); reverse route copies the value; never called from request handlers. Daily call counter in Redis with hard cap (`settings.maps.dailyCap`), cache TTL = forever until locations change. |
| Geocoding | Locations get `lat/lng` from PIN dataset centroid; Google Geocoding only for exceptions (admin "find on map"), cached in DB. |
| Map view | Google Maps JS API on web (key restricted to HTTPS referrers of `app.<domain>`); points from `/geo/map-points`; mobile uses `url_launcher` deep link to Google Maps rather than embedding an SDK (smaller app). |
| Keys | Server key (IP-restricted) for Distance/Geocoding; browser key (referrer-restricted) for JS API; budget alert in Google Cloud. |

## 6. Legacy software integration (Phase 3)

### 6.1 Placement token design

Purpose (R-22): the legacy system accepts a placement/trip entry only if it carries a valid token issued by this platform, so no placement bypasses it.

| Aspect | Design |
|---|---|
| Format | `ATOL-{8 chars Crockford base32 from CSPRNG}-{2 char HMAC}`, e.g. `ATOL-7K3Q9XM2-4F`. Random part via `nanoid` `customAlphabet` (no ambiguous chars, upper-case, easy to type/read aloud); last 2 chars = first 2 base32 chars of HMAC-SHA256(random part, `TOKEN_HMAC_KEY`) so typos are rejected offline. Stored in `placement_tokens.token` (unique). |
| Issuance | When the placement is marked `COMPLETED` (product 04 s1.2: vehicles reported for loading), one token per CONFIRMED allocation line (= one vehicle trip). Placement-level token optional via setting. Token exposed to staff, vendor (WhatsApp `QUOTE_SELECTED`) and in `GET /placements/{id}/tokens`. |
| Lifecycle | `ISSUED -> CONSUMED` (legacy entry made, `legacy_ref` stored), `REVOKED` (allocation backed out / placement cancelled), `EXPIRED` (`expires_at`, default reporting time + 7 days, configurable). Consume is idempotent for the same `legacyRef`; consuming twice with a different ref = `409`. |
| Validation API | `POST /integration/legacy/tokens/validate` with `X-Api-Key` (rotatable; stored hashed), IP allow-list, rate limit; response includes the facts legacy must match (route, vehicle type, vendor, vehicle reg no, driver mobile, qty). The legacy side calls it on entry save (preferred) or the platform pushes valid tokens in a batch for offline checks. |
| Sync | Inbound: vendors, vehicles, customers, outstanding (`clients.outstanding_paise`, read-only, `outstanding_synced_at`) keyed by `externalId` (kept in `settings`-like mapping table or `external_ref` columns added at Phase 3); outbound: placement outcomes. `legacy_sync_logs` per run; failures retried by `integration` queue; reconciliation report nightly. Never direct DB access between systems. |

### 6.2 File-based fallback (contract clause 4.24 / no API available)

Triggered when the legacy provider offers no API by week 6-10. Same business outcome, different transport.

| Direction | Mechanism |
|---|---|
| Platform -> legacy | Scheduled export (`integration.legacy-sync`, every 15 min and on demand) writes `valid_tokens_YYYYMMDD_HHmm.csv` (columns: token, placement_no, route, vehicle_type, vendor_code, vehicle_reg_no, driver_mobile, qty, status, expires_at) and `placements_outcome_*.csv` to `/data/exchange/outbound/`; legacy operator/job imports it, or token list is shown in the legacy-side lookup. A `*.sha256` file accompanies each file; file names are monotonic. |
| Legacy -> platform | CSV/XLSX drops (vendors, vehicles, customers, outstanding, consumed tokens) to `/data/exchange/inbound/` (SFTP user chrooted via aaPanel FTP/SFTP, or `POST /integration/legacy/files`); a worker polls every 5 min, verifies checksum, validates through the **same import pipeline** (`ImportBatch` with auto-approve for trusted entities), moves to `/processed` or `/rejected` with an error file. |
| Token validation without API | Legacy staff verify against the exported list or a read-only lookup page `GET /public/token-check?token=` (rate-limited, shows valid/invalid + minimal facts, no PII) - to be agreed with ATOL. |
| Reconciliation | Nightly: consumed tokens vs placements; report of placed-in-legacy-without-token and token-without-entry. |

## 7. Push notifications (FCM / APNs)

* `firebase-admin` with a service account (`FIREBASE_SERVICE_ACCOUNT_JSON` path). One Firebase project, three Android/iOS app registrations (partner/team/management). APNs auth key (.p8) uploaded to Firebase.
* Targeting: direct tokens from `devices.fcm_token` (refreshed via `PUT /me/devices/current`); topics `branch_{id}`, `role_{code}` only for non-sensitive announcements; per-user sends for requirement alerts (needs recipient-specific deep link).
* Payload: **data + notification** messages with `titleKey/params` resolved server-side to recipient language; Android channels `critical`, `requirements`, `info` (critical = max importance, sound); iOS `interruption-level: time-sensitive` for critical; `collapse_key = requirement:{id}`; TTL = quote deadline. Data keys: `type`, `entityType`, `entityId`, `deepLink` (`atol://placement/{id}`).
* Hygiene: `messaging/registration-token-not-registered` removes the token; badge counts from unread notifications; push is skipped (WhatsApp used) if the device was revoked.
* Desktop: Socket.IO + Electron `Notification` (no FCM); web: in-app only (no web push in v1).
