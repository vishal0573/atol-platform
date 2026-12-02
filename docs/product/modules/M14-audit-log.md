# M14 - Audit log

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A13 |
| Requirements | All (cross-cutting); primary trace R-26, R-30, R-36 |
| Backend module (folder) | audit |
| Apps | Web (search, export), Desktop and Management app (record history timeline) |

## 1. Purpose and requirements covered

The audit log is an immutable record of who did what, when, from where and why. It supports accountability (R-28, R-30), proves confidential-data access (R-36) and gives every master and record a change history (R-26). It is written by a global interceptor in the API, in the same database transaction as the business change. The table `audit_log` is append-only: no screen or API can edit or delete rows.

| Req | How this module satisfies it |
|---|---|
| R-26 | Change history on every master and record |
| R-30 | Role-based access to the log itself; every permission change is audited |
| R-36 | Reads of confidential field groups are logged |
| All | Every mutating request is logged with before/after diff |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Audit log search | Filter and read entries | Y | - | - | - | Y (read only, summary) |
| Audit entry detail | Before/after diff | Y | - | - | - | Y |
| Record history timeline | Per-record change history | Y | Y | - | Y | Y |
| Audit export dialog | Export within permission | Y | - | - | - | - |

Key fields of the audit log search: date range, user, role, branch, module, action (CREATE, UPDATE, DEACTIVATE, APPROVE, REJECT, LOGIN, EXPORT, CONFIDENTIAL_READ), entity type, entity id, reason text.

Key fields of an entry: actor_id, role, branch, action, entity, entity_id, before (JSON), after (JSON), ip, device, at, reason.

## 3. User stories

### US-M14-01 - Append-only audit entry for every mutating action
**As the** System, **I want** to write an audit entry for every create, update, deactivate, approve, reject, assign, export and login action, **so that** nothing important happens without a trace.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** a Marketing executive posts an enquiry, **When** the request succeeds, **Then** one `audit_log` row exists with actor, role, branch, action POST, entity `enquiries`, entity_id, before (null), after (JSON of the posted state), ip, device and time.
2. **Given** any audit row exists, **When** any user or API client tries to update or delete it (including a System administrator), **Then** the operation is refused and no endpoint or screen offers it.
3. **Given** a mutating request fails validation and nothing is changed, **When** the request returns 4xx, **Then** no audit row is written for a business change (failed logins are still logged, see edge cases).
4. **Given** a background job (for example the rate-not-updated timer) changes a record, **When** the job commits, **Then** the audit row shows actor "SYSTEM" with the job name in the reason.

**Validations and edge cases:**
- Passwords, OTPs and tokens are never written into before/after; they are replaced by "[redacted]".
- Failed logins and lockouts are logged with the mobile or email attempted.
- Bulk imports log one summary row plus one row per created or changed record (Assumed).

### US-M14-02 - Search and filter the audit log
**As the** Managing Director, **I want** to search and filter the audit log by user, module, action, record and date, **so that** I can find who changed a quote, extended a deadline or selected a costlier broker.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** I open the audit log, **When** I filter by module "quotes", action UPDATE and a date range, **Then** only matching entries are listed, newest first, 50 per page, within 2 seconds.
2. **Given** I open an entry, **When** I view the detail, **Then** I see a field-by-field before/after comparison and the reason text if one was captured.
3. **Given** I am a Branch Manager without audit permission, **When** I open the audit URL, **Then** I get "not allowed" and the attempt is itself logged.
4. **Given** a Director with scope COMPANY and audit permission, **When** I search, **Then** I see all branches; **Given** an RM with audit permission, **Then** I see only entries whose branch is in my region.

**Validations and edge cases:**
- Date range limited to 12 months per query (Assumed); older rows need an export job.
- Confidential values in before/after (client rate, margin) are masked for viewers who lack the matching field group.

### US-M14-03 - Audit reads of confidential field groups
**As the** System, **I want** to log every read of a confidential field group, **so that** management can see who looked at client rates, margins or outstanding.
- Phase: 1 | Requirements: R-36 | Priority: Must

**Acceptance criteria**
1. **Given** a CMO opens an enquiry showing the client (sell) rate, **When** the response is serialised with the commercial group, **Then** an audit row with action CONFIDENTIAL_READ, the group name and the entity id is written.
2. **Given** an Operations executive without the group, **When** they open the same enquiry, **Then** the fields are not sent and no CONFIDENTIAL_READ row is created.
3. **Given** a list screen shows 50 records with client rates, **When** it loads, **Then** one row is written per request with the count and the entity ids (not 50 separate rows) (Assumed).
4. **Given** a user exports a report containing confidential fields, **When** the export finishes, **Then** an EXPORT row lists the report, filters and row count.

**Validations and edge cases:**
- Outstanding amounts visible to operational users (R-37) are not treated as confidential for logging, unless ATOL decides otherwise (Q-08).

### US-M14-04 - Audit committed with the business change
**As the** System, **I want** the audit row written in the same database transaction as the change, **so that** a change can never exist without its audit entry or the reverse.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** a quote update, **When** the audit insert fails, **Then** the whole transaction rolls back and the user sees "could not save, try again".
2. **Given** the business change fails, **When** the transaction rolls back, **Then** no audit row remains.
3. **Given** two users edit the same record, **When** the second save is rejected with "changed by another user", **Then** no audit row is written for the rejected save.

**Validations and edge cases:**
- Audit write adds less than 50 ms to a request at p95 (Assumed).

### US-M14-05 - Capture a reason for sensitive actions
**As the** System, **I want** to demand a reason for sensitive actions, **so that** every override is explained.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** a user extends a deadline, cancels a requirement, reopens a closed enquiry, blacklists or reinstates a vendor, selects a costlier quote or overrides a distance, **When** they confirm, **Then** the dialog requires a reason from the reason-code master (M02) or free text of at least 5 characters.
2. **Given** the reason is empty, **When** they submit, **Then** the action is blocked with "reason required".
3. **Given** the action succeeds, **When** I read the audit entry, **Then** the reason is stored in the `reason` field.

**Validations and edge cases:**
- The list of reason-mandatory actions is configurable in M16 (Assumed); defaults as above.
- Voice input may be used to fill the reason (M19).

### US-M14-06 - Record change history
**As a** Branch Manager, **I want** to see the change history of a record on its own screen, **so that** I can see who changed what without opening the full audit log.
- Phase: 1 | Requirements: R-26 | Priority: Should

**Acceptance criteria**
1. **Given** I open a vendor, **When** I tap "History", **Then** I see a timeline of changes (user, time, field, old value, new value) for that vendor only.
2. **Given** I am a Branch Manager, **When** I open the history of a record from another branch, **Then** I get "not allowed" because the record is outside my scope.
3. **Given** a field is confidential and I lack the group, **When** the timeline shows a change to it, **Then** the values are masked and only "changed" is shown.

**Validations and edge cases:**
- Reassignments show the original owner and the new owner; history is never rewritten.

### US-M14-07 - Export the audit log
**As the** Managing Director, **I want** to export filtered audit entries, **so that** I can share them with auditors.
- Phase: 1 | Requirements: R-30 | Priority: Should

**Acceptance criteria**
1. **Given** a filtered result, **When** I choose Export to Excel or CSV, **Then** a file with the same filters is produced (as a background job if over 10,000 rows) and an EXPORT audit row is written.
2. **Given** I lack export permission, **When** I open the screen, **Then** the Export button is hidden and the API returns 403.
3. **Given** the export exceeds 100,000 rows, **When** I request it, **Then** I must narrow the date range (Assumed).

**Validations and edge cases:**
- Exported files follow the same masking rules as the screen.

## 4. Module-level validations and edge cases
- Retention: audit rows are kept for the life of the system (Assumed); archive to cold storage after 24 months (Assumed).
- Clock: all times stored in UTC, shown in IST.
- The log never stores message bodies of WhatsApp or email, only ids.
- Time zone and device fields are filled for app calls; for system jobs ip/device are empty.

## 5. Phase
Phase 1 for all stories (A13).

## 6. Dependencies
- M12 (permissions, field groups), M16 (list of reason-mandatory actions), M02 (reason codes).
- Every other module raises audit events through the shared interceptor.

## 7. Open questions
- Q-08: confidential field matrix; until answered, only the five proposed groups are logged.
