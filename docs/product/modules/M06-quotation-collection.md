# M06 - Quotation collection and comparison

| Item | Value |
|---|---|
| Phase | 1 (14 stories); 2 (US-M06-13) |
| Annexure A | A8 (and A22 for app-adoption tracking) |
| Requirements | R-10, R-11, R-12, R-13, R-14, R-15, R-16, R-52 |
| Backend module (folder) | quotes |
| Apps | Web, Desktop, Partner, Team, Management |

## 1. Purpose and requirements covered

Rates arrive through several channels (broker app, WhatsApp one-tap form, phone call to staff, WhatsApp reply, Excel sheet) and land in one quote grid per requirement, with benchmarks. Every quote stores source, entered_by and on_behalf_of; every edit is a revision.

| Requirement | How this module satisfies it |
|---|---|
| R-10 | Broker submits rates in the Partner app |
| R-11 | Alert opens the quote screen with the rate box ready; pop-up entry |
| R-12 | Second amount field for the "two parts" of a rate once Q-01 is answered |
| R-13 | Edit or withdraw before the deadline; revisions kept |
| R-14 | Assisted entry by staff, recorded as assisted |
| R-15 | Approved list for the route shown first as a grid |
| R-16 | Phone-only broker tracking (Phase 2 report; flag in Phase 1) |
| R-52 | WhatsApp reply or Excel sheet recorded with source |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Quote screen | One-screen rate entry | - | - | Y | - | - |
| My quotes | Pending, selected, not selected | - | - | Y | - | - |
| Quote grid | Rows per vendor, status, rate, source, benchmark | Y | Y | - | Y | Y |
| Assisted entry drawer | Enter rate for a vendor | Y | Y | - | Y | - |
| WhatsApp reply confirm | Accept AI-read rate into grid | Y | Y | - | Y | - |
| Excel rate sheet import | Preview and import | Y | Y | - | - | - |
| Compare and select | Select vendors, set quantities | Y | Y | - | Y | Y |
| Phone-only brokers report | Adoption tracking | Y | - | - | - | Y |

Quote fields: rate per vehicle (paise), second amount (once Q-01 confirmed), quantity offered, availability (now / from date and time / not available), vehicle type if different, validity, remarks, own/arranged (broker-cum-owner). Grid row: vendor, location, app yes/no, contact status (Sent, Delivered, Seen, Called, Quoted, Declined, Not reachable), rate, qty, availability, source, entered by, benchmark colour.

## 3. User stories

### US-M06-01 - Alert opens the quote screen directly
**As a** Broker, **I want** the alert to open the requirement with the rate box ready, **so that** I quote with the least effort.
- Phase: 1 | Requirements: R-10, R-11 | Priority: Must

**Acceptance criteria**
1. **Given** I receive a push or WhatsApp alert, **When** I tap it, **Then** the Partner app opens the requirement detail with the rate field focused and the numeric keypad open.
2. **Given** the app is closed, **When** I tap the alert, **Then** the app launches, asks for OTP only if the session expired, then lands on the same requirement.
3. **Given** the requirement deadline has passed, **When** I open it, **Then** it shows "Closed" and no rate box (unless late quotes are allowed, US-M06-09).
4. **Given** the requirement was not sent to me, **When** I try its link, **Then** access is denied.

**Validations and edge cases:**
- Deep link carries requirement_id and vendor_id; invalid link shows a plain-language message.
- Pop-up in-app when the app is open (R-11).

### US-M06-02 - Submit a rate in one step
**As a** Broker, **I want** to enter rate, quantity and availability on one screen and submit, **so that** quoting takes seconds.
- Phase: 1 | Requirements: R-10, R-11 | Priority: Must

**Acceptance criteria**
1. **Given** a live requirement for 2 vehicles, **When** I enter rate 25000, quantity 2, availability "Now" and tap Submit, **Then** a quotes row with status SUBMITTED and source APP is created and marketing's grid updates within 5 seconds.
2. **Given** I leave the rate empty, **When** I tap Submit, **Then** it is blocked with "Enter your rate".
3. **Given** I choose "Cannot supply", **When** I submit, **Then** the quote status is DECLINED with an optional reason.
4. **Given** I enter quantity greater than required, **When** I submit, **Then** a warning shows and the quote accepts at most the requirement quantity (Assumed).

**Validations and edge cases:**
- Rate: positive whole rupees, maximum 7 digits; stored in paise.
- Defaults: quantity = required, availability = Now.
- Voice input allowed for rate (M19).

### US-M06-03 - Enter a rate that has two parts
**As a** Broker, **I want** to enter both parts of the rate when ATOL needs it, **so that** the quote matches how vehicles are priced.
- Phase: 1 | Requirements: R-12 | Priority: Must

**Acceptance criteria**
1. **Given** the setting "two-part rate" is on in M16 (default off until Q-01 is answered), **When** I open the quote screen, **Then** a second labelled amount field appears.
2. **Given** both parts are entered, **When** I submit, **Then** both amounts are stored and the total is shown in the grid and used for benchmarks.
3. **Given** the setting is off, **When** I quote, **Then** only one amount is asked.
4. **Given** one part is blank while the setting is on, **When** I submit, **Then** it is rejected with a plain message.

**Validations and edge cases:**
- Labels of the two parts are configurable text (English and Hindi).
- Existing quotes keep single amounts if the setting changes later.

### US-M06-04 - Edit or withdraw a quote before the deadline
**As a** Broker, **I want** to change or withdraw my quote until the deadline, **so that** I can correct mistakes or market changes.
- Phase: 1 | Requirements: R-13 | Priority: Must

**Acceptance criteria**
1. **Given** my quote is SUBMITTED and the deadline has not passed, **When** I change the rate to 24000 and save, **Then** a quote_revisions row stores the old value and the quote shows the new rate; staff see "Revised".
2. **Given** I tap Withdraw, **When** I confirm, **Then** the status becomes WITHDRAWN and the grid row shows "Withdrawn" with the previous rate hidden from the comparison.
3. **Given** the quote is SELECTED, **When** I try to edit, **Then** editing is blocked and a message says "Call the ATOL contact".
4. **Given** the deadline has passed, **When** I try to edit, **Then** it is blocked unless the late-quote policy allows it.

**Validations and edge cases:**
- Every revision stores time, source and who changed it.
- Marketing is notified of revisions of a quote that was best.

### US-M06-05 - Assisted entry after a phone call
**As an** Operations executive, **I want** to enter a rate in a broker's row after phoning them, **so that** phone-only brokers still quote.
- Phase: 1 | Requirements: R-14 | Priority: Must

**Acceptance criteria**
1. **Given** I open the grid and a broker row, **When** I enter rate 23500 and save, **Then** a quote is created with is_assisted true, source PHONE, entered_by my user and on_behalf_of the broker.
2. **Given** a quote exists from the broker, **When** I enter another, **Then** it is saved as a revision with a warning "Broker already quoted".
3. **Given** the vendor is not in the eligible list, **When** I try to enter a rate, **Then** it is refused: staff can only enter for listed vendors (add the vendor first via US-M05-08).
4. **Given** the vendor is blacklisted, **When** I save, **Then** it is rejected with the blacklist reason.

**Validations and edge cases:**
- Any authorised user in any branch can do this (R-27).
- Quote shows "Entered by <staff> for <broker>" everywhere.

### US-M06-06 - Confirm a WhatsApp reply or import a rate sheet
**As an** Operations executive, **I want** to confirm a rate read from a WhatsApp reply or import an Excel sheet into the grid, **so that** rates sent outside the app are not lost.
- Phase: 1 | Requirements: R-52 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor replied "32 ft Mumbai-Delhi 45000", **When** AI suggests a rate (M17/M19), **Then** I see "Add Rs 45,000 to Broker B?" with the message; on Confirm a quote is created with source WA_REPLY.
2. **Given** I upload an Excel rate sheet, **When** it passes validation, **Then** a preview shows each row matched to vendor and requirement; on approval quotes are created with source EXCEL.
3. **Given** a row cannot be matched to a vendor, **When** the preview loads, **Then** it is flagged and excluded until fixed; nothing is imported partially.
4. **Given** I decline the suggestion, **When** I click Ignore, **Then** no quote is created and the dismissal is logged.

**Validations and edge cases:**
- Source and the staff user who confirmed are stored.
- AI never adds a rate without a person confirming.

### US-M06-07 - Compare quotes with benchmarks
**As a** Marketing executive, **I want** the grid to show all quotes with lowest, average and median and the benchmark, **so that** I judge each quote quickly.
- Phase: 1 | Requirements: R-15, R-23 | Priority: Must

**Acceptance criteria**
1. **Given** 5 quotes, **When** I open the grid, **Then** summary shows lowest, average and median, plus last placed rate and 1/3/6/12-month averages (M09) with each rate coloured green, amber or red against the benchmark.
2. **Given** only one quote, **When** I open the grid, **Then** it is flagged "Single quote" and the benchmark is shown prominently.
3. **Given** I am an Operations executive without the vendor-rates field group, **When** I open the grid, **Then** (default: vendor rates visible, client rates not) client target rate is absent.
4. **Given** a new quote arrives, **When** the grid is open, **Then** it appears within 5 seconds without refresh.

**Validations and edge cases:**
- Lowest is never auto-selected; reliability and history are shown beside.
- Withdrawn quotes are excluded from summary figures but visible with a filter.

### US-M06-08 - One quote per vendor per line; keep revisions
**As the** System, **I want** one active quote per vendor per vehicle line and a revision for every change, **so that** history is complete and no duplicates confuse comparison.
- Phase: 1 | Requirements: R-13 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor has a SUBMITTED quote on line 1, **When** a second entry comes from any channel, **Then** it becomes a revision of the same quote.
2. **Given** a vendor quotes to two branches' staff for the same requirement, **When** both save, **Then** the later one is a revision with a warning shown to the staff member.
3. **Given** concurrent saves, **When** two staff edit the same quote, **Then** the second save is stopped with "Changed by another user".
4. **Given** quote_revisions exist, **When** I open the quote history, **Then** I see each revision with time, source, entered_by and old and new values.

**Validations and edge cases:**
- Multi-vehicle requirements allow one quote per vendor per vehicle line.
- Revisions cannot be deleted.

### US-M06-09 - Apply the late-quote policy
**As the** System, **I want** to apply the configured policy after the deadline, **so that** late rates are handled consistently.
- Phase: 1 | Requirements: R-13 | Priority: Should

**Acceptance criteria**
1. **Given** policy "Block", **When** a vendor submits after the deadline, **Then** it is rejected: "Quoting is closed".
2. **Given** policy "Allow and flag" (default), **When** a late quote arrives, **Then** it is stored with is_late true, shown with a "Late" badge and never auto-selected.
3. **Given** a requirement is extended (M03/M04), **When** the new deadline is later, **Then** quotes are no longer late.
4. **Given** a late quote is selected by marketing, **When** confirming, **Then** a reason code "late quote" is required.

**Validations and edge cases:**
- Reason codes come from M02.
- Late quotes appear in a filter and are reported.

### US-M06-10 - Select vendors and lock quotes
**As a** Marketing executive, **I want** to select one or more vendors with quantities and lock the quotes, **so that** allocation can proceed.
- Phase: 1 | Requirements: R-15 | Priority: Must

**Acceptance criteria**
1. **Given** a placement for 5 vehicles, **When** I select Broker A for 3 and Broker B for 2, **Then** quotes become SELECTED, allocation lines are created PENDING/SELECTED (M04) and other quotes become NOT_SELECTED once all quantity is allocated.
2. **Given** quotes are locked, **When** a broker tries to edit, **Then** editing is blocked.
3. **Given** the selected rate is above benchmark by more than the configured variance (Q-06), **When** I select, **Then** an approval request goes to the manager before locking (default off, Assumed).
4. **Given** I select a vendor who is blacklisted, **When** I confirm, **Then** it is refused.

**Validations and edge cases:**
- Who may select (marketing, branch or either) is Q-06; default: Marketing executive or Branch Manager.
- Selected vendors receive WhatsApp "selected" and others "not selected" (M08).

### US-M06-11 - WhatsApp confirmation after assisted entry
**As the** System, **I want** to send the broker a WhatsApp confirmation of an assisted rate, **so that** mistakes are caught immediately.
- Phase: 1 | Requirements: R-14 | Priority: Should

**Acceptance criteria**
1. **Given** staff saved an assisted quote of Rs 23,500 for Broker B, **When** saved, **Then** a Utility template message is queued: "ATOL recorded your rate Rs 23,500 for Mumbai-Delhi, 1 vehicle. Reply NO if wrong."
2. **Given** the broker replies NO, **When** the reply arrives, **Then** the staff owner gets an alert and the quote is flagged "Disputed".
3. **Given** the broker has opted out or WhatsApp fails, **When** sending, **Then** no confirmation is sent and the grid shows "Confirmation not sent".
4. **Given** the setting is off in M16, **When** staff save, **Then** nothing is sent.

**Validations and edge cases:**
- Language follows the vendor's preference.
- Cost counted in M08.

### US-M06-12 - Contact status and call notes
**As an** Operations executive, **I want** each broker row to show contact status and let me add call notes, **so that** the team knows who has been reached.
- Phase: 1 | Requirements: R-14, R-18 | Priority: Must

**Acceptance criteria**
1. **Given** a message is sent, **When** delivery events arrive, **Then** the row status moves Sent, Delivered, Seen automatically.
2. **Given** I click Call on a row, **When** the call is placed, **Then** status becomes Called with my name and time.
3. **Given** the broker did not answer, **When** I choose "Not reachable" and add a note, **Then** the row shows Not reachable and the note is saved on the record.
4. **Given** a broker quoted, **When** the quote arrives, **Then** status becomes Quoted and overrides earlier statuses.

**Validations and edge cases:**
- Notes max 500 characters; visible to staff only, never to brokers.
- Responsible staff number in the message (R-18) is the assigned executive.

### US-M06-13 - Track phone-only brokers
**As a** Branch Manager, **I want** to see brokers who quote only by phone or have no app, **so that** I can push them to install the app.
- Phase: 2 | Requirements: R-16 | Priority: Should

**Acceptance criteria**
1. **Given** vendors have app_status NONE or NOT_ACTIVE_30D, **When** I open the Phone-only brokers report, **Then** I see vendors in my branch scope with quotes by phone count and last activity.
2. **Given** I select vendors, **When** I click "Send app invitation", **Then** a WhatsApp invitation is queued (M08).
3. **Given** I filter by route, **When** applied, **Then** the list narrows and exports within my permission.
4. **Given** I am outside the vendor's branch scope, **When** I open the report, **Then** I do not see the vendor.

**Validations and edge cases:**
- App_status flag exists from Phase 1; the report and adoption trends are Phase 2 (A22).

### US-M06-14 - Quote offline and see unsent drafts
**As a** Broker, **I want** my quote saved when the network is weak and clearly marked "not sent", **so that** I never think I quoted when I did not.
- Phase: 1 | Requirements: R-10, R-55 | Priority: Must

**Acceptance criteria**
1. **Given** no network, **When** I tap Submit, **Then** the quote is stored on the phone, shown with a red "Not sent" tag and a Retry button.
2. **Given** the signal returns, **When** the app syncs, **Then** the quote is sent, the tag disappears and the status becomes SUBMITTED.
3. **Given** the deadline passed while offline, **When** the app syncs, **Then** the server applies the late-quote policy and the app shows the result in plain language.
4. **Given** the app is uninstalled before syncing, **When** it is reinstalled, **Then** unsent drafts are lost and the broker is not told they were sent.

**Validations and edge cases:**
- Server timestamp of receipt is used for lateness; the phone's saved time is stored as client_time.
- Duplicate submit from retry is idempotent (one quote).

### US-M06-15 - Approved list first in the grid
**As the** System, **I want** the grid to list approved vendors for the route first, **so that** staff call the pre-decided brokers.
- Phase: 1 | Requirements: R-15 | Priority: Must

**Acceptance criteria**
1. **Given** 5 approved vendors for Mumbai-Delhi (vendor_routes preferred), **When** the grid opens, **Then** they appear at the top in a pinned group "Approved", then others.
2. **Given** a non-approved vendor quotes, **When** the quote arrives, **Then** the row appears in the second group.
3. **Given** the approved list is per branch (Q-02), **When** the branch changes, **Then** the pinned group changes to that branch's list.
4. **Given** an approved vendor is blacklisted, **When** the grid loads, **Then** the vendor does not appear.

**Validations and edge cases:**
- Sort within the group by contact status then rate.

## 4. Module-level validations and edge cases

- Rate stored in paise as BIGINT; display Indian format.
- Source enum: APP, FLOW (WhatsApp one-tap), LINK, PHONE, WA_REPLY, EXCEL.
- A vendor sees only its own quotes; never other vendors' rates or ATOL's client rate (Q-05 on showing lowest or rank, default hidden).
- After the requirement closes, quotes are read-only.
- Benchmarks are attached at write time and refreshed on display.

## 5. Phase

Phase 1: all stories except US-M06-13 (Phase 2). WhatsApp one-time quote link page is Phase 2 (M17).

## 6. Dependencies

M03/M04 (requirements, deadlines), M05 (vendors, matching), M08 (messages), M09 (benchmarks), M11 (blacklist), M12 (field visibility), M17 (WhatsApp Flow and replies), M19 (AI rate reading), M21 (Partner app).

## 7. Open questions

- Q-01 Two parts of a rate: default single amount; second field behind a setting.
- Q-05 Whether brokers see the lowest rate or their rank: default never.
- Q-06 Who selects the final broker, approval above variance: default marketing or Branch Manager, no approval.
- Q-02 Approved list scope: default company-wide per route.
