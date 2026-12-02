# M08 - Communication centre

| Item | Value |
|---|---|
| Phase | 1 (12 stories); 2 (US-M08-07, SMS fallback) |
| Annexure A | A10 (SMS fallback A21, Phase 2) |
| Requirements | R-17, R-18, R-33, R-35, R-56 |
| Backend module (folder) | communication |
| Apps | Web, Desktop, Partner, Team, Management |

## 1. Purpose and requirements covered

All outbound messages (WhatsApp, push, desktop, email, SMS) go through one queue. WhatsApp is the main channel for vendors; app push is used first for active app users; email is for large enquiries and clients; SMS is a fallback. Every message is logged with status and cost.

| Requirement | How this module satisfies it |
|---|---|
| R-17 | Automatic WhatsApp to each eligible broker on posting |
| R-18 | Message shows responsible staff name and number |
| R-33 | WhatsApp and push primary; email for large enquiries; SMS fallback |
| R-35 | No volume cap; cost metered, budget alert, cost controls |
| R-56 | Templates in English and Hindi, sent in recipient's language |

Channels and categories: WhatsApp (official Business API, approved templates only), WhatsApp one-tap quote (M17), shared inbox (M17), app push (no per-message charge), desktop alerts, company email, SMS (DLT), in-app inbox. WhatsApp rates per delivered message before GST: Utility Rs 0.115, Authentication Rs 0.115, Marketing Rs 0.8631.

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Template manager | Templates, language, category, approval status | Y | - | - | - | - |
| Delivery log | Per message status and cost | Y | Y | - | - | Y |
| Recipient delivery panel | Per requirement recipient statuses | Y | Y | - | Y | Y |
| Cost dashboard | Cost by branch, category, template, month; budget | Y | - | - | - | Y |
| Channel settings | Channel order, limits, quiet rules | Y | - | - | - | - |
| Desktop alert pop-up | Persistent alert with Acknowledge | - | Y | - | - | - |
| Push notification | Alerts on phones | - | - | Y | Y | Y |
| Notification preferences | Mute non-critical | Y | Y | Y | Y | Y |

Message fields: channel, template_id, recipient, entity ref, provider_msg_id, status (QUEUED, SENT, DELIVERED, READ, FAILED), cost_paise, error.

## 3. User stories

### US-M08-01 - Automatic WhatsApp to every eligible broker
**As the** System, **I want** to send a WhatsApp to each matched vendor when a requirement is posted, **so that** nobody is missed.
- Phase: 1 | Requirements: R-17 | Priority: Must

**Acceptance criteria**
1. **Given** a placement is posted with 30 matched vendors, **When** posting completes, **Then** 30 message jobs are queued, the first message leaves within 10 seconds and the post itself returns within 2 seconds.
2. **Given** a vendor is also an active app user, **When** sending, **Then** push is sent first and WhatsApp follows if not seen in the configured time (default urgent: both at once; normal: WhatsApp after 5 minutes (Assumed)).
3. **Given** a requirement is CONTRACT or RFQ, **When** posting, **Then** no vendor message is queued; branches get email, app and WhatsApp.
4. **Given** the vendor opted out, **When** sending, **Then** no message is queued and the row shows "Opted out".

**Validations and edge cases:**
- One message per vendor per requirement version; edits send an "updated" message.
- Template category chosen so operational alerts qualify as Utility.

### US-M08-02 - Message shows responsible staff name and number
**As the** System, **I want** each vendor message to show the responsible executive's name and number, **so that** vendors can call the right person.
- Phase: 1 | Requirements: R-18 | Priority: Must

**Acceptance criteria**
1. **Given** a placement assigned to executive Ravi (Mumbai, 98xxxxxx11), **When** the message is rendered, **Then** it contains "or call Ravi, ATOL Mumbai: 98xxxxxx11".
2. **Given** the assignee is on leave, **When** rendering, **Then** the delegate's name and number are used.
3. **Given** no executive is assigned, **When** rendering, **Then** the branch's main number is used and an alert warns the Branch Manager.
4. **Given** the assignee changes after posting, **When** a reminder is sent, **Then** the new number is shown.

**Validations and edge cases:**
- Number is the staff member's work number; personal numbers need staff consent (Assumed).

### US-M08-03 - Choose channels
**As the** System, **I want** to choose channels per recipient and event, **so that** cost is low and reach is high.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** a recipient is an active app user, **When** an alert fires, **Then** push is used first.
2. **Given** a recipient is phone-only, **When** an alert fires, **Then** WhatsApp is used.
3. **Given** the enquiry is large/RFQ, **When** distributing to branches, **Then** email with attachments plus WhatsApp and app alert are sent.
4. **Given** all channels fail, **When** retries are exhausted, **Then** the grid row shows "Not reached".

**Validations and edge cases:**
- Channel order configurable in M16.
- Email for brokers is not used for immediate enquiries unless the vendor has no WhatsApp (Assumed).

### US-M08-04 - Send in the recipient's language
**As the** System, **I want** each message in the recipient's preferred language from approved templates, **so that** everyone understands it.
- Phase: 1 | Requirements: R-33, R-56 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor language is Hindi, **When** a message is built, **Then** the Hindi version of the template is used.
2. **Given** the Hindi template is not yet approved, **When** sending, **Then** the English template is used and the fallback is logged.
3. **Given** a staff user chose English, **When** an alert is shown, **Then** it is in English.
4. **Given** a template placeholder is missing data, **When** rendering, **Then** the send is blocked and an administrator alert is raised.

**Validations and edge cases:**
- Free-form text never sent outside the 24-hour window; templates only.

### US-M08-05 - Manage templates and approval status
**As a** System administrator, **I want** to manage templates and see their WhatsApp approval status, **so that** only approved templates are used.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** I create a template with code, language, body, category and placeholders, **When** I save, **Then** provider_status becomes DRAFT until submitted.
2. **Given** I submit it, **When** Meta responds, **Then** status updates to APPROVED, REJECTED or PENDING with the reason.
3. **Given** a template is REJECTED, **When** sending is attempted, **Then** it cannot be selected.
4. **Given** the category approved differs from requested (Utility vs Marketing), **When** shown, **Then** a cost warning displays.

**Validations and edge cases:**
- Both English and Hindi are required before a template is marked active (Assumed).
- Versioning: edits create a new version; old messages keep the version used.

### US-M08-06 - Track delivery status
**As the** System, **I want** to record delivery state for each message, **so that** staff can see who received what.
- Phase: 1 | Requirements: R-17 | Priority: Must

**Acceptance criteria**
1. **Given** provider webhooks, **When** a status arrives, **Then** messages.status moves QUEUED, SENT, DELIVERED, READ or FAILED with times.
2. **Given** I open the Recipient delivery panel, **When** the screen loads, **Then** I see per vendor channel, status and time, filterable.
3. **Given** webhooks arrive out of order, **When** processed, **Then** the status never moves backward.
4. **Given** a requirement_recipients row exists, **When** the message is read, **Then** read_at is updated.

**Validations and edge cases:**
- Webhook signature verified; duplicates ignored.

### US-M08-07 - Retry, SMS fallback, not reached
**As the** System, **I want** to retry failed WhatsApp, fall back to SMS, then mark not reached, **so that** critical messages get through.
- Phase: 2 | Requirements: R-33 | Priority: Should

**Acceptance criteria**
1. **Given** a WhatsApp fails with a transient error, **When** it fails, **Then** it is retried 3 times with backoff (1, 5, 15 minutes (Assumed)).
2. **Given** retries are exhausted and SMS fallback is enabled, **When** the requirement is urgent or an OTP, **Then** an SMS is sent via a DLT template.
3. **Given** SMS also fails or is off, **When** done, **Then** the vendor shows "Not reached" in the grid.
4. **Given** the number is invalid, **When** the error is permanent, **Then** no retry occurs and the vendor is flagged "Check number".

**Validations and edge cases:**
- OTP SMS fallback exists in Phase 1 (US-M08-13); general SMS fallback Phase 2.

### US-M08-08 - Cost dashboard and budget alert
**As a** System administrator, **I want** to see messaging cost by branch, category and template and set a monthly budget, **so that** WhatsApp spending is controlled.
- Phase: 1 | Requirements: R-35 | Priority: Must

**Acceptance criteria**
1. **Given** delivered messages with cost_paise, **When** I open the dashboard, **Then** I see totals for the month by branch, category and template, with GST shown separately.
2. **Given** a budget of Rs 50,000, **When** spend reaches 80%, **Then** an alert is sent to administrators and the MD; at 100% another alert (no automatic stop (Assumed)).
3. **Given** I am an Operations executive, **When** I open the page, **Then** it is not available.
4. **Given** I export, **When** I click Export, **Then** a CSV of messages with cost is produced within my scope.

**Validations and edge cases:**
- Cost per message comes from the rate card (configurable) and reconciled monthly with the provider invoice.

### US-M08-09 - Desktop alerts stay until acknowledged
**As a** Staff user, **I want** desktop pop-ups with sound for critical items that stay until I acknowledge, **so that** I do not miss urgent work.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** a new placement task, **When** it arrives, **Then** the Windows app shows a pop-up with route, vehicle, deadline and an Acknowledge button.
2. **Given** I do not acknowledge, **When** the reminder time passes, **Then** the pop-up repeats with sound.
3. **Given** I acknowledge, **When** I click, **Then** the task is acknowledged (M07) and the pop-up closes.
4. **Given** the app is closed, **When** an alert fires, **Then** push goes to my mobile app instead.

**Validations and edge cases:**
- Critical alerts cannot be muted.
- Works through Socket.IO; falls back to polling.

### US-M08-10 - Notification preferences
**As a** Staff user, **I want** to mute non-critical events, **so that** I am not overwhelmed.
- Phase: 1 | Requirements: R-33 | Priority: Should

**Acceptance criteria**
1. **Given** I open Preferences, **When** I switch off "Quote received", **Then** I stop receiving those but they remain in the inbox.
2. **Given** I try to mute "Escalation to me", **When** I toggle, **Then** it is locked as critical.
3. **Given** I set quiet hours, **When** a non-critical event occurs, **Then** it is held until the quiet period ends.
4. **Given** I change language, **When** saved, **Then** future alerts use it.

**Validations and edge cases:**
- Critical events: escalations, missed deadlines, blacklist actions, assignments.

### US-M08-11 - Queue messages and survive provider outage
**As the** System, **I want** messages queued with retries, **so that** posting never waits and outages do not lose messages.
- Phase: 1 | Requirements: R-35 | Priority: Must

**Acceptance criteria**
1. **Given** the WhatsApp provider is down, **When** a requirement is posted, **Then** the requirement is posted and messages stay QUEUED with retries.
2. **Given** the outage lasts more than 5 minutes, **When** detected, **Then** the administrator is alerted and staff see "Messages delayed" on the requirement.
3. **Given** the provider recovers, **When** retries run, **Then** queued messages go out in order of priority (placements first).
4. **Given** the requirement closed meanwhile, **When** a queued message is due, **Then** it is dropped with reason "Requirement closed".

**Validations and edge cases:**
- Queue is durable (Redis AOF); jobs are idempotent by message id.

### US-M08-12 - Cost controls
**As the** System, **I want** to limit recipients and reminders, **so that** costs stay predictable with no cap on requirement volume.
- Phase: 1 | Requirements: R-35 | Priority: Should

**Acceptance criteria**
1. **Given** a recipient limit of 50 per requirement, **When** matching returns 80, **Then** only 50 are messaged and the rest are listed as not included (M05).
2. **Given** a reminder cap of 2 per vendor per requirement, **When** a third would send, **Then** it is skipped.
3. **Given** the review screen, **When** the user opens it, **Then** estimated message count and cost are shown before posting.
4. **Given** push is possible for an app user, **When** deciding, **Then** WhatsApp is only used if push is unseen after the delay.

**Validations and edge cases:**
- Limits are settings in M16; no limit on number of requirements.

### US-M08-13 - OTP by WhatsApp with SMS fallback
**As the** System, **I want** to send login OTPs by WhatsApp Authentication template with SMS fallback, **so that** brokers and staff can log in reliably.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** a partner enters a mobile number, **When** they request OTP, **Then** a WhatsApp Authentication message with a 6-digit code valid 5 minutes is sent.
2. **Given** no delivery within 30 seconds, **When** the user taps "Send by SMS", **Then** an SMS OTP is sent via DLT.
3. **Given** more than 5 requests in an hour for one number, **When** requested, **Then** requests are rate-limited with a message.
4. **Given** the OTP is wrong 5 times, **When** entered, **Then** the number is locked for 15 minutes.

**Validations and edge cases:**
- OTP never logged in plain text.
- Cost recorded under Authentication.

## 4. Module-level validations and edge cases

- Never call providers from request handlers; always via the queue.
- Opt-out requests (STOP) stop non-essential messages (see M17).
- A message that fails template validation must not be sent as free text.
- Messages are linked to the requirement and its version.
- Costs stored in paise; GST at 18% displayed separately.

## 5. Phase

Phase 1: all stories except US-M08-07 (Phase 2, SMS fallback per A21).

## 6. Dependencies

M05 (recipients), M07 (tasks), M16 (settings), M17 (WhatsApp inbox, Flow), M18 (email), M21 (push, apps), M12 (OTP login), M03/M04 (events).
External: Meta WhatsApp Cloud API, SMS gateway (DLT), email (Zoho), FCM/APNs.

## 7. Open questions

- Q-13 Volume of brokers, staff users and requirements per day: default sizing 100 requirements per day, 30 vendors each, for cost estimates.
- Q-15 Existing verified WhatsApp number or new: default a new number to be registered.
- Q-14 Languages beyond English and Hindi: default English and Hindi only.
