# 02 - Requirements Traceability

Every ATOL requirement from the Blueprint (R-01 to R-67) mapped to its source, label, module, Annexure A item, phase and the user stories that cover it. R-34 does not exist in the Blueprint (the numbering skips it); it is intentionally unused.

**Labels:** Confirmed = stated by ATOL; Required = needed by a confirmed feature; Recommended = Splicity suggestion needing ATOL approval; To confirm = needs an ATOL decision (see [05-open-questions.md](05-open-questions.md)).

**Annexure A** is the contractual checklist (A1-A24). Phase 1 = A1-A18, Phase 2 = A19-A22, Phase 3 = A23, A24 = all phases.

## 1. Requirement to story map

| Req | Source quote / summary | Label | Module(s) | Annexure A | Phase | User stories |
|---|---|---|---|---|---|---|
| R-01 | Two kinds of daily work, enquiry and placement. Quote: 'do tareeke ke kaam - inquiry aur placement'. Two record types with own rules, timers, recipients | Confirmed | M03, M04 | A5, A6 | 1 | US-M03-01, US-M03-07, US-M03-08, US-M03-10, US-M03-13, US-M03-14, US-M04-01, US-M04-10 |
| R-02 | Three enquiry types: single, multiple and contractual ('single, multiple aur contractual inquiry') | Confirmed | M03 | A5 | 1 | US-M03-01, US-M03-02, US-M03-03, US-M03-04 |
| R-03 | Urgency or duration: immediate, 3, 6, 12 months or custom ('aaj kal mein ... 3, 6 mahina, saal bhar ka contract') | Confirmed | M03 | A5 | 1 | US-M03-04, US-M03-05 |
| R-04 | Small enquiries (5-10 vehicles) entered individually, field by field with vehicle lines | Confirmed | M03 | A5 | 1 | US-M03-01, US-M03-02, US-M03-09 |
| R-05 | Large or contract enquiries posted with the customer email or RFQ attached | Confirmed | M03, M18 | A5, A16 | 1 | US-M03-03, US-M03-04 |
| R-06 | Enquiries that go by email/attachment reach internal branches only | Confirmed | M03 | A5 | 1 | US-M03-03, US-M03-06 |
| R-07 | Contract (year-long) enquiries never go to brokers ('broker koi role play nahi karta') | Confirmed | M03 | A5 | 1 | US-M03-04, US-M03-06 |
| R-08 | Only immediate enquiries go to brokers; all others go to branches by email and WhatsApp, in-house only | Confirmed | M03 | A5 | 1 | US-M03-06, US-M03-07, US-M03-15 |
| R-09 | Placement goes to all eligible brokers, branches, return-vehicle branches and operational in-charges | Confirmed | M04 | A6 | 1 | US-M04-01, US-M04-02, US-M04-03, US-M04-04, US-M04-06, US-M04-07, US-M04-08, US-M04-09 |
| R-10 | Broker mobile app so brokers enter their rate directly | Confirmed | M06, M21 | A8, A14 | 1 | US-M06-01, US-M06-02, US-M06-14 |
| R-11 | One-step rate entry from the alert or pop-up, minimum effort | Confirmed | M06 | A8 | 1 | US-M06-01, US-M06-02 |
| R-12 | A vehicle's rate has 'two parts'; exact meaning unknown, quote form field behind a setting until Q-01 is answered | To confirm | M06 | A8 | 1 | US-M06-03 |
| R-13 | Broker can edit the price later; edit or withdraw before the deadline, all revisions kept | Confirmed | M06 | A8 | 1 | US-M06-04, US-M06-08, US-M06-09 |
| R-14 | Branch traffic person can phone the broker and enter the rate in that broker's column (assisted entry) | Confirmed | M06 | A8 | 1 | US-M06-05, US-M06-11, US-M06-12 |
| R-15 | Five approved vendors per route, pre-decided, shown as a grid in a fixed format | Confirmed | M02, M05, M06 | A3, A8 | 1 | US-M02-07, US-M05-08, US-M06-07, US-M06-10, US-M06-15 |
| R-16 | Educate phone-only brokers to quote directly; track phone-only brokers and app adoption | Required | M06, M13 | A22 | 2 (flag in 1) | US-M06-13, US-M13-13 |
| R-17 | Auto WhatsApp message to each eligible broker as soon as the enquiry is posted | Confirmed | M08 | A10 | 1 | US-M08-01, US-M08-06 |
| R-18 | Message shows the responsible traffic person's name and number to call | Confirmed | M08, M06 | A10 | 1 | US-M06-12, US-M08-02 |
| R-19 | Timers: placement half an hour to one hour; enquiry 3-24 hours; configurable | Confirmed | M07, M16, M04 | A9 | 1 | US-M02-05, US-M04-07, US-M04-11, US-M07-01, US-M07-02, US-M07-03, US-M07-07, US-M07-09, US-M07-12, US-M16-01, US-M16-05 |
| R-20 | Approved vendor master exported from the existing software to Excel, uploaded; routes finalised after | Confirmed | M15, M02, M05 | A3, A4 | 1 | US-M02-07, US-M05-15, US-M15-01, US-M15-02, US-M15-03, US-M15-04, US-M15-05 |
| R-21 | New vendors keep being added at any time | Confirmed | M05, M02, M15 | A3 | 1 | US-M02-07, US-M05-10, US-M05-15, US-M15-05 |
| R-22 | Later: existing software accepts an entry only with a token issued by the platform; two-way sync | Confirmed | M15 | A23 | 3 | US-M15-06, US-M15-07, US-M15-08, US-M15-10, US-M15-11 |
| R-23 | Previous rate and average shown against every new quote ('15 din pehle 10,000 ... zyada hai ki kam') | Confirmed | M09, M06, M19 | A11 | 1 | US-M06-07, US-M09-01, US-M09-04, US-M09-05, US-M09-09, US-M19-05 |
| R-24 | Averages for 1, 3, 6, 12 months and quarterly; seasonal and regional analysis | Confirmed | M09 | A11 (averages), A19 (seasonal, regional) | 1 and 2 | US-M09-03, US-M09-04, US-M09-07, US-M09-08, US-M09-10, US-M09-11, US-M19-12 |
| R-25 | Branch master for all 30-38 company-owned branches | Confirmed | M01 | A1 | 1 | US-M01-01, US-M01-02 |
| R-26 | Master design is the heavy first workstream ('masters pe bahut zyada kaam') | Confirmed | M02, M14, M15 | A3 | 1 | US-M02-01, US-M02-02, US-M02-03, US-M02-04, US-M02-05, US-M02-08, US-M02-09, US-M02-10, US-M02-11, US-M14-06, US-M15-03 |
| R-27 | Any authorised user in any branch sees eligible brokers with numbers for a live requirement and can enter rates | Confirmed | M05 | A7 | 1 | US-M05-09 |
| R-28 | Reporting hierarchy with automatic alerts to superiors when a branch does not respond or a vehicle fails | Confirmed | M01, M07, M13 | A1, A9, A13 | 1 | US-M01-07, US-M01-08, US-M01-10, US-M07-01, US-M07-04, US-M07-05, US-M07-06, US-M07-08, US-M07-10, US-M07-11, US-M13-01, US-M13-02, US-M13-03, US-M13-04, US-M13-05, US-M13-06, US-M13-07, US-M13-08, US-M13-09, US-M13-10, US-M13-12 |
| R-29 | Employee, branch and broker scorecards ('software bata dega kitna responsive') | Confirmed | M10, M13 | A20 | 2 | US-M10-01, US-M10-02, US-M10-03, US-M10-04, US-M10-05, US-M10-08, US-M10-09, US-M10-10, US-M13-06 |
| R-30 | Department and role based access; each user sees only their scope | Confirmed | M01, M12, M14 | A1, A2 | 1 | US-M01-05, US-M01-12, US-M12-01, US-M12-02, US-M12-06, US-M12-07, US-M12-08, US-M12-09, US-M12-10, US-M14-01, US-M14-02, US-M14-04, US-M14-05, US-M14-07 |
| R-31 | Inactive-broker flag after 6 months; blacklist for vehicle, driver, owner and vendor | Confirmed | M10, M11, M04, M05 | A12 (blacklist), A20 (review) | 1 (flag, blacklist), 2 (review) | US-M04-05, US-M05-11, US-M10-06, US-M10-07, US-M11-01, US-M11-02, US-M11-03, US-M11-04, US-M11-05, US-M11-06, US-M11-07, US-M11-08, US-M11-09 |
| R-32 | Matching by route, vehicle type and both ends of the route; reverse vehicles are cheaper | Confirmed | M05, M02 | A7, A3 | 1 | US-M02-01, US-M02-02, US-M05-05, US-M05-07, US-M05-08, US-M05-12, US-M09-08 |
| R-33 | WhatsApp and app alerts are the main channels; email for large enquiries | Confirmed | M08, M16, M17 | A10 | 1 | US-M08-03, US-M08-04, US-M08-05, US-M08-07, US-M08-09, US-M08-10, US-M08-13, US-M16-03, US-M16-06, US-M17-08, US-M17-09 |
| R-35 | No cap on requirement volume; scalable design; messaging cost metered and controlled | Confirmed | M08, M13 | A10 | 1 | US-M08-08, US-M08-11, US-M08-12, US-M13-13 |
| R-36 | Operational users never see earnings, profit or loss, FDs, assets or margin, not even on dashboards | Confirmed | M12, M20, M14 | A2 | 1 | US-M12-03, US-M12-04, US-M12-05, US-M12-11, US-M12-12, US-M14-03, US-M20-06 |
| R-37 | Outstanding amounts may be visible to operational users | Confirmed | M12, M15 | A2, A23 | 1 (field), 3 (feed from existing software) | US-M12-05, US-M15-09 |
| R-38 | Customer-wise and vendor-wise needs will follow; configurable design, further needs through change requests | Confirmed | M16 | A2, A24 | 1 | US-M16-02, US-M16-04, US-M16-05, US-M16-07, US-M16-08, US-M16-09, US-M16-10 |
| R-39 | Hierarchy MD, Directors, VP, GM, RM, Branch Manager, operational person; reporting and escalation follow it | Confirmed | M01 | A1 | 1 | US-M01-03, US-M01-04, US-M01-05, US-M01-08, US-M01-11, US-M01-13 |
| R-40 | CMO and CFO below Directors, each heading their vertical | Confirmed | M01 | A1 | 1 | US-M01-03, US-M01-04 |
| R-41 | East, North, South, West zones with Zonal Operational Heads; branch to region to zone roll-up | Confirmed | M01 | A1 | 1 | US-M01-01, US-M01-05, US-M01-08 |
| R-42 | Marketing reports to Directors / head office today; same levels exist for marketing in future | Confirmed | M01 | A1 | 1 | US-M01-09 |
| R-43 | Any level can be switched off per vertical ('apan disable kar denge'); vacant levels skipped | Confirmed | M01 | A1 | 1 | US-M01-06, US-M01-07 |
| R-44 | Client master under marketing, each client with an account owner | Confirmed | M02 | A3 | 1 | US-M02-06 |
| R-45 | Lorry brokers and, under them, lorry owners as separate vendor types with owner-broker links | Confirmed | M05 | A3 | 1 | US-M05-01, US-M05-02, US-M05-03, US-M05-11 |
| R-46 | Broker-cum-owner places vehicles directly and via broker; third vendor type | Confirmed | M05 | A3 | 1 | US-M05-01, US-M05-14 |
| R-47 | Own fleet ('self, company own fleet') vehicles and drivers allocatable as a source | Confirmed | M05, M04 | A3, A7 | 1 | US-M04-12, US-M05-04, US-M05-06, US-M09-06 |
| R-48 | Enquiry conversion funnel: 1,000 enquiries to 500 best rates to 400 rate not updated to 100 converted | Confirmed | M20 | A13 | 1 | US-M20-01 |
| R-49 | Placement funnel: 800 requested, 500 placed, 300 failed; optional ATOL-set success target | Confirmed | M20 | A13 | 1 | US-M20-02, US-M20-13 |
| R-50 | 'Rate sent to client' step; enquiries not updated in time flagged and counted as a loss reason ('400 rate not updated') | Confirmed | M03, M07, M20 | A5 | 1 | US-M03-11, US-M03-12, US-M03-13, US-M07-12, US-M20-13 |
| R-51 | Month-to-date ('mom to day') rate view beside the 1/3/6/12-month averages | Confirmed | M09 | A11 | 1 | US-M09-02 |
| R-52 | Rates arriving by WhatsApp reply or Excel sheet recorded or imported into the quote grid with source ('Ex / WP to app') | Confirmed | M06, M17 | A8 | 1 | US-M06-06, US-M17-01, US-M17-04, US-M17-07 |
| R-53 | About 90% of vehicles come through brokers; share by source (broker, owner, own fleet) tracked | Confirmed | M05, M20, M13 | A13 | 1 | US-M05-13, US-M13-11, US-M20-03 |
| R-54 | An app for clients is wanted; phase and contents to be agreed (Q-23). Placeholder only, no client login in Phase 1 | To confirm | M21 | None (outside Annexure A) | Future (Q-23) | US-M21-15 |
| R-55 | Must not be complicated; simple screens, large buttons, icons, voice input, minimum typing | Confirmed | M21, M19, M23, M06 | A15 | 1 | US-M06-14, US-M19-02, US-M21-01, US-M21-02, US-M21-03, US-M21-04, US-M21-05, US-M21-07, US-M21-10, US-M21-12, US-M21-14, US-M23-02, US-M23-03, US-M23-09 |
| R-56 | Two languages, English and Hindi, in every app, alert, WhatsApp message and email template | Confirmed | M21, M08, M16, M19 | A15, A10 | 1 | US-M08-04, US-M16-08, US-M19-03, US-M21-01, US-M21-17 |
| R-57 | WhatsApp is the most important channel: alerts, one-tap quoting inside WhatsApp, shared WhatsApp inbox | Confirmed | M17 | A10 | 1 | US-M17-01, US-M17-02, US-M17-03, US-M17-05, US-M17-06, US-M17-10 |
| R-58 | ATOL uses Zoho Mail; connect existing mailboxes, handle enquiries and replies inside the platform | Confirmed | M18 | A16 | 1 | US-M18-01, US-M18-02, US-M18-04, US-M18-08, US-M18-09, US-M18-12, US-M18-13 |
| R-59 | Some people do not check email; every email gets an owner and reply timer; unanswered ones remind and escalate | Confirmed | M18 | A16 | 1 | US-M18-05, US-M18-07, US-M18-10, US-M18-11 |
| R-60 | AI sorts emails, extracts enquiry details, drafts replies for a person to check and send | Confirmed | M18, M19 | A16, A17 | 1 | US-M18-03, US-M18-04, US-M18-06, US-M19-06, US-M19-11 |
| R-61 | Separate ATOL Management mobile app for MD, Directors, managers and administrators | Confirmed | M21 | A14 | 1 | US-M21-06, US-M21-08, US-M21-09, US-M21-13, US-M21-16 |
| R-62 | Use AI wherever useful: email, WhatsApp, enquiry entry, briefings, rates, analytics | Confirmed | M19 | A17 (Phase 1 features), A22 (Phase 2 features) | 1 and 2 | US-M19-01, US-M19-02, US-M19-03, US-M19-04, US-M19-05, US-M19-06, US-M19-07, US-M19-08, US-M19-09, US-M19-10, US-M19-11, US-M19-12 |
| R-63 | Very advanced analytics at every level, company to employee, with drill-down | Confirmed | M20 | A19, A13 | 1 (core) and 2 | US-M20-07, US-M20-08, US-M20-09, US-M20-10, US-M20-11, US-M20-12 |
| R-64 | Vendor finder: lowest, average, last rate per route and vehicle, reliability, one-tap contact | Confirmed | M20 | A18 | 1 | US-M20-04, US-M20-05, US-M20-06 |
| R-65 | ATOL manages its whole transport operation in one platform; finance and accounts stay in existing systems | Confirmed | M23, M13 | A13, A15, A22 | 1 and 2 | US-M23-01, US-M23-03, US-M23-04, US-M23-05, US-M23-06, US-M23-07, US-M23-08, US-M23-10 |
| R-66 | All three mobile apps on Android and iPhone from go-live | Confirmed | M21 | A14 | 1 | US-M21-01, US-M21-02, US-M21-03, US-M21-04, US-M21-06, US-M21-07, US-M21-08, US-M21-11 |
| R-67 | PIN code fills city, district, state; road distance for routes; map view | Recommended | M22 | A18 (PIN, distance), A22 (map) | 1 and 2 | US-M22-01, US-M22-02, US-M22-03, US-M22-04, US-M22-05 |

## 2. Annexure A to module map

| Annexure A | Deliverable | Phase | Module(s) |
|---|---|---|---|
| A1 | Organisation hierarchy, verticals, zones, regions, branches, switchable levels, employees, delegates | 1 | M01 |
| A2 | Roles, permissions, confidential field groups, approval rules, sessions and devices | 1 | M12, M16 |
| A3 | Masters: locations, routes, vehicle types, vendors, own fleet, vehicles, drivers, clients, reason codes, holidays | 1 | M02, M05 |
| A4 | Validated Excel import/export with error files | 1 | M15 |
| A5 | Enquiries incl. rate sent to client and rate-not-updated | 1 | M03 |
| A6 | Vehicle placement, multi-vehicle, partial, allocation lines | 1 | M04 |
| A7 | Supply matching engine, recipient review, allocation source tracking | 1 | M05 |
| A8 | Quote collection, revisions, comparison grid | 1 | M06, M17 |
| A9 | Tasks, timers, escalation ladder | 1 | M07 |
| A10 | Communication centre, WhatsApp, alerts, email, SMS, cost logs | 1 | M08, M17 |
| A11 | Rate benchmarks on quotes | 1 | M09 |
| A12 | Blacklist and risk | 1 | M11 |
| A13 | Audit log, core dashboards, funnels, registers | 1 | M13, M14, M20 |
| A14 | Web portal, desktop app, three mobile apps | 1 | M21 |
| A15 | Ease of use, languages, offline, help, announcements | 1 | M21, M23 |
| A16 | Email management | 1 | M18 |
| A17 | AI assistance (Phase 1 features) | 1 | M19 |
| A18 | Vendor finder, PIN code auto-fill, route distance | 1 | M20, M22 |
| A19 | Rate analysis and advanced analytics | 2 | M09, M20 |
| A20 | Scorecards, league table, inactive-broker review | 2 | M10 |
| A21 | Scheduled reports, WhatsApp quote link, SMS fallback | 2 | M13, M17, M08 |
| A22 | AI Phase 2, client feedback, leaderboard, map, document store, calendar, app adoption, historical rate import | 2 | M19, M23, M22, M09, M06 |
| A23 | Placement token, sync, outstanding display | 3 | M15 |
| A24 | Deployment, backups, monitoring, training, guides, help videos, source handover | All | M23, M16 (plus the process docs) |

## 3. Module to requirement map

| Module | Name | Stories | Requirements covered |
|---|---|---|---|
| M01 | Organisation, hierarchy levels and zones | 0 | R-25, R-28, R-30, R-39, R-40, R-41, R-42, R-43 |
| M02 | Master data (incl. client master) | 0 | R-15, R-19, R-20, R-21, R-26, R-32, R-44 |
| M03 | Enquiry management | 0 | R-01, R-02, R-03, R-04, R-05, R-06, R-07, R-08, R-50 |
| M04 | Vehicle placement | 0 | R-01, R-09, R-19, R-31, R-47 |
| M05 | Supply network (own fleet, owners, brokers) and matching | 0 | R-15, R-20, R-21, R-27, R-31, R-32, R-45, R-46, R-47, R-53 |
| M06 | Quotation collection and comparison | 0 | R-10, R-11, R-12, R-13, R-14, R-15, R-16, R-18, R-23, R-52, R-55 |
| M07 | Branch tasks, timers and escalation | 0 | R-19, R-28, R-50 |
| M08 | Communication centre | 0 | R-17, R-18, R-33, R-35, R-56 |
| M09 | Rate history and intelligence | 0 | R-23, R-24, R-32, R-47, R-51 |
| M10 | Performance scorecards | 0 | R-29, R-31 |
| M11 | Blacklist and risk | 0 | R-31 |
| M12 | Access control and confidential data | 0 | R-30, R-36, R-37 |
| M13 | Dashboards and reports | 0 | R-16, R-28, R-29, R-35, R-53 |
| M14 | Audit log | 0 | R-26, R-30, R-36 |
| M15 | Import / export and legacy integration | 0 | R-20, R-21, R-22, R-26, R-37 |
| M16 | System configuration and notification inbox | 0 | R-19, R-33, R-38, R-56 |
| M17 | WhatsApp centre: one-tap quoting and shared inbox | 0 | R-33, R-52, R-57 |
| M18 | Email management (ATOL's company email) | 0 | R-58, R-59, R-60 |
| M19 | AI assistance | 0 | R-23, R-24, R-55, R-56, R-60, R-62 |
| M20 | Advanced analytics and vendor finder | 0 | R-36, R-48, R-49, R-50, R-53, R-63, R-64 |
| M21 | Partner, Team and Management mobile apps, desktop and web | 0 | R-54, R-55, R-56, R-61, R-66 |
| M22 | PIN codes, route distance and maps | 0 | R-67 |
| M23 | Announcements, help videos, feedback and leaderboard | 0 | R-55, R-65 |

Total user stories in the baseline catalogue: 269. Stories added later by module owners are listed in each module file and must be added to this table.

## 4. Coverage check

- Requirements in Blueprint: 66 (R-01 to R-67, R-34 unused). Requirements with at least one story: 66.
- R-54 (client app) is covered only by a placeholder story (US-M21-15) because ATOL has not decided phase or contents (Q-23). No build work is planned until then.
- R-12 (rate has two parts) is covered by US-M06-03 behind a setting; the field design waits for Q-01.
- R-35 (no volume cap) is also a non-functional target: see the service levels in [04-business-rules-and-states.md](04-business-rules-and-states.md).
