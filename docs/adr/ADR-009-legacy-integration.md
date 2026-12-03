# ADR-009: Legacy software integration (placement token, sync, file fallback)

- Status: **Proposed** (the legacy system's real interface is not known yet; ATOL must answer the questions below before this is Accepted)
- Date: 2026-12-04
- Tickets: ATOL-526 (this note), ATOL-624 to 628
- Related: [05-integrations](../architecture/05-integrations.md) section 6, [06-security-and-permissions](../architecture/06-security-and-permissions.md), [M15](../product/modules/M15-import-export-legacy-integration.md) US-M15-06 to 10, open questions Q-07, Q-08, Q-11, contract Clause 4.24

## Context

ATOL's existing software (the "legacy system") must accept a placement entry only if the platform issued a token for it (R-22), exchange masters with the platform (vendors, vehicles, customers) and give it each client's outstanding amount to show read-only (R-37). Nothing is known yet about the legacy system's API, database or export options (Q-11). Clause 4.24 says provider API work depends on the provider giving access, and a file exchange is the agreed fallback when no API exists by week 6 to 10.

The platform therefore defines the contract it needs and builds against it. A fake legacy endpoint and a fake file drop in the tests prove the platform side; the legacy side adapts to this contract, or the contract changes once ATOL answers the questions.

## Decision

### 1. Placement token (ATOL-624)

| Aspect | Decision |
|---|---|
| Issue | When a placement is completed (vehicles reported for loading), one token per confirmed vehicle trip. Repair route `POST /placements/{id}/tokens` for missing ones. No tokens are issued while `LEGACY_MODE=off`. |
| Entropy | 130 bits from the CSPRNG: 26 Crockford base32 characters, plus 2 check characters (HMAC of the body with `TOKEN_HMAC_KEY`) so a typo is refused without a lookup. Typed form `ATOL-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`. Case, spaces and dashes are ignored; O, I, L map to 0, 1, 1. This replaces the 8-character format of doc 05 (40 bits, guessable at scale) and follows M15 US-M15-06 (128 bits). |
| Storage | Keyed hash (HMAC-SHA256) for lookup, AES-256-GCM copy so staff can read it again (audited `READ_CONFIDENTIAL`), unkeyed sha256 for the legacy side and CSV files, and a masked hint. The token is never stored or logged in clear text; logs keep the last 4 characters. |
| Scope and use | One token = one placement line (one vehicle trip), `max_uses = 1`. `ISSUED -> CONSUMED` (legacy entry id stored as `legacyRef`), `REVOKED` (placement cancelled), `EXPIRED` (default 30 days, setting `legacy.tokenExpiryDays`). Consuming is atomic and idempotent for the same `entryRef`; another entry gets 409. |
| Check | `POST /integration/legacy/tokens/validate` `{token, entryRef?, consume?=true}` returns the facts to match (placement number, route, vehicle type, vendor, vehicle number, driver mobile, qty 1) and uses the token. `POST /integration/legacy/tokens/consume` `{token, legacyRef}` is the same with consume forced. Unknown or mistyped: 404 `LEGACY_TOKEN_NOT_FOUND` (same answer for both, no oracle). Revoked, expired, used: 409 `LEGACY_TOKEN_UNUSABLE` with `params.reason`. Neither carries placement data. |
| Token in the URL | Doc 03 lists `/tokens/{token}/consume`. A token in a path ends up in proxy and access logs, so it travels in the body (decision D-68). |
| Gate | `X-Api-Key` compared in constant time with a stored sha256 (`LEGACY_API_KEY_HASH`, rotatable by changing the env value), optional IP allow-list (`LEGACY_ALLOWED_IPS`), 60 calls a minute per source IP (`LEGACY_RATE_LIMIT_PER_MIN`, 429). Switched off, the routes answer 404. |
| Audit | Issue, revoke and consume write audit rows. Every legacy call, accepted or rejected, writes `legacy_access_logs` (kind, outcome, reason, IP, token hint) for 90 days; the monitor shows it as the token log. |

### 2. Sync contract (ATOL-625, ATOL-626)

Two directions, both idempotent. A run is one `legacy_sync_logs` row, keyed by a run key, so a replayed job or a repeated tick changes nothing.

| Entity | Direction | Records (JSON keys; CSV uses snake_case) |
|---|---|---|
| `outstanding` | legacy to platform | `externalId`, `clientCode`, `gstin` (one of the three), `outstandingPaise` (integer paise), `asOf` |
| `customers` | legacy to platform | `externalId`, `name`, `clientCode?`, `gstin?` (links an existing client by code or GSTIN, else creates it) |
| `consumed_tokens` | legacy to platform | `tokenSha256`, `legacyRef`, `consumedAt?` |
| `valid_tokens` | platform to legacy | `tokenSha256`, `tokenHint`, `placementNo`, `route`, `vehicleType`, `vendorCode`, `vehicleRegNo`, `driverMobile`, `qty`, `status`, `expiresAt` (open tokens plus those revoked or expired in the last 7 days) |
| `placements_outcome` | platform to legacy | `placementNo`, `status`, `closedAt`, `route`, `vehicleType`, `qtyRequired`, `qtyConfirmed` |

Vendors and vehicles (M15 US-M15-08) are not in the first version: they need ATOL's field mapping and the per-master source of truth. The handler registry takes them as new entities once Q-11 is answered.

Transports:

- **API, platform pulls and pushes** (`LEGACY_MODE=api`, `LEGACY_BASE_URL`, `LEGACY_OUTBOUND_KEY`): every 15 minutes (`legacy.syncIntervalMin`) a BullMQ job `GET {base}/atol/sync/{entity}?cursor=` for the inbound entities (`{items, nextCursor}`) and `POST` of the outbound ones (`{items}` with an `Idempotency-Key`), `Authorization: Bearer`.
- **API, legacy pushes**: `POST /integration/legacy/sync/{entity}` `{items}` (max 1000, optional `Idempotency-Key`); answers per record accepted and rejected. `GET /integration/legacy/sync/{entity}?cursor=` lets legacy pull the outbound entities.
- Only the mapped fields are read. Anything else in a record (earnings, profit, FDs, assets) is ignored (R-36).
- An older `asOf` never overwrites a newer outstanding figure, so replays and out-of-order retries are safe.

Failure handling: a failing run (network, 5xx, timeout) is retried three times after 1, 5 and 15 minutes (`legacy.retryDelaysMin`; M15 US-M15-10), each retry a delayed job with a deterministic id. After the fourth failure the run is `FAILED`, an audit row is written and the administrators get one critical notification (`legacy.sync_failed`, dedupe key per entity). Errors that another try cannot fix (bad file, 4xx, missing configuration) skip the retries and go straight to `FAILED`. Row-level problems make a run `PARTIAL` (some rows applied) or `FAILED` (none), with the first 50 rows listed. An administrator can retry a `FAILED` or `PARTIAL` run; that creates a new run linked to it.

Outstanding display (M15 US-M15-09): `clients.outstanding_paise` and `outstanding_synced_at`, read-only. `GET /integration/legacy/outstanding` answers only callers holding the `outstanding` field group (403 `FIELD_NOT_ALLOWED` otherwise) and within their client data scope; a client with no figure is "not available", never zero; a figure older than 24 hours (`legacy.staleAfterHours`) carries `stale: true`. The ordinary client endpoints keep removing the key for roles without the group.

### 3. File fallback (ATOL-627, Clause 4.24)

Same entities and contract, CSV on a folder (`LEGACY_EXCHANGE_DIR`: `outbound`, `inbound`, `processed`, `rejected`).

- Platform to legacy: a scheduled run writes `valid_tokens_YYYYMMDD_HHmmss.csv` and `placements_outcome_*.csv` with a `.sha256` sidecar (temp file, then rename). Tokens appear as sha256 only: the legacy operator hashes what is typed (upper case, no separators or prefix) and compares.
- Legacy to platform: the legacy operator or a job places `outstanding_*.csv`, `customers_*.csv` or `consumed_tokens_*.csv` in `inbound` (SFTP user chrooted to it, or `POST /integration/legacy/files?entity=`). Each poll queues one run per file (key: name, size, modified time). With a `.sha256` sidecar the checksum is verified. Rows go through the same handlers as the API; the file moves to `processed`, or to `rejected` with `<name>.errors.csv` (`ref,code,message`) when nothing could be applied or the file is unreadable.
- Retry of a rejected file from the monitor moves it back to `inbound` and runs it again.
- Columns: see `CSV_COLUMNS` in `apps/api/src/modules/legacy/legacy.constants.ts`. UTF-8, header row required, header names case-insensitive.
- The e2e test (`test/legacy.e2e-spec.ts`) is the round trip: export, a sample drop built from the exported hash, checksum and bad-row cases.

### 4. Security

- Off by default: with `LEGACY_MODE=off` no job is scheduled, no outbound call is made, no token is issued and the legacy routes answer 404.
- No direct database access between the systems; only these routes or files.
- Keys: the inbound key is stored only as a sha256 in env; the outbound key is an env secret; `.env.example` lists them empty.
- Rate limit and IP allow-list on every legacy route; rejections are logged without the token.
- The CSV writer prefixes cells that start with `=`, `+`, `-` or `@`.
- Roles: `integration.view` (monitor, logs; System administrator, VP read-only) and the new `integration.manage` (retry, run now; System administrator only). The outstanding feed needs `clients.view` and the `outstanding` field group.

## Questions ATOL must answer

1. **Q-11, interface.** Does the existing software offer an API (REST, SOAP, database views, a DLL), or only exports and imports of files? Who is the provider's technical contact, and what does it cost? Is access promised in writing (Clause 4.24)?
2. Can the legacy entry screen call an HTTP endpoint on save (preferred), or must staff look the token up from a list or page?
3. Which formats can the legacy system read and write: CSV with UTF-8, Excel, fixed width? How are dates, amounts (rupees or paise), and Hindi text written?
4. Is the matching key for clients the legacy customer code, the GSTIN, or an internal id? Is each key unique?
5. Which system is the source of truth per master (vendors, vehicles, customers), and what should happen when both changed the same field?
6. Q-07: is the token issued when a line is confirmed or when the placement is completed (we assume completed, one per vehicle trip)? Should one token cover a whole placement instead?
7. Token life: 30 days (M15) or reporting time plus 7 days (doc 05)? Can a legacy entry be reversed so a used token must be released again?
8. Which agreed rate must the legacy entry carry? The first version sends none (the vendor buy rate is a confidential field); say if legacy needs it and under which permission.
9. Q-08: which roles see the outstanding amount (the matrix is data, so this is a setting change, not a release)?
10. How often can legacy be called (the proposed 15-minute sync, 60 calls a minute) and from which fixed IPs? Is a VPN or allow-list possible?
11. Outage rules: may a placement be entered in legacy without a token if the platform is unreachable? We proposed no, with the platform's token page and a phone fallback.
12. Who on ATOL's side acts on a failed sync alert, and what is the response time?

## Consequences

- Positive: the platform side is built and tested without waiting for the provider; the contract is small; file and API share one set of handlers; nothing sensitive leaves in clear text.
- Negative: the contract may change once Q-11 is answered; token typing is longer than the 8-character format; vendors and vehicles sync is deferred; file mode needs an operator or job on the legacy side.

## Alternatives considered

| Option | Why not |
|---|---|
| 8-character token (40 bits) | Guessable with enough calls; M15 asks for 128 bits |
| Plain token in the database | A database copy would let anyone forge acceptances |
| Direct database link or shared tables | Excluded by the contract and by security (no direct access) |
| Webhook from legacy per record | Unknown whether legacy can send one; the pull and push batches cover it |
| Screen-scraping the legacy UI | Fragile and outside Clause 4.24 |
