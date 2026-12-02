# M15 - Import / export and legacy integration

| Item | Value |
|---|---|
| Phase | 1 (US-M15-01 to 05); 3 (US-M15-06 to 11) |
| Annexure A | A4 (Phase 1), A23 (Phase 3, subject to Clause 4.24) |
| Requirements | R-20, R-22, R-37 (also R-21, R-26) |
| Backend module (folder) | integration |
| Apps | Web (import, export, monitor), Desktop (export, import of rate sheets), Management (read-only status) |

## 1. Purpose and requirements covered

Data comes into the platform from ATOL's existing software through Excel first (R-20), and a live token-based link follows in Phase 3 (R-22). This module owns the Excel import/export framework used by every master, and the legacy integration: placement token, master synchronisation and outstanding display (R-37).

| Req | How this module satisfies it |
|---|---|
| R-20 | Validated bulk import of vendors and all masters; routes finalised after import |
| R-21 | Re-import adds new vendors at any time |
| R-22 | Placement token issued on confirmation; legacy software accepts an entry only with a valid token (Phase 3) |
| R-26 | Documented load order |
| R-37 | Client outstanding read from the existing software, shown to permitted users (Phase 3) |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Import centre | Pick master, download template, upload | Y | Y (rate sheets only) | - | - | - |
| Import preview | Row-level result, approve or cancel | Y | Y | - | - | - |
| Import history | Past imports, error files | Y | - | - | - | - |
| Export dialog | Excel / CSV of any list | Y | Y | - | - | - |
| Integration monitor | Sync logs, retries, token log (Phase 3) | Y | - | - | - | Y (status tile) |
| Lead inbox (website Get Quote) | Phase 3 optional | Y | Y | - | - | - |

## 3. User stories

### US-M15-01 - Import from Excel with template, validation, preview and approval
**As a** System administrator, **I want** to import a master from an Excel template with validation and a preview step, **so that** data is loaded correctly in bulk.
- Phase: 1 | Requirements: R-20 | Priority: Must

**Acceptance criteria**
1. **Given** I open Import centre and choose "Vendors", **When** I tap Download template, **Then** I get an .xlsx with the mandatory columns marked, sample row, allowed values (vendor type OWNER/BROKER/BROKER_OWNER) and a README sheet in English and Hindi.
2. **Given** I upload a filled template of 3,000 rows, **When** validation completes, **Then** I see a preview with counts: valid, warnings, errors, duplicates, and a first-50-rows grid.
3. **Given** the preview has zero errors, **When** I tap Approve, **Then** rows are written, an audit summary row is created and the import status becomes COMPLETED.
4. **Given** I am a Marketing executive without import permission, **When** I open Import centre, **Then** the masters I cannot import are not listed.

**Validations and edge cases:**
- Files up to 10 MB or 20,000 rows; larger files must be split.
- Accepted formats: .xlsx and .csv (UTF-8); Hindi text in names is preserved.
- Mobile numbers: 10 digits, Indian format; GSTIN pattern; vehicle number pattern; unknown city or vehicle type is an error with a suggestion from the alias list.

### US-M15-02 - Row-level error file and atomic import
**As a** System administrator, **I want** an error file listing each bad row and reason, and nothing imported partially, **so that** the master never ends up half loaded.
- Phase: 1 | Requirements: R-20 | Priority: Must

**Acceptance criteria**
1. **Given** a file with 40 bad rows out of 3,000, **When** validation finishes, **Then** I can download an error .xlsx with the original rows plus "error column" and "fix hint" in English and Hindi, and Approve is disabled.
2. **Given** I fix the rows and upload again, **When** all rows pass, **Then** the import proceeds as one transaction.
3. **Given** a database failure occurs during approval, **When** the transaction fails, **Then** no row is written and the status is FAILED with a retry button.
4. **Given** the file contains duplicates of existing records (same mobile or GSTIN), **When** validated, **Then** each is listed as DUPLICATE with the matching existing record; the admin may choose "skip duplicates" or "update existing" before approving (Assumed).

**Validations and edge cases:**
- Duplicate rows inside the same file are flagged on the later occurrence.
- Re-running the same file after success is detected by file hash and warned.

### US-M15-03 - Follow the initial data load order
**As a** System administrator, **I want** the import centre to enforce the load order, **so that** dependent data (routes, vendors) is not loaded before its parents.
- Phase: 1 | Requirements: R-20, R-26 | Priority: Must

**Acceptance criteria**
1. **Given** it is first-time setup, **When** I open Import centre, **Then** I see the sequence: zones, regions, branches; employees; locations; routes; vehicle categories and types; vendors and owners (with broker links); vehicles and drivers; own fleet; clients; vendor-route mapping; historical placements (Phase 2).
2. **Given** I try to import vendor-route mapping before locations and routes exist, **When** I upload, **Then** it is blocked with "load routes first".
3. **Given** every step is done, **When** I view the checklist, **Then** each step shows the ATOL owner (Administration, HR, Operations, Marketing), count loaded and date.

**Validations and edge cases:**
- Steps may be skipped by an admin with a reason (audited).

### US-M15-04 - Export lists within permission
**As a** user with export permission, **I want** to export any list I can see to Excel or CSV, **so that** I can analyse it offline.
- Phase: 1 | Requirements: R-20 | Priority: Must

**Acceptance criteria**
1. **Given** I filter the vendor list to one region, **When** I choose Export, **Then** the file contains exactly the rows and columns I can see, in the filter order.
2. **Given** I lack the commercial field group, **When** I export quotes, **Then** client rate and margin columns are absent.
3. **Given** the list has over 10,000 rows, **When** I export, **Then** it runs as a background job and I get a notification with a permission-checked download link valid for 24 hours (Assumed).
4. **Given** export completes, **When** I check the audit log, **Then** an EXPORT row shows list, filters and row count.

**Validations and edge cases:**
- Excel cells beginning with "=", "+", "-", "@" are prefixed to prevent formula injection.

### US-M15-05 - Import approved vendors from the existing software
**As a** System administrator, **I want** to load the approved vendors exported from ATOL's existing software, **so that** brokers are registered from master data and not by hand (R-20).
- Phase: 1 | Requirements: R-20, R-21 | Priority: Must

**Acceptance criteria**
1. **Given** ATOL's export has broker, owner, route and vehicle-type columns, **When** I map columns on the import screen and approve, **Then** vendors are created with status PENDING_APPROVAL (or ACTIVE if "activate on import" is ticked by an approver) and vendor_routes rows are created.
2. **Given** the file lists an owner with a broker name, **When** imported, **Then** an owner_broker_links row is created; unknown broker names are errors.
3. **Given** a later file contains new vendors, **When** imported, **Then** existing vendors are skipped or updated per the chosen option and new ones added (R-21).
4. **Given** vendors are imported, **When** I open the vendor list, **Then** a banner says "routes to be finalised" until each vendor has at least one route mapped.

**Validations and edge cases:**
- WhatsApp invitations (M05 US-M05-15) are not sent at import; they are sent when activated.

### US-M15-06 - Issue a placement token on confirmation
**As the** System, **I want** to issue a unique token when a placement is confirmed, **so that** the existing software can accept a related entry only with a valid token.
- Phase: 3 | Requirements: R-22 | Priority: Must

**Acceptance criteria**
1. **Given** a placement reaches FULLY_PLACED (or a line becomes CONFIRMED, per Q-07), **When** the event fires, **Then** a token (random, 128-bit, single placement) is stored on the placement and shown to staff with a copy button.
2. **Given** the placement is cancelled, **When** the status becomes CANCELLED, **Then** the token is revoked.
3. **Given** a token exists, **When** staff open the placement, **Then** they see its status: ISSUED, USED, REVOKED, EXPIRED.

**Validations and edge cases:**
- Token expiry default 30 days (Assumed).
- Tokens are shown to operational staff but never logged in plain text.

### US-M15-07 - Legacy software validates a token through a secure API
**As the** Existing software, **I want** to validate a placement token through a secure API, **so that** I accept an entry only when the platform has issued a token.
- Phase: 3 | Requirements: R-22 | Priority: Must

**Acceptance criteria**
1. **Given** a valid ISSUED token and a valid integration API key, **When** the legacy system calls the validate endpoint, **Then** it receives placement id, route, vehicle, vendor and agreed rate, and the token becomes USED.
2. **Given** an invalid, revoked or used token, **When** called, **Then** the API returns 409/404 with a reason and no placement data.
3. **Given** a call without a valid key, **When** received, **Then** 401 is returned and the attempt appears in the integration log.
4. **Given** the call volume exceeds the rate limit (Assumed 60 per minute), **When** exceeded, **Then** 429 is returned.

**Validations and edge cases:**
- Integration is a secure API layer; no direct database access (see techdoc). Provider API work is subject to Clause 4.24.

### US-M15-08 - Synchronise masters from the existing software
**As the** System, **I want** to synchronise new and changed brokers, vehicles and customers from the existing software, **so that** both systems stay aligned.
- Phase: 3 | Requirements: R-22 | Priority: Should

**Acceptance criteria**
1. **Given** a broker is added in the existing software, **When** the sync runs (every 15 minutes, Assumed), **Then** a vendor is created with status PENDING_APPROVAL and an external id mapping.
2. **Given** both systems changed the same field, **When** the sync detects a conflict, **Then** the source-of-truth rule for that master applies (agreed per master with ATOL) and the conflict is logged.
3. **Given** a placement outcome occurs, **When** it completes, **Then** it is pushed back to the existing software and a sync log entry is written.

**Validations and edge cases:**
- Each master has exactly one source of truth, recorded in the integration settings.

### US-M15-09 - Client outstanding from the existing software
**As an** Operations executive, **I want** to see a client's outstanding amount on the client and enquiry screens, **so that** I know before committing a vehicle (R-37).
- Phase: 3 | Requirements: R-37 | Priority: Should

**Acceptance criteria**
1. **Given** sync has run, **When** I open a client, **Then** I see "Outstanding: Rs X, as of date-time" read-only.
2. **Given** the sync is more than 24 hours old, **When** I open the client, **Then** a "stale" label shows with the last sync time.
3. **Given** my role lacks the outstanding field group (as set by ATOL, Q-08), **When** I open the client, **Then** the field is not sent by the API.
4. **Given** no data was synced for the client, **When** shown, **Then** "Not available" is displayed, not zero.

**Validations and edge cases:**
- Operational users never see earnings, profit/loss, FDs or assets (R-36) even if the legacy feed includes them; only the outstanding field is mapped.

### US-M15-10 - Monitor integration sync logs and retries
**As a** System administrator, **I want** to see sync runs, failures and retries, **so that** I can fix integration problems quickly.
- Phase: 3 | Requirements: R-22 | Priority: Should

**Acceptance criteria**
1. **Given** a sync run fails, **When** I open the monitor, **Then** the run shows status FAILED, error, record count and a Retry button.
2. **Given** a retry is configured, **When** a call fails, **Then** it is retried with back-off 1, 5, 15 minutes (Assumed) before being marked FAILED.
3. **Given** 3 consecutive failures, **When** reached, **Then** an alert goes to System administrators.

**Validations and edge cases:**
- Logs keep 90 days (Assumed).

### US-M15-11 - Website Get Quote leads as enquiries
**As a** System administrator, **I want** website "Get Quote" requests to arrive as draft enquiries, **so that** web leads are not lost.
- Phase: 3 | Requirements: R-22 | Priority: Could

**Acceptance criteria**
1. **Given** the feature is enabled (only if ATOL says yes, Q-18), **When** a visitor submits the form, **Then** a lead is created and a DRAFT enquiry is created for the marketing owner of the matching client or the default queue.
2. **Given** bot traffic, **When** a submission fails the captcha, **Then** it is discarded.
3. **Given** the feature is off, **When** the endpoint is called, **Then** 404.

**Validations and edge cases:**
- Lead phone and email validated; duplicate within 10 minutes is merged (Assumed).

## 4. Module-level validations and edge cases
- Import never touches records outside the chosen master.
- All imports and exports are audited (M14).
- Imports respect data scope: a Branch Manager can only import into their branch where scoped masters exist (Assumed).
- The same framework serves rate sheets from vendors (US-M06-06) and historical placements (M09, Phase 2).

## 5. Phase
Phase 1: US-M15-01 to 05 (A4). Phase 3: US-M15-06 to 11 (A23); subject to Clause 4.24 and access to the provider of the existing software.

## 6. Dependencies
M02, M05 (masters), M04 (placement confirmation), M12 (permissions), M14 (audit), M16 (settings), existing ATOL software API (Q-11).

## 7. Open questions
- Q-10: past placements export; Phase 2 import waits on it.
- Q-11: existing software and API; Phase 3 stories use a generic REST contract until answered.
- Q-16: customer as full records or names only; default full client master.
- Q-18: website leads; default off.
