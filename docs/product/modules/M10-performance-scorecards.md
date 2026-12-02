# M10 - Performance scorecards

| Item | Value |
|---|---|
| Phase | Phase 1: US-M10-06, US-M10-10 (inactive flag, basic broker metrics). Phase 2: all other stories |
| Annexure A | A20 (Phase 2) |
| Requirements | R-29, R-31 |
| Backend module (folder) | scorecards |
| Apps | Web, Desktop, Team, Management, Partner (own score only, US-M21-05) |

## 1. Purpose and requirements covered

The system, not a phone argument, shows how responsive each employee, branch and broker is. Scorecards are available by day, week, month or custom period, rolled up through the hierarchy, and feed the inactive-broker review.

| Requirement | How this module satisfies it |
|---|---|
| R-29 | Employee, branch and broker scorecards, league tables, nightly recompute |
| R-31 | Inactive-broker flag after a configured period; review leads to keep, suspend or blacklist (M11) |

Measures (from the blueprint): requirements handled/received; acknowledgement and response time; brokers contacted per requirement; quote collection rate (requirements with 3+ quotes); quoted % and ignored % (broker); placement success and failed placements; cancelled after confirmation (broker); SLA breaches and escalations; rate against benchmark; enquiries converted/lost (marketing); app or phone-only and last activity (broker).

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Employee scorecard | Measures per employee and period | Y | Y | - | Y | Y |
| Branch scorecard | Measures per branch with trend | Y | Y | - | - | Y |
| Broker scorecard | Response, quoted %, reliability | Y | Y | - | Y | Y |
| League table | Ranking rolled up to region, zone, vertical | Y | - | - | - | Y |
| Inactive broker review | List with keep/suspend/blacklist actions | Y | Y | - | - | Y |
| Score configuration | Measures and weights | Y | - | - | - | - |
| My score (Partner) | Own score and rank | - | - | Y | - | - |

Key fields: period selector, entity, each measure with count beside percentage, score (0 to 100), trend arrow, rank.

## 3. User stories

### US-M10-01 - View an employee scorecard
**As a** Regional Manager, **I want** a scorecard for each employee in my region, **so that** I can see who is responsive and who is not.
- Phase: 2 | Requirements: R-29 | Priority: Must

**Acceptance criteria**
1. **Given** an operations executive handled 120 tasks in November, **When** I open the scorecard for November, **Then** I see tasks handled, median acknowledgement time, brokers contacted per requirement, 3+ quote rate, placement success, SLA breaches and escalations, each with counts beside percentages.
2. **Given** I select a custom period, **When** applied, **Then** all measures recompute for that range.
3. **Given** an employee outside my region, **When** I search, **Then** they do not appear (data scope).
4. **Given** a marketing executive, **When** viewed, **Then** enquiries converted/lost and rate-sent-to-client timeliness are included.

**Validations and edge cases:**
- Employees mapped to several branches are scored on all their branches combined.
- An employee with fewer than 10 tasks shows "low volume".

### US-M10-02 - View a branch scorecard
**As a** Zonal Head, **I want** a scorecard per branch in my zone, **so that** I can compare branches.
- Phase: 2 | Requirements: R-29 | Priority: Must

**Acceptance criteria**
1. **Given** my zone has 9 branches, **When** I open the Branch scorecards, **Then** each branch shows requirements received, acknowledgement time, brokers contacted, 3+ quote rate, placement success, SLA breaches and a score.
2. **Given** I click a branch, **When** opened, **Then** its employees' scores are listed beneath.
3. **Given** a branch outside my zone, **When** requested by URL, **Then** access is denied.
4. **Given** a branch has no activity in the period, **When** displayed, **Then** it shows "No activity" and is not ranked.

**Validations and edge cases:**
- Other-branch performance visibility for Operations staff is "own only" (confidential matrix).

### US-M10-03 - View a broker scorecard
**As a** Marketing executive, **I want** a scorecard for any broker or owner, **so that** I choose reliable vendors.
- Phase: 2 | Requirements: R-29 | Priority: Must

**Acceptance criteria**
1. **Given** a broker received 80 requirements, quoted on 50 and ignored 30, **When** I open the scorecard, **Then** quoted % = 62.5 and ignored % = 37.5 with counts.
2. **Given** the broker has placements, **When** viewed, **Then** placement success, cancelled-after-confirmation count, rate vs benchmark, app or phone-only and last activity show.
3. **Given** I am a Partner, **When** I request another vendor's scorecard, **Then** access is denied; I see only my own score.
4. **Given** a broker is BLACKLISTED, **When** viewed, **Then** a banner shows the blacklist reason (M11).

**Validations and edge cases:**
- Broker-cum-owner is scored as one vendor.

### US-M10-04 - Exclude paused time, holidays and reassigned periods
**As the** System, **I want** scores to exclude unfair time, **so that** people are not penalised for clock pauses, holidays or work reassigned away.
- Phase: 2 | Requirements: R-29 | Priority: Must

**Acceptance criteria**
1. **Given** a task was paused for 2 hours with a reason, **When** acknowledgement or response time is computed, **Then** the 2 hours are subtracted.
2. **Given** a branch holiday or non-working hours (M02), **When** timers ran across them, **Then** that time is excluded.
3. **Given** a task was reassigned at 11:00, **When** scoring, **Then** the original owner is scored only until 11:00 and the new owner from 11:00.
4. **Given** the scorecard, **When** shown, **Then** paused and excluded time is displayed in a footnote.

**Validations and edge cases:**
- Manual escalations raised by the user count as help requests, not as breaches (Assumed).

### US-M10-05 - View league tables rolled up to region, zone and vertical
**As a** General Manager, **I want** league tables, **so that** I can see best and weakest areas.
- Phase: 2 | Requirements: R-29 | Priority: Should

**Acceptance criteria**
1. **Given** my assigned zones, **When** I open the League table, **Then** regions and branches rank by score with drill-down.
2. **Given** I am MD or Director, **When** I open it, **Then** I see the full company table across zones and verticals.
3. **Given** a Branch Manager, **When** opening, **Then** they see only their own branch rank among peers anonymised (Assumed).
4. **Given** ties, **When** ranked, **Then** order uses higher volume first.

**Validations and edge cases:**
- Branches with no activity are listed unranked.

### US-M10-06 - Flag inactive brokers after a configured period
**As the** System, **I want** brokers with no activity flagged, **so that** inactive vendors stop receiving requirements and are reviewed.
- Phase: 1 | Requirements: R-31 | Priority: Must

**Acceptance criteria**
1. **Given** the inactivity period is 6 months (default, configurable in M16), **When** a vendor has had no quote and no vehicle in that time, **Then** the nightly job sets the vendor to INACTIVE and creates a review item.
2. **Given** a vendor is INACTIVE, **When** matching runs, **Then** it is excluded (M05).
3. **Given** an INACTIVE vendor submits a quote or is assigned an allocation by an authorised user, **When** saved, **Then** the vendor returns to ACTIVE and the review item is closed.
4. **Given** a vendor is SUSPENDED or BLACKLISTED, **When** the job runs, **Then** its status is not changed.

**Validations and edge cases:**
- New vendors are measured from activation date, not creation date.

### US-M10-07 - Review an inactive broker
**As a** Branch Manager, **I want** to review each inactive broker and decide to keep, suspend or blacklist, **so that** the list stays clean.
- Phase: 2 | Requirements: R-31 | Priority: Should

**Acceptance criteria**
1. **Given** the review queue, **When** I open an item, **Then** I see last activity, quotes, placements, score and linked branches.
2. **Given** I choose Keep, **When** confirmed with a reason, **Then** the vendor returns to ACTIVE and the timer resets.
3. **Given** I choose Suspend or Blacklist, **When** confirmed, **Then** a request is created in M11 (US-M11-07 or US-M11-01) with the data prefilled.
4. **Given** no action within 30 days, **When** the reminder fires, **Then** my RM is notified (Assumed).

**Validations and edge cases:**
- Reason is mandatory for every decision.

### US-M10-08 - Recompute scores nightly and on demand
**As the** System, **I want** scorecards recomputed nightly with an on-demand refresh, **so that** figures are current without slowing screens.
- Phase: 2 | Requirements: R-29 | Priority: Must

**Acceptance criteria**
1. **Given** 02:00 daily, **When** the job runs, **Then** score snapshots for the previous day, week and month are written to `scorecards`.
2. **Given** a user presses Refresh, **When** requested, **Then** only that entity's score recomputes within 10 seconds and the screen shows the "as of" time.
3. **Given** the job fails, **When** detected, **Then** the administrator is alerted and the last good snapshot stays visible.

**Validations and edge cases:**
- Refresh is rate limited to once per minute per user.

### US-M10-09 - Configure score measures and weights
**As a** System administrator, **I want** to choose measures and weights, **so that** the score reflects ATOL's priorities.
- Phase: 2 | Requirements: R-29 | Priority: Could

**Acceptance criteria**
1. **Given** the configuration screen, **When** I set weights, **Then** they must total 100% or the form blocks saving.
2. **Given** a saved change, **When** applied, **Then** it is audited and takes effect at the next recompute; history is not rewritten.
3. **Given** a non-administrator, **When** opening, **Then** access is denied.

**Validations and edge cases:**
- Default weights are equal across selected measures (Assumed).

### US-M10-10 - Compute basic broker metrics for matching and vendor finder
**As the** System, **I want** basic response and quote metrics maintained from Phase 1, **so that** the vendor finder (M20) and matching have a reliability figure.
- Phase: 1 | Requirements: R-29 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor received requirements, **When** the day closes, **Then** response speed, quoted %, backed-out count and on-time placement are stored.
2. **Given** the vendor finder asks for reliability, **When** called, **Then** the stored metrics return.
3. **Given** a vendor with no history, **When** requested, **Then** reliability shows "New".

**Validations and edge cases:**
- Only counts and percentages; no ranking or league tables in Phase 1.

## 4. Module-level validations and edge cases
- Counts are always shown beside percentages.
- Scores are visible only inside the viewer's data scope.
- A deactivated employee keeps historical scores.
- Scorecards never show confidential commercial fields to roles lacking them.

## 5. Phase
Phase 1: inactive flag and basic metrics. Phase 2: full scorecards, league tables, review workflow and configuration.

## 6. Dependencies
M01 (hierarchy), M05 (vendor lifecycle), M06, M07 (tasks, timers), M09 (rate against benchmark), M11 (blacklist), M12 (scope), M13, M16, M20, M21.

## 7. Open questions
- Q-09: working hours and holidays affect score exclusions; defaults used until answered.
- Q-12: roll-up chains for league tables depend on the confirmed hierarchy.
