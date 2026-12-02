# 04 - Business Rules, Status Machines, Timers and Exceptions

Single source of truth for statuses and rules. Module files reference these exact UPPER_SNAKE names. Every transition writes an audit entry (M14) and, where listed, a notification (M08). Illegal transitions are rejected by the server as an RFC 7807 problem response with `code: "INVALID_STATE_TRANSITION"` (see CLAUDE.md conventions). Role abbreviations are as in [03-roles-permissions.md](03-roles-permissions.md). "System" means a BullMQ job or domain event. Items marked (Assumed) are not in the Blueprint.

## 1. Status machines

### 1.1 Enquiry (M03)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SCHEDULED: schedule
    DRAFT --> POSTED: post now
    SCHEDULED --> POSTED: scheduled time (system)
    SCHEDULED --> DRAFT: unschedule
    POSTED --> QUOTING: first quote received
    POSTED --> PAUSED: pause
    QUOTING --> PAUSED: pause
    PAUSED --> POSTED: resume (no quotes yet)
    PAUSED --> QUOTING: resume (quotes exist)
    POSTED --> UNDER_EVALUATION: deadline reached, no quote
    QUOTING --> UNDER_EVALUATION: deadline reached or review started
    UNDER_EVALUATION --> RATE_SENT_TO_CLIENT: mark rate sent
    QUOTING --> RATE_SENT_TO_CLIENT: mark rate sent
    UNDER_EVALUATION --> RATE_NOT_UPDATED: limit passed without rate sent (system)
    QUOTING --> RATE_NOT_UPDATED: limit passed without rate sent (system)
    RATE_NOT_UPDATED --> RATE_SENT_TO_CLIENT: late mark rate sent
    RATE_SENT_TO_CLIENT --> CONVERTED: convert to placement
    RATE_SENT_TO_CLIENT --> CLOSED_WON: client accepted, no placement needed (contract/RFQ)
    RATE_SENT_TO_CLIENT --> CLOSED_LOST: client declined
    RATE_NOT_UPDATED --> CLOSED_LOST: close with reason
    UNDER_EVALUATION --> CONVERTED: convert to placement
    POSTED --> EXPIRED: deadline passed, no action within grace (system)
    UNDER_EVALUATION --> CLOSED_NO_RESPONSE: close
    DRAFT --> CANCELLED: cancel
    SCHEDULED --> CANCELLED: cancel
    POSTED --> CANCELLED: cancel
    QUOTING --> CANCELLED: cancel
    PAUSED --> CANCELLED: cancel
    CLOSED_LOST --> UNDER_EVALUATION: reopen (approval)
    CLOSED_NO_RESPONSE --> UNDER_EVALUATION: reopen (approval)
    EXPIRED --> UNDER_EVALUATION: reopen (approval)
    CONVERTED --> [*]
    CLOSED_WON --> [*]
    CANCELLED --> [*]
```

| Transition | Who triggers | Rules |
|---|---|---|
| DRAFT to POSTED / SCHEDULED | MKT (owner), CMO | Mandatory fields valid; type-specific distribution computed; duplicate warning shown (same client, route, vehicle type, date). SCHEDULED must be in the future. |
| POSTED to QUOTING | System | First quote row stored. |
| Pause / resume | MKT (owner), CMO | Reason mandatory on pause; paused time is reported and excluded from timers. |
| UNDER_EVALUATION | System at quote deadline, or MKT | Normal quotes stop; late quotes follow section 5. |
| RATE_SENT_TO_CLIENT | MKT (owner), CMO | Stores `rate_sent_at`; stops the rate-not-updated timer. |
| RATE_NOT_UPDATED | System | Fired when the rate-not-updated limit (section 3) passes while quotes exist and `rate_sent_at` is null. Alerts the MKT owner and manager; counted as a loss reason. |
| CONVERTED | MKT (owner), CMO | Creates 1..n placements (`placements.enquiry_id`); enquiry stays linked. |
| CLOSED_WON / LOST / NO_RESPONSE | MKT (owner), CMO, Director | Outcome and reason code mandatory. |
| EXPIRED | System | Deadline passed with no quote and no action for the grace period (default 2 hours, Assumed); never silent: owner alerted. |
| CANCELLED | MKT (owner), CMO | Reason mandatory; recipients (vendors, branches) informed. |
| Reopen | MKT requests; CMO or Director approves | Reason mandatory; returns to UNDER_EVALUATION. |

Edits after posting create a new version; recipients are informed; earlier quotes are marked "on old version" (US-M03-08).

### 1.2 Placement (M04)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> POSTED: post
    DRAFT --> CANCELLED: cancel
    POSTED --> QUOTES_RECEIVED: first quote
    POSTED --> VENDOR_SELECTED: own fleet allocated
    QUOTES_RECEIVED --> VENDOR_SELECTED: vendor(s) selected
    VENDOR_SELECTED --> PARTIALLY_PLACED: some lines CONFIRMED
    VENDOR_SELECTED --> FULLY_PLACED: all lines CONFIRMED
    PARTIALLY_PLACED --> FULLY_PLACED: remaining lines CONFIRMED
    PARTIALLY_PLACED --> VENDOR_SELECTED: confirmed line backs out
    FULLY_PLACED --> PARTIALLY_PLACED: a line backs out
    FULLY_PLACED --> COMPLETED: vehicles reported for loading
    PARTIALLY_PLACED --> COMPLETED: accepted as final partial
    POSTED --> FAILED: not arranged
    QUOTES_RECEIVED --> FAILED: not arranged
    VENDOR_SELECTED --> FAILED: not arranged
    PARTIALLY_PLACED --> FAILED: remainder not arranged
    POSTED --> CANCELLED: client cancels
    QUOTES_RECEIVED --> CANCELLED: client cancels
    VENDOR_SELECTED --> CANCELLED: client cancels
    PARTIALLY_PLACED --> CANCELLED: client cancels
    FULLY_PLACED --> CANCELLED: client cancels
    COMPLETED --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

| Transition | Who | Rules |
|---|---|---|
| Post | MKT, CMO, BM | Own fleet checked first (offered in parallel, not blocking vendors); distribution per section 4; separate quote deadline and placement deadline. |
| VENDOR_SELECTED | MKT, BM, RM, ZH | Quantity per vendor must not exceed required minus already selected; quotes lock. Vendor selected but not confirmed. |
| PARTIALLY_PLACED / FULLY_PLACED | System | Derived from allocation lines: counts of CONFIRMED vs required. UI shows "10 placed / 5 pending". |
| COMPLETED | OPS (assigned), MKT (owner) (Q-07) | Vehicles reported for loading; issues the placement token (Phase 3 uses it); writes `rate_history` rows from CONFIRMED lines. Partial completion needs reason. |
| FAILED | MKT (owner), BM, RM, ZH, Director | Reason mandatory; escalates to the next level automatically. |
| CANCELLED | MKT (owner), CMO, Director | Reason mandatory; vendors and branches informed. |
| Overdue | System | Missed placement deadline never auto-closes; red flag, escalation to Critical. |

### 1.3 Allocation line (M04)

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> SELECTED: vendor/quote selected, or own fleet assigned
    SELECTED --> CONFIRMED: vehicle number and driver mobile recorded
    SELECTED --> PENDING: vendor declines
    CONFIRMED --> COMPLETED: vehicle reported for loading
    CONFIRMED --> BACKED_OUT: vendor backs out
    SELECTED --> BACKED_OUT: vendor backs out
    BACKED_OUT --> PENDING: new line created automatically
    PENDING --> CANCELLED: placement cancelled or quantity reduced
    SELECTED --> CANCELLED: placement cancelled
    CONFIRMED --> CANCELLED: placement cancelled
    COMPLETED --> [*]
    CANCELLED --> [*]
```

Rules: a blacklisted vehicle, driver or owner cannot enter SELECTED or CONFIRMED (rejected with reason). Vehicle number and driver mobile mandatory for CONFIRMED (Q-07). BACKED_OUT updates vendor score, removes the vehicle from the line, adds a new PENDING line and suggests the next best quote. Own-fleet lines skip the quote (PENDING to SELECTED by the Operations executive) and use an internal rate. Each line stores its `source`: OWN, OWNER, BROKER or BROKER_OWNER.

### 1.4 Quote (M06)

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED: vendor or staff enters rate
    SUBMITTED --> SUBMITTED: revision (new quote_revisions row)
    SUBMITTED --> WITHDRAWN: vendor withdraws before deadline
    WITHDRAWN --> SUBMITTED: vendor re-submits before deadline
    [*] --> DECLINED: vendor declines
    SUBMITTED --> SELECTED: staff selects
    SUBMITTED --> NOT_SELECTED: another vendor selected
    SUBMITTED --> EXPIRED: requirement closed or cancelled
    SELECTED --> NOT_SELECTED: vendor backs out (line returns to pending)
    SELECTED --> [*]
    NOT_SELECTED --> [*]
    EXPIRED --> [*]
    DECLINED --> [*]
```

Rules: one quote per vendor per requirement line; a second entry is a revision and shows a warning if from a different branch. Source stored (`APP`, `FLOW`, `LINK`, `PHONE`, `WA_REPLY`, `EXCEL`), `entered_by`, `on_behalf_of`. Assisted entry triggers a WhatsApp confirmation to the vendor. Quotes lock when SELECTED. Edit or withdraw by vendor only before the quote deadline; staff edit is allowed until selection and is revisioned. Unsent drafts exist only on the phone ("not sent"). Late quotes: section 5.

### 1.5 Vendor (M05)

```mermaid
stateDiagram-v2
    [*] --> PENDING_APPROVAL: added after go-live
    [*] --> ACTIVE: bulk import approved at onboarding
    PENDING_APPROVAL --> ACTIVE: approved (BM / RM / ADM)
    PENDING_APPROVAL --> [*]: rejected
    ACTIVE --> INACTIVE: no quote or vehicle for 6 months (system)
    INACTIVE --> ACTIVE: vendor quotes or review keeps
    ACTIVE --> SUSPENDED: temporary suspension
    INACTIVE --> SUSPENDED: temporary suspension
    SUSPENDED --> ACTIVE: suspension ends or lifted
    ACTIVE --> BLACKLISTED: blacklist approved
    INACTIVE --> BLACKLISTED: blacklist approved
    SUSPENDED --> BLACKLISTED: blacklist approved
    BLACKLISTED --> ACTIVE: reinstated (approval)
```

Only ACTIVE vendors receive requirements. INACTIVE vendors keep their records but are skipped in matching until they quote or are reviewed. Vendor status is derived from the blacklist machine when a vendor-level entry is ACTIVE or EXPIRED.

### 1.6 Task (M07)

```mermaid
stateDiagram-v2
    [*] --> OPEN: created for branch/executive
    OPEN --> ACKNOWLEDGED: acknowledge
    OPEN --> PAUSED: pause with reason
    ACKNOWLEDGED --> PAUSED: pause with reason
    PAUSED --> OPEN: resume (not acknowledged before)
    PAUSED --> ACKNOWLEDGED: resume
    ACKNOWLEDGED --> COMPLETED: work done (quote entered, vehicle confirmed, replied)
    OPEN --> COMPLETED: work done without acknowledge (system acknowledges)
    OPEN --> CANCELLED: requirement cancelled / closed
    ACKNOWLEDGED --> CANCELLED: requirement cancelled / closed
    PAUSED --> CANCELLED: requirement cancelled / closed
    COMPLETED --> [*]
    CANCELLED --> [*]
```

`escalation_level` (0 = none, 1 = BM, 2 = RM, 3 = Zonal Head, 4 = GM/VP critical) increases only through the ladder (section 3) or manual escalation; it never decreases. `overdue` flag set when `due_at` passes. Reassignment keeps the full owner history. Who: acknowledge and complete by assignee, backup, BM or higher; pause by assignee, BM or higher (reason mandatory); reassign by BM, RM, ZH, GM, VP.

### 1.7 Email thread (M18)

```mermaid
stateDiagram-v2
    [*] --> NEW: email arrives, owner and timer assigned
    NEW --> IN_PROGRESS: owner opens / drafts / links to enquiry
    NEW --> CLOSED: marked no action (spam, FYI)
    IN_PROGRESS --> REPLIED: reply sent by a person
    REPLIED --> IN_PROGRESS: client replies again
    REPLIED --> CLOSED: closed
    IN_PROGRESS --> CLOSED: closed
    CLOSED --> NEW: new message on the thread
```

`overdue` flag when `sla_due_at` passes without a reply; reminder to owner, then manager, then up the reporting line like tasks. AI proposes classification, extraction and drafts; only a person sends (nothing is sent automatically). Auto-acknowledgement, if enabled (Q-25), is a template, not AI.

### 1.8 WhatsApp conversation (M17)

```mermaid
stateDiagram-v2
    [*] --> NEW: inbound message from a number
    NEW --> ASSIGNED: auto or manual assignment, reply timer starts
    ASSIGNED --> REPLIED: staff replies
    REPLIED --> ASSIGNED: vendor replies again
    REPLIED --> RESOLVED: resolved
    ASSIGNED --> RESOLVED: resolved without reply (e.g. quote taken)
    RESOLVED --> NEW: new inbound message
```

24-hour window flag: free-form replies allowed for 24 hours after the last inbound message (`last_inbound_at`); outside the window only an approved template can be sent. Reply timer default 30 minutes (Assumed), then reminder, then manager.

### 1.9 Blacklist entry (M11)

```mermaid
stateDiagram-v2
    [*] --> REQUESTED: request with reason and evidence
    REQUESTED --> REJECTED: approver rejects
    REQUESTED --> APPROVED_SCHEDULED: approved, effective date in future
    REQUESTED --> ACTIVE: approved, effective now
    APPROVED_SCHEDULED --> ACTIVE: effective date reached (system)
    ACTIVE --> REINSTATEMENT_REQUESTED: request reinstatement
    REINSTATEMENT_REQUESTED --> REINSTATED: approved
    REINSTATEMENT_REQUESTED --> ACTIVE: rejected
    ACTIVE --> EXPIRED: temporary suspension end date reached (system)
    REJECTED --> [*]
    REINSTATED --> [*]
    EXPIRED --> [*]
```

`entity_type` is VENDOR, OWNER, VEHICLE or DRIVER and works independently: blocking a vehicle does not block its broker; blocking an owner blocks all that owner's vehicles; blocking a vendor removes it from matching, quoting and assisted entry. `kind` BLACKLIST or SUSPENSION (end date, default 30 days). History is never deleted. Who: request by users with `blacklist.request`; approve by the next level up (default BM raises, RM approves; Q-12).

## 2. Distribution rules by type (R-06 to R-09)

| Requirement | Brokers and owners | Branches | Channels | Notes |
|---|---|---|---|---|
| SINGLE immediate enquiry | Yes | Yes | WhatsApp + app push (vendors); alert + WhatsApp (branches) | Quote deadline 1-4 h |
| MULTIPLE immediate enquiry | Yes | Yes | Same | Quote deadline 3-12 h |
| RFQ / large enquiry (attachment) | **No** | Yes | Email + WhatsApp + app to internal branches | Quote deadline 12-24 h |
| CONTRACT enquiry | **Never** | Yes, plus RMs and Zonal Heads | Email + WhatsApp + app | 24 h or custom; blocked by the server (US-M03-06) |
| Placement | Yes, all eligible | Origin, destination, return-vehicle branches; their BMs; assigned executive | WhatsApp + push (vendors), alert + task (staff) | Own fleet checked first; 30-60 min deadline |

Non-immediate enquiries (3, 6, 12 months or custom duration) behave as CONTRACT for distribution (Assumed from "baaki jitni bhi inquiry hogi ... only in-house").

## 3. Timers, defaults and the escalation ladder

All values are configurable per type, priority and branch (M16, US-M16-01) and respect branch working hours and holidays (default 09:30-18:30 Monday-Saturday, Assumed, Q-09). Paused time is excluded.

| Timer | Placement | Immediate enquiry | Large / contract enquiry |
|---|---|---|---|
| Branch acknowledgement | 10 min | 30 min | 4 hours |
| First quote expected | 30 min | 2 hours | 12 hours |
| Quote deadline | 30-60 min | 3-12 hours (single 1-4 h) | 24 hours or custom |
| Vehicle confirmation | Before reporting time | - | - |
| Rate-not-updated limit (Q-24, Assumed) | - | 4 hours after first quote | 24 hours after first quote |
| Email reply timer (Assumed) | Per email type, default 4 working hours; urgent 1 hour | | |
| WhatsApp reply timer (Assumed) | 30 minutes | | |
| Inactive vendor | 6 months with no quote or vehicle | | |
| Deadline extension limit needing approval (Assumed) | Over 2 hours | Over 24 hours | |

Priorities: normal, urgent, critical. Urgent halves, critical quarters the acknowledgement and first-quote timers (Assumed).

**Escalation ladder (placement posted at T, default)**

| Time | Level | Notified | Effect |
|---|---|---|---|
| T+0 | Posted | Vendors, branches, in-charges | Tasks created, clocks start |
| T+10 min | Reminder | Executive and backup | Task reminder via app/desktop/WhatsApp |
| T+20 min | Level 1 | Branch Manager | `escalation_level = 1` |
| T+30 min | Level 2 | Regional Manager | Branch shows red |
| T+40 min | Level 3 | Zonal Head | |
| Deadline | Critical | GM / VP | Overdue; never auto-closed. MD and Directors see it on dashboard and daily summary; administrators can add them to the ladder |

The same ladder runs when a vehicle fails after marketing has ordered it. For enquiries the ladder is stretched in proportion to the type's timers (Assumed: levels at 25%, 50%, 75% and 100% of the acknowledgement or quote window). The chain comes from each branch's real reporting line; switched-off and vacant levels are skipped (US-M01-07, US-M01-08). When the owner is on leave the task goes to the delegate or backup. Escalations are BullMQ delayed jobs, idempotent, with working hours applied.

## 4. Matching rules (M05)

1. Requirement type allows vendors (immediate enquiry or placement). CONTRACT and RFQ stop here.
2. Own fleet first: a suitable available company vehicle near the origin is offered to the Operations executive (in parallel with outside vendors).
3. Vendor serves the vehicle type and is mapped to the route, the origin region, the destination region, or the return route (reverse vehicles are often cheaper, R-32).
4. The approved list for the route (and branch, if configured) is shown first and ranked by preference then score (R-15).
5. Vendor is ACTIVE, not blacklisted, not suspended, not opted out of messages.
6. Optional recipient limit (for example top 50 by priority and score) for cost control.
7. Preview: the user sees the final list before posting and can add or remove vendors. No match: warn and suggest widening to region-level vendors; branch alerted.
8. For a live requirement any authorised user in any branch can view eligible vendors with phone numbers and enter a rate (R-27).
9. Order of recipients: own fleet, owners, brokers, broker-cum-owners. A broker-cum-owner is one vendor; each offered vehicle is marked own or arranged.
10. Channel selection: app push first for active app users; WhatsApp for others or urgent placements; email only for large/RFQ/contract; SMS fallback (Phase 2).

## 5. Quote deadline and late-quote policy

- After the quote deadline normal quotes stop and the quote screen shows "closed".
- Setting `quotes.late_policy`: `ACCEPT_FLAG` (default, Recommended), `REJECT`, or `ACCEPT_UNTIL_SELECTED`. Late quotes carry `is_late = true`, appear greyed in the grid, are never auto-selected, and need staff confirmation to be selected.
- A one-time link opened after expiry shows "closed" and accepts nothing.
- Deadline extension: by the owner within the limit; beyond the limit needs approval. Vendors are informed of the new deadline.
- The lowest quote is never selected automatically; reliability and benchmark are shown beside it.

## 6. Benchmark rules (M09)

Last placed rate, month-to-date average (compared with last month), 1/3/6/12-month averages, min, max, median, same month last year, variance (for example Rs 12,000 against Rs 10,000 is +20%), and sample size. Calculated from **completed placements** only (a toggle shows all quotes). Own-fleet internal rates excluded by default. A low sample (under 5, Assumed) shows a badge. Stored amounts are in paise.

## 7. Exception handling

| Situation | System behaviour | Module |
|---|---|---|
| No broker matches the route or vehicle | Warning before posting; suggestion to widen to region-level brokers; branch alerted | M05 |
| Nobody quotes before the deadline | Escalation; one-click extension; manual vendor addition | M06, M07 |
| Only one quote received | Flagged "single quote"; benchmark shown prominently | M06 |
| Requirement changes after posting | New version; affected vendors informed; earlier quotes marked as on the old version | M03 |
| Customer cancels | CANCELLED with reason; vendors and branches informed | M03, M04 |
| Selected vendor backs out | Line returns to PENDING; next best quote suggested; vendor score updated | M04 |
| Offered vehicle or driver is blacklisted | Blocked at entry with reason shown | M11 |
| Origin branch cannot respond | Another branch or head office takes over by reassignment | M07 |
| Assigned person on leave or absent | Delegate or backup receives the work; escalation continues | M07 |
| Employee transfers or leaves | Open work reassigned; history kept; sessions ended | M01 |
| Broker changes phone or number | OTP re-verification; old device logged out | M12 |
| Broker quotes to two branches | One quote per vendor per line; second entry becomes a revision with warning | M06 |
| WhatsApp fails or number is invalid | Retry, SMS fallback (Phase 2), shown as "not reached" in the grid | M08 |
| Link opened after expiry | Shows "closed"; no quote accepted | M06, M17 |
| Messaging provider unavailable | Messages queued; requirement still posted; administrator alerted | M08 |
| Poor network while quoting | Draft kept on phone; shown "not sent" until the server confirms | M06, M21 |
| Same city spelt differently | Location aliases map to one city | M02, M22 |
| Import file has errors | Row-level error file; nothing partially imported | M15 |
| Two users edit the same record | Second save stopped with "changed by another user" (optimistic version check) | All |
| AI service unavailable or limit reached | Feature hidden or disabled with a message; platform continues without AI | M19 |
| Rate not sent to client in time | RATE_NOT_UPDATED; owner and manager alerted; loss reason counted | M03 |
| Duplicate enquiry (same client, route, vehicle type, date) | Warning before posting; user may continue | M03 |
| Placement deadline missed | Red, escalate to Critical, never auto-closed | M04, M07 |
| Distance service down | Last cached or manual distance used; admin override | M22 |
| Mailbox sync fails | Admin alerted, retry; emails not lost | M18 |

## 8. Cross-cutting rules

1. Contract and RFQ enquiries never reach brokers (R-07); placements always reach vendors, branches, return-vehicle branches and BMs (R-09).
2. Vendors see only requirements sent to them and only their own quotes.
3. Blacklisted entities are rejected at every entry point: app, assisted entry, allocation and import.
4. Reassignment keeps the full history of previous owners; every assisted quote records who entered it (R-14).
5. No business record is deleted; records are deactivated or cancelled.
6. Posting is not placing: reports count posted, quoted, placed and completed separately.
7. Every allocation records its source (own fleet, owner, broker, broker-cum-owner); share by source is reported (R-53).
8. Posting completes in under 2 seconds; messages begin within 10 seconds; a new quote reaches the marketing screen within 5 seconds; screens load in under 2 seconds; availability 99.5% monthly in business hours. No cap on requirement volume (R-35).
9. WhatsApp cost categories (per delivered message, before 18% GST): Utility Rs 0.115, Authentication Rs 0.115, Marketing Rs 0.8631; free service replies inside the 24-hour window. Operational messages are written as Utility templates tied to a requirement.
