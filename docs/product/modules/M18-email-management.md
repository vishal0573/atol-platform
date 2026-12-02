# M18 - Email management (ATOL's company email)

| Item | Value |
|---|---|
| Phase | 1 (all stories; promise tracking in M19 is Phase 2) |
| Annexure A | A16 |
| Requirements | R-58, R-59, R-60 |
| Backend module (folder) | email |
| Apps | Web, Desktop, Team, Management |

## 1. Purpose and requirements covered

ATOL already uses Zoho Mail. The platform connects to ATOL's existing mailboxes (no new address), so every email is tracked and answered inside the platform. Each email gets an owner and a reply timer, AI sorts and drafts, and a person always checks and sends. Nothing is sent automatically except an optional acknowledgement that ATOL approves (Q-25).

| Req | How this module satisfies it |
|---|---|
| R-58 | Mailboxes connected; enquiries and replies handled inside the platform; linking and search |
| R-59 | Owner, reply timer, reminders and escalation for every email |
| R-60 | AI classification, extraction and draft replies, checked by a person |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Mailbox settings | Connect Zoho mailboxes, owners | Y | - | - | - | - |
| Shared inbox | Threads with owner, status, label, timer | Y | Y | - | Y | Y |
| Thread view | Messages, attachments, AI summary, link panel | Y | Y | - | Y | Y |
| Reply composer | AI draft, templates, language, send | Y | Y | - | Y | Y |
| Create enquiry from email | Extracted fields, attachments linked | Y | Y | - | Y | - |
| Email templates | Bilingual quick replies | Y | Y | - | - | - |
| Daily email summary | Morning digest (also by email) | Y | - | - | Y | Y |
| Email scorecard | Response time by person, branch | Y | - | - | - | Y |

Key fields of a thread: mailbox, subject, sender, client, assigned_to, status (NEW, IN_PROGRESS, REPLIED, CLOSED), ai_category (NEW_ENQUIRY, VENDOR_RATE, CLIENT_FOLLOWUP, COMPLAINT, OTHER), urgent flag, sla_due_at, labels, linked enquiry/placement/vendor.

## 3. User stories

### US-M18-01 - Connect ATOL mailboxes
**As a** System administrator, **I want** to connect the mailboxes ATOL selects, **so that** emails flow into the platform without changing addresses.
- Phase: 1 | Requirements: R-58 | Priority: Must

**Acceptance criteria**
1. **Given** I open Mailbox settings, **When** I click "Connect Zoho Mail" and authorise a mailbox (for example enquiries@, operations@, management@), **Then** the account appears as CONNECTED with the sync time and tokens stored encrypted.
2. **Given** a mailbox is connected, **When** I set its owner team and default reply timer, **Then** new emails use them.
3. **Given** the authorisation expires or is revoked, **When** sync fails, **Then** status shows RECONNECT NEEDED and administrators are alerted; existing threads remain readable.
4. **Given** I disconnect a mailbox, **When** I confirm with a reason, **Then** sync stops, history is kept and the action is audited.

**Validations and edge cases:**
- Which mailboxes to connect and owners are ATOL's choice (Q-25); none are connected until configured.
- Only mailboxes of ATOL's own domain may be connected.

### US-M18-02 - Shared email inbox
**As a** Staff user, **I want** to work from a shared inbox with owner, status and labels, **so that** email is handled as a team.
- Phase: 1 | Requirements: R-58 | Priority: Must

**Acceptance criteria**
1. **Given** a new email arrives, **When** sync runs (within 1 minute, Assumed), **Then** a thread appears with status NEW and a push or desktop alert to the owner.
2. **Given** I open the inbox, **When** I filter by mailbox, owner, status, label, urgent, overdue, **Then** the list updates.
3. **Given** I am an Operations executive without access to the "management" mailbox, **When** I list mailboxes, **Then** it is not shown and its threads never appear in search.
4. **Given** I reply, **When** sent, **Then** the thread status becomes REPLIED; when I tick "closed", CLOSED.

**Validations and edge cases:**
- Access follows role and mailbox permissions; a person sees only mailboxes and emails permitted.
- Two users opening the same thread see a "being handled by X" indicator.

### US-M18-03 - AI classifies incoming emails
**As the** System, **I want** AI to sort each email into a category and flag urgent ones, **so that** the right person sees it first.
- Phase: 1 | Requirements: R-60 | Priority: Must

**Acceptance criteria**
1. **Given** an email with an RFQ attachment arrives, **When** classified, **Then** ai_category is NEW_ENQUIRY and the urgent flag is set if it mentions today or immediate.
2. **Given** classification confidence is low, **When** shown, **Then** the label reads "Unsure" and the user may set the category manually (feedback stored).
3. **Given** AI is off or over limit (M16), **When** emails arrive, **Then** they are shown unclassified and all other features keep working.
4. **Given** the source is not yet approved for AI (Q-26), **When** an email arrives, **Then** no content is sent to the AI provider.

**Validations and edge cases:**
- Personal details are masked in prompts where not needed.
- Every classification is logged in `ai_requests`.

### US-M18-04 - Create an enquiry from an email
**As a** Marketing executive, **I want** AI to pick out route, vehicle, quantity, date and client from an email and create the enquiry with one click, **so that** I do not retype.
- Phase: 1 | Requirements: R-58, R-60 | Priority: Must

**Acceptance criteria**
1. **Given** an email "Need 5 x 32 ft Mumbai to Delhi on 10 Dec", **When** I click "Create enquiry", **Then** the enquiry form opens pre-filled (type MULTIPLE, 5 lines, route, vehicle, date, client matched by sender) with extracted fields highlighted for checking.
2. **Given** the email has an RFQ or Excel attachment or lists many lanes, **When** I create the enquiry, **Then** type RFQ is suggested, the attachment is linked, and distribution is branches only (M03 US-M03-06).
3. **Given** I save it, **When** the enquiry is created in DRAFT, **Then** the thread is linked to it and I must still post it myself.
4. **Given** a field cannot be extracted, **When** the form opens, **Then** it is left blank and marked "missing", never guessed.
5. **Given** the client is unknown, **When** I create the enquiry, **Then** I am offered to create a client or pick one (client master, M02).

**Validations and edge cases:**
- Contract emails never create broker-visible enquiries; the server enforces this (M03).
- Duplicate check (same client, route, vehicle, date) runs on save.

### US-M18-05 - Owner and reply timer on every email
**As the** System, **I want** to give every email an owner and a reply timer, **so that** no email goes unanswered.
- Phase: 1 | Requirements: R-59 | Priority: Must

**Acceptance criteria**
1. **Given** an email from a known client, **When** it arrives, **Then** the owner is the client's account owner; **Given** unknown sender, **Then** the mailbox default team owner by rule.
2. **Given** timers by category (defaults Assumed: new enquiry 30 min, client follow-up 2 h, complaint 1 h, vendor rate 30 min, other 4 h), **When** an email is classified, **Then** sla_due_at is set accordingly, honouring working hours.
3. **Given** the owner is on leave, **When** assigned, **Then** the delegate or backup receives it.
4. **Given** I reassign a thread, **When** I pick another person, **Then** the timer is recalculated from the reassignment time, and history keeps the old owner.

**Validations and edge cases:**
- Auto-replies, newsletters and bounces are labelled "no reply needed" and have no timer (Assumed).

### US-M18-06 - Review, edit and send an AI draft reply
**As a** Staff user, **I want** an AI draft reply in English or Hindi that I can edit and send, **so that** replying is fast but I stay in control.
- Phase: 1 | Requirements: R-60 | Priority: Must

**Acceptance criteria**
1. **Given** I open a thread, **When** I click "Draft reply" and pick Hindi or English, **Then** a draft appears using the enquiry, rates I am permitted to see, and history.
2. **Given** the draft is shown, **When** I edit and send, **Then** it is sent from ATOL's own address, the thread becomes REPLIED and the ai_requests outcome is "accepted" or "edited".
3. **Given** I do not hold the commercial field group, **When** a draft is created, **Then** it contains no client rate or margin.
4. **Given** I close the draft without sending, **When** I return, **Then** nothing was sent and the outcome is "rejected".
5. **Given** AI is unavailable, **When** I click Draft reply, **Then** I see "AI not available, use a template" and the manual composer opens.

**Validations and edge cases:**
- AI never sends. The Send button is always a human action.
- Attachments over 25 MB are blocked with advice to share a link.

### US-M18-07 - Remind and escalate unanswered emails
**As the** System, **I want** to remind the owner, then their manager, and escalate up the reporting line, **so that** overdue emails are not ignored.
- Phase: 1 | Requirements: R-59 | Priority: Must

**Acceptance criteria**
1. **Given** a thread reaches 75% of its timer unreplied, **When** the threshold passes, **Then** the owner receives a push and desktop reminder.
2. **Given** the timer expires, **When** due, **Then** the thread is flagged overdue and the owner's manager (Branch Manager or equivalent) is alerted; further steps follow the M07 ladder (RM, Zonal Head, GM/VP) with the same offsets scaled to the email timer (Assumed).
3. **Given** the owner replies, **When** sent, **Then** pending escalations stop and escalation history is kept.
4. **Given** a level is switched off or vacant, **When** escalating, **Then** it is skipped.

**Validations and edge cases:**
- Paused threads (waiting on client, with reason) do not escalate; paused time is reported.

### US-M18-08 - Link emails and search
**As a** Staff user, **I want** emails linked to clients, enquiries, placements and vendors and searchable, **so that** the history is in one place.
- Phase: 1 | Requirements: R-58 | Priority: Must

**Acceptance criteria**
1. **Given** a thread, **When** I link it to enquiry EN-1042, **Then** it shows in that enquiry's communication tab and in the client record.
2. **Given** I search "Mumbai Delhi" or an enquiry number, **When** I submit, **Then** matching threads (subject, body, attachment names) within my permitted mailboxes appear.
3. **Given** the sender's address matches a client or vendor contact, **When** the thread arrives, **Then** it is auto-linked and I can change it.
4. **Given** I try to link to a record outside my scope, **When** searching for it, **Then** it is not found.

**Validations and edge cases:**
- Search is typo tolerant on client and place names (trigram).

### US-M18-09 - Bilingual templates and quick replies
**As a** Staff user, **I want** saved standard replies in English and Hindi, **so that** common answers take seconds.
- Phase: 1 | Requirements: R-58 | Priority: Should

**Acceptance criteria**
1. **Given** I open the composer, **When** I choose a template (for example "Rate shared", "Need more details"), **Then** it is inserted in the language I pick with placeholders (client name, route, enquiry number) filled.
2. **Given** I am a System administrator, **When** I create a template, **Then** I must provide both languages or confirm "English only".
3. **Given** a personal template, **When** I save, **Then** it is visible to me only; shared templates need administrator or manager approval (Assumed).

**Validations and edge cases:**
- Placeholders with no value block the send with "fill route".

### US-M18-10 - Daily email summary
**As a** Branch Manager, **I want** a morning summary of unanswered emails, due promises and important client emails, **so that** I start the day with the right list.
- Phase: 1 | Requirements: R-59 | Priority: Should

**Acceptance criteria**
1. **Given** it is 8:30 am (configurable), **When** the job runs, **Then** I get a push and an email with counts and links for my branch's overdue, due-today and urgent threads.
2. **Given** I have nothing pending, **When** the job runs, **Then** I receive a short "nothing pending" note or no message if I chose that.
3. **Given** I am an MD or Director, **When** the job runs, **Then** the summary spans my scope and also shows top overdue owners.
4. **Given** promise tracking is off (Phase 2), **When** summary builds, **Then** the promises block is omitted.

**Validations and edge cases:**
- Summary respects each recipient's mailbox permissions and language.

### US-M18-11 - Email scorecard
**As a** Regional Manager, **I want** email response time and unanswered counts by person, branch and period, **so that** I can coach and compare.
- Phase: 1 | Requirements: R-59 | Priority: Should

**Acceptance criteria**
1. **Given** a period, **When** I open the scorecard, **Then** I see emails received, median first-reply time, % within timer, unanswered by person and by branch in my region.
2. **Given** I click a number, **When** I drill down, **Then** the threads behind it open (if within my mailbox permission).
3. **Given** paused time and holidays, **When** computing, **Then** they are excluded and shown as notes.
4. **Given** I am a Branch Manager, **When** I open it, **Then** I see my branch only.

**Validations and edge cases:**
- Counts are shown beside percentages so small samples are visible.

### US-M18-12 - Automatic acknowledgement
**As the** System, **I want** to send an automatic acknowledgement to clients when enabled, **so that** they know ATOL received the email.
- Phase: 1 | Requirements: R-58 | Priority: Could

**Acceptance criteria**
1. **Given** the acknowledgement is enabled for a mailbox (default off, Q-25), **When** a first email from a sender arrives, **Then** one templated acknowledgement (English or Hindi per client language) is sent from ATOL's address within 2 minutes.
2. **Given** a reply thread or an auto-reply/newsletter, **When** received, **Then** no acknowledgement is sent (loop protection).
3. **Given** the same sender wrote within the last 24 hours, **When** another email arrives, **Then** no second acknowledgement is sent.

**Validations and edge cases:**
- Acknowledgement text carries no rates or confidential data.

### US-M18-13 - Thread history and attachments kept with the record
**As the** System, **I want** to keep full thread history and attachments, **so that** the whole conversation stays on the client, enquiry and vendor.
- Phase: 1 | Requirements: R-58 | Priority: Must

**Acceptance criteria**
1. **Given** emails with the same subject and references, **When** synced, **Then** they are grouped into one thread with message order and sender.
2. **Given** an attachment (PDF, Excel, image), **When** I open it, **Then** it downloads through a permission-checked link and previews in the app where possible.
3. **Given** an attachment is an RFQ linked to an enquiry, **When** I open the enquiry, **Then** the same file is available there without a copy being made visible to brokers (M03).
4. **Given** a thread is deleted in Zoho, **When** sync sees it, **Then** it remains in the platform marked "deleted at source".

**Validations and edge cases:**
- Attachments over the storage limit show "too large, open in Zoho".
- Malware scan on attachments before preview (Assumed).

## 4. Module-level validations and edge cases
- A person sees only mailboxes and emails permitted (R-30 scope).
- Sending always uses ATOL's own address; "From" cannot be changed by the user.
- Sync is idempotent: the same message id never creates two rows.
- Large mailboxes: initial sync loads the last 90 days (Assumed) in the background.
- Outbound email bounces are shown on the thread.
- Client rates in outgoing drafts are included only if the sender holds the commercial field group.

## 5. Phase
Phase 1 (A16). AI promise tracking from emails is Phase 2 (M19 US-M19-11).

## 6. Dependencies
M02 (clients), M03 (enquiry creation), M05 (vendors), M07 (ladder), M12 (permissions), M14 (audit), M16 (AI and timers), M19 (AI), Zoho Mail API.

## 7. Open questions
- Q-25: mailboxes to connect, owners and automatic acknowledgement; none connected and acknowledgement off until answered.
- Q-26: AI reading of client emails and monthly limit; AI features off until consent is recorded.
- Q-09: timer values; defaults above are used.
