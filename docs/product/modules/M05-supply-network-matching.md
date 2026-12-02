# M05 - Supply network (own fleet, owners, brokers) and matching

| Item | Value |
|---|---|
| Phase | 1 (all 15 stories) |
| Annexure A | A3, A7 |
| Requirements | R-15, R-20, R-21, R-27, R-32, R-45, R-46, R-47, R-53 |
| Backend module (folder) | supply |
| Apps | Web, Desktop, Partner, Team, Management |

## 1. Purpose and requirements covered

ATOL places vehicles from four sources: own fleet, lorry owners, lorry brokers and broker-cum-owners. This module holds the vendor, vehicle, driver and own-fleet records and runs the matching engine that decides who hears about each requirement. Matching reaches vendors at both ends of a route and on the return route, never the whole vendor list.

| Requirement | How this module satisfies it |
|---|---|
| R-15 | Approved list per route is shown first in the recipient list and grid |
| R-20 | Bulk onboarding of vendors from Excel (via M15) with WhatsApp invitation |
| R-21 | New vendors added any time, pending Branch Manager approval |
| R-27 | Any authorised user in any branch sees eligible vendors with names and numbers for a live requirement |
| R-32 | Matching by route, vehicle type, both route ends and return route |
| R-45 | Brokers and owners are separate vendor types; owners link to brokers |
| R-46 | Broker-cum-owner type; direct and via-broker placement |
| R-47 | Own fleet is a vehicle source, offered first |
| R-53 | Source recorded on every allocation for share-by-source reports |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Vendor list and detail | Search, view, edit vendors, status, contacts, routes | Y | Y | - | Y | Y |
| Vendor onboarding form | Add vendor, contacts, routes, vehicle types | Y | Y | - | Y | - |
| Owner-broker links | Link owners to brokers | Y | Y | - | - | - |
| Vehicles and drivers | Registry of vehicles and drivers | Y | Y | - | Y | - |
| Own-fleet board | Availability of company vehicles | Y | Y | - | Y | Y |
| Recipient review | Final matched list before posting | Y | Y | - | Y | - |
| Eligible vendors panel | Names and numbers for a live requirement | Y | Y | - | Y | Y |
| Vendor approval queue | Approve new vendors | Y | Y | - | - | Y |
| My vehicles (owner) | Own vehicles and availability | - | - | Y | - | - |
| Bulk onboarding | Invitation status after import | Y | - | - | - | - |

Key fields: vendor (type, firm, GST/PAN optional, base location, app status, preferred language, score, status); contact (name, mobile, WhatsApp, is_primary); vehicle (reg_no unique, type, owner vendor or own fleet, home branch); driver (name, mobile, licence); own_fleet_status (AVAILABLE, ON_TRIP, MAINTENANCE).

## 3. User stories

### US-M05-01 - Maintain vendors of three types
**As a** System administrator, **I want** to create and edit lorry brokers, lorry owners and broker-cum-owners with contacts, base location, language and route mapping, **so that** every supplier is known to the platform with the right type.
- Phase: 1 | Requirements: R-45, R-46 | Priority: Must

**Acceptance criteria**
1. **Given** I open the vendor onboarding form, **When** I save a vendor with type BROKER_OWNER, firm name, one primary contact with a valid 10-digit mobile and a base location, **Then** a vendors row is created with status PENDING_APPROVAL and the contact is stored in vendor_contacts with is_primary true.
2. **Given** a vendor with mobile 98xxxxxx01 already exists, **When** I save another vendor with the same primary mobile, **Then** the save is rejected with "This mobile number already belongs to <firm>".
3. **Given** a vendor is in use on past quotes, **When** I try to delete it, **Then** no delete option exists; only deactivate (INACTIVE) is offered.
4. **Given** I am a Marketing executive, **When** I open the vendor list, **Then** I can view vendors but the Edit button is absent.

**Validations and edge cases:**
- Mobile: 10 digits, Indian format; at least one contact required; WhatsApp number defaults to mobile.
- GSTIN and PAN optional, validated by format when entered; GSTIN unique.
- Preferred language Hindi or English (default Hindi (Assumed)).
- A vendor may have several contacts; only one primary.

### US-M05-02 - Link lorry owners to their brokers
**As a** System administrator, **I want** to link an owner to one or more brokers, **so that** the platform knows who supplies which vehicle and can record the owner when a broker's vehicle is allocated.
- Phase: 1 | Requirements: R-45 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor of type OWNER and a vendor of type BROKER, **When** I create an owner_broker_links row, **Then** the owner shows the broker on its detail page and the broker lists the owner.
2. **Given** an owner is already linked to Broker A, **When** I link the same owner to Broker B, **Then** the link is accepted (many-to-many (Assumed), Q-22) and both links are shown.
3. **Given** I try to link a BROKER to a BROKER, **When** I save, **Then** it is rejected: "Only an owner or broker-cum-owner can be linked to a broker".
4. **Given** a linked broker is blacklisted, **When** I view the owner, **Then** the owner stays ACTIVE and a warning shows "Linked broker is blacklisted".

**Validations and edge cases:**
- Duplicate link rejected; removing a link is soft (is_active false) with history.
- Whether ATOL may contact an owner directly when the owner normally comes via a broker is Q-22; default: allowed, owner appears in matching as an owner.

### US-M05-03 - Maintain vehicles and drivers
**As an** Operations executive, **I want** to record vehicles and drivers against owners, **so that** allocation lines can pick valid, non-blacklisted vehicles quickly.
- Phase: 1 | Requirements: R-45 | Priority: Must

**Acceptance criteria**
1. **Given** an owner vendor, **When** I add a vehicle with registration "MH04AB1234", type "32 ft container" and save, **Then** the vehicle is stored with owner_vendor_id and reg_no normalised to upper case without spaces.
2. **Given** reg_no "MH04AB1234" exists, **When** I add it again, **Then** save is rejected as duplicate and a link to the existing vehicle is shown.
3. **Given** a driver is added with name, mobile and licence number, **When** the licence expiry is within 30 days, **Then** a warning badge shows (Assumed).
4. **Given** a vehicle is blacklisted, **When** I open its record, **Then** a red "Blacklisted" banner shows with reason and I cannot mark it available.

**Validations and edge cases:**
- reg_no format check for Indian plates; allow temporary-permit format with a warning.
- Driver mobile 10 digits; licence optional at creation but mandatory before first allocation (Assumed).
- Operations executive edits only vehicles of vendors in their branch scope.

### US-M05-04 - Maintain own-fleet vehicles, drivers and availability
**As an** Operations executive, **I want** to keep ATOL's own vehicles and drivers with their availability current, **so that** they can be offered first when a suitable vehicle is free.
- Phase: 1 | Requirements: R-47 | Priority: Must

**Acceptance criteria**
1. **Given** an own-fleet vehicle with home branch Mumbai, **When** I set status AVAILABLE with location Mumbai, **Then** own_fleet_status is updated with time and my user, and it appears on the Own-fleet board.
2. **Given** a vehicle is ON_TRIP, **When** a placement is matched, **Then** it is not offered.
3. **Given** a vehicle is marked MAINTENANCE, **When** an executive from another branch tries to allocate it, **Then** the action is refused with "Vehicle under maintenance".
4. **Given** status has not been updated for 24 hours (Assumed), **When** the board loads, **Then** a "stale" indicator is shown beside the vehicle.

**Validations and edge cases:**
- Own fleet is not a login; only staff update it.
- Who updates availability and how many vehicles exist: Q-21.
- Own-fleet vehicles use an internal rate and are not part of vendor quotes.

### US-M05-05 - Match eligible vendors by route, vehicle type and both ends
**As the** System, **I want** to select eligible vendors for each requirement by route, vehicle type and route ends, **so that** only relevant vendors are contacted.
- Phase: 1 | Requirements: R-32 | Priority: Must

**Acceptance criteria**
1. **Given** a placement Mumbai to Delhi for a 32 ft container, **When** matching runs, **Then** the result includes active vendors mapped (vendor_routes) to the route, to the origin region, or to the destination region and serving that vehicle type.
2. **Given** a requirement type is CONTRACT or RFQ, **When** matching is requested for vendors, **Then** the engine returns an empty vendor list and logs "Type not distributed to brokers" (see M03).
3. **Given** a vendor is SUSPENDED, BLACKLISTED, INACTIVE, or opted out, **When** matching runs, **Then** the vendor is excluded.
4. **Given** the optional recipient limit is 50, **When** 80 vendors qualify, **Then** the top 50 by approved-list flag, then score, are returned and the remainder is listed as "not included".

**Validations and edge cases:**
- Result computed in under 2 seconds (posting SLA).
- Each result row records the reason for inclusion (route, region, return route, approved list).
- Q-02 and Q-03 govern whether non-approved vendors on the route are included; default: included after approved vendors.

### US-M05-06 - Offer own-fleet vehicles first
**As the** System, **I want** to check for a suitable free own-fleet vehicle before going outside, **so that** company vehicles are used first when available.
- Phase: 1 | Requirements: R-47 | Priority: Must

**Acceptance criteria**
1. **Given** a placement for a 32 ft container from Mumbai and an own-fleet 32 ft container AVAILABLE in Mumbai, **When** the placement is posted, **Then** a task "Own-fleet vehicle available" is created for the assigned Operations executive before vendor messages go out, and vendor distribution still proceeds in parallel (default, Assumed, Q-21).
2. **Given** the setting "own fleet first, hold vendors" is on, **When** the placement is posted, **Then** vendor messages are delayed until the executive declines or 10 minutes pass.
3. **Given** no own-fleet vehicle matches the type and origin, **When** posting, **Then** no own-fleet task is created.
4. **Given** the executive accepts the own-fleet offer, **When** they allocate it, **Then** see US-M04-12.

**Validations and edge cases:**
- Setting configurable in M16; "always offered before brokers" is Q-21.
- Only vehicles within a configurable radius or same region of origin qualify (Assumed: same region).

### US-M05-07 - Include return-route vendors
**As the** System, **I want** to include vendors who serve the reverse of the route, **so that** cheaper return vehicles are reached.
- Phase: 1 | Requirements: R-32 | Priority: Must

**Acceptance criteria**
1. **Given** a route Mumbai to Delhi with linked return route Delhi to Mumbai, **When** matching runs, **Then** vendors mapped to Delhi to Mumbai are included and tagged "Return route".
2. **Given** no return route is linked, **When** matching runs, **Then** the engine derives the reverse by swapping origin and destination (Assumed).
3. **Given** a return-vehicle branch is mapped to the route, **When** the requirement is a placement, **Then** that branch receives it (see M04).
4. **Given** a vendor appears via both route and return route, **When** results are shown, **Then** the vendor appears once with both tags.

**Validations and edge cases:**
- De-duplicate by vendor_id.
- Return-tagged vendors are shown after direct-route vendors within the same priority.

### US-M05-08 - Review and edit the recipient list before posting
**As a** Marketing executive, **I want** to see the final matched list and add or remove vendors, **so that** I control who is contacted.
- Phase: 1 | Requirements: R-15, R-32 | Priority: Must

**Acceptance criteria**
1. **Given** I click Review recipients on a draft, **When** the screen opens, **Then** I see approved-list vendors first, with type, base city, app or phone-only, score and match reason.
2. **Given** I remove a vendor, **When** I post, **Then** no message is sent to that vendor and the removal is audited.
3. **Given** I add a vendor outside the match, **When** I search by name or mobile and select it, **Then** it is added tagged "Manually added".
4. **Given** I try to add a BLACKLISTED vendor, **When** I select it, **Then** it is refused with the blacklist reason.
5. **Given** the requirement is CONTRACT, **When** I open the screen, **Then** the vendor section is hidden and only branches are listed.

**Validations and edge cases:**
- List editable until posting; after posting additions are allowed via "Add recipients" and send only to new ones.
- Count and estimated WhatsApp cost shown above the list (M08).

### US-M05-09 - See eligible vendors in any branch
**As an** Operations executive, **I want** to see the eligible vendors' names and numbers for a live requirement even in another branch, **so that** I can call them and enter rates when the local person is unavailable.
- Phase: 1 | Requirements: R-27 | Priority: Must

**Acceptance criteria**
1. **Given** a live placement owned by Mumbai branch and I am an Operations executive in Nashik, **When** I open the requirement, **Then** the Eligible vendors panel shows names, firm and mobile numbers.
2. **Given** the requirement is closed, **When** I open it, **Then** vendor numbers are masked except for roles with vendor view permission.
3. **Given** I am a Finance executive without operations permission, **When** I open the requirement, **Then** the panel is not shown.
4. **Given** I click a number, **When** the call starts, **Then** the call is logged against my user and the vendor row (M06 contact status).

**Validations and edge cases:**
- Branch restrictions still apply to branch performance and commercial fields (R-27 note).
- Access to vendor numbers is audited.

### US-M05-10 - Approve newly added brokers and owners
**As a** Branch Manager, **I want** to approve or reject new vendors, **so that** only verified vendors are matched.
- Phase: 1 | Requirements: R-21 | Priority: Must

**Acceptance criteria**
1. **Given** a vendor in PENDING_APPROVAL, **When** I approve it, **Then** status becomes ACTIVE, an invitation WhatsApp is queued and the approval is audited.
2. **Given** I reject a vendor, **When** I enter a reason, **Then** the vendor stays inactive with reason shown and the creator is notified.
3. **Given** the vendor was created by an administrator, **When** configured so, **Then** approval is skipped (Assumed: administrator creations auto-approve).
4. **Given** I am not the Branch Manager of the vendor's base branch or a higher scope, **When** I open the queue, **Then** the vendor is not listed.

**Validations and edge cases:**
- Rejection reason mandatory.
- Pending vendors never receive requirements.

### US-M05-11 - Manage vendor lifecycle
**As the** System, **I want** vendors to move through PENDING_APPROVAL, ACTIVE, INACTIVE, SUSPENDED and BLACKLISTED, **so that** only suitable vendors receive work.
- Phase: 1 | Requirements: R-31, R-45 | Priority: Must

**Acceptance criteria**
1. **Given** an ACTIVE vendor with no quote or vehicle for 6 months (configurable), **When** the nightly job runs, **Then** status becomes INACTIVE with reason "Inactivity" and the Branch Manager is notified (review: US-M10-07).
2. **Given** an INACTIVE vendor submits a quote, **When** a requirement was sent to them manually, **Then** status returns to ACTIVE.
3. **Given** a vendor is SUSPENDED, **When** matching runs, **Then** it is excluded until the suspension end date.
4. **Given** a vendor is BLACKLISTED, **When** anyone tries to set it ACTIVE, **Then** only the reinstatement flow (M11) is allowed.

**Validations and edge cases:**
- Every transition records user, reason, time in audit_log.
- Only transitions defined in product/04 are allowed.

### US-M05-12 - Warn when no vendor matches
**As the** System, **I want** to warn when no vendor matches and suggest widening, **so that** a requirement is not posted into silence.
- Phase: 1 | Requirements: R-32 | Priority: Must

**Acceptance criteria**
1. **Given** matching returns zero vendors, **When** the executive clicks Post, **Then** a warning "No vendor matches this route and vehicle" appears with the option "Widen to region-level vendors".
2. **Given** the executive accepts widening, **When** matching reruns, **Then** vendors mapped to origin or destination region (any route) are included and tagged "Widened".
3. **Given** widening still returns zero, **When** the user posts anyway, **Then** the branch task and Branch Manager are alerted.
4. **Given** the requirement is CONTRACT, **When** posting, **Then** no warning appears.

**Validations and edge cases:**
- Posting is never blocked by this warning.

### US-M05-13 - Record vehicle source on every allocation
**As the** System, **I want** to store the source (OWN, OWNER, BROKER, BROKER_OWNER) on each allocation line, **so that** reports show share of vehicles by source.
- Phase: 1 | Requirements: R-53 | Priority: Must

**Acceptance criteria**
1. **Given** I select a broker's quote for an allocation line, **When** I save the line, **Then** source is BROKER and the owner of the vehicle, if provided, is recorded.
2. **Given** I allocate an own-fleet vehicle, **When** I save, **Then** source is OWN.
3. **Given** a line has no source, **When** I try to confirm, **Then** confirmation is blocked: "Source is required".
4. **Given** a confirmed allocation, **When** rate_history is written, **Then** source_vehicle copies the allocation source.

**Validations and edge cases:**
- Source derived from vendor type automatically; a broker-cum-owner line asks "own or arranged" (US-M05-14).

### US-M05-14 - Broker-cum-owner marks own or arranged vehicles
**As a** Broker-cum-owner, **I want** to quote once and mark which vehicles are mine and which I arrange, **so that** ATOL knows the true source.
- Phase: 1 | Requirements: R-46 | Priority: Must

**Acceptance criteria**
1. **Given** I quote for 3 vehicles, **When** I submit, **Then** I can mark each as "Own" or "Arranged" (default Arranged (Assumed)).
2. **Given** I am selected, **When** vehicle details are requested, **Then** Own vehicles are picked from my vehicles list; arranged ones need the owner name.
3. **Given** I do not mark anything, **When** I submit, **Then** the quote is accepted with all vehicles Arranged and source BROKER_OWNER.
4. **Given** an allocation line for my vehicle, **When** staff view it, **Then** source shows BROKER_OWNER with "own" or "arranged" tag.

**Validations and edge cases:**
- Count of Own cannot exceed vehicles registered to me when my vehicles list is filled (warning only).

### US-M05-15 - Bulk onboard vendors and send invitations
**As a** System administrator, **I want** to import approved vendors from Excel and send WhatsApp invitations, **so that** thousands of brokers are ready without manual entry.
- Phase: 1 | Requirements: R-20, R-21 | Priority: Must

**Acceptance criteria**
1. **Given** an approved import (M15), **When** vendors are created, **Then** they are ACTIVE if the file marks them approved, otherwise PENDING_APPROVAL.
2. **Given** vendors are activated, **When** I click Send invitations, **Then** each receives a WhatsApp invitation with the app link and OTP login instructions in their language.
3. **Given** a vendor's WhatsApp number is invalid, **When** the invitation fails, **Then** the vendor is marked "Not reached" with the error and can be retried.
4. **Given** the invitation batch exceeds the daily limit set in M16, **When** sending, **Then** the remainder is queued for the next day.

**Validations and edge cases:**
- Invitations use Utility or Marketing template category as approved by WhatsApp (cost visible before sending).
- Route mapping is finalised branch by branch after import.

## 4. Module-level validations and edge cases

- Unique constraints: vendor contact mobile, vehicle reg_no, GSTIN, location (name, state).
- Matching is deterministic for the same inputs; the match snapshot is stored in requirement_recipients with channel and reasons.
- A vendor on both approved list and a manually added list appears once.
- Vendor data access: vendors' commercial details visible only to roles with vendor view permission (M12).
- Phone-only vendors (no app) are matched the same way; they receive WhatsApp only.

## 5. Phase

All stories Phase 1. Ratings feeding the score are basic in Phase 1 (US-M10-10), full scorecards Phase 2.

## 6. Dependencies

- M01 (branches, regions), M02 (locations, routes, vehicle types, approved-list mapping), M11 (blacklist), M10 (score, inactivity), M15 (import), M08 (invitations and distribution), M03/M04 (callers of matching), M12 (permissions).
- External: WhatsApp Business API for invitations.

## 7. Open questions

- Q-02 Approved list per route company-wide or per branch: default company-wide with branch-level preferred flag.
- Q-03 Vendors outside the approved list on the route: default included, after approved vendors.
- Q-21 Own fleet size, who updates availability, always offered first: default offered first in parallel, updated by home-branch Operations executive.
- Q-22 Owner linked to one broker or several, direct contact: default many-to-many, direct contact allowed.
