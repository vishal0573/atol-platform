# M13 - Dashboards and reports

| Item | Value |
|---|---|
| Phase | Phase 1: US-M13-01 to 09, 11, 12, 13. Phase 2: US-M13-10 (scheduled reports) |
| Annexure A | A13 (Phase 1), A21 (Phase 2, scheduled reports) |
| Requirements | R-28, R-29, R-53 (also R-35, R-16 via US-M13-13) |
| Backend module (folder) | dashboards / reports |
| Apps | Web, Desktop, Partner (own dashboard), Team, Management |

## 1. Purpose and requirements covered

Each user lands on a dashboard for their role showing only data they may see. Every figure opens the list behind it. Registers and reports are filterable and exportable to Excel, CSV and PDF within permission. Heavy reports run as background jobs and are delivered as files. Advanced analytics (funnels, vendor finder, heatmaps) are in M20.

| Requirement | How this module satisfies it |
|---|---|
| R-28 | Alerts and red items to superiors surface on role dashboards |
| R-29 | Area dashboards show branch and employee performance summaries (full scorecards in M10) |
| R-53 | Vehicles by source report and own-fleet utilisation |
| R-35, R-16 | Communication usage and cost report; app adoption report |

Dashboards: MD/Directors; CMO/CFO; Marketing; Branch Manager; Operations executive; RM/Zonal Head/GM/VP; Management app; Partner app (new requirements, my quotes, my placements, my score).
Registers and reports: enquiry register, placement register, failed and partial placements, lost business (incl. rate not updated), enquiry and placement funnels, quote comparison, rate history and variance, broker and owner performance, inactive vendors, vehicles by source, own-fleet utilisation, branch and employee performance, SLA breach and escalation, communication usage and cost, app adoption, vendor finder by route, email response, WhatsApp inbox response, AI usage, blacklist register, audit log.

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| MD / Director dashboard | Live status, funnels, critical items | Y | - | - | - | Y |
| CMO / CFO dashboard | Marketing and commercial views | Y | - | - | - | Y |
| Marketing dashboard | My enquiries, placements, countdowns | Y | Y | - | Y | - |
| Branch Manager dashboard | Branch pending work, escalations | Y | Y | - | Y | Y |
| Operations dashboard | My tasks with timers | - | Y | - | Y | - |
| Area dashboard (RM, Zonal Head, GM, VP) | Branches and regions side by side | Y | Y | - | - | Y |
| Registers and reports | Filter, view, export | Y | Y | - | - | - |
| Report schedules (Phase 2) | Email or WhatsApp delivery | Y | - | - | - | - |
| Partner home | New requirements, my quotes | - | - | Y | - | - |

Key fields: date range, branch, region, zone, employee, client, route, vehicle type, status; export format.

## 3. User stories

### US-M13-01 - Use the MD/Director dashboard
**As a** Managing Director, **I want** a live company view, **so that** I see problems before they reach me by phone.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** I log in, **When** the dashboard loads, **Then** I see live requirements by status, enquiry and placement funnels against target, critical escalations, zone and branch league summary, vehicle share by source, rate variance and messaging cost.
2. **Given** a critical escalation appears, **When** raised by the ladder (M07), **Then** it shows within 5 seconds with branch, requirement and owner.
3. **Given** I am a Director with an assigned vertical, **When** the dashboard loads, **Then** data respects my scope (COMPANY or VERTICAL).
4. **Given** I tap any tile, **When** opened, **Then** the underlying list shows (US-M13-09).

**Validations and edge cases:**
- Default period is month to date; selectable.
- Messaging cost is hidden from roles without commercial access (Assumed).

### US-M13-02 - Use the CMO and CFO dashboards
**As a** Chief Marketing Officer, **I want** marketing and commercial views, **so that** I manage conversion and margin; (the CFO has an equivalent commercial dashboard).
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** I am CMO, **When** the dashboard loads, **Then** I see enquiry funnel, rate-not-updated items, clients, won and lost business and margins.
2. **Given** I am CFO, **When** the dashboard loads, **Then** I see commercial figures, outstanding, rate and margin trends and no operational edit actions.
3. **Given** a CFO tries to post an enquiry, **When** attempted, **Then** the action is denied (view only).
4. **Given** a role lacking margin access, **When** loading either dashboard layout, **Then** margin widgets are absent.

**Validations and edge cases:**
- Company accounts, P&L, bank and FD data are not part of the platform; widgets show only operational commercial data.

### US-M13-03 - Use the marketing dashboard with countdowns
**As a** Marketing executive, **I want** my open work with countdowns, **so that** I act before deadlines.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** I own 6 open enquiries and 2 placements, **When** I open the dashboard, **Then** each shows a live countdown to quote deadline, quotes received, best quote vs benchmark and status.
2. **Given** rates are still to be sent to a client, **When** listed, **Then** they show a "Rate to send" badge with the time left before RATE_NOT_UPDATED.
3. **Given** a new quote arrives, **When** received, **Then** the row updates within 5 seconds without refresh.
4. **Given** I filter to "Today", **When** applied, **Then** only today's items show.

**Validations and edge cases:**
- Client (sell) rates show only if my role has the group.

### US-M13-04 - Use the Branch Manager dashboard
**As a** Branch Manager, **I want** branch pending work and escalations, **so that** I can reassign before escalation goes above me.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** my branch, **When** I open the dashboard, **Then** I see pending work, staff workload, overdue items, escalations to me, own-fleet availability and branch score trend (trend from Phase 2).
2. **Given** an overdue item, **When** I tap Reassign, **Then** the reassign dialog opens (US-M07-06).
3. **Given** I try to see another branch's tiles, **When** requested, **Then** only my scope is returned.

**Validations and edge cases:**
- Score trend tile is hidden until Phase 2.

### US-M13-05 - Use the operations executive dashboard
**As an** Operations executive, **I want** my tasks with timers, **so that** I know what to do next.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** tasks assigned to me, **When** I open the dashboard, **Then** each shows its timer, requirement, and brokers still to call.
2. **Given** own-fleet vehicles are free, **When** shown, **Then** I see them with home branch.
3. **Given** I am Operations, **When** the dashboard loads, **Then** no earnings, margin or other-branch performance appears (US-M12-11).
4. **Given** confirmations are pending, **When** listed, **Then** they are sorted by reporting time.

**Validations and edge cases:**
- Works offline in the Team app with a cached last view marked "not live".

### US-M13-06 - Use the area dashboard
**As a** Regional Manager, **I want** my area's branches side by side, **so that** I can compare and react.
- Phase: 1 | Requirements: R-28, R-29 | Priority: Must

**Acceptance criteria**
1. **Given** I am RM, **When** I open the dashboard, **Then** branches in my region show red items, escalations and trends side by side.
2. **Given** I am a Zonal Head, **When** opened, **Then** regions and branches of my zone show; as GM or VP, my assigned zones or vertical show.
3. **Given** a branch is red (Level 2 escalation reached), **When** shown, **Then** it is highlighted with the oldest overdue item.
4. **Given** scope is outside my area, **When** I filter, **Then** it is not selectable.

**Validations and edge cases:**
- Switched-off hierarchy levels are skipped in the roll-up.

### US-M13-07 - Use the registers
**As a** Marketing executive, **I want** enquiry, placement, failed-placement, lost-business and quote registers, **so that** I can search and review history.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** the Enquiry register, **When** I filter by date, type, customer, branch, creator, status and outcome, **Then** results return in under 2 seconds for up to 50,000 rows with paging.
2. **Given** the Lost business report, **When** run, **Then** it lists lost enquiries with reasons including "Rate not updated" and the marketing person.
3. **Given** the Quote comparison register, **When** I enter a requirement number, **Then** all quotes with source and revisions show.
4. **Given** the Failed and partial placements register, **When** filtered by date, branch, route and reason, **Then** matching rows return.
5. **Given** my scope is BRANCH, **When** I run any register, **Then** only my branch rows return.

**Validations and edge cases:**
- Saved views per user (US-M13-09).
- Confidential columns omitted per role.

### US-M13-08 - Export reports within permission
**As a** report user, **I want** to export to Excel, CSV or PDF, **so that** I can share or print.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a filtered report, **When** I press Export, **Then** a file with the same filters and only permitted columns is produced.
2. **Given** more than 10,000 rows, **When** exporting, **Then** it runs as a background job and I am notified with a download link valid for 24 hours.
3. **Given** I lack export permission, **When** viewing, **Then** the Export button is absent and the API returns 403.
4. **Given** an export completes, **When** done, **Then** an audit entry records user, report, filters and row count.

**Validations and edge cases:**
- PDF is limited to 2,000 rows (Assumed); larger sets offer Excel.
- Indian number and date formats in all files.

### US-M13-09 - Drill from any figure to the records
**As a** report user, **I want** every figure to open its list, **so that** I can verify numbers.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a tile showing "12 overdue", **When** I tap it, **Then** the list of those 12 opens with the same filters applied.
2. **Given** I save the filter set, **When** I name it, **Then** it appears in my Saved views on all devices.
3. **Given** a figure is aggregated across areas I cannot see, **When** I drill down, **Then** only my scope's records list and the count differs with a note.
4. **Given** the list, **When** I tap a row, **Then** the record detail opens.

**Validations and edge cases:**
- Counts on tiles and lists must match; mismatch is a defect.

### US-M13-10 - Schedule reports by email or WhatsApp
**As a** Director, **I want** reports delivered on a schedule, **so that** I receive them without logging in.
- Phase: 2 | Requirements: R-28 | Priority: Should

**Acceptance criteria**
1. **Given** a saved report, **When** I schedule it daily at 08:00 by email, **Then** it is generated at that time and sent as an attachment.
2. **Given** WhatsApp delivery, **When** chosen, **Then** a utility-template message with a secure link is sent (never the data in the message body).
3. **Given** my permissions later reduce, **When** the schedule runs, **Then** it uses my current permissions.
4. **Given** the recipient is not an active user, **When** saving, **Then** it is rejected.

**Validations and edge cases:**
- Weekly branch scorecards and a daily management summary are standard schedules (Recommended).

### US-M13-11 - View vehicles by source and own-fleet utilisation
**As a** Director, **I want** the split of vehicles by source and own-fleet use, **so that** I track broker dependence and fleet efficiency.
- Phase: 1 | Requirements: R-53 | Priority: Must

**Acceptance criteria**
1. **Given** a period, **When** I run Vehicles by source, **Then** counts and percentages for OWN, OWNER, BROKER and BROKER_OWNER show by branch, zone and period.
2. **Given** about 90% come through brokers, **When** displayed, **Then** the figure is calculated from allocations, not assumed.
3. **Given** Own-fleet utilisation, **When** run, **Then** days available, on trip and under maintenance per vehicle show.
4. **Given** my scope is REGION, **When** run, **Then** only my region's branches appear.

**Validations and edge cases:**
- Allocations without a recorded source (legacy import) show as "Unknown".

### US-M13-12 - Push live updates within 5 seconds
**As the** System, **I want** dashboards to update in near real time, **so that** users never act on stale data.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a quote is saved, **When** committed, **Then** subscribers' screens update within 5 seconds via the real-time channel.
2. **Given** the connection drops, **When** it returns, **Then** the client refetches and shows a "Reconnected" note.
3. **Given** the real-time service is down, **When** a screen is open, **Then** polling every 30 seconds takes over (Assumed) and a "Live updates paused" badge shows.
4. **Given** a user without scope for the event, **When** it is broadcast, **Then** they receive nothing (rooms are scope-based).

**Validations and edge cases:**
- Screens load in under 2 seconds on office internet.

### US-M13-13 - View communication cost and app adoption reports
**As a** Managing Director, **I want** messaging cost and app adoption reports, **so that** I control spending and track broker app uptake.
- Phase: 1 | Requirements: R-35, R-16 | Priority: Should

**Acceptance criteria**
1. **Given** a month, **When** I open Communication usage and cost, **Then** delivered counts and cost in rupees by channel, template category, branch and month show with GST-exclusive and inclusive totals.
2. **Given** the budget threshold is crossed, **When** the cost report is open, **Then** a banner shows the overage.
3. **Given** App adoption, **When** run, **Then** brokers with app, active in 30 days and phone-only counts show by branch.
4. **Given** I tap "phone-only", **When** opened, **Then** the list can be exported for field visits (full tracking in US-M06-13).

**Validations and edge cases:**
- Cost values come from the messages log and are shown only to roles with the commercial group (Assumed).

## 4. Module-level validations and edge cases
- Date range max 24 months per query unless run as a job.
- Empty states show clear text, never zero charts without a note.
- All timestamps in IST, 12-hour format; amounts in Indian format.
- A report never includes data outside the viewer's scope even when saved views were created with broader permissions.
- Concurrent exports are capped at 3 per user.

## 5. Phase
Phase 1: dashboards, registers, exports, drill-down, live updates, source report, cost and adoption reports. Phase 2: scheduled reports.

## 6. Dependencies
M03, M04, M05, M06, M07, M08, M09, M10, M12 (scope and confidential), M14, M16, M20 (funnels), M21 (apps).

## 7. Open questions
- Q-08: which dashboard widgets show commercial data per role; blueprint matrix is default.
- Q-13: volumes (rows, users) used to size report jobs; defaults above are Assumed.
- Q-24: funnel target values shown on dashboards; default none.
