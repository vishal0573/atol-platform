# M23 - Announcements, help videos, feedback and leaderboard
| Item | Value |
|---|---|
| Phase | 1: US-M23-01, 02, 03, 08, 09, 10. Phase 2: US-M23-04, 05, 06, 07 |
| Annexure A | A15, A24 (Phase 1); A22 (Phase 2) |
| Requirements | R-55, R-65 |
| Backend module (folder) | announcements (N5), feedback (N6) |
| Apps | Web, Desktop, Partner, Team, Management |

## 1. Purpose and requirements covered
Features that help adoption and let ATOL run its operation in one place. Finance and accounts stay in existing systems.

| Req | How this module satisfies it |
|---|---|
| R-55 | Help videos, guided tour, templates and guides keep use simple. |
| R-65 | Announcements, feedback, leaderboard, documents, calendar and global search keep work in one platform. |

## 2. Screens per app
| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Announcement composer | Create and target | Y | - | - | - | Y |
| Announcement feed | Read | Y | Y | Y | Y | Y |
| Read-receipt report | Who read | Y | - | - | - | Y |
| Help centre and guided tour | Videos EN/HI | Y | Y | Y | Y | Y |
| Template library | Enquiry, message, email | Y | Y | - | Y | - |
| Client feedback list (P2) | Ratings | Y | Y | - | - | Y |
| Leaderboard (P2) | Monthly ranking | Y | - | Y | - | Y |
| Document store (P2) | RC, PAN, licence, RFQs | Y | Y | - | Y | - |
| Follow-up calendar (P2) | Reminders | Y | Y | - | Y | Y |
| Global search | Cross-entity | Y | Y | - | Y | Y |

## 3. User stories

### US-M23-01 - Send announcements to staff, branches or vendors
**As a** Managing Director, **I want** to send an announcement to chosen audiences, **so that** everyone hears the same message.
- Phase: 1 | Requirements: R-65 | Priority: Must
**Acceptance criteria**
1. **Given** I write a title and body in English and Hindi **When** I choose audience "all vendors in West zone" and send **Then** it appears in their app feed and, if chosen, is sent on WhatsApp.
2. **Given** I target a branch **When** sent **Then** only its staff receive it.
3. **Given** the Hindi text is empty **When** I send **Then** I am warned and may send English only.
4. **Given** I am a Marketing executive without announce permission **When** I open the app **Then** the composer is absent.
5. **Given** a WhatsApp announcement to vendors **When** sent **Then** it uses an approved template and counts toward messaging cost (US-M08-08).
**Validations and edge cases:** title max 100 characters; attachments max 5 MB (Assumed); scheduled send supported; an announcement can be withdrawn.

### US-M23-02 - Help videos and guided tour
**As an** app user, **I want** a first-login tour and short videos in my language, **so that** I learn quickly.
- Phase: 1 | Requirements: R-55 | Priority: Must
**Acceptance criteria**
1. **Given** my first login **When** the app opens **Then** a skippable guided tour shows the main actions.
2. **Given** the Help screen **When** I open it **Then** videos are listed by topic in my language.
3. **Given** no network **When** I tap a video **Then** a message says it needs internet; the tour text still works.
4. **Given** I choose "Call helpdesk" **When** tapped **Then** the dialer opens with the helpdesk number.
**Validations and edge cases:** tour shown once per user per app and re-openable.

### US-M23-03 - Save and reuse templates
**As a** Marketing executive, **I want** to save enquiry, message and email templates, **so that** I do not retype.
- Phase: 1 | Requirements: R-55, R-65 | Priority: Should
**Acceptance criteria**
1. **Given** an enquiry form **When** I tap "Save as template" **Then** it is stored under my name with a title.
2. **Given** a template **When** I apply it **Then** fields prefill but the date is empty.
3. **Given** I share a template with my branch **When** shared **Then** branch colleagues see it read-only.
4. **Given** a template with a deleted vehicle type **When** applied **Then** that field is cleared with a notice.
**Validations and edge cases:** WhatsApp templates are managed separately by administrators (US-M08-05).

### US-M23-04 - Collect client feedback after a placement
**As a** Marketing executive, **I want** a short rating requested from the client, **so that** low ratings alert me.
- Phase: 2 | Requirements: R-65 | Priority: Could
**Acceptance criteria**
1. **Given** a placement is COMPLETED **When** 24 hours pass **Then** the client contact gets a WhatsApp asking for 1-5 stars.
2. **Given** a rating of 2 or less **When** received **Then** the account owner is alerted.
3. **Given** no client WhatsApp number **When** completed **Then** no request is sent.
4. **Given** the client rated before **When** another placement completes **Then** requests are limited to one per client per week (Assumed).
**Validations and edge cases:** opt-out honoured; feedback feeds branch scorecards (M10).

### US-M23-05 - Monthly vendor leaderboard
**As a** Broker, **I want** to see the monthly ranking, **so that** I am encouraged to quote and be reliable.
- Phase: 2 | Requirements: R-65 | Priority: Could
**Acceptance criteria**
1. **Given** a month ends **When** scores are computed **Then** the top 10 vendors are ranked by response, price and reliability.
2. **Given** I view it **When** displayed **Then** I see my own rank and others by name and rank, with no rates.
3. **Given** a blacklisted vendor **When** ranked **Then** excluded.
4. **Given** fewer than 5 trips in the month **When** ranked **Then** I appear as "not ranked".
**Validations and edge cases:** whether to show vendors rank is Q-05; rewards are not in scope.

### US-M23-06 - Store documents with expiry reminders
**As a** Staff user, **I want** to store vendor and client documents with expiry dates, **so that** nothing lapses.
- Phase: 2 | Requirements: R-65 | Priority: Could
**Acceptance criteria**
1. **Given** a vendor **When** I upload RC, PAN or licence **Then** it is stored with type and expiry date.
2. **Given** an expiry in 30 days **When** the nightly job runs **Then** the owner and Branch Manager are notified.
3. **Given** a file over 10 MB or a disallowed type **When** I upload **Then** it is rejected.
4. **Given** I lack access to the vendor **When** I open the link **Then** access is denied (links are permission-checked).
**Validations and edge cases:** allowed PDF, JPG, PNG, XLSX; virus scan (Assumed).

### US-M23-07 - Follow-up calendar
**As a** Marketing executive, **I want** reminders for call-backs, promised rates and contract renewals, **so that** I follow up.
- Phase: 2 | Requirements: R-65 | Priority: Could
**Acceptance criteria**
1. **Given** I add a follow-up with date and client **When** the time arrives **Then** I get a reminder.
2. **Given** a CONTRACT enquiry ends in 30 days **When** the job runs **Then** a renewal reminder is created for the account owner.
3. **Given** I complete it **When** I tick done **Then** it leaves the active list.
4. **Given** a past date **When** I save **Then** a warning asks to confirm.
**Validations and edge cases:** promised-rate items from US-M19-11 appear here.

### US-M23-08 - Read receipts of announcements
**As a** Managing Director, **I want** to see who has read an announcement, **so that** I know it reached people.
- Phase: 1 | Requirements: R-65 | Priority: Should
**Acceptance criteria**
1. **Given** an announcement **When** a user opens it **Then** a read time is stored.
2. **Given** the report **When** I open it **Then** I see read, unread counts and names, filterable by branch.
3. **Given** I choose "Remind unread" **When** tapped **Then** a push reminder goes only to unread users.
4. **Given** WhatsApp-only recipients **When** reported **Then** the status is delivered/read per WhatsApp where available.
**Validations and edge cases:** a user's scope limits names shown to branch managers.

### US-M23-09 - User guides and training material
**As a** System administrator, **I want** guides in English and Hindi, **so that** staff and vendors can self-learn.
- Phase: 1 | Requirements: R-55 | Priority: Should
**Acceptance criteria**
1. **Given** Help **When** I open Guides **Then** PDFs and pages exist for each role in both languages.
2. **Given** I upload a revised guide **When** saved **Then** the latest version replaces the old and the old is archived.
3. **Given** a guide in only one language **When** viewed in another **Then** the other-language link shows "coming soon".
**Validations and edge cases:** delivered under A24.

### US-M23-10 - Search across clients, enquiries, placements and vendors
**As a** Staff user, **I want** one search box, **so that** I find anything quickly.
- Phase: 1 | Requirements: R-65 | Priority: Must
**Acceptance criteria**
1. **Given** I type "PL-1042" or a client name **When** I search **Then** matching placements, enquiries, clients and vendors appear, grouped by type.
2. **Given** results include records outside my scope **When** displayed **Then** they are excluded.
3. **Given** confidential fields **When** results show snippets **Then** they never include fields I cannot see.
4. **Given** a typo **When** I search **Then** fuzzy matching still finds the record.
**Validations and edge cases:** minimum 2 characters; results capped at 50 per type.

## 4. Module-level validations and edge cases
- All content bilingual where possible; fallback to English.
- Announcements honour opt-out and WhatsApp cost controls.
- Read receipts store user and time only.

## 5. Phase
Phase 1: 01, 02, 03, 08, 09, 10. Phase 2: 04, 05, 06, 07.

## 6. Dependencies
M08 (sending), M12 (scope), M13, M10, M17, M19, M21.

## 7. Open questions
- Q-05: brokers seeing rank. Default: rank shown from Phase 2, rates never.
- Q-15: WhatsApp number for announcements. Default: same business number as M17.
