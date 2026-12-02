# M21 - Partner, Team and Management mobile apps, desktop and web
| Item | Value |
|---|---|
| Phase | 1: all except US-M21-05 (Phase 2) and US-M21-15 (Phase 3, to be agreed) |
| Annexure A | A14, A15 |
| Requirements | R-54, R-55, R-56, R-61, R-66 |
| Backend module (folder) | none of its own; consumes all API modules (apps/mobile, apps/desktop, apps/web) |
| Apps | Web, Desktop, Partner, Team, Management |

## 1. Purpose and requirements covered
This module defines the shell and behaviour of every client app. Functional detail of each feature lives in its own module; here are the app-specific screens, navigation, offline, language and simplicity rules.

| Req | How this module satisfies it |
|---|---|
| R-54 | Client app placeholder, phase to be agreed (Q-23). |
| R-55 | One job per screen, large buttons, icons, voice, minimum typing. |
| R-56 | English and Hindi in every app. |
| R-61 | ATOL Management app for MD, Directors, managers and administrators. |
| R-66 | All three mobile apps on Android and iPhone from go-live. |

## 2. Screens per app
| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Login (OTP / password) | Authentication | Y | Y | Y | Y | Y |
| Language chooser | EN/HI | Y | Y | Y | Y | Y |
| Home / dashboard | Role dashboard | Y | Y | Y | Y | Y |
| Requirements list and detail | New requirements | - | Y | Y | Y | - |
| One-screen quote | Rate entry | - | - | Y | Y (assisted) | - |
| My quotes / placements | History and status | - | - | Y | - | - |
| Vehicle and driver details | After selection | - | Y | Y | Y | - |
| My vehicles and availability | Owners | - | - | Y | - | - |
| Score and leaderboard (P2) | Position | - | - | Y | - | - |
| My tasks and alerts | Timers, acknowledge | - | Y | - | Y | Y |
| Post enquiry / placement | Create | Y | Y | - | Y | - |
| Approvals and escalations | One-tap actions | Y | - | - | - | Y |
| User management | Activate, reset, log out | Y | - | - | - | Y |
| Admin portal screens | Organisation, masters, rules, templates, audit | Y | - | - | - | - |
| Offline queue | Unsent items | - | - | Y | Y | Y |
| Client app (placeholder) | Future | - | - | - | - | - |

- Partner login: mobile number, OTP, language at first launch.
- Desktop adds: persistent pop-up alerts, keyboard shortcuts, multiple tabs, auto-update, idle auto-logout.

## 3. User stories

### US-M21-01 - Log in to the Partner app and pick a language
**As a** Broker, **I want** to log in with my mobile number and OTP and choose Hindi or English, **so that** I can start without a password.
- Phase: 1 | Requirements: R-55, R-56, R-66 | Priority: Must
**Acceptance criteria**
1. **Given** my number is registered and ACTIVE **When** I enter it **Then** an OTP arrives (WhatsApp first, SMS fallback) and a correct code logs me in.
2. **Given** first launch **When** the app opens **Then** I choose Hindi or English, changeable later in Settings.
3. **Given** my number is not registered **When** I submit it **Then** I see "Number not registered, ask ATOL" and no OTP is sent.
4. **Given** 5 wrong OTP attempts **When** I try again **Then** I am blocked for 15 minutes (Assumed).
5. **Given** my status is BLACKLISTED or SUSPENDED **When** I log in **Then** I am told the account is inactive.
**Validations and edge cases:** OTP valid 5 minutes (Assumed); one registered device (US-M12-08); refresh valid 90 days.

### US-M21-02 - See requirements and open alerts directly
**As a** Broker, **I want** a push alert to open the requirement with the rate box ready, **so that** I quote in seconds.
- Phase: 1 | Requirements: R-55, R-66 | Priority: Must
**Acceptance criteria**
1. **Given** a requirement is sent to me **When** I tap the push **Then** the requirement detail opens with route, vehicle, quantity, loading time, deadline countdown and a rate box.
2. **Given** the deadline has passed **When** I open it **Then** it shows "closed" (or "late quote" per policy) and no normal quote is accepted.
3. **Given** I open the list **When** it loads **Then** only requirements sent to me appear, newest first.
4. **Given** a contract or RFQ enquiry **When** the list loads **Then** it is never present.
**Validations and edge cases:** ATOL staff name and number shown on every requirement (R-18).

### US-M21-03 - Track my quotes and placements and enter vehicle and driver details
**As a** Broker, **I want** to see my quotes (pending, selected, not selected) and enter vehicle and driver details when selected, **so that** the placement is confirmed.
- Phase: 1 | Requirements: R-55, R-66 | Priority: Must
**Acceptance criteria**
1. **Given** I was selected **When** I open the quote **Then** a form asks vehicle number and driver name and mobile.
2. **Given** I submit them **When** valid **Then** the allocation shows the details to ATOL staff (CONFIRMED when accepted by ATOL, per Q-07).
3. **Given** the vehicle or driver is blacklisted **When** I submit **Then** I see "this vehicle/driver cannot be used" without reasons.
4. **Given** other brokers' quotes **When** I browse **Then** none are visible to me.
**Validations and edge cases:** vehicle number format e.g. MH12AB1234 validated; driver mobile 10 digits.

### US-M21-04 - Maintain my vehicles and availability
**As a** Lorry owner, **I want** to record my vehicles and when they are free, **so that** ATOL can offer matching loads. (Recommended)
- Phase: 1 | Requirements: R-55, R-66 | Priority: Should
**Acceptance criteria**
1. **Given** I am an owner **When** I add a vehicle with number and type **Then** it appears in my list, pending verification by staff if the number is new.
2. **Given** I mark a vehicle "free from 06-Dec 8:00 am at Pune" **When** saved **Then** staff can see it in vendor detail.
3. **Given** a duplicate vehicle number **When** I save **Then** it is rejected with a message.
4. **Given** the vehicle is blacklisted **When** I add it **Then** it is blocked.
**Validations and edge cases:** brokers see this screen only if they own vehicles (broker-cum-owner).

### US-M21-05 - See my score and leaderboard position
**As a** Broker, **I want** to see my score and rank, **so that** I am encouraged to quote.
- Phase: 2 | Requirements: R-55 | Priority: Could
**Acceptance criteria**
1. **Given** a month has ended **When** I open Score **Then** I see my rank among vendors and my response, price and reliability points.
2. **Given** the leaderboard **When** shown **Then** other vendors appear by name and rank only, never rates.
3. **Given** I have no activity **When** I open it **Then** a prompt to quote appears.
**Validations and edge cases:** see US-M23-05; whether brokers see rank is Q-05.

### US-M21-06 - Work tasks and alerts in the Team app
**As an** Operations executive, **I want** my tasks with timers and alerts on my phone, **so that** I can act on the move.
- Phase: 1 | Requirements: R-61, R-66 | Priority: Must
**Acceptance criteria**
1. **Given** a task is assigned **When** a push arrives and I open it **Then** I see the countdown, requirement and the Acknowledge button.
2. **Given** I tap Acknowledge **When** online **Then** the task becomes ACKNOWLEDGED and the escalation clock stops for that step.
3. **Given** I am offline **When** I tap it **Then** the action queues as "not sent" and syncs later.
4. **Given** I have no assigned tasks **When** I open the app **Then** an empty state shows.
**Validations and edge cases:** emails and WhatsApp assigned to me appear in tabs (M17, M18).

### US-M21-07 - Post enquiries and placements from the Team app
**As a** Marketing executive, **I want** to post enquiries and placements on the phone with PIN auto-fill and copy-previous, **so that** I can work away from the desk.
- Phase: 1 | Requirements: R-55, R-66 | Priority: Must
**Acceptance criteria**
1. **Given** the Post screen **When** I enter a PIN **Then** city, district and state fill (M22).
2. **Given** "Copy previous" **When** I pick a past enquiry **Then** the form is prefilled except date.
3. **Given** I choose an RFQ type **When** I post **Then** an attachment is required and the recipient preview shows branches only.
4. **Given** I lack the post permission **When** I open the app **Then** the Post button is absent.
**Validations and edge cases:** drafts persist offline; posting requires connection.

### US-M21-08 - Approve and escalate in the Management app
**As a** Branch Manager, **I want** one-tap approvals and escalation actions, **so that** work does not wait.
- Phase: 1 | Requirements: R-61, R-66 | Priority: Must
**Acceptance criteria**
1. **Given** a pending approval (new vendor, blacklist, costlier selection, deadline extension) in my scope **When** I open Approvals **Then** I can Approve or Reject with an optional reason.
2. **Given** an escalated task **When** I open it **Then** I can acknowledge, reassign or call the responsible person.
3. **Given** an approval outside my scope **When** I search **Then** it is not listed.
4. **Given** I reject **When** saved **Then** the requester is notified and the audit log records it.
**Validations and edge cases:** rejection of a blacklist or costlier selection requires a reason.

### US-M21-09 - Manage users from the Management app
**As a** System administrator, **I want** to activate, deactivate, reset access and log out a lost phone, **so that** access stays safe.
- Phase: 1 | Requirements: R-61 | Priority: Must
**Acceptance criteria**
1. **Given** a user **When** I deactivate them **Then** all sessions end within 1 minute and open tasks are flagged for reassignment (US-M01-11).
2. **Given** a lost phone **When** I tap "Log out device" **Then** the refresh token is revoked.
3. **Given** I am not an administrator **When** I open the app **Then** the Users menu is absent.
4. **Given** I reset a partner's device **When** done **Then** the next OTP login registers the new device.
**Validations and edge cases:** an administrator cannot deactivate the last active administrator.

### US-M21-10 - Work offline and sync later
**As an** app user, **I want** my entries saved when there is no signal, **so that** I lose nothing.
- Phase: 1 | Requirements: R-55 | Priority: Must
**Acceptance criteria**
1. **Given** no network **When** I submit a quote **Then** it is stored locally and shows "not sent" in red.
2. **Given** the network returns **When** the app syncs **Then** the quote is sent and the label changes to sent only after server confirmation.
3. **Given** the deadline passed while offline **When** syncing **Then** the server applies the late-quote policy and I am told the result.
4. **Given** the same item was changed on the server **When** syncing **Then** a conflict message asks me to review.
**Validations and edge cases:** the queue survives app restart; items older than 7 days prompt discard or retry (Assumed).

### US-M21-11 - Use the apps on Android and iPhone
**As an** app user, **I want** the same apps on Android 8+ and iOS 15+, **so that** everyone can use them.
- Phase: 1 | Requirements: R-66 | Priority: Must
**Acceptance criteria**
1. **Given** a supported OS **When** I install from Play Store or App Store **Then** the app runs the same flows.
2. **Given** an older OS **When** I install **Then** the store blocks it or the app says unsupported.
3. **Given** a new release **When** a forced-update version is flagged **Then** the app asks me to update before use.
4. **Given** push is allowed **When** alerts are sent **Then** they arrive via FCM/APNs.
**Validations and edge cases:** the three apps are flavors of one codebase with separate app IDs.

### US-M21-12 - Use the Windows desktop app
**As an** Operations executive, **I want** persistent alerts and keyboard shortcuts, **so that** I work fast at my desk.
- Phase: 1 | Requirements: R-55 | Priority: Must
**Acceptance criteria**
1. **Given** a critical alert **When** it arrives **Then** a Windows pop-up with sound stays until I acknowledge it.
2. **Given** the app is idle for the configured time (default 30 minutes, Assumed) **When** it elapses **Then** I am logged out.
3. **Given** a new version **When** I start the app **Then** it updates itself.
4. **Given** keyboard shortcuts **When** I press the post shortcut **Then** the new requirement screen opens.
**Validations and edge cases:** signed installer; works on Windows 10/11; multiple tabs supported.

### US-M21-13 - Use the web admin portal
**As a** System administrator, **I want** a web portal for organisation, masters, rules, templates and audit, **so that** I configure without developers.
- Phase: 1 | Requirements: R-61 | Priority: Must
**Acceptance criteria**
1. **Given** I log in **When** I open the portal **Then** menus match my permissions only.
2. **Given** Chrome or Edge current versions **When** I use it **Then** screens load in under 2 seconds on office internet.
3. **Given** a CFO login **When** I open it **Then** commercial fields and outstanding are visible, operational edit actions are not.
**Validations and edge cases:** session timeout 30 minutes idle (Assumed).

### US-M21-14 - Simple screens, large buttons and voice input
**As an** app user, **I want** one job per screen with large buttons and voice, **so that** I can use it like WhatsApp.
- Phase: 1 | Requirements: R-55 | Priority: Must
**Acceptance criteria**
1. **Given** any Partner app screen **When** reviewed **Then** it has one primary action, a minimum 48 dp touch target, and clear icons (green accept, red reject).
2. **Given** an error **When** it occurs **Then** the message is plain language with no error code.
3. **Given** a destructive or important action **When** I tap it **Then** a confirmation appears, undoable where safe.
4. **Given** amounts and dates **When** shown **Then** they use Indian formats (Rs 1,25,000; 03-Dec-2026; 12-hour time).
**Validations and edge cases:** usability test with five brokers before release (Assumed).

### US-M21-15 - Client app (placeholder)
**As a** Client, **I want** to post requirements and see quotes, **so that** I deal with ATOL digitally.
- Phase: 3 (to be agreed) | Requirements: R-54 | Priority: Could
**Acceptance criteria**
1. **Given** Q-23 is unanswered **When** Phase 1 ships **Then** no client login exists and clients appear only as records.
2. **Given** Q-23 is answered **When** scope is agreed **Then** this story is replaced by detailed stories and a change request.
**Validations and edge cases:** no client data is exposed in any app in Phase 1.

### US-M21-16 - Unlock the Management app with biometrics
**As a** Director, **I want** to unlock the app by fingerprint or face, **so that** I open it quickly and securely.
- Phase: 1 | Requirements: R-61 | Priority: Should
**Acceptance criteria**
1. **Given** biometrics are enabled on the device **When** I open the app **Then** I can unlock with them instead of the password.
2. **Given** biometrics fail 3 times **When** I retry **Then** the password is required.
3. **Given** the device biometric set changes **When** I open the app **Then** the password is required once.
**Validations and edge cases:** the refresh token is kept in Keychain/Keystore only.

### US-M21-17 - Switch language between English and Hindi
**As an** app user, **I want** to switch language at any time, **so that** I read in the language I prefer.
- Phase: 1 | Requirements: R-56 | Priority: Must
**Acceptance criteria**
1. **Given** Settings **When** I choose Hindi **Then** all labels switch immediately and the choice is stored on my profile.
2. **Given** WhatsApp and SMS **When** sent to me **Then** they use my preferred language template.
3. **Given** a missing translation **When** a screen loads **Then** it falls back to English and logs the missing key.
**Validations and edge cases:** user-entered text (remarks) is not translated automatically.

## 4. Module-level validations and edge cases
- Every app feature is gated by permission codes from the server, not hard-coded roles.
- Android push may be delayed by battery settings: Partner app shows an onboarding tip.
- Dark mode and tablet layouts are out of scope (Assumed).

## 5. Phase
Phase 1 except US-M21-05 (Phase 2) and US-M21-15 (Phase 3, to be agreed).

## 6. Dependencies
All modules; M12 (login), M08 (push), M16 (language), M22 (PIN).

## 7. Open questions
- Q-23: client app phase and contents. Default: not built, no client login.
- Q-14: other languages. Default: English and Hindi only.
- Q-05: whether brokers see rank. Default: rank visible from Phase 2, rates never.
- Q-07: vehicle details mandatory before confirmation. Default: mandatory.
