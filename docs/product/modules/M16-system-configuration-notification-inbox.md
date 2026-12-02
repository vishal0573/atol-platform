# M16 - System configuration and notification inbox

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A2, A24 |
| Requirements | R-19, R-33, R-38 (also R-56) |
| Backend module (folder) | config (settings, feature_flags); notification inbox in communication |
| Apps | Web (settings), Desktop, Partner, Team, Management (notification inbox) |

## 1. Purpose and requirements covered

Every rule that ATOL may want to tune is data, not code: timers, matching limits, late-quote policy, channels, assignment rules, escalation ladder, AI limits, languages. This module holds those settings and the user-facing notification inbox. Settings are cached in Redis and every change is audited. Further needs are met by change requests (R-38).

| Req | How this module satisfies it |
|---|---|
| R-19 | Timer values configurable by type, priority and branch |
| R-33 | Channel settings; notification inbox with searchable history |
| R-38 | Configurable design; feature flags; change-request path |
| R-56 | Default and per-user language |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Timer settings | Values per type, priority, branch | Y | - | - | - | - |
| Matching and quote rules | Recipient limits, late-quote policy | Y | - | - | - | - |
| Channel settings | Per-channel on/off, quiet rules, fallbacks | Y | - | - | - | - |
| Assignment rules | Branch to executive rules | Y | - | - | - | - |
| Escalation ladder | Levels, offsets, recipients | Y | - | - | - | - |
| AI settings | Features on/off, monthly limit | Y | - | - | - | - |
| Language settings | Defaults and per-user | Y | Y | Y | Y | Y |
| Feature flags and change requests | Toggle, log requests | Y | - | - | - | - |
| Notification inbox | All alerts, search, mark read | Y | Y | Y | Y | Y |

Key fields on Timer settings: scope (global / branch), requirement type, priority (normal, urgent, critical), ack minutes, first-quote minutes, quote-deadline minutes, honour working hours (Y/N).

## 3. User stories

### US-M16-01 - Configure timer values
**As a** System administrator, **I want** to set timer values by requirement type, priority and branch, **so that** ATOL can finalise the 30-60 minute placement and 3-24 hour enquiry timers (R-19).
- Phase: 1 | Requirements: R-19 | Priority: Must

**Acceptance criteria**
1. **Given** defaults are loaded (placement ack 10 min, first quote 30 min, quote deadline 30-60 min; immediate enquiry ack 30 min, first quote 2 h, deadline 3-12 h; large/contract ack 4 h, first quote 12 h, deadline 24 h or custom), **When** I open Timer settings, **Then** I see them in an editable grid.
2. **Given** I change the placement deadline of branch Pune to 45 minutes, **When** I save, **Then** new placements for Pune use 45 minutes and already running timers are unchanged.
3. **Given** I enter a placement deadline below 15 minutes or above 120 minutes, **When** I save, **Then** a warning says the value is outside the agreed 30-60 minute range and requires a reason (Assumed range check).
4. **Given** I am not a System administrator, **When** I open the page, **Then** I can view but not edit if I hold "settings.view", otherwise it is hidden.

**Validations and edge cases:**
- Ack time must be less than first-quote time, which must be less than the deadline.
- Precedence: branch+priority, then branch, then priority, then global.

### US-M16-02 - Matching limits and late-quote policy
**As a** System administrator, **I want** to set the recipient limit per requirement and the late-quote policy, **so that** cost and behaviour match ATOL's wishes.
- Phase: 1 | Requirements: R-38 | Priority: Must

**Acceptance criteria**
1. **Given** the page, **When** I set "max recipients per requirement" to 50, **Then** matching (M05) returns the top 50 by priority and score and tells the poster how many were left out.
2. **Given** the late-quote policy options (REJECT, ACCEPT_FLAGGED, ACCEPT_UNTIL_SELECTION), **When** I choose ACCEPT_FLAGGED (default, Recommended), **Then** late quotes are stored with is_late and are not auto-selected.
3. **Given** I leave the recipient limit blank, **When** saved, **Then** there is no cap (R-35 no volume cap).
4. **Given** I change the policy, **When** saved, **Then** quotes already received keep their previous treatment.

**Validations and edge cases:**
- Limit must be a whole number of at least 5 (Assumed).

### US-M16-03 - Channel settings and quiet rules
**As a** System administrator, **I want** to enable channels and define quiet rules, **so that** the right channel is used at the right time.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** channels WhatsApp, push, desktop, email, SMS, **When** I switch SMS off, **Then** the fallback chain skips SMS.
2. **Given** I set quiet hours 10 pm to 6 am for non-critical staff messages, **When** a normal reminder is due at 11 pm, **Then** it is held until 6 am, while critical alerts are sent at once.
3. **Given** "push first for active app users" is on, **When** a vendor was active in the last 30 days, **Then** push is sent first and WhatsApp is used only if push is not delivered within 2 minutes or the requirement is a placement flagged urgent (Assumed).
4. **Given** quiet rules never apply to placements, **When** a placement is posted at midnight, **Then** it is sent immediately.

**Validations and edge cases:**
- At least one primary channel must remain enabled for vendors.

### US-M16-04 - Assignment rules per branch
**As a** System administrator, **I want** to define which executive and backup receive work for each branch, **so that** tasks are assigned automatically.
- Phase: 1 | Requirements: R-38 | Priority: Must

**Acceptance criteria**
1. **Given** a branch with two Operations executives, **When** I set the rule "round robin", **Then** tasks alternate between them.
2. **Given** rule "by route", **When** a placement is from Mumbai to Delhi, **Then** the executive mapped to that route gets the task.
3. **Given** the chosen executive is inactive or on leave, **When** a task is created, **Then** the backup, then the Branch Manager, receives it.
4. **Given** a Branch Manager, **When** they open assignment rules, **Then** they can edit only their branch.

**Validations and edge cases:**
- A branch must always have a rule; saving without one is blocked.

### US-M16-05 - Escalation ladder configuration
**As a** System administrator, **I want** to configure the escalation ladder per vertical and priority, **so that** the ladder follows ATOL's actual chain.
- Phase: 1 | Requirements: R-19, R-38 | Priority: Must

**Acceptance criteria**
1. **Given** the default ladder (reminder T+10 min to executive and backup; Level 1 T+20 Branch Manager; Level 2 T+30 RM and branch red; Level 3 T+40 Zonal Head; Critical at deadline GM/VP), **When** I open it, **Then** I see each step with offset minutes, recipient level and channel.
2. **Given** I add "Director" at Critical, **When** saved, **Then** Directors receive critical items by push and WhatsApp.
3. **Given** a level is switched off for a vertical (M01), **When** the ladder runs, **Then** that step is skipped and the next higher level receives it.
4. **Given** I set offsets out of order (Level 2 before Level 1), **When** saving, **Then** the save is blocked.

**Validations and edge cases:**
- Offsets are in working minutes if the ladder is set to honour working hours.
- Escalation chain names are per branch and come from reporting lines (Q-12).

### US-M16-06 - Searchable notification inbox
**As a** staff user, **I want** to read every alert in one inbox and search it, **so that** I never lose an alert.
- Phase: 1 | Requirements: R-33 | Priority: Must

**Acceptance criteria**
1. **Given** I received alerts, **When** I open the inbox, **Then** they appear newest first with unread count, category (task, quote, escalation, announcement, email, WhatsApp), time and a link to the record.
2. **Given** I search "Mumbai" or a requirement number, **When** results load, **Then** matching alerts across the last 12 months show.
3. **Given** I tap an alert, **When** it opens, **Then** it is marked read and the record opens in context; if I have lost access to the record, "no longer available" is shown.
4. **Given** I am a Partner (broker), **When** I open the inbox, **Then** I only see alerts addressed to me.

**Validations and edge cases:**
- Alerts containing confidential values are generated without those values unless I hold the field group.
- Inbox retention 12 months (Assumed).

### US-M16-07 - AI settings and monthly usage limit
**As a** System administrator, **I want** to turn AI features on or off and set a monthly usage limit, **so that** cost and privacy are controlled.
- Phase: 1 | Requirements: R-38 | Priority: Must

**Acceptance criteria**
1. **Given** AI settings, **When** I set the monthly limit to Rs 5,000 (Assumed example), **Then** usage is tracked in `ai_requests` and an alert goes at 80% and 100%.
2. **Given** the limit is reached, **When** a user asks for an AI draft, **Then** the feature shows "AI limit reached" and the manual path works normally.
3. **Given** I switch off "email AI", **When** emails arrive, **Then** they are still delivered to the inbox unclassified.
4. **Given** consent for a source is not yet given (Q-26), **When** viewing settings, **Then** that source toggle is off and cannot be enabled until an approver records consent.

**Validations and edge cases:**
- Limit is per month and resets on the 1st.

### US-M16-08 - Default and per-user language
**As a** System administrator, **I want** to set the default language and let each user choose theirs, **so that** English and Hindi work everywhere (R-56).
- Phase: 1 | Requirements: R-38, R-56 | Priority: Must

**Acceptance criteria**
1. **Given** the default is English, **When** a new Partner opens the app, **Then** they pick Hindi or English at first launch.
2. **Given** a user changes language, **When** saved, **Then** screens, alerts, WhatsApp and email templates use it from the next message.
3. **Given** a template has no Hindi version, **When** it is to be sent in Hindi, **Then** it falls back to English and logs "missing translation".
4. **Given** I try to publish a template without both languages, **When** I save, **Then** a warning lists the missing one.

**Validations and edge cases:**
- Further Indian languages can be added later without app changes (Recommended).

### US-M16-09 - Settings cached and every change audited
**As the** System, **I want** to cache settings and audit every change, **so that** reads are fast and changes accountable.
- Phase: 1 | Requirements: R-38 | Priority: Must

**Acceptance criteria**
1. **Given** a setting changes, **When** saved, **Then** an audit row records the old value, new value, user and reason, and the cache is invalidated within 5 seconds across API nodes.
2. **Given** the cache is down, **When** a setting is read, **Then** it is read from the database.
3. **Given** two admins edit the same setting at once, **When** the second saves, **Then** "changed by another user" appears.

**Validations and edge cases:**
- Settings are versioned; "restore previous value" is available to administrators.

### US-M16-10 - Feature flags and change requests
**As a** System administrator, **I want** to toggle features and log change requests, **so that** new needs go through change control (R-38).
- Phase: 1 | Requirements: R-38 | Priority: Should

**Acceptance criteria**
1. **Given** the list of feature flags (for example marketing levels, own-fleet-first, auto-acknowledgement), **When** I toggle one, **Then** it takes effect within 5 seconds without a release.
2. **Given** a need outside the signed scope, **When** I use "Raise change request", **Then** a record with description, requester and date is stored and can be exported to the project team.
3. **Given** a flag is Phase 2 or 3 and not licensed yet, **When** shown, **Then** it is greyed with the phase label.

**Validations and edge cases:**
- Only System administrators can toggle flags; toggling is audited.

## 4. Module-level validations and edge cases
- Every setting has a default and a "reset to default" action.
- Invalid combinations are blocked on save with a plain-language message.
- Branch-level overrides never exceed what a global setting allows for critical alerts (critical cannot be muted).
- Settings are exported in the audit trail, not as a separate file.

## 5. Phase
Phase 1.

## 6. Dependencies
M01 (levels, reporting lines), M02 (working hours and holidays), M07 (timers and escalation run), M08 (channels), M12 (permission), M14 (audit), M19 (AI limit).

## 7. Open questions
- Q-09: final timer values and working hours; defaults above are used.
- Q-12: escalation chain per branch.
- Q-14: other languages; English and Hindi only until answered.
- Q-26: AI consent and monthly limit.
