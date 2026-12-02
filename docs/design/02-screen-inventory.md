# 02 - Screen Inventory

Status: Draft v1. Covers the Web Admin Portal, Windows Desktop app, ATOL Partner, ATOL Team and ATOL Management apps.

Source: Blueprint sections "What Each Application Contains", Enquiry Management, Vehicle Placement, Quotation, Escalation, Communication Centre, Email Management, AI Assistance, Analytics, Additional Features. Stack: React + Ant Design (Web, and Desktop via Electron), Flutter flavors partner / team / management.

## How to read this file

**ID format:** `<app>-<module>-<nn>`. App: `W` Web Admin Portal, `D` Windows Desktop, `P` Partner, `T` Team, `M` Management. Module codes:

| Code | Module | Code | Module |
|---|---|---|---|
| AUTH | Sign-in, onboarding | ANA | Analytics |
| DSH | Dashboards and home | RPT | Reports |
| ENQ | Enquiries | RTE | Rate intelligence |
| PLC | Placements | VND | Vendor finder |
| QUO | Quotes | ESC | Tasks, timers, escalation |
| BRK | Broker / owner network | APR | Approvals |
| MST | Masters | BLK | Blacklist and risk |
| ORG | Organisation | COM | Communication centre |
| USR | Users, roles, permissions | EML | Email management |
| RUL | Rules | WAP | WhatsApp inbox |
| AI | AI settings and assist | ANN | Announcements |
| AUD | Audit | HLP | Help and tours |
| INT | Integration and imports | SET | Settings and profile |
| FLT | Own fleet | PRF | Partner profile and score |

**Roles:** ADM administrator, MD, DIR director, CXO (CMO and CFO), VP/GM, ZH zonal head, RM regional manager, BM branch manager, OPS operations / traffic executive, MKT marketing executive, BRK broker, OWN lorry owner (BRK and OWN together are "Partner", including broker-cum-owner). "All staff" means every internal user, filtered by data scope (own, team, branch, region, zone, company). Confidential fields (client rate, margin) show only to permitted roles per `docs/product/03-roles-permissions.md`; the server removes them.

**Phase:** 1 = core go-live, 2 = intelligence and adoption (per Blueprint phasing).

**Image:** concept image in `output/client-demo` (01 to 16) or `output/mobile-demo` (M01 to M12). `-` means no concept image yet; designers should follow the visual direction in 03 and the nearest image.

**Conventions for every list screen:** search, filters, saved views, export (permission-based), empty and error states in EN and HI, row click opens a drawer (web) or detail screen (mobile). Every state change screen writes an audit entry (see `W-AUD-01`).

---

# A. Web Admin Portal (React + Ant Design)

Primary users: ADM, MD, DIR, CXO, managers, plus staff on larger screens. Same React code is also shipped inside the Desktop app (section B), where D- screens are the operations subset.

## A1. Sign-in and shell
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-AUTH-01 | Staff sign-in | Log in with user ID and password | Logo, language toggle, ID, password, optional OTP step | Sign in, forgot password, switch language | All staff | 1 | - |
| W-AUTH-02 | OTP / second step | Optional OTP verification | 6-box numeric input, resend timer | Verify, resend | All staff | 1 | - |
| W-AUTH-03 | Forgot / reset password | Recover access | Mobile or ID field, OTP, new password rules | Request, set password | All staff | 1 | - |
| W-AUTH-04 | Session timeout / device lock | Idle logout warning | Modal with 60 s countdown | Stay signed in, sign out | All staff | 1 | - |
| W-SET-01 | App shell and global search | Sidebar, top bar, role-based menu, notification bell, language, density | Sidebar, search (Ctrl+K), bell drawer, profile menu | Navigate, search, change language | All staff | 1 | 01 |
| W-SET-02 | My profile and preferences | Language, density, notification mutes, devices | Profile card, preference switches, device list | Save, mute non-critical, log out device | All staff | 1 | - |
| W-HLP-01 | Help centre | Videos, guides, tours, helpdesk | Video grid by role, search, call helpdesk | Play video, restart tour | All staff | 1 | - |
| W-HLP-02 | Guided tour overlay | First-login tour | Spotlight steps, skip | Next, skip, replay | All staff | 1 | - |

## A2. Dashboards
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-DSH-01 | Operations command centre | Live requirements, red items | KPI tiles (open enquiries, open placements, confirmed today, needs attention), live requirements table, action-required list, requirement activity chart, branch response table | Drill down, New requirement, filter by date and branch | MD, DIR, VP/GM, ZH, RM, BM | 1 | 01 |
| W-DSH-02 | MD / Directors dashboard | Company view | Funnels vs target, escalations, league tables, vehicle share by source, rate variance, messaging cost | Drill down, change period | MD, DIR | 1 | 01, 11 |
| W-DSH-03 | CMO dashboard | Marketing view | Enquiry funnel, rate-not-updated items, clients, won/lost, margins | Drill down | CXO (CMO) | 1 | - |
| W-DSH-04 | CFO dashboard | Commercial view | Commercial figures, outstanding, rate and margin trends | Drill down | CXO (CFO) | 1 | - |
| W-DSH-05 | Marketing dashboard | My enquiries | Open enquiries with countdown, quotes received, best quote vs benchmark, rates to send to client, won/lost | Open enquiry, mark rate sent | MKT | 1 | 05 |
| W-DSH-06 | Branch Manager dashboard | Branch work | Pending work, staff workload, overdue, escalations, own-fleet availability, score trend | Reassign, open task | BM | 1 | 10 |
| W-DSH-07 | Operations executive dashboard | My tasks | Task list with timers, free own vehicles, brokers still to call, confirmations pending | Acknowledge, open quote grid | OPS | 1 | 10 |
| W-DSH-08 | Regional / zonal dashboard | Area comparison | Branches and regions side by side, red items, trends | Drill down | RM, ZH, VP/GM | 1 | - |

## A3. Enquiries
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-ENQ-01 | Enquiry list | Register of all enquiries | Table (number, type, customer, route, vehicle, status, timer, owner), filters, saved views | New, filter, export, open | MKT, OPS, BM+ | 1 | 05 |
| W-ENQ-02 | New immediate enquiry | Single vehicle enquiry | Form: customer, route with PIN fill, vehicle, qty, material, loading date, priority, recipients preview | Save draft, schedule, post, copy previous | MKT, OPS | 1 | 05 |
| W-ENQ-03 | New multiple-vehicle enquiry | Several vehicle lines | Line editor (vehicle, qty, route), totals | Add/remove line, post | MKT, OPS | 1 | 06 |
| W-ENQ-04 | New contractual / RFQ enquiry | Large or contract request | Short form, duration, monthly qty, lanes grid, attachments; banner "Not sent to brokers" | Attach, post to branches | MKT, CXO | 1 | 07 |
| W-ENQ-05 | Recipient matching and edit | Review auto-selected branches and brokers | Matched list with reasons, add/remove, channels, deadline, no-match warning | Add, remove, confirm | MKT, OPS | 1 | 08 |
| W-ENQ-06 | Enquiry detail | Single enquiry record | Header, lines, timeline, recipients and delivery, quotes, benchmark, remarks, attachments | Extend, pause, cancel, close, reopen, mark rate sent, convert to placement | MKT, OPS, BM+ | 1 | 02, 05 |
| W-ENQ-07 | Duplicate warning dialog | Prevent duplicates | Similar enquiries list | Continue, open existing | MKT, OPS | 1 | - |
| W-ENQ-08 | Close / cancel with reason | Capture outcome | Reason code, remarks | Confirm | MKT, OPS, BM+ | 1 | - |
| W-ENQ-09 | Mark rate sent to client | Record client quoting | Rate sent, time, channel, note | Save | MKT | 1 | - |
| W-ENQ-10 | Enquiry import from Excel | Bulk create | Template download, upload, row validation | Upload, approve | MKT, ADM | 1 | 15 |

## A4. Placements
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-PLC-01 | Placement list | Register | Table with progress (e.g. 10 of 15 confirmed), deadline, status | New, filter, open | OPS, MKT, BM+ | 1 | 01, 03 |
| W-PLC-02 | New placement | Post a vehicle requirement | Route, vehicle, qty, reporting time, loading and unloading points, priority, quote and placement deadline, own-fleet check | Save draft, post | MKT, OPS | 1 | 03 |
| W-PLC-03 | Placement detail | Live placement | Header, quantity required / confirmed / pending, allocation lines, timeline, recipients, escalation | Add allocation, extend, pause, cancel | OPS, MKT, BM+ | 1 | 03 |
| W-PLC-04 | Allocation line editor | Assign a vehicle | Source (own fleet, owner, broker, broker-cum-owner), vendor, vehicle no., driver name and mobile, agreed rate | Save, mark confirmed, back out | OPS | 1 | 03 |
| W-PLC-05 | Partial / failed placement | Handle shortfall | Pending lines, next best quote suggestion, failure reason | Re-post pending, mark failed | OPS, BM+ | 1 | 03 |
| W-PLC-06 | Own-fleet offer | Own vehicle first | Available own vehicles near origin | Allocate, skip | OPS | 1 | - |

## A5. Quotes
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-QUO-01 | Quote grid | Compare all quotes for a requirement | One row per broker: contact status chain (Sent, Delivered, Seen, Called, Quoted), rate, qty, availability, source, entered by; benchmark strip (lowest, average, median, last placed rate); variance colouring | Call, WhatsApp, enter rate, select | OPS, MKT, BM+ | 1 | 02 |
| W-QUO-02 | Assisted quote entry | Staff enter rate for a broker | Broker picker, rate, qty, availability, call note, voice entry | Save, confirm by WhatsApp | OPS, MKT | 1 | 02 |
| W-QUO-03 | Quote revisions | History of a quote | Timeline of edits with source | View | OPS, MKT, BM+ | 1 | - |
| W-QUO-04 | Select broker | Choose vendor | Reliability and history beside price, costlier-selection reason, approval trigger | Select, request approval | OPS, MKT | 1 | 02 |
| W-QUO-05 | Quote anomaly detail | Why a quote looks odd | AI explanation, benchmark chart | Accept, query vendor | OPS, MKT, BM+ | 1 | 12 |
| W-QUO-06 | Quote import (Excel / WhatsApp reply confirm) | Bulk rates | Parsed rates review | Confirm into grid | OPS | 1 | 15 |

## A6. Broker and owner network, own fleet
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-BRK-01 | Vendor list | Brokers, owners, broker-cum-owners | Table with type, base, app user, status, score | Add, filter, export | OPS, BM, ADM | 1 | 09 |
| W-BRK-02 | Vendor detail | Profile | Contacts, languages, routes, vehicles, linked owners, scorecard, quotes, blacklist flag | Edit, suspend, request blacklist | OPS, BM, ADM | 1 | 09 |
| W-BRK-03 | Add / edit vendor | Create | Name, firm, type, mobile, WhatsApp, language, base, GST/PAN | Save (pending approval) | OPS, BM, ADM | 1 | 09 |
| W-BRK-04 | Broker-route mapping | Route coverage | Route, vehicle types, approved branch, preferred flag | Add, remove | BM, ADM | 1 | 09 |
| W-BRK-05 | Owner-broker links and vehicles | Link vehicles and drivers | Owner, broker, vehicle, driver | Link, unlink | OPS, ADM | 1 | 09 |
| W-BRK-06 | Vendor approval queue | Approve new vendors | Pending list | Approve, reject | BM, ADM | 1 | - |
| W-BRK-07 | Inactive vendor review | R-31 | Inactive list | Keep, suspend, blacklist | BM, RM | 1 | 09 |
| W-BRK-08 | Vendor leaderboard | Monthly ranking | Rank by response, price, reliability | Publish to vendors | BM+, ADM | 2 | - |
| W-FLT-01 | Own fleet list | Company vehicles and drivers | Table with availability | Add, set status | OPS, BM | 1 | - |
| W-FLT-02 | Own fleet detail and availability | Update status | Available / on trip / maintenance, home branch | Save | OPS, BM | 1 | - |
| W-FLT-03 | Map view | Branches, vendors, routes | Map layers | Filter | BM+, OPS | 2 | - |

## A7. Tasks, timers, escalation, approvals, risk
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-ESC-01 | Branch task workspace | My and team tasks | Task list, timers, workload, acknowledge | Acknowledge, reassign, pause | OPS, BM | 1 | 10 |
| W-ESC-02 | Escalation centre | All escalations | Ladder view, level, who is next, SLA breach | Reassign, call, resolve | BM, RM, ZH, VP/GM, MD | 1 | 11 |
| W-ESC-03 | Escalation detail | One item history | Ladder timeline, notes | Reassign, add note | BM+ | 1 | 11 |
| W-ESC-04 | Reassign dialog | Change owner | User picker, reason | Confirm | BM+ | 1 | - |
| W-ESC-05 | Pause clock dialog | Stop timer | Reason | Pause, resume | OPS, MKT, BM | 1 | - |
| W-APR-01 | Approval queue | All pending approvals | Tabs by type (vendor, costlier selection, blacklist, extension, reopen) | Approve, reject | BM+, ADM | 1 | - |
| W-APR-02 | Approval detail | Decide | Request, evidence, history | Approve with note, reject with reason | Approver | 1 | - |
| W-BLK-01 | Risk and blacklist register | Four entities | Tabs: vendor, owner, vehicle, driver; status, review date | Request, view | BM+, ADM | 1 | 16 |
| W-BLK-02 | Blacklist request form | Raise | Entity picker, reason, evidence, linked placements | Submit | OPS, BM+ | 1 | 16 |
| W-BLK-03 | Reinstatement request | Lift | Reason | Submit | BM+ | 1 | 16 |

## A8. Rate intelligence
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-RTE-01 | Route rate history | Benchmarks | Route picker, last placed, MTD, 1/3/6/12 month averages, min/max/median, sample size, monthly chart | Switch to all-quotes view | OPS, MKT, BM+ | 1 | 12 |
| W-RTE-02 | Exceptions list | Placements above benchmark | Table with who selected | Review | BM+, CXO | 1 | 12 |
| W-RTE-03 | Seasonal and regional view | Seasonal averages, return-load advantage | Year-over-year lines, origin vs destination brokers | Filter | MKT, BM+ | 2 | 12 |
| W-RTE-04 | Historical rate import | Backfill rates | Upload, validate | Approve import | ADM | 2 | 15 |

## A9. Vendor finder, analytics, reports
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-VND-01 | Vendor finder | By route and vehicle: lowest, average, last rate, trips, reliability, contact | Filters, results table, contact buttons | Call, WhatsApp, send requirement | All staff (rates per permission) | 1 | 12 |
| W-ANA-01 | Analytics home | Entry to levels | Level tiles: company, zone, region, branch, employee, client, vendor, route | Open | MD..BM | 2 | - |
| W-ANA-02 | Funnels | Enquiry and placement funnels vs target | Two funnels, target input | Drill down | MD, CXO, MKT mgr | 1 | 01 |
| W-ANA-03 | Drill-down explorer | Company to record | Breadcrumb, table, chart | Drill, compare period | MD..BM | 2 | - |
| W-ANA-04 | Heatmaps | Routes, hours | Heatmap | Filter | MD..BM | 2 | - |
| W-ANA-05 | Period comparison | MTD, last month, same month last year | Side by side | Select periods | MD..BM | 2 | - |
| W-ANA-06 | Trend alerts | Rate spikes, falling conversion | Alert list | Create alert | MD..BM | 2 | - |
| W-ANA-07 | Scorecards and league tables | Employee, branch, broker | Tables with counts beside percentages | Filter | BM+ | 2 | - |
| W-ANA-08 | Ask in plain language | Natural-language Q&A | Question box (voice), answer, list behind | Ask, save view | MD..RM | 2 | - |
| W-ANA-09 | Saved views and favourites | Reuse | List | Open, schedule | All with access | 2 | - |
| W-RPT-01 | Reports library | Registers and reports | Report list with filters | Run, schedule | By permission | 1 | - |
| W-RPT-02 | Report viewer | View/export | Table, Excel/CSV/PDF export | Export | By permission | 1 | - |
| W-RPT-03 | Scheduled reports | Email/WhatsApp schedule | Schedule form | Create, pause | MD..BM | 2 | - |
| W-AI-03 | AI briefing archive | Past daily briefings | List | Open | MD..BM | 1 | - |

## A10. Communication, email, WhatsApp, announcements
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-COM-01 | Communication centre | Delivery tracking | Message log (channel, template, recipient, status, cost), failed with retry | Retry, filter | OPS, BM, ADM | 1 | 13 |
| W-COM-02 | Template manager | WhatsApp, SMS, email templates | EN/HI side by side, variables, Meta approval status | Edit, submit, preview | ADM | 1 | 13 |
| W-COM-03 | Channel settings | Provider and fallback | Retry, SMS fallback, quiet hours | Save | ADM | 1 | - |
| W-COM-04 | Cost dashboard | Monthly spend | By branch, category, template, budget alert | Set budget | ADM, CFO, MD | 1 | 13 |
| W-COM-05 | Notification preferences (global rules) | Mutable vs critical events | Event matrix | Save | ADM | 1 | - |
| W-WAP-01 | WhatsApp shared inbox | All replies in one inbox | Conversation list, thread, assignee, timer, AI rate suggestion | Assign, reply, confirm rate into grid | OPS, MKT, BM | 1 | 13 |
| W-WAP-02 | WhatsApp rate confirmation | Review parsed rate | Original, parsed rate, requirement picker | Confirm, edit | OPS | 1 | 13 |
| W-EML-01 | Shared email inbox | Mailboxes | Folder tree, list with owner, status, timer | Assign, label | MKT, OPS, BM+ | 1 | - |
| W-EML-02 | Email thread | Read and reply | Thread, AI category, extracted enquiry panel, AI draft (EN/HI), links | Create enquiry, edit draft, send, escalate | MKT, OPS, BM+ | 1 | - |
| W-EML-03 | Mailbox and rules settings | Connect, owner rules, timers | Mailbox list, rule builder | Save | ADM | 1 | - |
| W-EML-04 | Email templates and quick replies | EN/HI | Template list | Edit | ADM, MKT | 1 | - |
| W-EML-05 | Email scorecard | Response time | By person, branch, period | Filter | BM+ | 2 | - |
| W-EML-06 | Promise tracker | AI-detected promises | List with due date | Done, snooze | MKT, BM+ | 2 | - |
| W-ANN-01 | Announcements | Compose and history | Audience, language, channel | Send, schedule | ADM, MD, DIR, BM | 1 | - |

## A11. Organisation, masters, users, rules, integration, audit
| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| W-ORG-01 | Zones and regions | Hierarchy | Tree | Add, edit | ADM | 1 | - |
| W-ORG-02 | Branches | Branch master | Table, detail with locations covered | Add, edit | ADM | 1 | - |
| W-ORG-03 | Verticals, levels, designations | Switchable levels | Level toggles | Save | ADM | 1 | - |
| W-ORG-04 | Reporting lines and delegates | Escalation chain | Tree, delegate | Set | ADM, BM | 1 | - |
| W-MST-01 | Locations and aliases | PIN, city, state | Table, alias editor | Add | ADM | 1 | - |
| W-MST-02 | Routes | Origin, destination, return route, distance | Table | Add | ADM | 1 | - |
| W-MST-03 | Vehicle categories and types | Container, open body, trailer, tanker | Table | Add | ADM | 1 | - |
| W-MST-04 | Clients | Name, contacts, account owner | Table | Add, import | ADM, MKT | 1 | - |
| W-MST-05 | Reason codes | Cancel, fail, lost, blacklist, late quote | Table with EN/HI | Add | ADM | 1 | - |
| W-MST-06 | Working hours and holidays | Timer calendar | Calendar | Set | ADM | 1 | - |
| W-MST-07 | Master Excel import and validation | Upload, error file | Stepper: template, upload, validate, preview, approve | Upload, approve | ADM | 1 | 15 |
| W-MST-08 | Document store | RC, PAN, licence, expiry | File list | Upload | OPS, ADM | 2 | - |
| W-USR-01 | Users | Employees | Table | Add, deactivate, reset, log out device | ADM | 1 | 14 |
| W-USR-02 | User detail | Roles, area, manager, delegate | Form | Save | ADM | 1 | 14 |
| W-USR-03 | Roles and permissions | Module, action, scope, confidential groups | Permission matrix | Edit | ADM | 1 | 14 |
| W-USR-04 | Approval rules | Who approves what | Rule builder | Save | ADM | 1 | 14 |
| W-USR-05 | Sessions and devices | Remote logout | Device list | Log out | ADM | 1 | - |
| W-RUL-01 | Timers | Acknowledge, first quote, deadline | Timer table by type and priority | Save | ADM | 1 | - |
| W-RUL-02 | Escalation ladder | Levels and steps | Ladder editor | Save | ADM | 1 | 11 |
| W-RUL-03 | Matching rules and limits | Recipient caps | Rule form | Save | ADM | 1 | 08 |
| W-RUL-04 | Assignment rules | Branch rules | Rule list | Save | ADM | 1 | - |
| W-RUL-05 | Late-quote policy | Accept after deadline | Policy form | Save | ADM | 1 | - |
| W-AI-01 | AI settings and usage | Features on/off, monthly cap, masking | Toggles, usage chart | Save | ADM | 1 | - |
| W-AI-02 | AI suggestion log | Accepted or changed | Table | Filter | ADM, MD | 1 | - |
| W-INT-01 | Integration monitor | WhatsApp, email, SMS, maps, AI health | Status cards, queue depth | Retry | ADM | 1 | - |
| W-INT-02 | Import history | Past imports | Table | Download error file | ADM | 1 | 15 |
| W-AUD-01 | Audit log | Immutable change log | Table: user, role, branch, action, record, old/new, time, device, reason | Filter, export | ADM, MD, DIR | 1 | - |
| W-INT-03 | App adoption | Broker app adoption | Active in 30 days, phone-only | Invite via WhatsApp | ADM, BM+ | 2 | - |

**Web total: 119 screens** (counts include dialogs listed as screens).

```mermaid
flowchart TD
  Login[W-AUTH-01 Sign in] --> Home[W-DSH Role dashboard]
  Home --> Enq[Enquiries W-ENQ-01]
  Home --> Plc[Placements W-PLC-01]
  Home --> Brk[Broker network W-BRK-01]
  Home --> Rate[Rate history W-RTE-01]
  Home --> Esc[Escalations W-ESC-02]
  Home --> Rep[Analytics and reports W-ANA / W-RPT]
  Home --> Com[Communication W-COM / W-WAP / W-EML]
  Home --> Adm[Administration]
  Enq --> E2[W-ENQ-02..04 New] --> E5[W-ENQ-05 Match] --> E6[W-ENQ-06 Detail]
  E6 --> Q1[W-QUO-01 Quote grid] --> Q4[W-QUO-04 Select]
  E6 --> Plc2[W-PLC-02 Convert to placement]
  Plc --> P3[W-PLC-03 Detail] --> P4[W-PLC-04 Allocation]
  Brk --> B2[W-BRK-02 Detail] --> Bl[W-BLK-02 Blacklist request] --> Ap[W-APR-02]
  Esc --> Es3[W-ESC-03 Detail]
  Adm --> Org[W-ORG] & Mst[W-MST] & Usr[W-USR] & Rul[W-RUL] & Ai[W-AI-01] & Aud[W-AUD-01] & Int[W-INT-01]
```

---

# B. Windows Desktop App (Electron, same React code as Web, operations subset)

Primary users: OPS, MKT, BM at a desk all day. Focus: speed, keyboard, pop-up alerts that stay until acknowledged, many tabs.

| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| D-AUTH-01 | Sign-in | Login, remember device | ID, password, language | Sign in | All staff | 1 | - |
| D-AUTH-02 | Idle lock | Auto-logout lock | PIN or password | Unlock | All staff | 1 | - |
| D-DSH-01 | Role dashboard | KPI and live items | As W-DSH-05/06/07 by role | Open | All staff | 1 | 01 |
| D-ESC-01 | My tasks | Tasks with live countdowns | Task list, timers, acknowledge | Acknowledge, open | OPS, MKT, BM | 1 | 10 |
| D-ESC-02 | Alert pop-up | Windows toast, persists until acknowledged, sound for critical | Title, requirement, countdown | Acknowledge, open, snooze (non-critical) | All staff | 1 | - |
| D-ESC-03 | Alert history | Missed alerts | List | Open | All staff | 1 | - |
| D-ENQ-01 | Quick post enquiry | One-screen post, copy previous, keyboard shortcuts | Form, recent routes, recipients preview | Post, copy previous | MKT, OPS | 1 | 05, 06 |
| D-ENQ-02 | Enquiry list | Tabs | Table | Open in tab | MKT, OPS | 1 | 05 |
| D-ENQ-03 | Enquiry detail tab | As W-ENQ-06 | - | - | MKT, OPS | 1 | 02 |
| D-PLC-01 | Quick post placement | Fast placement post | Form, own-fleet check | Post | OPS, MKT | 1 | 03 |
| D-PLC-02 | Placement list | Tabs | Table | Open | OPS, MKT | 1 | 03 |
| D-PLC-03 | Placement detail tab | Allocation lines | As W-PLC-03 | Add allocation | OPS | 1 | 03 |
| D-QUO-01 | Quote grid | Click-to-call, call notes, fast rate entry (F2, Enter down) | Grid | Call, enter rate, select | OPS, MKT | 1 | 02 |
| D-QUO-02 | Compare and select | Side by side with benchmark | Compare panel | Select | OPS, MKT | 1 | 02 |
| D-QUO-03 | Call note dialog | Log a call | Outcome, note | Save | OPS | 1 | - |
| D-BRK-01 | Broker search | By route, vehicle, city | Filters, results | Call, WhatsApp | OPS, MKT | 1 | 09 |
| D-RTE-01 | Instant route rate check | Type a route, see benchmark | Route inputs, benchmark card | Open history | OPS, MKT | 1 | 12 |
| D-VND-01 | Vendor finder | As W-VND-01 | - | - | OPS, MKT, BM | 1 | 12 |
| D-WAP-01 | WhatsApp inbox | Shared inbox | As W-WAP-01 | Assign, reply | OPS, MKT | 1 | 13 |
| D-EML-01 | Email inbox | Shared inbox and thread with AI draft | As W-EML-01/02 | Reply | MKT, OPS | 1 | - |
| D-IMP-01 | Excel import / export | Quote sheets, enquiry sheets | Upload, preview | Import, export | OPS, MKT | 1 | 15 |
| D-DOC-01 | Attachment preview | Preview PDF, Excel, images | Viewer | Open, save | OPS, MKT | 1 | - |
| D-SET-01 | Settings | Language, density, notification sound, shortcuts, updates | Preferences | Save | All staff | 1 | - |
| D-SET-02 | Update and crash report | Auto-update, send crash report | Dialog | Restart now, later | All staff | 1 | - |
| D-HLP-01 | Help | Videos, shortcut sheet | Library | Play | All staff | 1 | - |

**Desktop total: 25 screens.** Screens D-ENQ-03, D-PLC-03, D-EML-01 and D-WAP-01 reuse web components in tabs.

```mermaid
flowchart TD
  L[D-AUTH-01 Sign in] --> H[D-DSH-01 Dashboard]
  H --> T[D-ESC-01 My tasks]
  H --> E[D-ENQ-02 Enquiries] --> E1[D-ENQ-01 Quick post]
  H --> P[D-PLC-02 Placements] --> P1[D-PLC-01 Quick post] --> P3[D-PLC-03 Detail]
  E --> Q[D-QUO-01 Quote grid] --> C[D-QUO-02 Compare] 
  Q --> N[D-QUO-03 Call note]
  H --> B[D-BRK-01 Broker search]
  H --> R[D-RTE-01 Route rate]
  H --> I[D-WAP-01 WhatsApp / D-EML-01 Email]
  A[D-ESC-02 Alert pop-up] -.opens.-> T
  A -.opens.-> Q
```

---

# C. ATOL Partner app (Flutter, flavor `partner`) - brokers, lorry owners, broker-cum-owners

Rules: Hindi or English chosen at first launch, one job per screen, 48 dp targets, voice on text and rate fields, offline outbox. Bottom navigation: Requirements, My quotes, Placements, Profile (Owners get a fifth, "My vehicles", inside Profile if 4 tabs are required).

| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| P-AUTH-01 | Language choice | First launch | Two big buttons हिन्दी / English | Choose | BRK, OWN | 1 | M01 |
| P-AUTH-02 | Mobile number | Sign in | Phone keypad, 10-digit | Send OTP | BRK, OWN | 1 | M01 |
| P-AUTH-03 | OTP entry | Verify | 6 boxes, auto-read, resend timer | Verify, resend | BRK, OWN | 1 | M01 |
| P-AUTH-04 | Not approved / suspended | Explain state | Message, call helpdesk | Call | BRK, OWN | 1 | - |
| P-AUTH-05 | New phone / device change | Re-verify | OTP, notice of logout on old device | Verify | BRK, OWN | 1 | - |
| P-HLP-01 | Welcome tour | 4 steps | Cards | Next, skip | BRK, OWN | 1 | - |
| P-DSH-01 | Home (requirements list) | New requirements | Cards: route, vehicle, qty, deadline chip; unsent banner | Open, call ATOL | BRK, OWN | 1 | M02 |
| P-DSH-02 | Requirements empty / offline state | No items | Illustration, last updated | Refresh | BRK, OWN | 1 | - |
| P-QUO-01 | Requirement details | Read the requirement | Route, vehicle, qty, loading date, quote-by timer, read-aloud | Quote now, call ATOL, not available | BRK, OWN | 1 | M03 |
| P-QUO-02 | Your quotation | One-screen quote | Rate (keypad, words echo, voice), quantity, availability, remarks, Submit, Call ATOL traffic | Submit, call | BRK, OWN | 1 | M04 |
| P-QUO-03 | Confirm quote | Dialog | Values restated | Yes send, go back | BRK, OWN | 1 | M04 |
| P-QUO-04 | Quote sent success | Success state | Summary, edit until deadline | Edit, home | BRK, OWN | 1 | M05 |
| P-QUO-05 | My quotes | Pending / selected / not selected | Tabs, chips incl. "Not sent" | Open, edit | BRK, OWN | 1 | M05 |
| P-QUO-06 | Edit quotation | Change rate before deadline | As P-QUO-02 prefilled | Save, withdraw | BRK, OWN | 1 | M06 |
| P-QUO-07 | Withdraw confirm | Dialog | Warning | Withdraw, keep | BRK, OWN | 1 | M06 |
| P-QUO-08 | Not available / decline | Reason chips | Reason | Send | BRK, OWN | 1 | - |
| P-QUO-09 | Deadline passed / late quote | Explain | Message, call ATOL, late quote if allowed | Call, send late | BRK, OWN | 1 | - |
| P-PLC-01 | My placements | Selected jobs | List with status | Open | BRK, OWN | 1 | M07 |
| P-PLC-02 | Placement detail | Job details | Route, rate, reporting time, ATOL contact | Add vehicle, call | BRK, OWN | 1 | M07 |
| P-PLC-03 | Vehicle confirmation step 1 | Vehicle number | Plate input, scan | Next | BRK, OWN | 1 | M07 |
| P-PLC-04 | Vehicle confirmation step 2 | Driver name and mobile | Contact picker, keypad | Next | BRK, OWN | 1 | M07 |
| P-PLC-05 | Vehicle confirmation review | Confirm | Summary | Confirm, edit | BRK, OWN | 1 | M07 |
| P-PLC-06 | Confirmation success | Success | Reporting reminder | Done | BRK, OWN | 1 | M07 |
| P-PLC-07 | Cannot supply (back out) | Reason | Reason chips, warning about score | Confirm | BRK, OWN | 1 | - |
| P-PRF-01 | Profile | Language, number, help | Info rows | Change language, log out | BRK, OWN | 1 | - |
| P-PRF-02 | My score and leaderboard | Score, rank | Score ring, rank list, tips | View | BRK, OWN | 2 | - |
| P-PRF-03 | My vehicles (owners) | Availability | Vehicle list, free dates | Mark free | OWN | 2 | - |
| P-PRF-04 | My routes | Routes served | Route chips | Request change | BRK, OWN | 2 | - |
| P-ANN-01 | Announcements | From ATOL | List | Open | BRK, OWN | 1 | - |
| P-ANN-02 | Notification centre | All alerts, searchable | List | Open | BRK, OWN | 1 | - |
| P-HLP-02 | Help videos | Hindi first | Video list | Play | BRK, OWN | 1 | - |
| P-HLP-03 | Call helpdesk | Tap to call | Number, hours | Call | BRK, OWN | 1 | - |
| P-SET-01 | Settings | Notification mutes (non-critical), text size | Toggles | Save | BRK, OWN | 1 | - |
| P-SET-02 | Outbox | Unsent items | List with state | Retry | BRK, OWN | 1 | - |

**Partner total: 34 screens.**

```mermaid
flowchart TD
  A1[P-AUTH-01 Language] --> A2[P-AUTH-02 Mobile] --> A3[P-AUTH-03 OTP] --> T[P-HLP-01 Tour] --> H[P-DSH-01 Requirements]
  Push[Push or WhatsApp alert] -.deep link.-> D
  H --> D[P-QUO-01 Details] --> Q[P-QUO-02 Quote] --> C[P-QUO-03 Confirm] --> S[P-QUO-04 Sent]
  D --> N[P-QUO-08 Not available]
  S --> MQ[P-QUO-05 My quotes] --> E[P-QUO-06 Edit]
  H --- MQ
  H --- PL[P-PLC-01 Placements] --> PD[P-PLC-02 Detail] --> V1[P-PLC-03 Vehicle] --> V2[P-PLC-04 Driver] --> V3[P-PLC-05 Review] --> V4[P-PLC-06 Done]
  H --- PR[P-PRF-01 Profile] --> SC[P-PRF-02 Score] & HL[P-HLP-02 Help] & ST[P-SET-01 Settings] & OB[P-SET-02 Outbox] & AN[P-ANN-02 Notifications]
```

---

# D. ATOL Team app (Flutter, flavor `team`) - operations and marketing staff on the move

Bottom navigation: Tasks, Enquiries, Inbox (email and WhatsApp), More.

| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| T-AUTH-01 | Sign in | User ID and password, optional OTP | Fields, language | Sign in | OPS, MKT, BM | 1 | M08 |
| T-AUTH-02 | Language and tour | First login | Language, tour | Start | OPS, MKT, BM | 1 | - |
| T-ESC-01 | Task dashboard | My tasks with timers, alerts | Task cards, countdown chips, red items first | Acknowledge, open | OPS, MKT | 1 | M08 |
| T-ESC-02 | Task detail | Requirement summary | Header, timeline, next action | Acknowledge, reassign request, need help | OPS, MKT | 1 | M08 |
| T-ESC-03 | Escalation received | Escalated item | Level, reason, history | Acknowledge, call owner | OPS, MKT, BM | 1 | M10 |
| T-ESC-04 | Need help / manual escalation | Raise | Reason | Send | OPS, MKT | 1 | M10 |
| T-ESC-05 | Pause clock | Reason | Reason chips | Pause | OPS, MKT | 1 | - |
| T-ENQ-01 | Enquiry list | Mine and team | Cards | Open, new | MKT, OPS | 1 | - |
| T-ENQ-02 | New enquiry (stepper) | Post on the move | Steps: customer, route (PIN fill), vehicle and qty, timing, review | Post, copy previous | MKT, OPS | 1 | 05 |
| T-ENQ-03 | Enquiry detail | Status, quotes | Summary, best quote vs benchmark | Mark rate sent, close | MKT, OPS | 1 | 02 |
| T-ENQ-04 | Create enquiry from paste | AI fills form from pasted or forwarded message | Paste box, parsed form | Check, post | MKT, OPS | 1 | - |
| T-PLC-01 | Placement list | Mine | Cards with progress | Open, new | OPS, MKT | 1 | 03 |
| T-PLC-02 | New placement (stepper) | Post | Steps | Post | OPS, MKT | 1 | 03 |
| T-PLC-03 | Placement detail | Allocation lines | Lines, pending count | Add allocation | OPS | 1 | 03 |
| T-PLC-04 | Vehicle confirmation | Vehicle, driver | Stepper | Confirm | OPS | 1 | M07 |
| T-QUO-01 | Quote grid (mobile) | Vendors and rates | Vendor cards: status, rate, call/WhatsApp | Call, WhatsApp, enter rate | OPS, MKT | 1 | M09 |
| T-QUO-02 | Staff-assisted quote | Enter on behalf, voice entry | Vendor, rate (keypad, voice), qty, availability, note | Save | OPS, MKT | 1 | M09 |
| T-QUO-03 | Compare and select | With benchmark | List | Select vendor | OPS, MKT | 1 | M09 |
| T-QUO-04 | Confirm assisted entry | Dialog; broker gets WhatsApp confirmation | Values | Confirm | OPS, MKT | 1 | M09 |
| T-INB-01 | Inbox (email and WhatsApp) | Items assigned to me | Tabs, owner, timer | Open | OPS, MKT | 1 | - |
| T-INB-02 | Email thread | Read, AI category, draft | Thread, AI draft EN/HI | Edit, send, assign | MKT, OPS | 1 | - |
| T-INB-03 | WhatsApp conversation | Reply with AI rate suggestion | Thread, parsed rate chip | Confirm rate, reply | OPS, MKT | 1 | - |
| T-INB-04 | Create enquiry from email | Extracted fields review | Form | Create | MKT | 1 | - |
| T-VND-01 | Vendor finder | Route and vehicle | Filters, results | Call, WhatsApp | OPS, MKT | 1 | 12 |
| T-FLT-01 | Own-fleet availability | See and set | List | Set status | OPS, BM | 1 | - |
| T-RTE-01 | Route rate check | Benchmarks | Route, card | View | OPS, MKT | 1 | 12 |
| T-ANN-01 | Notifications and announcements | In-app inbox | List | Open | All staff | 1 | - |
| T-SET-01 | Settings and profile | Language, mutes, devices | Rows | Save | All staff | 1 | - |
| T-SET-02 | Outbox | Unsent items | List | Retry | All staff | 1 | - |
| T-HLP-01 | Help | Videos, call helpdesk | List | Play | All staff | 1 | - |

**Team total: 30 screens.**

```mermaid
flowchart TD
  L[T-AUTH-01 Sign in] --> D[T-ESC-01 Task dashboard]
  D --> TD[T-ESC-02 Task detail] --> Q[T-QUO-01 Quote grid] --> A[T-QUO-02 Assisted quote] --> C[T-QUO-04 Confirm]
  Q --> S[T-QUO-03 Select vendor] --> PV[T-PLC-04 Vehicle confirm]
  D --> ES[T-ESC-03 Escalation]
  D --- EN[T-ENQ-01 Enquiries] --> N[T-ENQ-02 New] 
  EN --> P[T-ENQ-04 From paste]
  D --- PL[T-PLC-01 Placements] --> PN[T-PLC-02 New] --> PD[T-PLC-03 Detail]
  D --- IN[T-INB-01 Inbox] --> EM[T-INB-02 Email] --> CE[T-INB-04 Create enquiry]
  IN --> WA[T-INB-03 WhatsApp]
  D --- MO[More] --> VF[T-VND-01 Vendor finder] & FL[T-FLT-01 Fleet] & RT[T-RTE-01 Rates] & ST[T-SET-01 Settings]
```

---

# E. ATOL Management app (Flutter, flavor `management`) - MD to Branch Managers, administrators

Bottom navigation: Overview, Approvals, Escalations, Inbox, More. Short sessions; one number and one action first.

| ID | Screen | Purpose | Main components | Actions | Roles | Ph | Image |
|---|---|---|---|---|---|---|---|
| M-AUTH-01 | Sign in | ID and password, OTP | Fields | Sign in | MD..BM, ADM | 1 | - |
| M-AUTH-02 | Language and tour | First login | Language, tour | Start | MD..BM | 1 | - |
| M-DSH-01 | Management overview | Live figures for my area | KPI tiles, funnels, red items, escalations, approvals count | Drill down | MD..BM | 1 | M11 |
| M-DSH-02 | Daily AI briefing | Morning summary | Pending work, red items, unusual rates, unanswered emails; source links | Open item, listen (TTS) | MD..BM | 1 | M11 |
| M-ANA-01 | Funnels | Enquiry and placement | Simple funnel charts vs target | Drill | MD..BM | 1 | M11 |
| M-ANA-02 | Branch performance | Ranking | League table, score trend | Open branch | MD..RM | 1 | M12 |
| M-ANA-03 | Zone and region comparison | Areas | Bars | Drill | MD, DIR, VP/GM, ZH | 2 | M12 |
| M-ANA-04 | Branch detail | One branch | Response time, overdue, placement success, fleet use | Call BM | MD..RM | 1 | M12 |
| M-ANA-05 | Employee scorecard | Person | KPIs with counts | Call | BM+ | 2 | - |
| M-ANA-06 | Client analytics | Conversion, lost reasons | Charts | Drill | CXO, MD | 2 | - |
| M-ANA-07 | Vendor analytics | Wins, competitiveness, inactivity | Charts | Open vendor | BM+ | 2 | - |
| M-ANA-08 | Route and rate trend | Rate trend, season, outlook | Line chart | Change period | BM+ | 2 | 12 |
| M-ANA-09 | Period comparison and heatmap | Compare | Simple charts | Select | MD..BM | 2 | - |
| M-ANA-10 | Ask in plain language | Voice or text question | Box, answer, list behind | Ask, save | MD..RM | 2 | - |
| M-ANA-11 | Trend alerts | Rate spikes etc. | List | Open | MD..BM | 2 | - |
| M-APR-01 | Approval queue | New vendors, costlier selection, blacklist, extension | List by type with amount and age | Open | BM+, ADM | 1 | - |
| M-APR-02 | Approval detail | Decide | Request, benchmark, history | Approve, reject (reason) | Approver | 1 | - |
| M-APR-03 | Approval confirm | Dialog | Amount restated | Confirm | Approver | 1 | - |
| M-ESC-01 | Escalations | Open critical items | Cards by level | Acknowledge, reassign, call | MD..BM | 1 | M10 |
| M-ESC-02 | Escalation detail | Ladder history | Timeline | Reassign, add note | MD..BM | 1 | M10 |
| M-ESC-03 | Reassign | Pick person | User list | Confirm | BM+ | 1 | - |
| M-INB-01 | Unanswered email and WhatsApp | In my area | List, timers | Reply, assign, escalate | MD..BM | 1 | - |
| M-INB-02 | Email thread with AI draft | Reply | Thread, draft | Send, assign | MD..BM | 1 | - |
| M-INB-03 | WhatsApp thread | Reply or assign | Thread | Reply, assign | BM+ | 1 | - |
| M-VND-01 | Vendor finder | Route, rates, contact | Filters, results | Call, WhatsApp | MD..BM | 1 | 12 |
| M-ANN-01 | Announcements | Send to staff and vendors | Audience, text EN/HI, AI translate | Send | MD, DIR, BM, ADM | 1 | - |
| M-ANN-02 | Notification centre | Alerts history | List | Open | MD..BM | 1 | - |
| M-ADM-01 | User access | Activate, deactivate, reset, log out lost phone | User list | Deactivate, log out device | ADM | 1 | 14 |
| M-ADM-02 | User detail | Devices | Device list | Log out | ADM | 1 | - |
| M-SET-01 | Settings and profile | Language, mutes, briefing time | Rows | Save | MD..BM | 1 | - |
| M-SET-02 | Outbox | Unsent actions | List | Retry | MD..BM | 1 | - |
| M-HLP-01 | Help | Videos, helpdesk | List | Play | MD..BM | 1 | - |

**Management total: 32 screens.**

```mermaid
flowchart TD
  L[M-AUTH-01 Sign in] --> O[M-DSH-01 Overview]
  O --> B[M-DSH-02 AI briefing]
  O --> F[M-ANA-01 Funnels] --> BP[M-ANA-02 Branch performance] --> BD[M-ANA-04 Branch detail] --> E5[M-ANA-05 Employee]
  O --- AP[M-APR-01 Approvals] --> AD[M-APR-02 Detail] --> AC[M-APR-03 Confirm]
  O --- ES[M-ESC-01 Escalations] --> ED[M-ESC-02 Detail] --> RA[M-ESC-03 Reassign]
  O --- IN[M-INB-01 Inbox] --> EM[M-INB-02 Email] & WA[M-INB-03 WhatsApp]
  O --- MO[More] --> VF[M-VND-01 Vendor finder] & AQ[M-ANA-10 Ask] & AN[M-ANN-01 Announce] & AU[M-ADM-01 Users] & ST[M-SET-01 Settings]
```

---

## Totals

| App | Screens |
|---|---|
| Web Admin Portal (W) | 119 |
| Windows Desktop (D) | 25 |
| Partner (P) | 34 |
| Team (T) | 30 |
| Management (M) | 32 |
| **Total** | **240** |

## Concept-image coverage

| Image | Used by |
|---|---|
| client-demo 01 Operations dashboard | W-DSH-01, W-DSH-02, D-DSH-01, W-ANA-02 |
| 02 Quotation comparison | W-QUO-01, W-QUO-04, D-QUO-01/02 |
| 03 Vehicle placement | W-PLC-02..05, D-PLC, T-PLC |
| 04 Broker mobile flow | P-QUO, P-PLC (see M-series) |
| 05 New immediate enquiry | W-ENQ-02, D-ENQ-01, T-ENQ-02 |
| 06 Multiple-vehicle enquiry | W-ENQ-03 |
| 07 Contractual RFQ | W-ENQ-04 |
| 08 Recipient matching | W-ENQ-05, W-RUL-03 |
| 09 Broker network | W-BRK-01..07, D-BRK-01 |
| 10 Branch task workspace | W-ESC-01, W-DSH-06/07, D-ESC-01 |
| 11 Escalation centre | W-ESC-02/03, W-RUL-02 |
| 12 Rate intelligence | W-RTE-01..03, W-VND-01, T-RTE-01 |
| 13 Communication centre | W-COM-01/02/04, W-WAP-01/02 |
| 14 Roles and permissions | W-USR-01..04 |
| 15 Excel import validation | W-MST-07, W-ENQ-10, W-QUO-06 |
| 16 Risk and blacklist | W-BLK-01..03 |
| mobile-demo M01 to M12 | P-AUTH, P-DSH, P-QUO, P-PLC, T-AUTH, T-ESC, T-QUO, M-DSH, M-ANA, M-ESC (as marked) |

Gaps with no concept image (design from the system in 03): email inbox, AI briefing, ask-in-plain-language, announcements, approvals, own fleet, settings, help, and all dialogs.
