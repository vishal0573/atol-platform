# M04 - Vehicle placement

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A6 |
| Requirements | R-01, R-09 (R-19, R-31, R-47 touched) |
| Backend module (folder) | placements |
| Apps | Web, Desktop (primary), Team and Management; Partner app for selected vendors to enter vehicle and driver |

## 1. Purpose and requirements covered

A placement means a vehicle must be arranged now. It goes to everyone eligible at once and runs on a 30-60 minute quote timer. A placement can need several vehicles, filled by several vendors or by own fleet. M04 covers creation and posting, distribution, multi-vehicle and partial placement, allocation lines, vehicle and driver details, back-outs, failure, completion and the issued placement token.

| Requirement | How M04 satisfies it |
|---|---|
| R-01 | Placement is the second record type with its own rules and timers |
| R-09 | Goes to all eligible vendors, relevant branches, return-vehicle branches and in-charges |
| R-19 | Quote deadline 30-60 min and separate placement deadline |
| R-31 | Blacklisted vehicle/driver/owner cannot be allocated |
| R-47 | Own-fleet allocation without a quote |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| New placement | Create and post | Y | Y | - | Y | - |
| Placement list | Countdowns, red items | Y | Y | - | Y | Y |
| Placement detail | Header, lines, recipients, grid, allocations, timeline | Y | Y | - | Y | Y |
| Allocation lines | Per vehicle: source, vendor, vehicle, driver, rate | Y | Y | Y (own line) | Y | - |
| Select vendors | Split quantity across vendors | Y | Y | - | Y | - |
| Fail/cancel dialog | Reason | Y | Y | - | Y | - |
| Confirm vehicles | Vehicle and driver capture | Y | Y | Y | Y | - |
| Own-fleet picker | Available company vehicles | Y | Y | - | Y | - |

Key fields: placement number, source enquiry (optional), client, owner, branch, priority, route, vehicle type, quantity required / confirmed / pending, reporting date and time, loading and unloading points, quote deadline, placement deadline, restricted commercial fields, attachments, remarks, outcome and reason, token.
Allocation line: source (OWN_FLEET, OWNER, BROKER, BROKER_OWNER), vendor, vehicle number, driver name and mobile, agreed rate (paise), entered_by, reporting time, status.

## 3. User stories

### US-M04-01 - Create and post a placement
**As a** Marketing executive, **I want** to create and post a placement for a vehicle needed now, **so that** all eligible vendors and branches are told at once.
- Phase: 1 | Requirements: R-01, R-09 | Priority: Must

**Acceptance criteria**
1. **Given** the New placement form, **When** I enter client, route, vehicle type, quantity 2, reporting time today 6 PM and post, **Then** status becomes POSTED, the recipient list is frozen and distribution starts within 10 seconds.
2. **Given** the placement is posted, **When** timers start, **Then** quote deadline defaults to 45 minutes (30-60 configurable) from posting.
3. **Given** reporting time is earlier than the quote deadline, **When** I post, **Then** I am warned and must confirm or adjust.
4. **Given** I lack placements.post, **When** I try, **Then** denied.
5. **Given** no vendors match, **When** I post, **Then** the M05 no-match warning is shown and posting needs confirmation.

**Validations and edge cases:**
- Mandatory: client, route, vehicle type, quantity, reporting date/time, loading point.
- Duplicate placement warning on same client, route, vehicle type and date.
- Priority urgent/critical shortens timers per M16.

### US-M04-02 - Distribute a placement to all recipients
**As the** System, **I want** to send a placement to eligible vendors, origin branch, destination and return-vehicle branches, their Branch Managers and the assigned operations executive, **so that** nobody who could help is missed.
- Phase: 1 | Requirements: R-09 | Priority: Must

**Acceptance criteria**
1. **Given** a posted placement, **When** distribution runs, **Then** requirement_recipients rows exist for: eligible vendors (WhatsApp plus push), origin branch, destination branch, return-vehicle branches (desktop/app alert plus WhatsApp), each branch's Branch Manager (alert), and the assigned operations executive (task plus alert).
2. **Given** the placement is urgent, **When** distributed, **Then** the RM of each branch is copied.
3. **Given** a suitable own-fleet vehicle is available near origin, **When** distribution runs, **Then** the executive is offered it first (US-M05-06) before or alongside outside recipients per configuration.
4. **Given** the messaging provider is down, **When** posting, **Then** the placement is still POSTED, messages are queued and an administrator alert is raised.

**Validations and edge cases:**
- Blacklisted, suspended and inactive vendors excluded.
- Each recipient is created once (idempotent).

### US-M04-03 - Place across several vendors (partial placement)
**As a** Marketing executive, **I want** to fill one placement from several vendors, **so that** 10 of 15 vehicles from three brokers is possible.
- Phase: 1 | Requirements: R-09 | Priority: Must

**Acceptance criteria**
1. **Given** a placement needing 15 vehicles and quotes from three brokers offering 5, 3 and 2, **When** I select them with those quantities, **Then** three allocation lines are created SELECTED and the placement shows "10 selected / 5 pending", status VENDOR_SELECTED.
2. **Given** a vendor offered 3 of the 5 requested, **When** I select the quote, **Then** quantity is capped at the quote's offered quantity.
3. **Given** 3 of 5 vehicles are CONFIRMED, **When** viewing, **Then** status is PARTIALLY_PLACED and the header shows "3 placed / 2 pending".
4. **Given** all lines CONFIRMED, **When** the last is confirmed, **Then** status becomes FULLY_PLACED.
5. **Given** selected quantity would exceed the required quantity, **When** saved, **Then** blocked.

**Validations and edge cases:**
- Quantity pending = required - confirmed - selected.
- Selection locks the vendor's quote (M06).

### US-M04-04 - Record vehicle number and driver details
**As an** Operations executive, **I want** to enter vehicle number and driver name and mobile on an allocation line (or the vendor enters it in the Partner app), **so that** the vehicle can be confirmed.
- Phase: 1 | Requirements: R-09 | Priority: Must

**Acceptance criteria**
1. **Given** a SELECTED line, **When** the vendor enters vehicle MH12AB1234, driver name and mobile in the Partner app, **Then** the line shows "details received" awaiting staff confirmation.
2. **Given** staff confirm, **When** saved, **Then** line status is CONFIRMED, confirmed_at is set and the placement status updates (US-M04-03).
3. **Given** vehicle number or driver mobile is missing, **When** confirmation is attempted, **Then** it is blocked (Q-07 default: both mandatory).
4. **Given** the vehicle is already on another open allocation overlapping time, **When** saved, **Then** a warning is shown and requires override with reason.

**Validations and edge cases:**
- Vehicle number normalised and checked against vehicles master (M05); new vehicle auto-created PENDING if unknown (Assumed).
- Driver mobile 10 digits.

### US-M04-05 - Block blacklisted vehicle, driver or owner
**As the** System, **I want** to reject blacklisted vehicles, drivers and owners on allocation lines, **so that** risky parties cannot be used.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** vehicle MH12AB1234 is blacklisted, **When** it is entered on a line, **Then** the save is blocked with "Vehicle blacklisted: <reason>".
2. **Given** a driver is blacklisted, **When** entered, **Then** blocked likewise; blocking a driver does not block the vendor.
3. **Given** the vehicle's owner is blacklisted, **When** a line uses any of their vehicles, **Then** blocked.
4. **Given** only the broker is blacklisted but the owner and vehicle are clean and a different broker offers it, **When** entered, **Then** allowed.
5. **Given** an Operations executive tries via API, **When** called, **Then** the same rejection code is returned.

**Validations and edge cases:**
- Check also runs at import and assisted entry (M11).

### US-M04-06 - Return a line to pending on back-out
**As the** System, **I want** a back-out to return the line to pending and suggest the next best quote, **so that** the whole placement does not fail.
- Phase: 1 | Requirements: R-09 | Priority: Must

**Acceptance criteria**
1. **Given** a SELECTED or CONFIRMED line, **When** the vendor or staff marks Backed out with reason, **Then** the line becomes BACKED_OUT, a new PENDING line is created for that quantity and the placement status is recomputed.
2. **Given** other quotes exist, **When** back-out happens, **Then** the next best non-selected quote is suggested (not auto-selected).
3. **Given** the placement was FULLY_PLACED, **When** a back-out happens, **Then** status returns to PARTIALLY_PLACED and the escalation clock restarts for the pending quantity.
4. **Given** back-out, **When** saved, **Then** the vendor's scorecard back-out count increases and BM and marketing owner are alerted.

**Validations and edge cases:**
- A back-out after reporting time is flagged critical.
- Repeated back-outs by one vendor (3 in 30 days, Assumed) prompt a blacklist suggestion to the Branch Manager.

### US-M04-07 - Never auto-close a missed placement deadline
**As the** System, **I want** a missed placement deadline to turn red and escalate, never close, **so that** failed vehicles get management attention.
- Phase: 1 | Requirements: R-09, R-19 | Priority: Must

**Acceptance criteria**
1. **Given** the placement deadline passes with quantity pending, **When** the job runs, **Then** overdue = true (red), escalation Critical goes to GM/VP and Directors see it on dashboard.
2. **Given** an overdue placement, **When** nobody acts for 24 h, **Then** it stays POSTED/PARTIALLY_PLACED and is listed in the daily summary.
3. **Given** a user extends the placement deadline with reason, **When** saved, **Then** overdue clears and timers restart.
4. **Given** the job runs twice, **When** processed, **Then** only one escalation record is created.

**Validations and edge cases:**
- Only a user can FAIL or CANCEL a placement (US-M04-08).

### US-M04-08 - Fail or cancel a placement
**As a** Marketing executive, **I want** to mark a placement FAILED or CANCELLED with a mandatory reason, **so that** failures are reported honestly.
- Phase: 1 | Requirements: R-09 | Priority: Must

**Acceptance criteria**
1. **Given** pending quantity remains, **When** I choose Fail with reason "No vehicle available", **Then** status becomes FAILED, failure escalates to the Branch Manager chain and vendors who quoted are told.
2. **Given** the client cancels, **When** I choose Cancel with reason, **Then** status becomes CANCELLED, SELECTED/CONFIRMED lines become CANCELLED and affected vendors are told.
3. **Given** no reason, **When** submitting, **Then** blocked.
4. **Given** partially placed 3 of 5, **When** I fail the remainder, **Then** the 3 confirmed lines stay and the placement shows outcome "partial".

**Validations and edge cases:**
- Cancelling after vehicles are CONFIRMED needs confirmation and counts as cancelled after confirmation against vendors only if staff mark vendor fault.
- Reason from M02.

### US-M04-09 - Confirm vehicles and mark completed
**As an** Operations executive, **I want** to confirm vehicles and mark the placement completed when they report for loading, **so that** rate history and scorecards are accurate.
- Phase: 1 | Requirements: R-09 | Priority: Must

**Acceptance criteria**
1. **Given** FULLY_PLACED, **When** I mark "Reported for loading" on each line, **Then** each line becomes COMPLETED and when all are completed the placement becomes COMPLETED.
2. **Given** a line completes, **When** saved, **Then** one rate_history row is written (M09) with the source type and the placement token is available (M15, Phase 3).
3. **Given** the line source is OWN_FLEET, **When** completed, **Then** its internal rate is stored but excluded from market benchmarks (M09).
4. **Given** I am not in the placement's branch scope, **When** I try, **Then** denied; Branch Manager and Marketing owner can (Q-07 default: ops executive or marketing owner marks completed).

**Validations and edge cases:**
- Completed time cannot precede confirmation.
- COMPLETED is final; correction needs reopen by BM with reason (audited).

### US-M04-10 - Create a placement with or without an enquiry
**As a** Marketing executive, **I want** to create a placement standalone or from an enquiry, **so that** walk-in urgent requirements are not blocked.
- Phase: 1 | Requirements: R-01 | Priority: Must

**Acceptance criteria**
1. **Given** the New placement form, **When** I leave Source enquiry empty, **Then** it is allowed (Q-04 default).
2. **Given** I choose Source enquiry, **When** selected, **Then** fields are prefilled and the link is saved.
3. **Given** the enquiry is CANCELLED or EXPIRED, **When** I try to link it, **Then** not selectable.
4. **Given** reports, **When** placements without enquiries exist, **Then** they appear with Source "Direct".

**Validations and edge cases:**
- A placement can link to one enquiry only; an enquiry may link to many placements.

### US-M04-11 - Track separate quote deadline and placement deadline
**As the** System, **I want** two deadlines, quote deadline and placement deadline, **so that** quoting closes before the vehicle is due.
- Phase: 1 | Requirements: R-19 | Priority: Must

**Acceptance criteria**
1. **Given** quote deadline 45 minutes and reporting time 6 PM, **When** posted, **Then** both are stored and shown with separate countdowns.
2. **Given** quote deadline passes, **When** a vendor tries to quote, **Then** M06 late-quote policy applies.
3. **Given** quote deadline later than placement deadline, **When** saving, **Then** blocked.
4. **Given** the user edits either, **When** saved, **Then** recipients are informed.

**Validations and edge cases:**
- Placement deadline defaults to reporting time minus 1 hour (Assumed).

### US-M04-12 - Allocate an own-fleet vehicle without a quote
**As an** Operations executive, **I want** to allocate an available own-fleet vehicle and driver directly, **so that** company vehicles are used without a quote process.
- Phase: 1 | Requirements: R-47 | Priority: Must

**Acceptance criteria**
1. **Given** own-fleet vehicle status AVAILABLE with home branch near origin, **When** I allocate it, **Then** an allocation line with source OWN_FLEET is created CONFIRMED and the vehicle status becomes ON_TRIP.
2. **Given** the vehicle is ON_TRIP or MAINTENANCE, **When** I try, **Then** blocked.
3. **Given** I enter an internal rate, **When** saved, **Then** it is stored and excluded from market benchmarks by default.
4. **Given** the placement completes or fails, **When** the line is completed/cancelled, **Then** the vehicle returns to AVAILABLE (or at destination branch per Assumed rule).

**Validations and edge cases:**
- Q-21 default: own fleet offered first but not forced.

## 4. Module-level validations and edge cases
- Posting is not placing: posted, quoted, placed and completed are counted separately.
- Quantities: confirmed + pending + selected = required.
- Concurrent edits stopped.
- Requirement changes after posting create a version and inform vendors.
- Selected vendor backs out: line returns to pending.
- Placement without any match: warning, widen suggestion.

## 5. Phase
All stories Phase 1.

## 6. Dependencies
- M03 (conversion), M05 (matching, own fleet, vehicles), M06 (quotes), M07 (tasks/escalation), M08 (messaging), M09 (rate history), M11 (blacklist), M15 (token, Phase 3), M12.

## 7. Open questions
- Q-04 enquiry to several placements and placements without enquiry: defaults yes and yes.
- Q-07 mandatory vehicle number and driver mobile; who marks completed: default both mandatory; ops executive or marketing owner marks completed.
- Q-06 who selects final vendor: default marketing or branch.
- Q-21 own fleet precedence: default offered first, not forced.
