# M3 milestone pack: Workflows and apps

Ticket ATOL-711 (M3 "Workflows and apps" milestone pack, week 13). Done when the acceptance review has started and the milestone acceptance is recorded.

This pack lists what is delivered, the evidence that goes with it, and the checklist ATOL uses to accept the milestone. It has no commercial content. The detailed scope of each item is in the module documents.

## 1. What is delivered

| Area                              | Delivered                                                                                              | Modules and stories                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Enquiry workflow                  | Single, multiple-vehicle, large (RFQ) and contract enquiries; draft, schedule, post; pause, extend, cancel, close, reopen; rate sent to client and rate not updated; convert to placement; copy a previous enquiry with a duplicate warning (a reason is needed to post anyway and the owner of the existing enquiry is told); the customer file is required on large (RFQ) and contract enquiries, on the web and in the Team app | M03 (US-M03-01 to 15)       |
| Placement workflow                | Post placement (Marketing and Branch Managers), recipients preview, partial placement, vehicle and driver details, own fleet, back-out, fail, cancel, complete; allocate and confirm (Operations, Zonal Head, Regional Manager, Branch Manager, Marketing for its own team) | M04 (US-M04-01 to 12)                       |
| Supply network and matching       | Vendors, owners, vehicles, drivers, own fleet, matching by route, return route, approval of new vendors | M05                                         |
| Quotes                            | Partner app quote, one-tap quote form in WhatsApp, quote link, assisted entry, Excel import, comparison grid with benchmarks, selection, late-quote rule, offline quote | M06, M09, M17 |
| Tasks, timers and escalation      | Tasks per branch, acknowledge, timers with working hours, escalation ladder (editable in Settings; a running task keeps the ladder it started with), need help, reassign, pause, critical items; open tasks are flagged for reassignment when a user is deactivated | M07 |
| Communication                     | Messages in the user's language, phone notification first with WhatsApp after 5 minutes if not seen (urgent: both at once), delivery status, retry, notification inbox, cost report, shared WhatsApp inbox, shared email inbox | M08, M16, M17, M18 |
| Risk and access                   | Blacklist and suspension with approval (decided by MD, Directors, CMO, VP, GM, Zonal Head, Regional Manager), roles reconciled with the agreed permission matrix, data scope, confidential fields, devices and sessions; staff "Forgot password?" by one-time code (administrator-issued temporary password for roles and accounts that cannot use it); approvals inbox on the web (new vendor, blacklist, deadline extension, costlier quote) | M11, M12, M21 (US-M21-08) |
| Reports and analysis              | Role dashboards, registers, exports, drill-down, funnels, vehicle share by source, vendor finder, audit log | M13, M14, M20 |
| Apps                              | Partner app (brokers and owners), Team app (operations and marketing), Management app (with Approvals, Users and fingerprint or face unlock), web portal, Windows desktop app; English and Hindi | M21 (US-M21-07 to 09, 16) |
| Help and engagement               | Guided tours, help video list in every app and the "?" button on each web screen (video files are added as recorded), announcements with read counts, user guides in English and Hindi | M23 |
| Training material                 | Guides per role (English and Hindi), about 15 short help videos, quick cards                         | ATOL-709, ATOL-807 (delivery later)         |

Features that depend on ATOL inputs (WhatsApp number and templates, SMS sender, mailbox, AI access, maps access, signed installer and app store accounts, existing software test copy) are shown as complete in the build but are accepted once the input is available and the matching scripts have passed. The list is in [README](README.md) section 7.

## 2. Evidence list

Each item is stored in the delivery project folder and referenced from the acceptance record.

| #  | Evidence                                                                                      | Source                                       |
| -- | --------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 1  | Release candidate number and the list of included tickets                                      | Release notes                                |
| 2  | Staging smoke checklist result (green)                                                         | QA                                           |
| 3  | Automated test results: unit, interface and end-to-end flows, with the date and build          | QA report                                    |
| 4  | Regression result before the latest staging promotion                                          | ATOL-708 record                              |
| 5  | UAT round 1 result sheets signed by the ATOL coordinator                                       | This folder, round 1                         |
| 6  | Consolidated defect list for round 1 (issued within 2 business days) with severity counts       | [defect-list-template.md](defect-list-template.md) |
| 7  | Status of every Critical and High defect: closed and verified, or planned with a date          | Defect list                                  |
| 8  | Script coverage table: scripts assigned, passed, failed, blocked, by module                    | Defect list section 2                        |
| 9  | Traceability: story to script to result (Story column of the script tables)                    | Module and end-to-end scripts                |
| 10 | Performance results against the targets (post under 2 seconds, quote on screen under 5 seconds, first message out under 10 seconds) | Performance record, ATOL-702 |
| 11 | Security check results for permissions and confidential data (operations staff cannot see client rate or margin; branch scope) | E2E-10, UAT-M12 results |
| 12 | Screenshots or short recordings of the end-to-end flow in English and Hindi                    | E2E-03, E2E-08, E2E-11                       |
| 13 | Training material: guides per role in English and Hindi, video scripts, quick cards            | `docs/training/`                             |
| 14 | Help videos linked in the apps (list of video IDs and where each is linked)                    | `docs/training/video-scripts.md`             |
| 15 | List of items waiting on ATOL, with owner and date                                             | Defect list section 4                        |
| 16 | Hindi review status: which Hindi guides and screens are reviewed by an ATOL branch person       | Training README                              |
| 17 | Role permission check: each role's menus and actions compared with the agreed permission matrix | UAT-M12-11, UAT-M4-09, UAT-M3-13 |
| 18 | New features: copy previous and duplicate warning, customer file on RFQ and contract enquiries, forgot password, escalation ladder editor, approvals (web and Management app), Users screen, fingerprint unlock, push-first WhatsApp follow-up, help video list | UAT-M3-09 to 13, UAT-M12-07 to 12, UAT-M16-06 to 10, UAT-M21-07 to 10, UAT-M8-06 to 08, UAT-M23-07 |

## 3. Acceptance checklist

Mark each line Yes, No or Not applicable, and write the evidence number.

| #  | Check                                                                                                                         | Yes / No | Evidence # |
| -- | ----------------------------------------------------------------------------------------------------------------------------- | -------- | ---------- |
| 1  | The end-to-end flow (E2E-01 to E2E-11) was run by ATOL users on staging, and the result sheets are signed                      |          | 5          |
| 2  | An enquiry can be created, posted and converted to a placement, and the audit log shows the whole history                       |          | 5, 9       |
| 3  | A broker can sign in to the Partner app, receive a requirement, quote (also offline) and add vehicle and driver details        |          | 5, 12      |
| 4  | Staff can enter a phoned rate, compare quotes with benchmarks and select vendors; the lowest quote is never chosen automatically |       | 5          |
| 5  | A placement can be partly filled, confirmed with vehicle number and driver mobile, and completed; a blacklisted vehicle is refused |      | 5          |
| 6  | A missed acknowledgement escalates up the real reporting line; vacant levels are skipped; timers follow working hours          |          | 5          |
| 7  | Operations staff never see client rate or margin on screens, exports or reports; branch scope holds; each role has the actions of the permission matrix and no others |          | 11, 17     |
| 8  | Funnels, registers, exports and the Management home agree with the records                                                     |          | 5, 9       |
| 9  | The apps run in English and Hindi; numbers use the Indian format; the "not sent" state is clear                                 |          | 12         |
| 10 | Performance targets are met on staging                                                                                         |          | 10         |
| 11 | No open Critical defect; every High defect is closed or has a written plan and date accepted by ATOL                            |          | 6, 7       |
| 12 | Medium and Low defects are listed and have a decision                                                                         |          | 6          |
| 13 | Items blocked by ATOL inputs are listed with owner and date                                                                    |          | 15         |
| 14 | Training guides (English and Hindi), video scripts and quick cards are handed over for ATOL review; Hindi marked "draft pending native review" until reviewed |  | 13, 14, 16 |
| 15 | The new features listed in evidence 18 passed their scripts |          | 18         |
| 16 | The coordinator has reviewed this pack and the acceptance review has started                                                   |          | all        |

## 4. Acceptance record

| Item                                     | Value |
| ---------------------------------------- | ----- |
| Milestone                                | M3 Workflows and apps |
| Release candidate                        |       |
| Pack issued on                           |       |
| Acceptance review started on             |       |
| Review comments (list or link)           |       |
| Accepted on                              |       |
| Accepted by (ATOL name and role)         |       |
| Issued by (delivery project manager)     |       |

Acceptance is recorded in writing (email is enough) and filed with this pack.
