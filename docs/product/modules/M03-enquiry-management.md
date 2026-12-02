# M03 - Enquiry management

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A5 |
| Requirements | R-01, R-02, R-03, R-04, R-05, R-06, R-07, R-08, R-50 |
| Backend module (folder) | enquiries |
| Apps | Web, Desktop (primary for marketing), Team and Management (post, view, approve) |

## 1. Purpose and requirements covered

An enquiry is a request for rates or capacity that may or may not become a placement. Marketing creates it; who receives it depends on its type. M03 covers the four types (SINGLE, MULTIPLE, RFQ, CONTRACT), urgency and duration, the distribution rules enforced by the server, the lifecycle (draft to close), the "rate sent to client" step and the "rate not updated" flag, and conversion to placements.

| Requirement | How M03 satisfies it |
|---|---|
| R-01 | Enquiry is one of the two record types, with its own rules, timers and recipients |
| R-02 | Types SINGLE, MULTIPLE, RFQ (large), CONTRACT |
| R-03 | Urgency/duration: immediate, 3, 6, 12 months or custom |
| R-04 | Small enquiries entered field by field with vehicle lines |
| R-05 | Large or contract enquiries posted with the customer email/RFQ attached |
| R-06 | Attachment-based enquiries go to internal branches only |
| R-07 | Contract enquiries never reach brokers |
| R-08 | Only immediate enquiries go to brokers; others to branches by email and WhatsApp |
| R-50 | "Rate sent to client" step; rate not updated flag and loss reason |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| New enquiry (form) | Header, vehicle lines, contract details, attachments | Y | Y | - | Y | - |
| Enquiry list | Filter by type, status, branch, owner; countdowns | Y | Y | - | Y | Y |
| Enquiry detail | Header, lines, recipients, quotes, timeline, actions | Y | Y | - | Y | Y |
| Recipient review | Branches and brokers, add/remove before post | Y | Y | - | Y | - |
| Rate sent to client dialog | Record date, rate, channel | Y | Y | - | Y | - |
| Close / cancel dialog | Outcome and reason code | Y | Y | - | Y | - |
| Convert to placement | Select lines to convert | Y | Y | - | Y | - |
| Enquiry register | Report (see M13) | Y | Y | - | - | Y |

Key fields:
- Header: auto number, type, client and contact, created_by, owning branch, priority (normal / urgent / critical), urgency/duration, response deadline.
- Vehicle lines: origin, destination, stops, vehicle category and type, quantity, material, weight, loading date and time, special needs.
- Contract details: duration (3/6/12 months or custom), expected monthly quantity, start date, lanes.
- Restricted commercial: customer target rate (confidential field group client rates).
- Attachments (email, PDF, Excel, images), internal remarks (never shown to brokers).

## 3. User stories

### US-M03-01 - Create a single-vehicle enquiry
**As a** Marketing executive, **I want** to enter a single-vehicle enquiry field by field, **so that** brokers and branches get it without phone calls.
- Phase: 1 | Requirements: R-01, R-02, R-04 | Priority: Must

**Acceptance criteria**
1. **Given** the New enquiry form with type SINGLE, **When** I choose client, origin Mumbai, destination Bangalore, vehicle 32 ft container, quantity 1, loading today 6 PM and urgency immediate, **Then** the enquiry is saved as DRAFT with an auto number (e.g. EN-000123).
2. **Given** a draft, **When** I click Post now, **Then** status becomes POSTED, the recipient list from M05 is frozen, and distribution starts within 10 seconds.
3. **Given** quantity is greater than 1 for type SINGLE, **When** I save, **Then** the form asks me to change the type to MULTIPLE.
4. **Given** loading date is in the past, **When** I post, **Then** posting is blocked with "Loading time has passed".
5. **Given** I am an Operations executive without enquiries.create, **When** I open the form, **Then** it is not available.

**Validations and edge cases:**
- Mandatory: client, origin, destination, vehicle type, quantity, loading date/time, urgency.
- Origin and destination must differ; route must exist or be auto-created (M02) (Assumed).
- Customer target rate optional and confidential.

### US-M03-02 - Create a multiple-vehicle enquiry with vehicle lines
**As a** Marketing executive, **I want** to add several vehicle lines to one enquiry (e.g. 5 x 32 ft and 4 x 24 ft Mumbai to Delhi), **so that** one posting covers the whole requirement.
- Phase: 1 | Requirements: R-02, R-04 | Priority: Must

**Acceptance criteria**
1. **Given** type MULTIPLE, **When** I add two lines with different vehicle types and quantities and save, **Then** both lines are stored and total vehicles is shown as 9.
2. **Given** a posted enquiry, **When** a vendor opens it, **Then** each line is shown separately and can be quoted separately (M06).
3. **Given** a line is removed after posting, **When** saved, **Then** a new version is created and quotes on the removed line are marked as on the old version (US-M03-08).
4. **Given** more than 20 lines (Assumed limit), **When** I add another, **Then** I am told to use RFQ type with an attachment.

**Validations and edge cases:**
- At least one line; each line has quantity from 1 to 99.
- Different lines may have different origins and destinations.

### US-M03-03 - Post a large/RFQ enquiry with the customer email or RFQ attached
**As a** Marketing executive, **I want** to post a large enquiry with a short form and the customer's email or RFQ attached, **so that** branches see the full detail without retyping it.
- Phase: 1 | Requirements: R-02, R-05, R-06 | Priority: Must

**Acceptance criteria**
1. **Given** type RFQ, **When** I fill client, summary and attach a PDF or Excel (up to 25 MB, Assumed) and post, **Then** the enquiry goes only to internal branches by email, WhatsApp and app alerts.
2. **Given** type RFQ, **When** I open the Recipient review, **Then** the broker section is absent and cannot be enabled.
3. **Given** no attachment, **When** I try to post an RFQ, **Then** posting is blocked with "Attach the customer email or RFQ".
4. **Given** the enquiry was created from an email in M18, **When** I post, **Then** the original email is linked and attached automatically.

**Validations and edge cases:**
- Allowed file types PDF, XLSX, XLS, DOCX, MSG/EML, JPG, PNG; virus-scan before storing (Assumed).
- Default quote deadline 12-24 h.

### US-M03-04 - Create a contractual enquiry with duration and expected volume
**As a** Marketing executive, **I want** to create a contract enquiry with duration, start date and expected monthly volume, **so that** branches, RMs and Zonal Heads can price long-term demand.
- Phase: 1 | Requirements: R-02, R-03, R-05, R-07 | Priority: Must

**Acceptance criteria**
1. **Given** type CONTRACT, **When** I enter duration 12 months, monthly quantity 50, start date and lanes and attach the RFQ, **Then** the enquiry is saved with those fields.
2. **Given** it is posted, **When** distribution runs, **Then** it goes to branches plus RMs and Zonal Heads, and no vendor receives it.
3. **Given** any API caller tries to add a broker recipient to a CONTRACT enquiry, **When** the request arrives, **Then** the server rejects it with code ENQ_BROKER_NOT_ALLOWED.
4. **Given** a custom duration, **When** I enter 18 months, **Then** it is accepted if between 1 and 60 months.

**Validations and edge cases:**
- Default quote deadline 24 h or custom.
- Contract rates are confidential and never sent to vendors.

### US-M03-05 - Set urgency and duration
**As a** Marketing executive, **I want** to choose immediate, 3, 6, 12 months or custom duration, **so that** the system knows how to route and time the enquiry.
- Phase: 1 | Requirements: R-03 | Priority: Must

**Acceptance criteria**
1. **Given** urgency "immediate", **When** type is SINGLE or MULTIPLE, **Then** brokers are eligible and timers use immediate defaults.
2. **Given** urgency 3, 6 or 12 months, **When** selected, **Then** type must be CONTRACT or RFQ; for SINGLE/MULTIPLE the form blocks it.
3. **Given** custom, **When** I give months and a reason, **Then** it is stored and the deadline defaults to 24 h.
4. **Given** I change urgency after posting from immediate to 3 months on a SINGLE, **When** saved, **Then** the system refuses because brokers already received it; I must cancel and create a new enquiry (Assumed).

**Validations and edge cases:**
- Priority (normal/urgent/critical) is separate and changes timers.

### US-M03-06 - Apply distribution by enquiry type
**As the** System, **I want** to select recipients by type and block brokers for non-immediate types on the server, **so that** ATOL's rules cannot be bypassed.
- Phase: 1 | Requirements: R-06, R-07, R-08 | Priority: Must

**Acceptance criteria**
1. **Given** SINGLE or MULTIPLE immediate, **When** posted, **Then** recipients are eligible brokers/owners (M05 matching) and relevant branches; channels WhatsApp, push, desktop alerts and email to branches.
2. **Given** RFQ, **When** posted, **Then** recipients are branches only.
3. **Given** CONTRACT, **When** posted, **Then** recipients are branches plus RMs and Zonal Heads.
4. **Given** a user edits recipients in the review step, **When** they add a vendor to RFQ or CONTRACT, **Then** the server rejects it and the UI never offers it.
5. **Given** no branch maps to the origin, **When** posting, **Then** the user is warned and head office branch is added (Assumed).

**Validations and edge cases:**
- Distribution is recorded in requirement_recipients with channel and timestamps.
- Contract enquiries never appear in the Partner app list even through a direct link.

### US-M03-07 - Save draft, post now or schedule
**As a** Marketing executive, **I want** to save a draft, post now or schedule posting, **so that** I can prepare enquiries and release them at the right time.
- Phase: 1 | Requirements: R-01, R-08 | Priority: Must

**Acceptance criteria**
1. **Given** a draft, **When** I choose Schedule and a time 2 hours ahead, **Then** status is SCHEDULED and it posts automatically at that time via a delayed job.
2. **Given** a SCHEDULED enquiry, **When** I cancel the schedule, **Then** it returns to DRAFT.
3. **Given** the scheduled time arrives and a mandatory field has become invalid (e.g. loading time passed), **When** the job runs, **Then** it does not post, marks the enquiry DRAFT and alerts the creator.
4. **Given** I only have a draft, **When** another marketing executive opens it, **Then** they cannot see it unless in my team scope.

**Validations and edge cases:**
- Schedule time must be in the future and before loading time.
- Drafts auto-save every 30 seconds (Assumed).

### US-M03-08 - Edit a posted enquiry
**As a** Marketing executive, **I want** to edit a posted enquiry and have recipients informed, **so that** everyone works from the latest requirement.
- Phase: 1 | Requirements: R-01 | Priority: Must

**Acceptance criteria**
1. **Given** a POSTED enquiry with 3 quotes, **When** I change the loading time, **Then** a new version is created, all recipients receive an "Updated requirement" message, and earlier quotes are marked "on old version".
2. **Given** an edit changes the route or vehicle type, **When** saved, **Then** the matching list is recomputed and newly eligible vendors are offered for adding.
3. **Given** two users edit simultaneously, **When** the second saves, **Then** it is stopped with "changed by another user".
4. **Given** the enquiry is CONVERTED or closed, **When** edit is tried, **Then** it is not allowed except remarks.

**Validations and edge cases:**
- Each version is kept; change summary shown to vendors in their language.
- Customer target rate edits do not trigger vendor notifications.

### US-M03-09 - Copy a previous enquiry and get duplicate warnings
**As a** Marketing executive, **I want** to copy a previous enquiry and be warned about duplicates, **so that** repeat work is quick and double posting is avoided.
- Phase: 1 | Requirements: R-04 | Priority: Should

**Acceptance criteria**
1. **Given** an earlier enquiry, **When** I click Copy, **Then** a new DRAFT is created with all fields except dates, status and quotes.
2. **Given** I post an enquiry with the same client, route, vehicle type and date as an open one, **When** I click Post, **Then** a warning lists it and I can Post anyway with a reason or Cancel.
3. **Given** the duplicate was posted by another executive, **When** I override, **Then** both owners are notified (Assumed).

**Validations and edge cases:**
- Duplicate check excludes CANCELLED and EXPIRED enquiries.

### US-M03-10 - Extend, pause, resume or cancel an enquiry
**As a** Marketing executive, **I want** to extend the deadline, pause, resume or cancel, **so that** I can handle customer changes.
- Phase: 1 | Requirements: R-01 | Priority: Must

**Acceptance criteria**
1. **Given** a POSTED enquiry, **When** I extend the deadline by 2 hours, **Then** recipients are told the new time and timers restart for the extension.
2. **Given** an extension beyond the configured limit (default 24 h, Assumed), **When** requested, **Then** it needs approval from the Branch Manager or CMO.
3. **Given** I pause with reason "customer asked to hold", **When** saved, **Then** status becomes PAUSED, timers stop and paused time is recorded.
4. **Given** I cancel with reason code, **When** confirmed, **Then** status becomes CANCELLED and vendors and branches receive a cancellation message.
5. **Given** the enquiry has a SELECTED quote, **When** I cancel, **Then** I must confirm and the vendor is told.

**Validations and edge cases:**
- Reason mandatory for pause and cancel.
- Resume returns to the previous status (POSTED or QUOTING).

### US-M03-11 - Mark the rate as sent to the client
**As a** Marketing executive, **I want** to record when I sent the rate to the client, **so that** the funnel and loss reasons are accurate.
- Phase: 1 | Requirements: R-50 | Priority: Must

**Acceptance criteria**
1. **Given** an enquiry with at least one quote, **When** I click Mark rate sent to client and enter date/time (default now), rate and channel, **Then** status becomes RATE_SENT_TO_CLIENT and rate_sent_at is saved.
2. **Given** no quote exists, **When** I try, **Then** the action is disabled with "Wait for a quote or close".
3. **Given** status RATE_NOT_UPDATED, **When** I mark it late, **Then** status becomes RATE_SENT_TO_CLIENT but the loss-reason counter keeps the flag "sent late".
4. **Given** the client rate is entered, **When** an Operations executive views the enquiry, **Then** the client rate is not returned by the API.

**Validations and edge cases:**
- rate_sent_at cannot be before the first quote or in the future.
- Client rate stored in paise.

### US-M03-12 - Flag rate not updated
**As the** System, **I want** to flag an enquiry as RATE_NOT_UPDATED when the rate was not sent in time and alert the owner and manager, **so that** lost business from delay is visible.
- Phase: 1 | Requirements: R-50 | Priority: Must

**Acceptance criteria**
1. **Given** an immediate enquiry received its first quote at 10:00 and the limit is 4 h (Assumed, Q-24), **When** 14:00 arrives with no rate sent, **Then** status becomes RATE_NOT_UPDATED, the marketing executive and their manager receive alerts and an audit entry is written.
2. **Given** the enquiry is later closed as lost, **When** the reason is chosen, **Then** "Rate not updated" is the default reason and counts in M20 funnel.
3. **Given** the enquiry was PAUSED, **When** the timer is evaluated, **Then** paused time does not count.
4. **Given** the job runs twice, **When** processed, **Then** it is idempotent: one flag, one alert.

**Validations and edge cases:**
- Limit configurable per type and priority (M16, US-M20-13).
- RFQ and CONTRACT use 24 h default.

### US-M03-13 - Close an enquiry and reopen with authority
**As a** Marketing executive, **I want** to close an enquiry as won, lost or no response with a reason, and reopen with authority, **so that** outcomes feed lost-business reports.
- Phase: 1 | Requirements: R-01, R-50 | Priority: Must

**Acceptance criteria**
1. **Given** an enquiry in RATE_SENT_TO_CLIENT, **When** I close as lost with reason "Price too high", **Then** status becomes CLOSED_LOST with the reason.
2. **Given** a contract enquiry won with no placement yet, **When** I close as won, **Then** status becomes CLOSED_WON.
3. **Given** no reason is chosen, **When** I submit, **Then** the form shows a mandatory error.
4. **Given** a closed enquiry, **When** a Branch Manager or CMO reopens with reason, **Then** status returns to UNDER_EVALUATION and the reopen is audited; a Marketing executive without the reopen permission cannot.
5. **Given** the deadline passed with no quotes and no action for 24 h, **When** the sweeper runs, **Then** status becomes EXPIRED (never EXPIRED while a task is open and unacknowledged; escalate first).

**Validations and edge cases:**
- Outcome required: WON, LOST or NO_RESPONSE.
- Lost reasons from M02 reason codes.

### US-M03-14 - Convert an enquiry into placements
**As a** Marketing executive, **I want** to convert an enquiry into one or more placements, **so that** the actual vehicle arrangement starts from the accepted enquiry.
- Phase: 1 | Requirements: R-01 | Priority: Must

**Acceptance criteria**
1. **Given** an enquiry in RATE_SENT_TO_CLIENT, **When** I choose Convert and select lines and quantities, **Then** a placement is created in DRAFT per selection with fields copied and the enquiry status becomes CONVERTED.
2. **Given** I convert only 3 of 9 vehicles, **When** saved, **Then** the enquiry shows 3 converted and 6 remaining and can be converted again (Q-04 default: one enquiry may become several placements).
3. **Given** the enquiry is CONTRACT, **When** I convert, **Then** a placement can be created per trip or lot manually; no vendor distribution happens until the placement is posted.
4. **Given** I lack placements.create, **When** I try to convert, **Then** it is denied.

**Validations and edge cases:**
- Quoted vendor rates are not copied to the placement.
- Link enquiry_id stays on placements.

### US-M03-15 - View recipients, delivery status and all quotes
**As a** Marketing executive, **I want** to see recipients, delivery status and all quotes of an enquiry, **so that** I know who was reached and what came back.
- Phase: 1 | Requirements: R-08 | Priority: Must

**Acceptance criteria**
1. **Given** a POSTED enquiry, **When** I open Recipients, **Then** each branch and broker row shows channel, Sent, Delivered, Seen, Called, Quoted, Declined or Not reachable.
2. **Given** a WhatsApp failure, **When** shown, **Then** the row says "Not reached" with the error.
3. **Given** I am a Branch user, **When** I open the enquiry, **Then** I see only my branch's row and quotes if the enquiry is not broker-eligible; for broker-eligible enquiries I see eligible vendors (R-27, M05).
4. **Given** I export, **When** generated, **Then** it respects my confidential field groups.

**Validations and edge cases:**
- Live updates arrive within 5 seconds.

## 4. Module-level validations and edge cases
- Enquiry numbers sequential per year, never reused.
- Contract/RFQ blocked from vendors on the server (never only hidden).
- Likely duplicates (client, route, vehicle, date) warned.
- Money in paise; dates Indian format; attachments permission-checked links.
- No hard delete; cancel or close.
- Customer cancels after posting: CANCELLED with reason, vendors and branches informed.
- Requirement changes after posting: new version; old quotes marked.

## 5. Phase
All stories Phase 1.

## 6. Dependencies
- M05 matching, M06 quotes, M07 timers and tasks, M08 sending, M09 benchmarks, M18 email-to-enquiry, M19 AI form fill, M02 masters, M12 permissions and confidential fields, M14 audit.

## 7. Open questions
- Q-04 one enquiry to several placements: default yes, and placement may exist without an enquiry.
- Q-06 who selects final vendor: default marketing or branch either, approval above variance disabled.
- Q-09 timer values: defaults from conventions.
- Q-24 rate-not-updated time limit: default 4 h immediate, 24 h otherwise.
