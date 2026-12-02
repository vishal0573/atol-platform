# M01 - Organisation, hierarchy levels and zones

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A1 |
| Requirements | R-25, R-28, R-30, R-39, R-40, R-41, R-42, R-43 |
| Backend module (folder) | organisation |
| Apps | Web Admin Portal (configuration); Management app and Desktop (read-only org tree, backup/delegate setting) |

## 1. Purpose and requirements covered

M01 holds the company structure that every other module depends on: zones (East, North, South, West), regions, branches, verticals (Marketing, Operations, Finance), the 9 hierarchy levels, designations, employees, reporting lines, backups and delegates. Levels are data, not code: each can be switched on or off per vertical, and escalation and reporting skip switched-off or vacant levels.

| Requirement | How M01 satisfies it |
|---|---|
| R-25 | Branch master for all 30-38 company branches with code, city, phones, Branch Manager, region, zone |
| R-28 | Reporting line per employee is the source of the escalation chain used by M07 |
| R-30 | Employee has vertical, designation, level and area scope (COMPANY / ZONE / REGION / BRANCH); M12 enforces it |
| R-39 | Configurable hierarchy from MD to working staff |
| R-40 | CMO and CFO at level 3 below Directors, each heading a vertical |
| R-41 | Zones with Zonal Operational Heads; branch to region to zone roll-up |
| R-42 | Marketing reports to Directors/head office; marketing VP-RM levels built but off |
| R-43 | Any level can be switched off per vertical; vacant or off levels are skipped |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Zones and regions | CRUD zones, regions, heads, zone-region-branch mapping | Y | - | - | - | - |
| Branch master | CRUD branches | Y | - | - | - | - |
| Verticals and levels | View/edit 9 levels, enable per vertical, rename | Y | - | - | - | - |
| Designations | Map designations to levels | Y | - | - | - | - |
| Employee form and list | Create, edit, transfer, exit employees | Y | - | - | - | - |
| Reporting line editor | Set manager, backup, delegate | Y | Y | - | - | Y |
| Organisation tree | Tree with vacancy markers | Y | - | - | - | Y |
| Escalation chain preview | Show resolved chain for a branch | Y | - | - | - | - |
| Leave and delegate | BM sets backup and delegate period | Y | Y | - | Y | Y |

Key fields:
- Branch: code (unique), name, city_id, address, phones, working_hours, Branch Manager, operations staff, backup, region_id, zone_id, locations covered.
- Employee: name, mobile (unique), email, vertical_id, designation_id, level (derived), scope_type, scope_id, manager_id, backup_id, delegate_id, language, status (ACTIVE / ON_LEAVE / EXITED).
- Level: rank 1-9, name, is_enabled per vertical.

## 3. User stories

### US-M01-01 - Manage zones and regions with their heads
**As a** System administrator, **I want** to create zones (East, North, South, West) and regions and name a Zonal Head per zone and a Regional Manager per region, **so that** branches roll up automatically to region and zone.
- Phase: 1 | Requirements: R-25, R-41 | Priority: Must

**Acceptance criteria**
1. **Given** no zones exist, **When** the administrator creates zone "East" with code and Zonal Head, **Then** the zone is saved ACTIVE and appears in zone pickers.
2. **Given** a region with 5 branches, **When** the administrator moves the region to another zone, **Then** all 5 branches roll up to the new zone and the change is written to audit_log.
3. **Given** a zone has active regions, **When** the administrator tries to deactivate the zone, **Then** the system blocks it with "Move or deactivate its regions first".
4. **Given** a user without the organisation.manage permission, **When** they open Zones and regions, **Then** the screen is not shown and the API returns 403.

**Validations and edge cases:**
- Zone code and region code are unique; names are unique within parent.
- The head must be an ACTIVE employee in the Operations vertical (Assumed); may be left vacant, shown as "Vacant".
- No hard delete; only deactivate.

### US-M01-02 - Manage the branch master (30-38 branches)
**As a** System administrator, **I want** to add and edit every ATOL branch with its manager, staff and coverage, **so that** requirements and escalations reach the right people.
- Phase: 1 | Requirements: R-25 | Priority: Must

**Acceptance criteria**
1. **Given** the branch form, **When** the administrator enters code, name, city, address, phone, region and saves, **Then** the branch is created with is_active true and the zone is derived from the region.
2. **Given** a branch code already exists, **When** the administrator saves a new branch with the same code, **Then** the save is rejected with "Branch code already in use".
3. **Given** a branch with open tasks, **When** the administrator deactivates it, **Then** the system requires choosing a receiving branch and reassigns open tasks (see M07) before deactivation.
4. **Given** a branch has no Branch Manager, **When** it is saved, **Then** it is saved with a "No Branch Manager" warning and escalations skip level 8 for that branch (US-M01-07).

**Validations and edge cases:**
- Phones in Indian format (10 digits or STD landline); at least one phone is mandatory.
- Branch belongs to exactly one region and one zone.
- "Locations covered" must reference existing locations (M02).
- Third-party agents are not branches; only company branches are allowed.

### US-M01-03 - Define verticals and the 9 hierarchy levels
**As a** System administrator, **I want** the 9 levels (1 MD, 2 Director, 3 CMO/CFO/COO, 4 VP, 5 GM, 6 Zonal Head, 7 RM, 8 Branch Manager, 9 staff) and the verticals Marketing, Operations and Finance set up, **so that** ATOL's structure is mirrored exactly.
- Phase: 1 | Requirements: R-39, R-40 | Priority: Must

**Acceptance criteria**
1. **Given** a fresh installation, **When** seed data is loaded, **Then** the 9 levels and 3 verticals exist with the go-live enable matrix: Operations levels 1-9 on; Marketing levels 1-3 and 9 on, 4-8 off; Finance levels 1-3 and 9 on; COO off.
2. **Given** the Levels screen, **When** the administrator views it, **Then** each level shows rank, name and an enabled toggle per vertical.
3. **Given** a user holds the MD level, **When** the administrator tries to delete level 1, **Then** deletion is not available; levels can only be renamed, disabled or added.
4. **Given** CMO and CFO at level 3, **When** the org tree is shown, **Then** each appears under Directors heading its own vertical.

**Validations and edge cases:**
- Ranks 1-9 are fixed; an added level must take a free rank between existing ones (e.g. 5.5 stored as order index) (Assumed).
- Level names can be changed without code changes.
- Seed data is idempotent.

### US-M01-04 - Map designations to levels, rename or add levels
**As a** System administrator, **I want** to map job titles (designations) to levels and rename or add levels later, **so that** ATOL's real titles fit the structure.
- Phase: 1 | Requirements: R-39, R-40 | Priority: Must

**Acceptance criteria**
1. **Given** designation "Traffic Executive", **When** the administrator maps it to level 9 in the Operations vertical, **Then** employees with that designation derive level 9.
2. **Given** employees hold a designation, **When** the administrator remaps it to another level, **Then** the system shows the affected employee count and requires confirmation, then updates derived levels and audits it.
3. **Given** a new level "Head of Operations" is added at rank 3 for Operations, **When** saved, **Then** it is disabled by default until switched on (US-M01-06).
4. **Given** a designation is in use, **When** the administrator tries to delete it, **Then** only deactivate is allowed.

**Validations and edge cases:**
- A designation belongs to one vertical and one level.
- Duplicate designation names within a vertical are rejected.

### US-M01-05 - Create an employee with vertical, designation, area scope and reporting manager
**As a** System administrator, **I want** to create an employee with vertical, designation, area (company, zone, region or branch) and one reporting manager, **so that** their data scope and escalation chain are known.
- Phase: 1 | Requirements: R-30, R-39, R-41 | Priority: Must

**Acceptance criteria**
1. **Given** the employee form, **When** the administrator enters name, mobile, vertical, designation, scope type BRANCH with branch, manager and saves, **Then** the employee is created ACTIVE, level is derived from the designation and an invitation (password setup link or OTP) is sent.
2. **Given** a mobile number already used by another employee or vendor contact, **When** the form is saved, **Then** it is rejected with "Mobile already registered".
3. **Given** scope type REGION is chosen, **When** the region field is empty, **Then** save is blocked with a field error.
4. **Given** the chosen manager would create a loop (manager reports to the employee), **When** saved, **Then** the system rejects with "Reporting loop detected".
5. **Given** the manager is at a lower level than the employee, **When** saved, **Then** a warning is shown and the administrator must confirm (Assumed).

**Validations and edge cases:**
- Exactly one manager per employee except MD (none).
- Scope: MD/Director/CMO/CFO COMPANY; VP vertical (scope COMPANY filtered by vertical); GM ZONE (assigned zones); Zonal Head ZONE; RM REGION; BM and staff BRANCH.
- Language defaults to English; user can change it (US-M21-17).

### US-M01-06 - Switch a level on or off per vertical
**As a** System administrator, **I want** to switch any level off for a vertical (for example Marketing VP to RM), **so that** the structure matches reality today and can grow later.
- Phase: 1 | Requirements: R-43 | Priority: Must

**Acceptance criteria**
1. **Given** Marketing level 5 is off, **When** the administrator switches it on, **Then** employees can be assigned that level in Marketing and it appears in the org tree and escalation chains from that moment.
2. **Given** employees are assigned to a level, **When** the administrator switches it off, **Then** the system lists them and requires them to be re-pointed (managers re-assigned) before the toggle takes effect.
3. **Given** a level is switched off, **When** an employee form is opened for that vertical, **Then** the level's designations are not selectable.
4. **Given** the toggle is changed, **When** saved, **Then** the escalation chain preview (US-M01-08) reflects it immediately and the change is audited.

**Validations and edge cases:**
- Levels 1 and 2 cannot be switched off for any vertical.
- Switching off does not delete history; past escalations keep their original levels.

### US-M01-07 - Skip switched-off or vacant levels when computing chains
**As the** System, **I want** to skip switched-off levels and vacant posts when building reporting and escalation chains, **so that** alerts always reach a real person.
- Phase: 1 | Requirements: R-28, R-43 | Priority: Must

**Acceptance criteria**
1. **Given** the Branch Manager's manager is an RM post that is vacant, **When** the chain is resolved, **Then** the next filled level (Zonal Head) is used as the next step.
2. **Given** level 4 (VP) is off for Marketing, **When** a Marketing escalation resolves, **Then** it goes from level 3 or 5 directly to the next enabled level.
3. **Given** every level above a person is vacant or off, **When** the chain is resolved, **Then** it ends at the Director level and MD, never empty.
4. **Given** a person on leave with a delegate, **When** the chain is resolved, **Then** the delegate is used for that step (US-M01-10).

**Validations and edge cases:**
- Resolution is computed at escalation time, not cached longer than 5 minutes (Assumed).
- The skipped step is recorded on the escalation record ("L2 skipped: vacant").

### US-M01-08 - Resolve the escalation chain for any branch
**As the** System, **I want** to derive the escalation chain for a branch from its actual reporting lines, **so that** M07 escalates to the right person at each step.
- Phase: 1 | Requirements: R-28, R-39, R-41 | Priority: Must

**Acceptance criteria**
1. **Given** a branch with executive, backup, BM, RM, Zonal Head, GM, **When** the chain is requested, **Then** it returns the ordered list: executive plus backup, BM, RM, Zonal Head, GM or VP, Directors, MD.
2. **Given** the administrator opens Escalation chain preview for a branch, **When** the page loads, **Then** each step shows person, level, phone and whether skipped.
3. **Given** the chain differs by vertical, **When** requested for Marketing, **Then** Marketing's reporting line (Directors/head office) is used.
4. **Given** an unauthorised caller, **When** the chain API is invoked, **Then** only system services and administrators may call it; others get 403.

**Validations and edge cases:**
- A branch with no Zonal Head but a GM goes executive, BM, RM, GM.
- Q-12 and Q-19 decide the real branch chains; defaults are used until answered.

### US-M01-09 - Configure marketing reporting, with VP to RM marketing levels ready but off
**As a** System administrator, **I want** marketing executives to report directly to Directors or head office today while marketing levels 4-8 stay built but switched off, **so that** ATOL can switch them on without a release.
- Phase: 1 | Requirements: R-42 | Priority: Must

**Acceptance criteria**
1. **Given** go-live seed, **When** a marketing executive is created, **Then** the manager picker lists Directors, CMO and head office users only.
2. **Given** Marketing level 8 (Branch Manager) is later switched on, **When** executives are re-pointed, **Then** reporting and escalation use the new levels with no code change.
3. **Given** a marketing executive's escalation, **When** triggered, **Then** it goes to CMO then Director then MD.

**Validations and edge cases:**
- Marketing employees do not belong to operations branches' region scope unless mapped (Assumed).

### US-M01-10 - Set a backup executive and a leave delegate
**As a** Branch Manager, **I want** to set a backup executive and a delegate with dates for anyone on leave, **so that** work does not stop when someone is absent.
- Phase: 1 | Requirements: R-28 | Priority: Must

**Acceptance criteria**
1. **Given** an executive is on leave 03-Dec to 06-Dec, **When** the BM sets the delegate with those dates, **Then** tasks assigned to the executive in that window go to the delegate and the executive's status shows ON_LEAVE.
2. **Given** the delegate end date passes, **When** the next scheduler run occurs, **Then** routing reverts and open tasks stay with the delegate unless reassigned.
3. **Given** a BM tries to set a delegate outside their branch, **When** saved, **Then** it is rejected unless the delegate is mapped to that branch (US-M01-12).
4. **Given** a backup is the same person as the executive, **When** saved, **Then** it is rejected.

**Validations and edge cases:**
- Overlapping delegate periods for one person are rejected.
- Delegate inherits only task handling, not the leaver's confidential field groups (Assumed).

### US-M01-11 - Transfer, promote or exit an employee and reassign open work
**As a** System administrator, **I want** transfers, promotions and exits to reassign open work and keep history, **so that** nothing is orphaned.
- Phase: 1 | Requirements: R-39 | Priority: Must

**Acceptance criteria**
1. **Given** an employee with 4 open tasks and 2 open enquiries, **When** the administrator marks them EXITED, **Then** the system prompts for a receiving user, reassigns the 6 items, ends all sessions and devices (M12) and keeps the original owner in history.
2. **Given** an employee is transferred to another branch, **When** saved, **Then** scope updates from the effective date and open tasks of the old branch are reassigned.
3. **Given** a manager exits, **When** saved, **Then** direct reports must be re-pointed to a new manager before the exit completes.
4. **Given** reassignment is done, **When** viewing the record, **Then** the timeline shows "Reassigned from A to B by C" and escalations continue.

**Validations and edge cases:**
- Exited employee's mobile cannot be reused for 90 days (Assumed).
- Historical reports still show the exited name.

### US-M01-12 - Map a staff member to more than one branch
**As a** System administrator, **I want** a staff member to cover more than one branch, **so that** shared staff see and act on both branches' work.
- Phase: 1 | Requirements: R-30 | Priority: Should (Recommended)

**Acceptance criteria**
1. **Given** a user mapped to branches Pune and Nashik, **When** they open My tasks, **Then** tasks of both branches appear.
2. **Given** a user mapped to two branches, **When** reports are scoped, **Then** only those two branches are visible.
3. **Given** the secondary branch mapping is removed, **When** saved, **Then** open tasks of that branch are reassigned (US-M01-11 rule).

**Validations and edge cases:**
- One branch is primary and is used for scoring.

### US-M01-13 - View the organisation tree and who is vacant
**As a** Managing Director, **I want** to see the organisation tree with vacant posts marked, **so that** I know where escalation might skip.
- Phase: 1 | Requirements: R-39 | Priority: Should

**Acceptance criteria**
1. **Given** the tree, **When** opened, **Then** it shows company, zones, regions, branches, and people at each level with vacant posts flagged.
2. **Given** a Zonal Head post is vacant, **When** the tree is rendered, **Then** the zone node shows "Vacant" in amber.
3. **Given** a user with BRANCH scope, **When** they open the tree, **Then** only their branch subtree shows.

**Validations and edge cases:**
- Large tree loads lazily by node.

## 4. Module-level validations and edge cases
- Mobile numbers unique across employees and vendor contacts.
- Reporting loops rejected; maximum depth 9.
- All changes audited with before/after (M14).
- No hard deletes; deactivation requires dependency check.
- Two administrators editing the same record: second save stopped with "changed by another user".

## 5. Phase
All stories Phase 1.

## 6. Dependencies
- M02 (locations for branch cities), M12 (roles and scope enforcement), M07 (consumes chain), M14 (audit), M15 (Excel import of employees).

## 7. Open questions
- Q-12 escalation chain and names per branch: default chain from reporting lines.
- Q-19 Zonal Head between GM and RM, zone-region-branch mapping: default GM > Zonal Head > RM > BM.
- Q-20 COO post: default COO level present but off.
