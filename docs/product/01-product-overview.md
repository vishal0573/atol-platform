# 01 - Product Overview

## 1. The product on one page

The **ATOL Transport Operations Platform** moves Adhunik Transport Organisation Ltd (ATOL) vehicle enquiries and placements out of phone calls and personal contacts into one system. ATOL arranges vehicles for corporate customers through about 30-38 company-owned branches and a wide network of brokers and lorry owners (about 90% of vehicles come through brokers today, R-53).

When marketing posts an **enquiry** or **placement**, the platform matches every eligible vendor by route, vehicle type and both ends of the route, notifies them on WhatsApp and app push, collects rates in one grid (from the app, a WhatsApp one-tap form, a phone call entered by staff, a WhatsApp reply or an Excel sheet), shows each quote against rate history, and runs a clock with automatic escalation up the reporting line when branches do not respond. Management sees who responded, who did not and why business was lost. ATOL's stated goal is to cut dependency on operational manpower by about 90%; the software enables this, but the result also depends on broker adoption.

Built by Splicity Dynamics. Finance, accounting, P&L, FDs, assets, payroll and warehouse stay in ATOL's existing systems.

**Principles:** one central backend and rules for all apps; permissions enforced on the server; nothing silently lost (every email, message, task has an owner and a clock); AI suggests, people decide; simple for people who are not comfortable with software (English and Hindi, large buttons, voice input, offline); no hard deletes and a full audit trail.

## 2. Users

| User | What they do | Main app |
|---|---|---|
| MD, Directors, CMO, CFO | Watch live status, funnels, escalations, approvals, daily AI briefing | Management app, web |
| VP, GM, Zonal Heads, RMs | Supervise branches in their area; receive escalations; compare branches | Management app, desktop |
| Branch Managers | Assign staff and backups, first escalation point, approve new vendors | Desktop, Management/Team app |
| Operations / traffic executives | Call brokers, enter assisted rates, allocate own fleet, confirm vehicles | Desktop, Team app |
| Marketing executives | Own clients, create enquiries and placements, compare quotes, select vendors, send rate to client | Desktop, Team app |
| Finance executives | Read permitted commercial fields and outstanding | Web |
| System administrator | Org, masters, roles, rules, templates, integrations | Web portal |
| Brokers, lorry owners, broker-cum-owners | Receive requirements, quote, supply vehicle and driver details | Partner app, WhatsApp |
| Own fleet | ATOL's own vehicles and drivers (not a login) | Managed by Operations staff |
| Clients | Customers under marketing; no login (client app wanted, phase TBD, Q-23) | - |

Full hierarchy, scopes and permissions: [03-roles-permissions.md](03-roles-permissions.md).

## 3. The applications

| App | Users | Platform | Contents |
|---|---|---|---|
| Web Admin Portal | Management, admin, finance | Browser (Chrome, Edge) | Organisation, masters, roles, rules, templates, dashboards, reports, audit, integration monitor, inboxes |
| Windows Desktop App | Marketing, branch and traffic staff | Windows 10/11 (Electron wrapping the web app) | Fast daily workstation, persistent pop-up alerts, quote grid, click-to-call |
| **ATOL Partner app** | Brokers, owners, broker-cum-owners | Android 8+, iOS 15+ (Flutter) | Requirements, one-screen quote, my quotes and placements, vehicle and driver entry, score; Hindi or English |
| **ATOL Team app** | Operations and marketing staff | Android, iOS | Tasks and alerts, assisted quotes (voice), post enquiries and placements, email and WhatsApp assigned to me, vendor finder |
| **ATOL Management app** | MD, Directors, CMO, CFO, VP, GM, Zonal Heads, RMs, BMs, admins | Android, iOS | Live analytics, approvals, escalations, daily AI briefing, unanswered email and WhatsApp, vendor finder, user admin |

All three mobile apps work offline for quotes and status updates (outbox, "not sent" state) and are bilingual. Module detail: [M21](modules/M21-mobile-desktop-web-apps.md).

## 4. Phases

| Phase | Contents | Annexure A |
|---|---|---|
| **1 - Core go-live** | Hierarchy, roles and confidential fields; masters and Excel import; all enquiry types with rate-sent-to-client; placements incl. multi-vehicle and partial; matching; quotes through all channels; funnels; month-to-date and 1/3/6/12-month benchmarks; timers and escalation; WhatsApp, push, desktop and email; blacklist; audit log; core dashboards and registers; vendor finder; web, desktop and the three mobile apps; English and Hindi; WhatsApp one-tap quoting and shared inbox; email management with AI; AI briefing, translation, quote check; PIN auto-fill and route distance; announcements, help, offline | A1-A18 |
| **2 - Intelligence and adoption** | Seasonal and regional analysis; full scorecards and league tables; advanced analytics (drill-down, heatmaps, period comparison, trend alerts); AI vendor suggestions, plain-language questions, promise tracking, trend outlook; client feedback; vendor leaderboard; map view; document store; follow-up calendar; scheduled reports; WhatsApp quote link; SMS fallback; historical rate import; app adoption tracking | A19-A22 |
| **3 - Integration** | Placement token and sync with ATOL's existing software; outstanding display; website "Get Quote" leads (if required) | A23 |
| Throughout | Deployment on ATOL's server, backups, monitoring, training, guides, help videos, source handover | A24 |

Phase per story is in each module file; phase per requirement in [02-requirements-traceability.md](02-requirements-traceability.md).

## 5. Out of scope

- Accounting, P&L, FDs, assets, payroll, warehouse management, billing and vendor payments.
- Other departments (housekeeping, stores) unless agreed (Q-17).
- GPS tracking and proof of delivery (future options).
- Client app (wanted; phase and contents open, Q-23).
- Direct database access to the existing software; the link is a secure API only (Phase 3, Agreement Clause 4.24 for provider-side work).
- WhatsApp and AI usage charges are paid by ATOL directly (usage-based, outside the fixed fee).
- Languages other than English and Hindi (Q-14).

## 6. Product map

M01 Organisation | M02 Masters | M03 Enquiries | M04 Placements | M05 Supply and matching | M06 Quotes | M07 Tasks, timers, escalation | M08 Communication | M09 Rate history | M10 Scorecards | M11 Blacklist | M12 Access control | M13 Dashboards and reports | M14 Audit | M15 Import and legacy integration | M16 Configuration | M17 WhatsApp centre | M18 Email | M19 AI | M20 Analytics and vendor finder | M21 Apps | M22 PIN, distance, maps | M23 Announcements, help, feedback.

Documents: [02 traceability](02-requirements-traceability.md), [03 roles](03-roles-permissions.md), [04 rules and states](04-business-rules-and-states.md), [05 open questions](05-open-questions.md), modules under `modules/`.

## 7. Glossary

| Term | Meaning |
|---|---|
| ATOL | Adhunik Transport Organisation Ltd, the client |
| Enquiry | A client asks for a rate or capacity; may or may not become business. Types: single, multiple, large/RFQ, contractual |
| Placement | A confirmed need to put vehicle(s) at a loading point by a time; runs on a 30-60 minute clock |
| Requirement | Umbrella term for an enquiry or placement distributed to vendors |
| RFQ | Request for quotation; large or tender-style enquiry, often with email/Excel attachment; internal branches only |
| Contractual enquiry | Long-term demand (3, 6, 12 months or custom); never sent to brokers |
| Immediate enquiry | Needed today or within days; the only enquiry type that goes to brokers |
| Lorry broker | Arranges trucks from many owners; about 90% of ATOL's vehicles today |
| Lorry owner | Owns trucks; placed directly or through a broker |
| Broker-cum-owner | A broker who also owns trucks; quotes as one vendor, vehicles marked own or arranged |
| Own fleet | ATOL's own vehicles and drivers; offered first, allocated without a quote at an internal rate |
| Vendor / partner | Generic term for broker, owner or broker-cum-owner |
| Approved list | Pre-decided approved brokers per route (about five), shown first in the grid |
| Quote / rate | A vendor's price for a requirement, stored in paise; may have "two parts" (Q-01) |
| Assisted entry | Staff enter a rate on a vendor's behalf after a phone call; recorded with who entered it |
| Quote grid | One row per eligible vendor with status, rate, quantity, availability, source, entered-by |
| Rate sent to client | Step where marketing records that the client was quoted |
| Rate not updated | Enquiry with quotes where the client was not quoted in time; flagged, escalated and counted as a loss reason |
| MTD | Month-to-date average rate from the 1st of this month to today |
| Benchmark | Last placed rate and period averages shown next to every quote |
| Return route / return vehicle | A truck coming back from the destination to the origin; often cheaper; matching includes it |
| Return-vehicle branch | Branch that may have or know of a vehicle returning on the route |
| Zonal Head | Zonal Operational Head for East, North, South or West |
| RM | Regional Manager over several branches |
| Escalation | Automatic alert up the reporting chain when a task is not acknowledged or completed in time |
| Backup executive | Second person on a branch task who receives it if the main person is absent |
| Placement token | Code issued on confirmation; ATOL's existing software accepts an entry only with it (Phase 3) |
| Funnel | Enquiry funnel (received, good rates, rate sent, converted) and placement funnel (requested, placed, failed) |
| Utility / marketing template | WhatsApp message categories with different prices |
| 24-hour window | After a contact messages ATOL on WhatsApp, free-form replies are allowed for 24 hours |
| Outstanding | Money a client owes ATOL; read from the existing software; confidential but visible to operational users |
| Vertical | Marketing, Operations or Finance |
| Level | One of 9 hierarchy levels, switchable per vertical |
| Label | Blueprint tag on each requirement: Confirmed, Required, Recommended, To confirm |
| (Assumed) | Used in these specs where the Blueprint is silent and a default was chosen |
