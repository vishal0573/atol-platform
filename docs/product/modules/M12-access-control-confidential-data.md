# M12 - Access control and confidential data

| Item | Value |
|---|---|
| Phase | 1 (all stories) |
| Annexure A | A2 |
| Requirements | R-30, R-36, R-37 |
| Backend module (folder) | access |
| Apps | Web (configuration), Desktop, Partner, Team, Management (enforcement everywhere) |

## 1. Purpose and requirements covered

Department and role decide what each person sees. Enforcement is by the server in three layers: permission (RBAC), data scope, and confidential field groups. Operational staff never see earnings, profit/loss, FDs, assets or margin, on screens, dashboards, exports, search results or notifications; outstanding amounts may be visible.

| Requirement | How this module satisfies it |
|---|---|
| R-30 | Roles, permissions, data scopes, approvals, sessions and devices |
| R-36 | Confidential field groups stripped by a serialisation interceptor |
| R-37 | Outstanding visible to operational users by default; matrix editable |

Permission building blocks: modules and screens per role; actions (view, create, edit, deactivate, post, approve, reject, assign, reassign, close, reopen, export, print); data scope (OWN, TEAM, BRANCH, REGION, ZONE, VERTICAL, COMPANY); confidential field groups; approvals (broker approval, blacklist, reopen, long deadline extension). Full matrices are in product/03-roles-permissions.md.

Login: staff by mobile or email plus password, optional OTP; Management app adds biometric unlock; partners by mobile number OTP; quote links carry a signed single-use token. JWT access 15 minutes, rotating refresh 30 days (partners 90 days).

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Roles and permissions | Create roles, tick permissions | Y | - | - | - | - |
| Data scope assignment | Scope per role and employee | Y | - | - | - | - |
| Confidential field matrix | Field group by role | Y | - | - | - | - |
| Approval rules | Who approves what | Y | - | - | - | - |
| Login and OTP | Authentication | Y | Y | Y | Y | Y |
| Devices and sessions | Register, list, remote logout | Y | - | - | - | Y |
| Access test ("view as role") | Preview effective access (Assumed) | Y | - | - | - | - |

## 3. User stories

### US-M12-01 - Create roles as bundles of permissions
**As a** System administrator, **I want** to build roles from permission codes, **so that** access matches ATOL's departments without developer help.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** the Roles screen, **When** I create "Branch Operations" and tick permissions by module and action, **Then** the role is saved and assignable to employees.
2. **Given** a role is assigned to users, **When** I remove a permission, **Then** it applies from the users' next request (token refresh within 15 minutes at most) and the change is audited.
3. **Given** a role in use, **When** I try to delete it, **Then** deletion is blocked; I may deactivate it only after reassigning users.
4. **Given** I am not a System administrator, **When** I open Roles, **Then** access is denied.

**Validations and edge cases:**
- Role names unique; seed roles for the 13 internal roles are provided and editable.
- The System administrator cannot grant a permission they do not hold themselves except the platform super-admin (Assumed).

### US-M12-02 - Set data scope per role and employee
**As a** System administrator, **I want** to set scope (OWN, TEAM, BRANCH, REGION, ZONE, VERTICAL, COMPANY), **so that** each user sees only their area.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** a Branch Manager with scope BRANCH Pune, **When** they list placements, **Then** only Pune records (and those posted to Pune) return.
2. **Given** an RM with scope REGION, **When** they list branches, **Then** only branches in the region show.
3. **Given** an employee mapped to two branches (M01), **When** scope BRANCH applies, **Then** both branches are included.
4. **Given** a direct API call with another branch's id, **When** made, **Then** the response is 404 or 403, never the data.

**Validations and edge cases:**
- Scope is injected by a Prisma extension on every scoped query.
- Marketing executives see own + team and the eligible brokers of live requirements (R-27).

### US-M12-03 - Assign confidential field groups per role
**As a** System administrator, **I want** to switch confidential field groups on per role, **so that** commercial data is limited.
- Phase: 1 | Requirements: R-36 | Priority: Must

**Acceptance criteria**
1. **Given** groups: vendor (buy) rates, client (sell) rates, margin, outstanding, performance of other branches, **When** I open a role, **Then** each group can be set Yes, No or Config.
2. **Given** a change is saved, **When** a user of that role next requests data, **Then** the new visibility applies.
3. **Given** a field group assignment is changed, **When** saved, **Then** an audit entry stores old and new matrix (M14).
4. **Given** earnings, P&L, FDs and assets, **When** the matrix is viewed, **Then** they appear as "Not in platform" because they are never stored here.

**Validations and edge cases:**
- Default starting matrix is the blueprint proposal, shown in 03-roles-permissions.md, pending Q-08.

### US-M12-04 - Strip confidential fields server-side everywhere
**As the** System, **I want** confidential fields removed by the server, **so that** hiding on screen is never the only protection.
- Phase: 1 | Requirements: R-36 | Priority: Must

**Acceptance criteria**
1. **Given** an Operations executive without client-rate access, **When** they call the enquiry API, **Then** client_rate and margin are absent from the JSON (not null, absent).
2. **Given** the same user exports an enquiry register, **When** the file is generated, **Then** the columns are omitted.
3. **Given** a global search or notification text, **When** it would include a confidential value, **Then** the value is masked or the item hidden.
4. **Given** AI features (M19), **When** a prompt is built, **Then** only fields the user may see are included.
5. **Given** a developer adds a new DTO field tagged `@Confidential('commercial')`, **When** the user lacks the group, **Then** the interceptor strips it; an automated test fails the build if any tagged field leaks.

**Validations and edge cases:**
- Sorting or filtering by a stripped field is rejected with 403.
- Aggregates (averages) that would reveal margin are also gated.

### US-M12-05 - Operations executive sees outstanding but no earnings
**As an** Operations executive, **I want** to see client outstanding where permitted, **so that** I can act on it without seeing the company's earnings.
- Phase: 1 | Requirements: R-36, R-37 | Priority: Must

**Acceptance criteria**
1. **Given** outstanding is Yes for my role, **When** I open a client, **Then** the outstanding amount shows with its "as of" time (Phase 3 source: M15; before that, blank or manually entered, Assumed).
2. **Given** I search for margin, profit, FD or asset data, **When** I use any screen, dashboard or export, **Then** none appears.
3. **Given** outstanding is set to No for my role in the matrix, **When** I open a client, **Then** the field is absent.
4. **Given** the dashboard, **When** loaded, **Then** no earnings, loss or margin widget appears (US-M12-11).

**Validations and edge cases:**
- Outstanding is read-only from the existing software.

### US-M12-06 - Configure approval rules
**As a** System administrator, **I want** to set who approves broker onboarding, blacklist, reopen and long deadline extensions, **so that** approvals follow ATOL's authority.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** the Approval rules screen, **When** I set "Blacklist: Branch Manager raises, RM approves", **Then** M11 uses that chain.
2. **Given** an extension over the configured limit (default 2 hours beyond original deadline, Assumed), **When** requested, **Then** it needs approval from the Branch Manager.
3. **Given** an approver level is switched off, **When** a request is raised, **Then** it routes to the next level above (M01).
4. **Given** a rule change, **When** saved, **Then** it applies to new requests only and is audited.

**Validations and edge cases:**
- Requester can never approve their own item.

### US-M12-07 - Log in with password and optional OTP
**As a** Staff user, **I want** to log in securely, **so that** my access is protected.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** valid credentials, **When** I log in on web, desktop or Team app, **Then** I get a 15-minute access token and a rotating refresh token and my device is registered on first login.
2. **Given** 5 failed attempts in 15 minutes (default, Assumed), **When** the next attempt is made, **Then** the account locks for 15 minutes and the administrator is notified.
3. **Given** I am a manager with OTP enabled, **When** I log in, **Then** I must enter the OTP sent by WhatsApp (SMS fallback).
4. **Given** 30 minutes idle on web or desktop (configurable), **When** I act, **Then** I am logged out and prompted to log in.
5. **Given** the Management app, **When** reopened, **Then** biometric unlock is required (US-M21-16).

**Validations and edge cases:**
- Passwords stored hashed; minimum 10 characters with mixed types (Assumed).
- Users whose employee status is exited cannot log in.

### US-M12-08 - Partner login with mobile OTP on one registered device
**As a** Partner (broker, owner, broker-cum-owner), **I want** to log in with my mobile number and an OTP, **so that** I need no password.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** my number is on an ACTIVE vendor contact, **When** I request an OTP, **Then** it is sent by WhatsApp (Authentication template) and I log in on entering it within 5 minutes.
2. **Given** I log in on a new phone, **When** OTP is verified, **Then** the old device is logged out (one device, 90-day refresh).
3. **Given** my vendor is BLACKLISTED or INACTIVE-pending, **When** I try, **Then** login is refused with "Contact ATOL".
4. **Given** WhatsApp delivery fails, **When** 30 seconds pass, **Then** SMS fallback sends the OTP.
5. **Given** an unknown number, **When** requested, **Then** the response is identical to a known number (no enumeration) and no OTP is sent.

**Validations and edge cases:**
- OTP rate limit: 3 requests per 10 minutes per number.
- Number change requires re-verification (exception table).

### US-M12-09 - Register and remotely log out devices
**As a** System administrator, **I want** to see and remove user devices, **so that** a lost phone cannot be used.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** a user, **When** I open Devices, **Then** I see device name, platform, last seen, IP and registration date.
2. **Given** I press Log out device, **When** confirmed, **Then** that device's refresh token is revoked and its next call returns 401 within 15 minutes at most; the push for immediate lock is sent.
3. **Given** an employee exits (M01), **When** exit is saved, **Then** all sessions end automatically.
4. **Given** a Management app administrator, **When** using the Management app, **Then** the same action is available (US-M21-09).

**Validations and edge cases:**
- Action is audited with reason.

### US-M12-10 - Partner sees only requirements sent to them
**As the** System, **I want** partners restricted to their own data, **so that** one broker never sees another's rates.
- Phase: 1 | Requirements: R-30 | Priority: Must

**Acceptance criteria**
1. **Given** a requirement was sent to vendors A and B, **When** B lists requirements, **Then** only those where B is in requirement_recipients appear.
2. **Given** vendor A has quoted Rs 25,000, **When** B opens the same requirement, **Then** B cannot see A's quote, the lowest rate, or ATOL's client rate.
3. **Given** a contract or RFQ enquiry id, **When** a partner requests it by id, **Then** the server returns 404.
4. **Given** a broker-cum-owner, **When** viewing, **Then** they see their own and arranged vehicles but never other vendors' data.

**Validations and edge cases:**
- Whether brokers may ever see rank or lowest rate is Q-05; default is no.

### US-M12-11 - Hide financial figures from operational dashboards
**As the** System, **I want** dashboards to include only permitted widgets, **so that** operations users see no financial data.
- Phase: 1 | Requirements: R-36 | Priority: Must

**Acceptance criteria**
1. **Given** an Operations executive, **When** the dashboard loads, **Then** widgets are restricted to tasks, timers and own-fleet availability.
2. **Given** a widget needs margin or client-rate data, **When** the user's role lacks it, **Then** the widget is omitted from the layout, not shown empty.
3. **Given** a CFO or CMO role, **When** the dashboard loads, **Then** the commercial widgets appear per the matrix.
4. **Given** a scheduled report to an Operations user, **When** generated, **Then** confidential columns are excluded.

**Validations and edge cases:**
- Layout is assembled server-side per role.

### US-M12-12 - Confirm and change the confidential field matrix without a release
**As a** System administrator, **I want** to edit the matrix after ATOL confirms it, **so that** policy changes need no code change.
- Phase: 1 | Requirements: R-36 | Priority: Must

**Acceptance criteria**
1. **Given** the starting proposal is loaded, **When** ATOL confirms changes at the discovery workshop, **Then** I update the matrix and the new version number is stored.
2. **Given** a change is saved, **When** it affects cached sessions, **Then** the permission cache is invalidated within 60 seconds.
3. **Given** I want to roll back, **When** I select an older version, **Then** it can be restored and the restore is audited.
4. **Given** any change, **When** saved, **Then** MD or Director approval is recorded (Assumed).

**Validations and edge cases:**
- Cannot grant margin to Operations executive roles without a warning dialog (Assumed).

## 4. Module-level validations and edge cases
- Every endpoint declares a permission; the build fails if one does not.
- Scope filters apply to joins and aggregates, not only the main table.
- File links are signed, short-lived and scope-checked.
- Session timeout, device registration and rate limiting apply to all apps.
- Own-fleet and Client are not login identities.

## 5. Phase
All Phase 1. Client login is a future option (M21, Q-23).

## 6. Dependencies
M01 (hierarchy, scopes), M08 (OTP delivery), M14 (audit), M16 (settings), M21 (apps), M13 (dashboards), M19 (AI respects permissions).

## 7. Open questions
- Q-08: confidential field matrix; default is the blueprint proposal.
- Q-05: whether brokers see rank or lowest rate; default no.
- Q-14: extra languages do not affect access.
