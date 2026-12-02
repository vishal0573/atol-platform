# M07 - Branch tasks, timers and escalation

| Item | Value |
|---|---|
| Phase | 1 (all 12 stories) |
| Annexure A | A9 |
| Requirements | R-19, R-28, R-50 |
| Backend module (folder) | tasks |
| Apps | Web, Desktop, Team, Management |

## 1. Purpose and requirements covered

Every requirement has a named owner and a clock. If the owner does not act, the platform escalates up the reporting line automatically so marketing does not chase by phone. Timers are configurable (M16) and respect working hours and holidays.

| Requirement | How this module satisfies it |
|---|---|
| R-19 | Configurable timers: placement 30-60 min, enquiry 3-24 hours |
| R-28 | Automatic alerts to superiors when a branch does not respond or a vehicle fails |
| R-50 | Rate-sent-to-client timer (flag RATE_NOT_UPDATED) |

Default timers (placement / immediate enquiry / large or contract enquiry): branch acknowledgement 10 min / 30 min / 4 h; first quote expected 30 min / 2 h / 12 h; quote deadline 30-60 min / 3-12 h / 24 h or custom; vehicle confirmation before reporting time.

Default ladder for a placement posted at T: T+0 posted; T+10 min reminder to executive and backup; T+20 min Level 1 Branch Manager; T+30 min Level 2 RM and branch turns red; T+40 min Level 3 Zonal Head; at deadline Critical to GM/VP; never auto-closed.

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| My tasks | Tasks with live countdown | - | Y | - | Y | Y |
| Task detail | Acknowledge, pause, reassign, escalate | Y | Y | - | Y | Y |
| Branch task board | All tasks of a branch, red items | Y | Y | - | Y | Y |
| Escalations inbox | Escalations to me | Y | Y | - | Y | Y |
| Escalation history | Ladder trail per requirement | Y | Y | - | Y | Y |
| SLA breach report | Breaches by branch, level, period | Y | - | - | - | Y |
| Pause dialog | Reason selection | Y | Y | - | Y | - |
| Critical items panel | MD/Director critical list | Y | - | - | - | Y |

Task fields: entity (enquiry or placement id), assignee, backup, due_at, acknowledged_at, escalation_level, status, paused time, reason.

## 3. User stories

### US-M07-01 - Create a task per recipient branch
**As the** System, **I want** to create a task for every recipient branch and assign an owner and backup, **so that** each branch has a named person responsible.
- Phase: 1 | Requirements: R-19, R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a placement is posted to Mumbai and Nashik branches, **When** posting completes, **Then** one tasks row per branch is created with status OPEN, assignee by the branch assignment rule and backup executive set.
2. **Given** a branch has no assignee configured, **When** the task is created, **Then** it is assigned to the Branch Manager and a configuration warning is raised to the administrator.
3. **Given** the assignee is on leave, **When** the task is created, **Then** it goes to the delegate or backup (US-M07-08).
4. **Given** the requirement is CONTRACT, **When** posting, **Then** tasks are created for branches, RMs and Zonal Heads per type rules (no vendor tasks).

**Validations and edge cases:**
- Task creation within the 2-second posting budget (run async if needed).
- Marketing can choose a specific executive when posting.

### US-M07-02 - Acknowledge a task
**As an** Operations executive, **I want** to acknowledge a task with one button, **so that** the system knows I have started and stops reminders.
- Phase: 1 | Requirements: R-19 | Priority: Must

**Acceptance criteria**
1. **Given** my task is OPEN, **When** I tap Acknowledge, **Then** status becomes ACKNOWLEDGED, acknowledged_at is stored and pending reminders for acknowledgement are cancelled.
2. **Given** an alert was delivered but not acknowledged, **When** the timer runs, **Then** it is still treated as unacknowledged (delivered and acknowledged tracked separately).
3. **Given** the task is escalated to Level 1, **When** I acknowledge late, **Then** the escalation is not reversed but the Branch Manager sees "Acknowledged by <name> at <time>".
4. **Given** I am not the assignee, backup or Branch Manager, **When** I open the task, **Then** the Acknowledge button is not shown.

**Validations and edge cases:**
- Desktop pop-ups stay until acknowledged (M08).
- Acknowledgement time feeds scorecards (M10).

### US-M07-03 - Start timers from configuration
**As the** System, **I want** timers to start from configured values by type, priority and branch, **so that** deadlines match ATOL's rules.
- Phase: 1 | Requirements: R-19 | Priority: Must

**Acceptance criteria**
1. **Given** an immediate placement with priority normal, **When** posted at 10:00, **Then** acknowledgement due 10:10, first quote expected 10:30, quote deadline set by marketing between 10:30 and 11:00.
2. **Given** priority urgent, **When** posted, **Then** the configured urgent timers (shorter than normal (Assumed)) apply.
3. **Given** a branch-level override exists, **When** a task for that branch is created, **Then** the override values apply.
4. **Given** the quote deadline entered is outside the allowed range (placement 30-60 min), **When** marketing posts, **Then** a warning is shown; posting allowed with Branch Manager notification.

**Validations and edge cases:**
- Final values per type and priority are Q-09; defaults above.
- Timers implemented as BullMQ delayed jobs; a missed job must be recovered at startup.

### US-M07-04 - Run the escalation ladder
**As the** System, **I want** to escalate unacknowledged or overdue tasks up the reporting line, **so that** superiors act in time.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a placement posted at 10:00 and no acknowledgement, **When** the clock reaches 10:10, **Then** the executive and backup receive a reminder.
2. **Given** still unacknowledged at 10:20, **When** the job runs, **Then** escalation_level becomes 1 and the Branch Manager is alerted; at 10:30 the RM is alerted and the branch shows red; at 10:40 the Zonal Head is alerted.
3. **Given** the quote deadline passes without vehicle confirmation, **When** reached, **Then** a Critical escalation goes to GM/VP, and MD/Directors see it in the critical list; the placement is never auto-closed.
4. **Given** a level in the chain is switched off or vacant, **When** escalating, **Then** the next available level is used (US-M01-07).

**Validations and edge cases:**
- Each escalation creates an escalations row with level, notified ids and time, and a notification to each person.
- The same ladder runs when a vehicle fails after the marketing order.
- Directors and MD can be added to the ladder in M16; who and when is Q-12.

### US-M07-05 - Manual escalation and need help
**As an** Any staff user, **I want** to escalate a task manually or press "Need help", **so that** blockers reach the right person immediately.
- Phase: 1 | Requirements: R-28 | Priority: Should

**Acceptance criteria**
1. **Given** I open a task, **When** I tap Need help and choose a reason, **Then** my reporting manager is alerted and the history records manual escalation.
2. **Given** I choose Escalate to a specific higher level, **When** I confirm, **Then** the level is set and that person is alerted.
3. **Given** I try to escalate a COMPLETED task, **When** I open it, **Then** the action is unavailable.
4. **Given** I am not in the task's branch, **When** I try, **Then** it is allowed only if I have the cross-branch permission (R-27).

**Validations and edge cases:**
- Reason mandatory; limited to 3 manual escalations per task per hour (Assumed) to avoid spam.

### US-M07-06 - Reassign a task
**As a** Branch Manager, **I want** to reassign a task to another person or branch, **so that** work continues when the assignee cannot.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a task for Mumbai assignee, **When** I choose another executive and save, **Then** the assignee changes, previous assignee is kept in history and the new person is alerted with remaining time.
2. **Given** I reassign to another branch (head office takeover), **When** saved, **Then** a new task is created for that branch and the old one is CANCELLED with reason.
3. **Given** I am an executive, **When** I try to reassign others' tasks, **Then** it is refused unless permitted.
4. **Given** reassignment, **When** the clock continues, **Then** it does not reset (Assumed).

**Validations and edge cases:**
- Reassignment keeps full history of previous owners.
- Zonal Head and above may reassign across branches in their scope.

### US-M07-07 - Pause the clock
**As an** Operations executive, **I want** to pause a task with a reason, **so that** time waiting on the customer is not counted against me.
- Phase: 1 | Requirements: R-19 | Priority: Should

**Acceptance criteria**
1. **Given** a task, **When** I choose Pause and reason "Customer asked to hold", **Then** status becomes PAUSED, escalation jobs are suspended and paused time is recorded.
2. **Given** I resume, **When** I tap Resume, **Then** remaining time continues from where it stopped.
3. **Given** a task is paused more than the configured limit (default 4 hours (Assumed)), **When** reached, **Then** the Branch Manager is alerted.
4. **Given** I try to pause without a reason, **When** I save, **Then** it is rejected.

**Validations and edge cases:**
- Paused time reported in SLA reports and excluded from scores (M10).
- Pause on placements near reporting time needs Branch Manager approval (Assumed).

### US-M07-08 - Delegate or backup when owner is on leave
**As the** System, **I want** to route work to the delegate or backup when the owner is on leave, **so that** work does not stall.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** an employee has an active delegate for 03-Dec to 05-Dec, **When** a task is created in that period, **Then** it is assigned to the delegate.
2. **Given** there is no delegate, **When** a task is created, **Then** it is assigned to the backup executive; if none, to the Branch Manager.
3. **Given** the leave ends, **When** a new task arrives, **Then** it returns to the original employee; open tasks stay with the delegate.
4. **Given** the delegate is also on leave, **When** assigning, **Then** the next in the chain is used.

**Validations and edge cases:**
- Leave marked by Branch Manager or HR admin in M01.
- Escalation continues unchanged after delegation.

### US-M07-09 - Respect working hours and holidays
**As the** System, **I want** timers to follow branch working hours and holidays, **so that** night-time or holiday timers do not create false breaches.
- Phase: 1 | Requirements: R-19 | Priority: Should

**Acceptance criteria**
1. **Given** a branch works 09:00-19:00 and a non-urgent enquiry is posted at 18:50, **When** the timer is computed, **Then** the acknowledgement due falls within the next working window (09:00 next day (Assumed)).
2. **Given** a placement is critical, **When** posted outside hours, **Then** timers run in real time (placement timers ignore working hours by default (Assumed)).
3. **Given** the day is a configured holiday for the branch, **When** computing, **Then** the escalation moves to the next level of another branch or head office as configured.
4. **Given** hours are not configured, **When** computing, **Then** 24x7 is used.

**Validations and edge cases:**
- Working hours and holidays by branch from M02; Q-09 confirms.

### US-M07-10 - Critical items for MD and Directors
**As a** Director, **I want** to see critical items on my dashboard and in the daily summary, **so that** I know where the business is at risk without chasing.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** a task reached Critical, **When** I open the dashboard, **Then** it appears in Critical items with branch, route, customer, time overdue and owners.
2. **Given** 07:30 each day (configurable), **When** the summary runs, **Then** I receive a summary of critical and overdue items of the previous day by email and app.
3. **Given** I tap an item, **When** it opens, **Then** I can call the owner, reassign or acknowledge.
4. **Given** I am a Branch Manager, **When** I open the page, **Then** I see only my branch (scope).

**Validations and edge cases:**
- Directors can be added to ladder levels in M16.
- Confidential fields (margin) hidden for roles without access.

### US-M07-11 - SLA breach and escalation history
**As a** Zonal Head, **I want** to view SLA breaches and the full escalation history, **so that** I can hold branches accountable with data.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** I open the SLA breach report, **When** I filter by branch, level and period, **Then** I see counts, average delay and links to records within my zone.
2. **Given** I open a requirement, **When** I view Escalation history, **Then** I see each level with person, time notified and acknowledged.
3. **Given** a task was paused, **When** shown, **Then** paused time is displayed separately and excluded from breach time.
4. **Given** I export, **When** I click Export, **Then** the file respects my scope and permissions.

**Validations and edge cases:**
- History is immutable.

### US-M07-12 - Rate-sent-to-client timer for enquiries
**As the** System, **I want** to start a timer when quotes arrive on an enquiry and flag the enquiry if the rate is not sent to the client in time, **so that** lost business from delay is visible.
- Phase: 1 | Requirements: R-19, R-50 | Priority: Must

**Acceptance criteria**
1. **Given** the first quote arrives on an immediate enquiry, **When** the timer starts, **Then** the due time is first quote time plus the rate-not-updated limit (default 4 hours (Assumed, Q-24); 24 hours for large/contract).
2. **Given** marketing marks "Rate sent to client" before the due time, **When** saved, **Then** the timer stops and status becomes RATE_SENT_TO_CLIENT.
3. **Given** the due time passes, **When** the job runs, **Then** status becomes RATE_NOT_UPDATED and the marketing executive and their manager are alerted (see US-M03-12).
4. **Given** the enquiry is paused, **When** the timer runs, **Then** it is suspended.

**Validations and edge cases:**
- Limit configurable per type in M16 and M20.

## 4. Module-level validations and edge cases

- A missed placement deadline never closes the placement; it turns red and escalates.
- Escalation recipients are computed at fire time from the current reporting lines, skipping off or vacant levels.
- Idempotency: a job firing twice must not send duplicate alerts.
- Server clock time zone IST; display 12-hour time.
- On employee transfer or exit, open tasks are reassigned (US-M01-11) and history keeps the original owner.

## 5. Phase

All stories Phase 1.

## 6. Dependencies

M01 (chain, delegates), M02 (hours, holidays), M03/M04 (requirements), M08 (alerts), M10 (scores), M16 (timer config), M13 (dashboards).

## 7. Open questions

- Q-09 Final timer values, working hours and holidays: defaults above.
- Q-12 Escalation chain names per branch and when Directors/MD are alerted: default Branch Manager, RM, Zonal Head, GM/VP; MD and Directors see critical items only.
- Q-24 Time limit for sending the rate to the client: default 4 hours / 24 hours.
