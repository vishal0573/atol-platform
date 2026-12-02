# M17 - WhatsApp centre: one-tap quoting and shared inbox

| Item | Value |
|---|---|
| Phase | 1 (US-M17-01 to 06, 08, 09, 10); 2 (US-M17-07) |
| Annexure A | A10 (Phase 1), A21 (Phase 2 quote link) |
| Requirements | R-33, R-52, R-57 |
| Backend module (folder) | wa-inbox (with communication for sending) |
| Apps | Web, Desktop, Team, Management (inbox); Partner (via WhatsApp itself, not the app) |

## 1. Purpose and requirements covered

WhatsApp is the most important channel for ATOL (R-57). This module covers the inbound side and quoting inside WhatsApp: a one-tap quote form (WhatsApp Flow), a shared inbox for every reply to ATOL's WhatsApp Business number, AI reading of rates from replies, and the 24-hour window rules. Outbound alerts are in M08. The official WhatsApp Business (Meta Cloud API) is used; WhatsApp Web automation is not.

| Req | How this module satisfies it |
|---|---|
| R-33 | WhatsApp as primary channel; templates and opt-out |
| R-52 | Rates by WhatsApp reply recorded into the quote grid with source |
| R-57 | One-tap quote, shared inbox, assignment and reply timers |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| WhatsApp inbox | Conversations list with owner, status, timer | Y | Y | - | Y | Y |
| Conversation view | Messages, quick replies, link panel, AI suggestion | Y | Y | - | Y | Y |
| Rate suggestion card | Confirm AI-read rate into grid | Y | Y | - | Y | - |
| WhatsApp setup | Number, templates, flows | Y | - | - | - | - |
| Opt-out list | Vendors who opted out | Y | - | - | - | - |
| WhatsApp response report | Response time by person and branch | Y | - | - | - | Y |
| Quote form (WhatsApp Flow) | In-WhatsApp rate form | - | - | (in WhatsApp) | - | - |
| Quote link page | One-time browser quote page (Phase 2) | (browser) | - | (browser) | - | - |

Key fields of the one-tap quote form: rate per vehicle (Rs), quantity offered, availability (now / from date-time / not available), remarks; rate second part if confirmed (Q-01).

## 3. User stories

### US-M17-01 - One-tap quote form inside WhatsApp
**As a** Broker, **I want** to fill a short quote form inside WhatsApp, **so that** I can quote without installing the app or opening a link.
- Phase: 1 | Requirements: R-57, R-52 | Priority: Must

**Acceptance criteria**
1. **Given** I received a requirement message with a "Quote now" button, **When** I tap it, **Then** a WhatsApp form opens pre-filled with route, vehicle type, quantity and quote deadline, in my language.
2. **Given** I enter rate Rs 25,000, quantity 2 and "available now" and tap Submit, **When** the server accepts it, **Then** a quote with source FLOW is created with status SUBMITTED, it appears in the quote grid within 5 seconds and I get a confirmation message.
3. **Given** the quote deadline has passed, **When** I tap Quote now, **Then** I see "Requirement closed" (or the late-quote policy applies, M06 US-M06-09) and no quote is created unless late quotes are allowed.
4. **Given** I am blacklisted or suspended, **When** I submit, **Then** the quote is rejected with a neutral message and the event is logged.
5. **Given** I already submitted a quote, **When** I submit again, **Then** the second entry becomes a revision (M06 US-M06-08).

**Validations and edge cases:**
- Rate must be a positive whole number within the configured sanity range (Assumed 1,000 to 10,00,000); quantity 1 to the requirement quantity.
- The form is bound to the vendor by the signed message token; forwarded buttons used by another number are rejected.

### US-M17-02 - Shared WhatsApp inbox
**As a** Staff user, **I want** to see all replies to ATOL's WhatsApp number in one shared inbox, **so that** nothing is lost in personal phones.
- Phase: 1 | Requirements: R-57 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor replies to ATOL's number, **When** the webhook arrives, **Then** a wa_conversation is created or updated with status NEW or ASSIGNED and appears in the inbox within 5 seconds.
2. **Given** I open the inbox, **When** I filter by "assigned to me", branch or status, **Then** the list updates.
3. **Given** I am a Branch Manager, **When** I open the inbox, **Then** I see conversations of my branch only; **Given** I am the MD, **Then** I see all.
4. **Given** the sender is an unknown number, **When** the message arrives, **Then** the conversation is created as "Unknown contact" with an option to create a vendor or link to one.

**Validations and edge cases:**
- Media (images, voice notes, PDF) are stored in object storage and shown in the conversation; size limit follows WhatsApp (16 MB).
- Message bodies are masked in the audit log (ids only).

### US-M17-03 - Assign conversations with a reply timer
**As the** System, **I want** to assign each conversation to an owner and start a reply timer, **so that** every message is answered.
- Phase: 1 | Requirements: R-57 | Priority: Must

**Acceptance criteria**
1. **Given** a message arrives from a vendor with an open requirement, **When** received, **Then** the conversation is assigned to the executive responsible for that requirement; otherwise to the vendor's base branch pool.
2. **Given** a conversation is ASSIGNED and unreplied, **When** the reply timer (default 15 minutes for placements, 60 minutes otherwise, Assumed) expires, **Then** the owner gets a reminder and later the Branch Manager, using the M07 ladder.
3. **Given** an owner replies, **When** sent, **Then** the status becomes REPLIED and the timer stops.
4. **Given** the owner is on leave, **When** the message arrives, **Then** the backup receives it.
5. **Given** I need help, **When** I tap "Reassign", **Then** I pick another person or branch and the history keeps the first owner.

**Validations and edge cases:**
- A conversation moves to RESOLVED only by a user, with an optional outcome note.
- A new inbound message on a RESOLVED conversation reopens it to ASSIGNED.

### US-M17-04 - Read a rate from a vendor's WhatsApp reply
**As the** System, **I want** to read a rate from a free-text reply (for example "32 ft Mumbai-Delhi 45000") and offer it for the grid, **so that** staff confirm instead of typing (R-52).
- Phase: 1 | Requirements: R-52 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor sends "32 ft Mumbai Delhi 45000", **When** AI parses it, **Then** a rate suggestion card shows route, vehicle type, rate Rs 45,000 and the matching live requirement for the vendor.
2. **Given** I tap Confirm, **When** saved, **Then** a quote with source WA_REPLY, is_assisted true, entered_by me and on_behalf_of the vendor is created, and a confirmation goes back to the vendor (M06 US-M06-11).
3. **Given** the parse is uncertain (confidence below threshold) or matches two requirements, **When** shown, **Then** I must pick the requirement and the amount fields are editable, not auto-filled silently.
4. **Given** AI is down or over its limit, **When** a reply arrives, **Then** the conversation shows without a suggestion and staff enter the rate manually.
5. **Given** the vendor is blacklisted, **When** I confirm, **Then** the quote is blocked (M11).

**Validations and edge cases:**
- AI never creates a quote by itself; a person always confirms.
- Voice notes are transcribed (M19) and treated the same.

### US-M17-05 - Replies within the 24-hour window or by template
**As a** Staff user, **I want** to reply freely within 24 hours of the vendor's last message and use an approved template after that, **so that** I follow WhatsApp rules.
- Phase: 1 | Requirements: R-57 | Priority: Must

**Acceptance criteria**
1. **Given** the vendor wrote 3 hours ago, **When** I open the conversation, **Then** the composer allows free text and quick replies and shows "window closes in 21 h".
2. **Given** the window has closed, **When** I open the conversation, **Then** free text is disabled and I can only send an approved template (utility category).
3. **Given** I send a message, **When** WhatsApp reports delivery or failure, **Then** the tick status (sent, delivered, read, failed) shows and is stored in `wa_messages`.
4. **Given** the vendor prefers Hindi, **When** I pick a quick reply, **Then** it is offered in Hindi first.

**Validations and edge cases:**
- Template sends outside the window are metered and logged in cost (M08).
- Messages longer than 4,096 characters are blocked.

### US-M17-06 - Link a conversation to a vendor, client or requirement
**As a** Staff user, **I want** to link a conversation to a vendor, client or requirement, **so that** the history is on the right record.
- Phase: 1 | Requirements: R-57 | Priority: Must

**Acceptance criteria**
1. **Given** the sender number matches a vendor contact, **When** the conversation opens, **Then** it is auto-linked to that vendor and shows vendor type, base city and open requirements sent to them.
2. **Given** I choose "Link to requirement", **When** I select a live enquiry or placement, **Then** the conversation appears in that record's communication tab.
3. **Given** two vendors share a number, **When** matched, **Then** I am asked to choose.
4. **Given** I link a conversation to a record outside my scope, **When** I search, **Then** that record is not listed.

**Validations and edge cases:**
- Linking is audited and can be removed by the owner or Branch Manager.

### US-M17-07 - One-time WhatsApp quote link page
**As a** Broker, **I want** a one-time link to a simple quote page, **so that** I can quote from any phone without the app.
- Phase: 2 | Requirements: R-52 | Priority: Should

**Acceptance criteria**
1. **Given** the message carries a signed single-use link (requirement id, vendor id, expiry), **When** I open it, **Then** a mobile page in my language shows the requirement and a rate form without login.
2. **Given** I submit, **When** accepted, **Then** a quote with source LINK is created and the link is marked used (further edits only before deadline through the same link until it expires).
3. **Given** the link has expired or the requirement closed, **When** I open it, **Then** "Closed" is shown and no quote is accepted.
4. **Given** the link is opened from a different device after use, **When** loaded, **Then** it is refused.

**Validations and edge cases:**
- Link expiry equals the quote deadline plus the late grace if the policy allows.
- Rate-limit per IP to stop guessing.

### US-M17-08 - Set up the WhatsApp Business number and templates
**As a** System administrator, **I want** to connect the WhatsApp Business number and manage templates, **so that** sending and receiving work with Meta approval.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** ATOL has a verified WhatsApp Business account (Q-15), **When** I enter the Cloud API credentials, **Then** the system verifies the webhook and shows "Connected".
2. **Given** I create an English and Hindi template, **When** I submit it, **Then** its status shows PENDING, APPROVED or REJECTED with Meta's reason, and category Utility, Authentication or Marketing.
3. **Given** a template is REJECTED or PAUSED, **When** a send is attempted, **Then** the send is blocked and the administrator alerted.
4. **Given** credentials are stored, **When** viewed, **Then** secrets are masked and encrypted at rest.

**Validations and edge cases:**
- Operational templates are written as Utility to qualify for the lower rate (Rs 0.115 per message against Rs 0.8631 for Marketing, before GST).
- Quality rating drop below medium alerts administrators.

### US-M17-09 - Honour opt-out
**As the** System, **I want** to respect a vendor's opt-out, **so that** ATOL stays within WhatsApp policy.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor replies "STOP" (or "बंद"), **When** received, **Then** the vendor is marked opted-out of WhatsApp, a confirmation is sent, and matching excludes them from WhatsApp (push and phone remain).
2. **Given** a vendor is opted out, **When** a staff member tries to send a template, **Then** it is blocked with "vendor opted out".
3. **Given** a vendor sends "START", **When** received, **Then** opt-in is restored and audited.

**Validations and edge cases:**
- Opted-out vendors are flagged in the quote grid as "phone only" so staff call them (M06).

### US-M17-10 - WhatsApp inbox response report
**As a** Director, **I want** a report of WhatsApp response times by person and branch, **so that** I can see who answers.
- Phase: 1 | Requirements: R-57 | Priority: Should

**Acceptance criteria**
1. **Given** a period filter, **When** I open the report, **Then** I see conversations, median first-reply time, % replied within timer, unanswered count, by person and branch.
2. **Given** I click a number, **When** I drill down, **Then** the list of conversations behind it opens.
3. **Given** I am an RM, **When** I open it, **Then** only my region appears.

**Validations and edge cases:**
- Time paused or outside working hours is excluded when the timer honours working hours.

## 4. Module-level validations and edge cases
- Duplicate webhook deliveries are de-duplicated by provider message id.
- Webhook signature is verified; unverified calls are dropped and logged.
- If the WhatsApp provider is down, outbound messages queue (M08) and the inbox shows a banner.
- Staff cannot see conversations outside their scope; confidential rates are not sent to vendors in any message.
- Personal data in AI parsing is masked where not needed (M19).

## 5. Phase
Phase 1 except US-M17-07 (Phase 2, A21).

## 6. Dependencies
M06 (quotes), M08 (sending, templates, cost), M05 (vendors), M07 (timers), M19 (AI parsing, transcription), M11 (blacklist), M12 (scope), WhatsApp Cloud API.

## 7. Open questions
- Q-01: second part of the rate; one rate field until answered.
- Q-05: whether brokers see lowest rate or rank; they do not by default.
- Q-15: existing verified WhatsApp number or new; a new Business number is assumed.
- Q-26: AI reading of WhatsApp messages; rate suggestion off until consent is recorded.
