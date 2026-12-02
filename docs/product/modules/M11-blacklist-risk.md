# M11 - Blacklist and risk

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A12 |
| Requirements | R-31 |
| Backend module (folder) | blacklist |
| Apps | Web, Desktop, Team, Management |

## 1. Purpose and requirements covered

ATOL asked for blacklisting of four entities: vendor (broker), vehicle owner, vehicle and driver. Each works independently, so blocking one truck does not block its broker. A lighter temporary suspension exists. Everything is approval based and history is never deleted.

| Requirement | How this module satisfies it |
|---|---|
| R-31 | Four-entity blacklist with request, approval, scheduling, reinstatement, suspension, register and review reminders |

Entity effects: vendor/broker removed from matching, cannot quote, staff cannot enter quotes for them, warning on old records. Owner: all their vehicles blocked from allocation. Vehicle: cannot be added to any allocation. Driver: cannot be added as driver on any allocation.

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Blacklist request form | Entity, reason, remarks, evidence, linked placements | Y | Y | - | Y | Y |
| Approval queue | Approve or reject requests | Y | Y | - | - | Y |
| Blacklist register | All entries with status and history | Y | - | - | - | Y |
| Entity warning banner | Shown on vendor, vehicle, driver records | Y | Y | - | Y | Y |
| Reinstatement request | Request reversal with reason | Y | Y | - | - | Y |
| Review reminders | Entries reaching review date | Y | - | - | - | Y |

Key fields: entity_type (VENDOR, OWNER, VEHICLE, DRIVER), entity_id, kind (BLACKLIST or SUSPENSION), reason code, remarks, evidence files, linked placements, effective_from, review_date, end_date (suspension), approver, status.

## 3. User stories

### US-M11-01 - Raise a blacklist request
**As a** Branch Manager, **I want** to raise a blacklist request for a vendor, owner, vehicle or driver, **so that** a bad actor is stopped.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor record, **When** I choose Request blacklist and fill entity, reason code, remarks, evidence and linked placements, **Then** an entry is created with status REQUESTED and the approver is notified.
2. **Given** reason or remarks are empty, **When** I submit, **Then** the form blocks with "Reason is required".
3. **Given** an entity already has an ACTIVE entry or an open request, **When** I raise another, **Then** it is blocked with a link to the existing entry.
4. **Given** I lack the raise permission, **When** I open the entity, **Then** the action is not shown and the API returns 403.

**Validations and edge cases:**
- Standard reasons: no-show after confirmation, cancellation after confirmation, misleading quotes, driver misconduct, invalid vehicle documents, cargo damage, unreachable, long inactivity.
- Evidence files up to 10 MB each, permission-checked links.

### US-M11-02 - Approve or reject a blacklist request
**As a** Regional Manager, **I want** to approve or reject requests, **so that** blacklisting is controlled.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** a REQUESTED entry in my region, **When** I approve with an optional review date, **Then** status becomes ACTIVE (or APPROVED_SCHEDULED if effective_from is in the future) and the requester is notified.
2. **Given** I reject, **When** I enter a mandatory reason, **Then** status becomes REJECTED and the requester is notified.
3. **Given** I am the requester, **When** I try to approve my own request, **Then** it is blocked (separation of duties).
4. **Given** the approver chain is configurable (default: Branch Manager raises, RM then head office approves, Assumed), **When** no RM exists (level off), **Then** the next level up approves (M01).

**Validations and edge cases:**
- Decisions and timestamps are audited (M14).

### US-M11-03 - Apply a blacklist immediately or from a date
**As the** System, **I want** approved entries to take effect at the right time and drop the vendor from live work, **so that** the block is immediate.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** an approved entry with effective_from = now, **When** approved, **Then** status is ACTIVE at once.
2. **Given** effective_from is tomorrow, **When** approved, **Then** status is APPROVED_SCHEDULED and a job moves it to ACTIVE at that time.
3. **Given** the vendor is a recipient of live requirements, **When** the entry becomes ACTIVE, **Then** the vendor is removed from recipients, open quotes become WITHDRAWN with a system note, and assigned staff are alerted.
4. **Given** the vendor holds a SELECTED or CONFIRMED allocation, **When** blacklisted, **Then** that line returns to PENDING and the next best quote is suggested (M04), and the Branch Manager is alerted.

**Validations and edge cases:**
- The vendor gets no notification that explains the blacklist unless ATOL policy says so (Assumed).

### US-M11-04 - Apply entity-specific effects independently
**As the** System, **I want** each entity type to have its own effect, **so that** blocking a truck does not block its broker.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** a vehicle is blacklisted, **When** its broker quotes with another vehicle, **Then** the quote is accepted.
2. **Given** an owner is blacklisted, **When** staff add any vehicle of that owner to an allocation, **Then** it is blocked with "Owner is blacklisted".
3. **Given** a driver is blacklisted, **When** staff enter that driver on an allocation, **Then** it is blocked with the reason.
4. **Given** a vendor is blacklisted, **When** matching runs, **Then** the vendor is excluded but its owners linked through owner_broker_links remain eligible directly unless blacklisted themselves (Assumed, Q-22).

**Validations and edge cases:**
- Old records show a warning, never a rewrite of history.

### US-M11-05 - Reject blacklisted entities at every entry point
**As the** System, **I want** blacklist checks at all entry points, **so that** nothing slips through.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** a blacklisted vendor, **When** it tries to quote through app, WhatsApp link or one-tap form, **Then** the quote is rejected with a neutral message "Not available".
2. **Given** staff try an assisted entry for that vendor, **When** saving, **Then** it is rejected with the reason.
3. **Given** an Excel import (M15) contains a blacklisted vehicle or vendor, **When** validated, **Then** the row is flagged as an error.
4. **Given** the allocation form, **When** a blacklisted vehicle number is typed, **Then** it is blocked immediately before save.

**Validations and edge cases:**
- Checks are server-side in matching and quote acceptance, not only in the UI.
- Vehicle number comparison ignores spaces and case.

### US-M11-06 - Request and approve reinstatement
**As a** Regional Manager, **I want** a controlled way to reinstate an entity, **so that** mistakes or reformed vendors can return.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** an ACTIVE entry, **When** an authorised user requests reinstatement with a reason, **Then** status becomes REINSTATEMENT_REQUESTED and the approver is notified.
2. **Given** I approve, **When** confirmed, **Then** status becomes REINSTATED, the entity returns to its prior state (vendor goes to ACTIVE, review flags cleared), and history is retained.
3. **Given** I reject, **When** a reason is entered, **Then** the entry returns to ACTIVE.
4. **Given** the entry is REINSTATED, **When** a new blacklist is raised later, **Then** a new entry is created and earlier ones remain visible.

**Validations and edge cases:**
- History is never deleted.

### US-M11-07 - Suspend temporarily instead of blacklisting
**As a** Branch Manager, **I want** a time-limited suspension, **so that** I can apply a lighter option such as 30 days.
- Phase: 1 | Requirements: R-31 | Priority: Should

**Acceptance criteria**
1. **Given** a vendor record, **When** I request a suspension with an end date of 30 days, **Then** an entry with kind = SUSPENSION and status REQUESTED is created and follows the same approval.
2. **Given** approval, **When** active, **Then** the vendor status is SUSPENDED and the vendor is excluded from matching.
3. **Given** the end date passes, **When** the daily job runs, **Then** the entry becomes EXPIRED and the vendor returns to ACTIVE.
4. **Given** an end date in the past, **When** submitting, **Then** the form blocks.

**Validations and edge cases:**
- Maximum suspension length defaults to 180 days (Assumed).

### US-M11-08 - View the blacklist register and history
**As a** Director, **I want** a register of all entries with history, **so that** I can audit decisions.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** the register, **When** I filter by entity type, reason, status, user or date, **Then** matching entries list with approver and times.
2. **Given** an entry, **When** I open it, **Then** its full timeline (requested, approved, reinstated) and linked placements show.
3. **Given** export, **When** I export within permission, **Then** an Excel or CSV is produced and the export is audited.
4. **Given** a Branch Manager, **When** opening, **Then** only entries from their branch scope are visible.

**Validations and edge cases:**
- Evidence file links are permission-checked.

### US-M11-09 - Remind reviewers when a review date arrives
**As the** System, **I want** review reminders, **so that** old blacklists are revisited.
- Phase: 1 | Requirements: R-31 | Priority: Could

**Acceptance criteria**
1. **Given** an ACTIVE entry has review_date today, **When** the daily job runs, **Then** the approver and requester receive an alert and a review item appears.
2. **Given** the reviewer chooses Keep, **When** confirmed, **Then** a new review date may be set or cleared.
3. **Given** no review date was set, **When** the job runs, **Then** no reminder is sent.

**Validations and edge cases:**
- Reminders repeat weekly until resolved (Assumed).

## 4. Module-level validations and edge cases
- Entity identity: vehicle by registration number (unique), driver by mobile and licence, owner and vendor by vendor id plus mobile and GSTIN.
- The same person may appear as vendor and driver; entries are per entity row, not per person (Assumed).
- Concurrent edits: the second save is stopped with "changed by another user".
- No hard deletes.

## 5. Phase
All stories Phase 1.

## 6. Dependencies
M01 (approver chain), M04 (allocation blocks), M05 (vendor lifecycle, matching), M06 (quote acceptance), M08 (alerts), M10 (inactive review), M14 (audit), M15 (import check).

## 7. Open questions
- Q-22: owner linked to brokers; effect of broker blacklist on owners is Assumed (owners stay eligible).
- Q-12: approver chain per branch; default BM raises, RM approves.
