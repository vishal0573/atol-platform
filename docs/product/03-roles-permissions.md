# 03 - Roles, Hierarchy, Data Scopes and Permissions

Source: Blueprint sections 5 and 17 (R-30, R-36, R-37, R-39 to R-43). Enforcement is on the server in three layers: permission (RBAC), data scope, confidential field group (see architecture docs). The matrices below are the **starting configuration** seeded at go-live; ATOL's administrator can change them from the web portal without a release (US-M12-01, US-M12-03, US-M12-12). Anything marked (Assumed) is not in the Blueprint.

## 1. The 9 hierarchy levels

Levels are a master table (`levels`, rank 1-9, `is_enabled` per vertical), not code. Switched-off or vacant levels are skipped in reporting and escalation (R-43).

| Level | Role | Verticals | Default data scope | Status at go-live |
|---|---|---|---|---|
| 1 | Managing Director (MD) | All | COMPANY | On |
| 2 | Director | All or assigned | COMPANY | On |
| 3 | Chief Marketing Officer (CMO) | Marketing | COMPANY (Marketing vertical, plus company-wide operational read) | On |
| 3 | Chief Finance Officer (CFO) | Finance | COMPANY (commercial and financial fields; no operational edits) | On |
| 3 | COO / Head of Operations | Operations | COMPANY | **Off** (Q-20) |
| 4 | Vice President (VP) | Operations (Marketing later) | VERTICAL | On for Operations; Marketing off |
| 5 | General Manager (GM) | Operations (Marketing later) | ZONE (assigned zones) | On for Operations; Marketing off |
| 6 | Zonal Operational Head (East, North, South, West) | Operations | ZONE | On |
| 7 | Regional Manager (RM) | Operations (Marketing later) | REGION | On for Operations; Marketing off |
| 8 | Branch Manager (BM) | Operations | BRANCH | On |
| 9 | Operations / traffic executive | Operations | BRANCH, own tasks | On |
| 9 | Marketing executive | Marketing | OWN + TEAM; eligible vendors of live requirements | On |
| 9 | Finance / accounts executive | Finance | As configured | On |
| - | System administrator | IT | Configuration (not business data) | On |

Marketing today: executives report directly to Directors / head office; the Marketing VP, GM, RM and Branch Manager levels are built but off (R-42).

## 2. Verticals and areas

- **Verticals:** Marketing, Operations, Finance (enum `verticals`).
- **Area** of an employee (`scope_type`, `scope_id`): COMPANY, ZONE, REGION or BRANCH. Geography: Company > Zone (East, North, South, West) > Region > Branch. A staff member can be mapped to more than one branch (US-M01-12).
- **Data scopes** (applied by the Prisma extension): `OWN` (own records and tasks), `TEAM` (own plus direct reports), `BRANCH`, `REGION`, `ZONE`, `VERTICAL`, `COMPANY`. A user's effective scope is the widest of their role scope and employee area, never wider than the role allows.
- **Cross-branch exception (R-27):** for a live requirement, any user holding `supply.view_eligible_vendors` sees eligible vendors' names and numbers and may enter an assisted rate, regardless of branch. Branch scope still applies to branch performance and commercial fields.
- **Delegates:** a delegate inherits the delegator's task assignments, not their permissions (Assumed).

## 3. External parties

| Party | Login | Apps | Sees | Cannot see |
|---|---|---|---|---|
| Client (customer) | None in Phase 1-3 (client app future, Q-23) | - | - | - |
| Lorry broker | Mobile number + OTP, one registered device | Partner app, WhatsApp one-tap quote, one-time quote link, phone via staff | Requirements sent to them, own quotes, own placements, own score | Other vendors' rates, client rates, internal remarks, branch performance |
| Lorry owner | Same as broker | Same | Same as broker; own vehicles and availability | Same |
| Broker-cum-owner | Same | Same | Same; each vehicle marked own or arranged | Same |
| Own fleet | Not a login; managed by Operations staff | - | - | - |
| Existing ATOL software (Phase 3) | Service token | API only | Placement token validation, sync | Everything else |

## 4. Permission matrix

**Legend:** `Y` allowed at the role's data scope; `S` allowed only for own records / own team; `A` allowed after approval by a higher level; `R` read-only; `-` no access. Role columns: MD, DIR (Director), CMO, CFO, VP, GM, ZH (Zonal Head), RM, BM, OPS (Operations executive), MKT (Marketing executive), FIN (Finance executive), ADM (System administrator), VND (Broker / owner / broker-cum-owner, own data only). Permission codes follow `<module>.<action>`.

### 4.1 Organisation, masters, access (M01, M02, M12, M15, M16)

| Module / action (code) | MD | DIR | CMO | CFO | VP | GM | ZH | RM | BM | OPS | MKT | FIN | ADM | VND |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| View org tree, zones, regions, branches (`org.view`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | R | R | R | Y | - |
| Create/edit zones, regions, branches (`org.manage`) | A | A | - | - | - | - | - | - | - | - | - | - | Y | - |
| Create/edit levels, designations (`org.levels`) | A | A | - | - | - | - | - | - | - | - | - | - | Y | - |
| Create/edit/transfer employees (`employees.manage`) | A | A | S | S | - | - | - | - | S (branch) | - | - | - | Y | - |
| Set own backup / delegate (`employees.delegate`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | - |
| View masters: locations, routes, vehicle types, reason codes (`masters.view`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | R | Y | - |
| Edit masters (`masters.manage`) | - | - | - | - | - | - | - | - | S (branch) | - | - | - | Y | - |
| Client master view (`clients.view`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | R | Y | R | Y | - |
| Client master create/edit (`clients.manage`) | - | - | Y | - | - | - | - | - | - | - | S (own clients) | - | Y | - |
| Roles and permissions (`access.roles`) | A | A | - | - | - | - | - | - | - | - | - | - | A | - |
| Confidential field groups per role (`access.field_groups`) | A | A | - | - | - | - | - | - | - | - | - | - | A | - |
| Sessions, devices, remote logout (`access.sessions`) | - | - | - | - | - | - | - | - | S (branch) | - | - | - | Y | - |
| Approval rules (`access.approvals`) | A | A | - | - | - | - | - | - | - | - | - | - | Y | - |
| System settings, timers, matching limits, channels (`config.manage`) | A | A | - | - | - | - | - | - | - | - | - | - | Y | - |
| AI settings and usage limit (`config.ai`) | A | A | - | - | - | - | - | - | - | - | - | - | Y | - |
| Feature flags (`config.flags`) | - | - | - | - | - | - | - | - | - | - | - | - | Y | - |
| Import (`import.run`) | - | - | - | - | - | - | - | - | S (branch) | - | - | - | Y | - |
| Export lists (`export.run`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | S | S | S | Y | - |
| Integration monitor (`integration.view`) | - | R | - | - | R | - | - | - | - | - | - | - | Y | - |
| Retry a failed sync, run a sync now (`integration.manage`) | - | - | - | - | - | - | - | - | - | - | - | - | Y | - |

### 4.2 Enquiries, placements, quotes (M03, M04, M06)

| Module / action (code) | MD | DIR | CMO | CFO | VP | GM | ZH | RM | BM | OPS | MKT | FIN | ADM | VND |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| View enquiries (`enquiries.view`) | Y | Y | Y | R | Y | Y | Y | Y | Y | Y (branch) | Y (own+team) | R | - | S (sent to them, immediate only) |
| Create / edit / copy enquiry (`enquiries.create`) | - | - | Y | - | - | - | - | - | - | - | Y | - | - | - |
| Post / schedule / extend / pause / cancel (`enquiries.post`) | - | - | Y | - | - | - | - | - | - | - | S | - | - | - |
| Mark rate sent to client (`enquiries.rate_sent`) | - | - | Y | - | - | - | - | - | - | - | S | - | - | - |
| Close / reopen enquiry (`enquiries.close`) | - | Y | Y | - | - | - | - | - | - | - | S (close); reopen A | - | - | - |
| Convert to placement (`enquiries.convert`) | - | - | Y | - | - | - | - | - | - | - | S | - | - | - |
| Client target rate field (`enquiries.client_rate`, confidential) | Y | Y | Y | Y | Config | Config | Config | Config | - | - | Y | Y | - | - |
| View placements (`placements.view`) | Y | Y | Y | R | Y | Y | Y | Y | Y | Y (branch) | Y (own+team) | R | - | S (sent to them) |
| Create / post placement (`placements.create`) | - | - | Y | - | - | - | - | - | Y | - | Y | - | - | - |
| Allocate vehicle, enter vehicle/driver (`placements.allocate`) | - | - | - | - | - | - | Y | Y | Y | Y | Y | - | - | S (own allocation) |
| Allocate own fleet (`placements.own_fleet`) | - | - | - | - | - | - | Y | Y | Y | Y | - | - | - | - |
| Confirm / complete placement (`placements.confirm`) | - | - | - | - | - | - | Y | Y | Y | Y | S (owner) | - | - | - |
| Fail / cancel placement (`placements.fail`) | - | Y | Y | - | - | - | Y | Y | Y | - | S | - | - | - |
| Submit / edit / withdraw own quote (`quotes.submit`) | - | - | - | - | - | - | - | - | - | - | - | - | - | S |
| Enter assisted quote for a vendor (`quotes.assist`) | - | - | - | - | - | - | Y | Y | Y | Y | Y | - | - | - |
| View all quotes and grid (`quotes.view_all`) | Y | Y | Y | R | Y | Y | Y | Y | Y | Y | Y | R | - | - |
| Select vendor / lock quotes (`quotes.select`) | - | - | - | - | - | - | Y | Y | Y | - | Y | - | - | - |
| Approve selection above variance (`quotes.approve_variance`) | - | Y | Y | - | Y | Y | - | - | - | - | - | - | - | - |
| Late-quote accept/reject (`quotes.late`) | - | - | - | - | - | - | - | Y | Y | Y | Y | - | - | - |
| Phone-only broker / app adoption view (`quotes.adoption`) | Y | Y | Y | - | Y | Y | Y | Y | Y | - | - | - | Y | - |

Variance approval is disabled by default (Q-06); the permission exists so ATOL can switch it on.

### 4.3 Supply network, tasks, communication (M05, M07, M08, M17, M18)

| Module / action (code) | MD | DIR | CMO | CFO | VP | GM | ZH | RM | BM | OPS | MKT | FIN | ADM | VND |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| View vendor master (`vendors.view`) | Y | Y | Y | - | Y | Y | Y | Y | Y | Y | Y | - | Y | S (self) |
| Add vendor / owner / vehicle / driver (`vendors.create`) | - | - | - | - | - | - | A | A | Y (pending approval by RM or ADM per Assumed rule: BM approves others' adds) | Y (pending) | Y (pending) | - | Y | - |
| Approve new vendor (`vendors.approve`) | - | - | - | - | - | - | Y | Y | Y | - | - | - | Y | - |
| Edit vendor, route mapping, owner-broker links (`vendors.manage`) | - | - | - | - | - | - | Y | Y | Y | - | - | - | Y | S (self contacts) |
| View eligible vendors with numbers for a live requirement, any branch (`supply.view_eligible_vendors`) | Y | Y | Y | - | Y | Y | Y | Y | Y | Y | Y | - | - | - |
| Edit recipient list before posting (`supply.edit_recipients`) | - | - | Y | - | - | - | - | - | Y | - | Y | - | - | - |
| Own fleet availability (`ownfleet.update`) | - | - | - | - | - | - | Y | Y | Y | Y | - | - | - | - |
| View tasks (`tasks.view`) | Y | Y | Y | - | Y | Y | Y | Y | Y | S | S | - | - | - |
| Acknowledge task (`tasks.ack`) | - | - | - | - | - | Y | Y | Y | Y | Y | Y | - | - | - |
| Reassign task (`tasks.reassign`) | - | - | - | - | Y | Y | Y | Y | Y | - | - | - | - | - |
| Pause clock with reason (`tasks.pause`) | - | - | - | - | - | - | Y | Y | Y | Y | Y | - | - | - |
| Manual escalation / need help (`tasks.escalate`) | Y | Y | Y | - | Y | Y | Y | Y | Y | Y | Y | - | - | - |
| View SLA breaches, escalation history (`tasks.sla_report`) | Y | Y | Y | - | Y | Y | Y | Y | Y | S | S | - | - | - |
| Manage templates (`comms.templates`) | - | - | - | - | - | - | - | - | - | - | - | - | Y | - |
| Messaging log and cost dashboard (`comms.cost`) | Y | Y | Y | Y | Y | - | - | - | - | - | - | - | Y | - |
| Notification preferences (`comms.preferences`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | S |
| WhatsApp shared inbox (`wa.inbox`) | Y | Y | Y | - | Y | Y | Y | Y | Y | Y | Y | - | Y | - |
| WhatsApp inbox reply (`wa.reply`) | - | - | Y | - | - | - | Y | Y | Y | Y | Y | - | - | - |
| WhatsApp response report (`wa.report`) | Y | Y | Y | - | Y | Y | Y | Y | Y | - | - | - | - | - |
| Email shared inbox (mailbox-permitted only) (`email.inbox`) | Y | Y | Y | - | Y | Y | Y | Y | Y | S | S | - | Y | - |
| Send email reply (`email.reply`) | Y | Y | Y | - | - | - | Y | Y | Y | S | S | - | - | - |
| Connect mailboxes (`email.connect`) | - | - | - | - | - | - | - | - | - | - | - | - | Y | - |
| Email scorecard (`email.report`) | Y | Y | Y | - | Y | Y | Y | Y | Y | - | - | - | - | - |

### 4.4 Rates, scorecards, blacklist, analytics, AI, engagement (M09 to M11, M13, M14, M19, M20, M23)

| Module / action (code) | MD | DIR | CMO | CFO | VP | GM | ZH | RM | BM | OPS | MKT | FIN | ADM | VND |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rate benchmarks on quotes (vendor rates) (`rates.view`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | - | - |
| Seasonal / regional analysis (`rates.analysis`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | - | Y | Y | - | - |
| Historical rate import (`rates.import`) | - | - | - | - | - | - | - | - | - | - | - | - | Y | - |
| Scorecards: employee, branch, broker (`scores.view`) | Y | Y | Y | - | Y (vertical) | Y (zones) | Y (zone) | Y (region) | Y (branch) | S (own) | S (own+team) | - | - | S (own score) |
| League table (`scores.league`) | Y | Y | Y | - | Y | Y | Y | Y | - | - | - | - | - | S (leaderboard, Phase 2) |
| Score weights (`scores.config`) | - | - | - | - | - | - | - | - | - | - | - | - | Y | - |
| Raise blacklist / suspension request (`blacklist.request`) | - | - | Y | - | - | - | Y | Y | Y | Y | Y | - | - | - |
| Approve / reject blacklist, reinstate (`blacklist.approve`) | Y | Y | Y | - | Y | Y | Y | Y | - | - | - | - | - | - |
| Blacklist register (`blacklist.view`) | Y | Y | Y | - | Y | Y | Y | Y | Y | R | R | - | Y | - |
| Role dashboards (`dashboards.view`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | S (Partner home) |
| Registers (enquiry, placement, failed, lost business, quote) (`reports.registers`) | Y | Y | Y | R | Y | Y | Y | Y | Y | Y (branch) | Y (own+team) | R | - | - |
| Export reports (`reports.export`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | S | S | S | - | - |
| Scheduled reports (`reports.schedule`) | Y | Y | Y | Y | Y | Y | Y | Y | - | - | - | - | Y | - |
| Funnels and vehicle share by source (`analytics.funnels`) | Y | Y | Y | R | Y | Y | Y | Y | Y (branch) | - | S | - | - | - |
| Advanced analytics, drill-down, heatmaps (`analytics.advanced`) | Y | Y | Y | Y | Y | Y | Y | Y | - | - | - | - | - | - |
| Vendor finder (`finder.view`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | - | - | - |
| Finder: contact vendor in one tap (`finder.contact`) | Y | Y | Y | - | Y | Y | Y | Y | Y | Y | Y | - | - | - |
| Funnel targets, rate-not-updated limit (`analytics.config`) | A | A | Y | - | - | - | - | - | - | - | - | - | Y | - |
| AI features: draft, extract, translate, voice (`ai.use`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | - | - | - |
| AI daily briefing (`ai.briefing`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | - | - | - | - | - |
| AI Phase 2: ask in plain language, vendor suggestion (`ai.ask`) | Y | Y | Y | Y | Y | Y | Y | Y | - | - | Y (suggestion) | - | - | - |
| Audit log search / export (`audit.view`) | Y | Y | - | Y (financial entities) | - | - | - | - | S (record history) | - | - | - | Y (system events) | - |
| Record change history (`audit.record_history`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | S | S | S | Y | - |
| Announcements: send (`announce.send`) | Y | Y | Y | - | Y | Y | Y | Y | Y (own branch) | - | - | - | Y | - |
| Announcements: read (`announce.read`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y |
| Document store (`docs.manage`) | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | S (own) |
| Client feedback view (`feedback.view`) | Y | Y | Y | - | Y | Y | Y | Y | Y | - | Y | - | - | - |
| Map view (`maps.view`) | Y | Y | Y | - | Y | Y | Y | Y | Y | Y | Y | - | Y | - |

Notes on the matrix:
- Placement posting: the Blueprint says marketing creates and posts; Branch Managers may also post a placement (Assumed) because branches are first-line operators; change by removing `placements.create` from BM.
- COO (level 3, off) has the same rights as VP plus company scope when switched on (Assumed).
- Finance executive is read-only everywhere; no operational edits (Blueprint: "no operational edits").
- A role never gets a permission that exposes a confidential field unless it also holds that field group (section 5).

## 5. Confidential field matrix (starting proposal, Q-08)

Fields are tagged in response DTOs; a serialisation interceptor strips them unless the user holds the group. The same rule applies to exports, search results, notifications, AI prompts and dashboards (R-36). **Operational users never see earnings, profit/loss, FDs, assets or margin anywhere**; company accounts, P&L, bank and FD data are not stored in this platform at all.

| Field group | Ops staff | Marketing staff | BM / RM / Zonal | GM / VP | CMO | CFO / Finance | MD / Directors |
|---|---|---|---|---|---|---|---|
| Vendor (buy) rates | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Client (sell) rates | **No** | Yes | Configurable (default No, Assumed) | Configurable | Yes | Yes | Yes |
| Margin | **No** | Configurable (default No) | **No** | Configurable | Yes | Yes | Yes |
| Outstanding (from existing software, Phase 3 feed) | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Performance of other branches | Own only | Yes | Own area | Own vertical | Yes | No | Yes |

Further field-level rules (Assumed unless stated):
- Brokers and owners never see other vendors' rates, the client rate, the client's identity beyond what the requirement message needs, or internal remarks (Blueprint: internal remarks never shown to brokers).
- Vendor rates shown in the vendor finder follow the user's `rates.view`; staff without it see vendors and reliability only (US-M20-06).
- Own-fleet internal rates are visible to Ops, BM and above, hidden from Marketing (Assumed).
- Customer target rate (enquiry field) is in the client-rate group.
- Dashboard widgets that need a confidential group are removed for roles lacking it, not shown with zeros.

## 6. Approvals

| Approval | Default requester | Default approver | Notes |
|---|---|---|---|
| New broker / owner added after go-live | OPS, MKT, BM | BM, then ZH/RM or ADM | Vendor stays PENDING_APPROVAL, receives nothing until approved (Recommended) |
| Blacklist, suspension, reinstatement | BM and any user holding `blacklist.request` | RM (BM's requests); ZH/GM if the requester is RM (Assumed, Q-12) | Effective immediately or from a date |
| Reopen a closed enquiry | MKT | CMO or Director | Reason mandatory |
| Deadline extension beyond limit (default 2 hours for placement, 24 hours for enquiry, Assumed) | MKT, BM | RM / ZH | |
| Costlier-vendor selection above variance | MKT, BM | CMO / Director | Off by default (Q-06) |
| Role and field group changes (role create, edit, deactivate, a user's roles, role permissions, field groups) | ADM; MD / Director propose too and the administrator or the other of the two decides | MD or Director (for an administrator's request); administrator or the other of MD / Director (for an MD / Director request) | Audited; nobody decides their own request (D-97). Exception while no MD or Director login has been created yet (D-103): the administrator writes directly and the audit entry says so |

## 7. Login and session rules (summary)

- Staff: user ID + password, optional OTP for managers, JWT 15 min, rotating refresh 30 days, device registered on first login, lock after 5 failed attempts in 15 minutes (Assumed).
- Management app adds biometric unlock.
- Partners: mobile number + OTP (WhatsApp first, SMS fallback), 90-day refresh on one device; changing phone forces OTP re-verification and logs out the old device.
- Quote link: signed single-use token (requirement, vendor, expiry).
