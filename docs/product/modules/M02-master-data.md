# M02 - Master data (incl. client master)

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A3, A4 |
| Requirements | R-15, R-20, R-21, R-26, R-32, R-44 (R-19 working hours) |
| Backend module (folder) | masters (approved-list mapping uses supply) |
| Apps | Web Admin Portal (primary), Desktop (client master, lookups), Team and Management (read) |

## 1. Purpose and requirements covered

Matching, rate history and reports are only as good as master data, so masters are designed and loaded first. M02 covers locations, routes, vehicle types, reason codes, working hours and holidays, the client master and the approved-broker-per-route grid, plus the common behaviours of every master (deactivate, history, duplicates, search, export).

| Requirement | How M02 satisfies it |
|---|---|
| R-15 | Approved broker list per route, shown as a grid |
| R-20 | Masters accept Excel import (framework in M15) |
| R-21 | New vendor-route mappings can be added at any time |
| R-26 | Master design is the first workstream; common master features |
| R-32 | Locations with aliases, routes with return route, vehicle types as matching inputs |
| R-44 | Client master under marketing with account owner |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Location master | Cities, PIN, aliases | Y | Y (view) | - | - | - |
| Route master | Origin, destination, stops, return route, distance | Y | Y (view) | - | - | - |
| Vehicle category/type master | Container, open, trailer, tanker | Y | Y (view) | - | - | - |
| Reason codes | By category | Y | - | - | - | - |
| Working hours and holidays | Per branch | Y | - | - | - | - |
| Client master | Clients, contacts, account owner | Y | Y | - | Y (view) | Y (view) |
| Approved broker grid | Route x broker, preferred flag, vehicle types | Y | Y (view) | - | - | - |
| Master import wizard | See M15 | Y | - | - | - | - |
| Change history drawer | Per record | Y | Y | - | - | Y |

Key fields:
- Location: city, district, state, PIN, lat/lng, aliases[] (Bengaluru = Bangalore, Mumbai = Bombay).
- Route: origin_id, dest_id, stops, return_route_id, distance_km.
- Vehicle type: category (CONTAINER/OPEN/TRAILER/TANKER), length_ft, body, axle, capacity_t.
- Client: name, contacts, city, account_owner_id, outstanding (read-only from legacy, Phase 3).
- vendor_routes: vendor_id, route_id or origin/dest region, vehicle_type_ids, approved_branch_id, preferred.

## 3. User stories

### US-M02-01 - Maintain locations with PIN, district, state and aliases
**As a** System administrator, **I want** to maintain locations with PIN, district, state and aliases, **so that** "Bangalore" and "Bengaluru" are one city everywhere.
- Phase: 1 | Requirements: R-26, R-32 | Priority: Must

**Acceptance criteria**
1. **Given** location Bengaluru, **When** the administrator adds alias "Bangalore", **Then** searching either name returns the same location and imports map either spelling to it.
2. **Given** an alias already belongs to another location, **When** saved, **Then** it is rejected with the owning location named.
3. **Given** a location is used by routes or branches, **When** deactivated, **Then** it is blocked until references are moved (no hard delete).
4. **Given** a non-admin user, **When** they try to edit a location, **Then** the edit control is hidden and API returns 403.

**Validations and edge cases:**
- Unique (name, state); PIN is 6 digits; lat/lng optional (filled by M22).
- Alias matching is case-insensitive and trims spaces.

### US-M02-02 - Maintain routes with optional stops and a linked return route
**As a** System administrator, **I want** to define routes with origin, destination, stops and a linked return route, **so that** matching can reach vendors at both ends.
- Phase: 1 | Requirements: R-26, R-32 | Priority: Must

**Acceptance criteria**
1. **Given** a route Mumbai to Delhi, **When** saved, **Then** the system offers to create the reverse route Delhi to Mumbai and links the two as return routes.
2. **Given** origin equals destination, **When** saved, **Then** it is rejected.
3. **Given** a duplicate origin-destination-stops combination, **When** saved, **Then** it is rejected as a duplicate.
4. **Given** the route is saved, **When** distance service is available, **Then** distance_km is filled (M22).

**Validations and edge cases:**
- A route with enquiries or placements cannot be hard deleted.
- Stops are an ordered list of locations, max 5 (Assumed).

### US-M02-03 - Maintain vehicle categories and types
**As a** System administrator, **I want** vehicle categories and types with length, body, axle and capacity, **so that** quotes and matching use consistent vehicle definitions.
- Phase: 1 | Requirements: R-26 | Priority: Must

**Acceptance criteria**
1. **Given** category CONTAINER, **When** the administrator adds type "32 ft container, 3 axle, 20 t", **Then** it is available to enquiries, vendors and own fleet.
2. **Given** a type is mapped to vendors, **When** deactivated, **Then** existing mappings stay but the type is not selectable for new records.
3. **Given** a duplicate (category, length, body, axle, capacity), **When** saved, **Then** rejected.

**Validations and edge cases:**
- Capacity in tonnes with up to 1 decimal; length in feet.

### US-M02-04 - Maintain reason codes
**As a** System administrator, **I want** reason codes for cancel, fail, lost, blacklist and late quote, **so that** closures carry consistent reasons for reports.
- Phase: 1 | Requirements: R-26 | Priority: Must

**Acceptance criteria**
1. **Given** category "Blacklist", **When** the administrator adds reason "No-show after confirmation", **Then** it is selectable in M11 requests.
2. **Given** a reason is in use, **When** deactivated, **Then** history keeps it and new records cannot select it.
3. **Given** the reason list is empty for a category, **When** a user closes a record of that type, **Then** a default "Other" with mandatory remark is used (Assumed).

**Validations and edge cases:**
- Seeded reasons (Recommended): no-show after confirmation, cancellation after confirmation, misleading quotes, driver misconduct, invalid vehicle documents, cargo damage, unreachable, long inactivity, rate not updated, price too high, customer cancelled.
- Reason text available in English and Hindi.

### US-M02-05 - Maintain working hours and holidays per branch
**As a** System administrator, **I want** working hours and holidays per branch, **so that** timers (M07) can pause outside working time.
- Phase: 1 | Requirements: R-26, R-19 | Priority: Should (Recommended)

**Acceptance criteria**
1. **Given** branch Pune with hours 09:00-19:00 Mon-Sat, **When** saved, **Then** M07 timers for that branch respect them.
2. **Given** a holiday on 12-Nov-2026, **When** added for all branches in zone North, **Then** each branch calendar shows it.
3. **Given** a branch has no hours, **When** timers run, **Then** the company default 24x7 for placements and 09:00-19:00 for enquiries is used (Assumed, Q-09).

**Validations and edge cases:**
- End time later than start; overlapping holidays merged.
- Placements always run 24x7 unless configured otherwise (Assumed).

### US-M02-06 - Maintain the client master with account owner
**As a** Marketing executive, **I want** to add and update clients with an account owner, **so that** enquiries, emails and lost business are tied to a client and a person.
- Phase: 1 | Requirements: R-44 | Priority: Must

**Acceptance criteria**
1. **Given** the client form, **When** I enter name, contact, city and select an account owner (marketing executive) and save, **Then** the client is created ACTIVE.
2. **Given** a client with the same name and city exists, **When** saved, **Then** a duplicate warning lists the match and requires confirmation.
3. **Given** I am a Marketing executive, **When** I open clients, **Then** I see my own and my team's clients (scope OWN/TEAM); CMO sees all.
4. **Given** an operations user, **When** they open a client, **Then** client rates and margin are not shown (M12).
5. **Given** Q-16 is unanswered, **When** an enquiry is created, **Then** a client can be selected or typed as a name only (Assumed default: full record preferred).

**Validations and edge cases:**
- Outstanding field is read-only and empty until Phase 3.
- Changing the account owner reassigns open email threads by rule (M18) and is audited.

### US-M02-07 - Maintain the approved broker list per route as a grid
**As a** System administrator, **I want** a grid of routes against approved brokers with vehicle types and a preferred flag, **so that** the pre-decided approved list is shown first when quotes are collected.
- Phase: 1 | Requirements: R-15, R-20, R-21 | Priority: Must

**Acceptance criteria**
1. **Given** route Mumbai to Delhi, **When** the administrator adds 5 brokers with vehicle types and marks 2 preferred, **Then** vendor_routes rows are saved and the quote grid (M06) shows those 5 first.
2. **Given** an Excel file of broker-route mappings, **When** imported via M15, **Then** valid rows are created and invalid rows are returned in an error file.
3. **Given** a broker is SUSPENDED or BLACKLISTED, **When** the grid is viewed, **Then** the row is shown greyed and excluded from matching.
4. **Given** a new broker is added later, **When** mapped and approved, **Then** the mapping is active immediately (R-21).
5. **Given** Q-02 unanswered, **When** a mapping is created, **Then** it is company-wide with an optional approved_branch_id (Assumed).

**Validations and edge cases:**
- Unique (vendor, route, vehicle type); region-level mappings allowed when route is blank.
- A vendor must be ACTIVE to be set preferred.

### US-M02-08 - Deactivate instead of delete, with change history
**As any** master user, **I want** records to be deactivated rather than deleted and every change kept, **so that** history and reports remain correct.
- Phase: 1 | Requirements: R-26 | Priority: Must

**Acceptance criteria**
1. **Given** any master record, **When** I click Deactivate and give a reason, **Then** is_active becomes false and it disappears from pickers but stays in history.
2. **Given** a deactivated record, **When** an authorised user clicks Activate, **Then** it is restored and audited.
3. **Given** the Change history drawer, **When** opened, **Then** it lists who changed which field, old and new value and time.
4. **Given** a user lacks the deactivate permission, **When** the API is called, **Then** 403.

**Validations and edge cases:**
- No hard-delete endpoint exists for masters.
- Deactivation blocked if it would leave live requirements without references.

### US-M02-09 - Duplicate protection
**As the** System, **I want** to prevent duplicates on mobile number, GSTIN, vehicle number and city spelling, **so that** one real thing has one record.
- Phase: 1 | Requirements: R-26 | Priority: Must

**Acceptance criteria**
1. **Given** vendor contact mobile exists, **When** another vendor contact is saved with the same mobile, **Then** it is rejected with a link to the existing record.
2. **Given** vehicle reg_no "MH12AB1234", **When** "mh 12 ab 1234" is saved, **Then** it normalises and is rejected as duplicate.
3. **Given** a city typed as "Bangalor", **When** saved, **Then** the system suggests the nearest existing location rather than creating a new one.
4. **Given** GSTIN already used, **When** saved on another vendor, **Then** rejected unless the user has the override permission and gives a reason (Assumed).

**Validations and edge cases:**
- GSTIN 15-character format; vehicle number pattern validated; mobile 10 digits.

### US-M02-10 - Search, filter, save views and export masters
**As any** master user, **I want** to search, filter, save views and export master lists within my permission, **so that** I can find and share data quickly.
- Phase: 1 | Requirements: R-26 | Priority: Should

**Acceptance criteria**
1. **Given** the vendor list, **When** I type "Nashk", **Then** typo-tolerant search returns Nashik matches.
2. **Given** a filter set, **When** I save it as a view, **Then** it appears in my saved views on any app that shows that list.
3. **Given** I export, **When** the file is generated, **Then** it contains only rows and fields my scope and field groups allow.
4. **Given** an export over 10,000 rows, **When** requested, **Then** it runs as a background job and is delivered as a file (Assumed).

**Validations and edge cases:**
- Exports are audited.

### US-M02-11 - Master design outputs: data dictionary and load order
**As a** System administrator, **I want** a data dictionary and a defined load order for masters, **so that** the first workstream produces masters that match ATOL's data.
- Phase: 1 | Requirements: R-26 | Priority: Must

**Acceptance criteria**
1. **Given** the discovery workshop is complete, **When** masters are signed off, **Then** each master has a documented field list, mandatory flags, source of truth and ATOL owner.
2. **Given** the load order (zones, regions, branches, employees, locations, routes, vehicle types, vendors, owners, vehicles, drivers, own fleet, clients), **When** an import runs out of order, **Then** it fails with "Load X first".
3. **Given** a master field change after sign-off, **When** raised, **Then** it goes through the change request process (M16).

**Validations and edge cases:**
- Each master has one agreed source of truth (platform or existing software).

## 4. Module-level validations and edge cases
- Names trimmed, Unicode (Hindi) accepted in names and aliases.
- Concurrent edits stopped with "changed by another user".
- Master lists page in 50 rows, exports unlimited via job.
- Indian formats for amounts, dates and phone numbers.

## 5. Phase
All stories Phase 1.

## 6. Dependencies
- M01 (branches, employees), M05 (vendors, vehicles), M15 (import), M22 (PIN and distance), M12 (permissions), M14 (history).

## 7. Open questions
- Q-02 approved list per route company-wide or per branch: default company-wide with optional branch.
- Q-16 customers as full records or names only: default full records.
- Q-09 working hours and holidays: default as above.
- Q-10 historical rates: affects M09 not M02.
