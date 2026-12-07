# User acceptance testing (UAT) pack

Tickets: ATOL-710 (UAT round 1 with ATOL users), ATOL-707 (UAT support and daily defect triage), ATOL-806 (round 2 and sign-off pack), ATOL-711 (M3 milestone pack).

This folder is the round-level pack: the plan, the entry and exit rules, the scripts by flow and by module, and how defects are handled. The detailed step-by-step scripts (English and Hindi, with test data) are in `docs/process/uat/` (ATOL-645). Script IDs are the same in both places.

## 1. Files

| File                                                           | Use                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [e2e-flow-scripts.md](e2e-flow-scripts.md)                     | The end-to-end flow: enquiry, requirement post, vendor notification, quote, placement, escalation, reports (E2E-01 to E2E-12) |
| [module-scripts-m01-m08.md](module-scripts-m01-m08.md)         | Module scripts M01 to M08                                                            |
| [module-scripts-m09-m16.md](module-scripts-m09-m16.md)         | Module scripts M09 to M16                                                            |
| [module-scripts-m17-m23.md](module-scripts-m17-m23.md)         | Module scripts M17 to M23                                                            |
| [defect-triage.md](defect-triage.md)                           | Daily triage, severity, response times                                               |
| [defect-list-template.md](defect-list-template.md)             | Format of the consolidated defect list issued after each round                       |
| [m3-milestone-pack.md](m3-milestone-pack.md)                   | What is delivered for the "Workflows and apps" milestone, evidence and acceptance    |

## 2. Environment

- UAT runs on **staging only**. Staging holds test data and a masked copy of ATOL masters. Never enter real client or vendor details. Production data is not copied to staging.
- Apps: web portal (computer or tablet), Windows desktop app, Partner app, Team app, Management app. The UAT coordinator gives the web address, installers and install links.
- Use normal office internet unless a script asks for weak network or aeroplane mode. Times on screen are IST.
- Each tester uses the login for the role in the script. What each role can do follows the permission matrix agreed with ATOL (a Marketing Executive or Branch Manager posts placements; an Operations Executive allocates and confirms them). Passwords come from the UAT coordinator and are never written down in this repo.

## 3. Roles in UAT

| Role                         | Who                                 | Does                                                                 |
| ---------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| UAT coordinator (ATOL)       | ATOL nominee                        | Assigns scripts, collects sheets, signs the round result             |
| Testers (ATOL)               | Operations, marketing, branch managers, management, administrator, two or three brokers | Run scripts for their own role |
| Project manager (delivery)   | Delivery team                       | Plans the round, runs daily triage, issues the consolidated defect list |
| QA lead (delivery)           | Delivery team                       | Supports testers, reproduces defects, verifies fixes, runs regression |
| Developers (delivery)        | Delivery team                       | Fix defects in the fix batches                                       |

Logins and demo data for each role are in `docs/process/uat/README.md` section 3 (system administrator, MD, Branch Manager Mumbai, operations and marketing executives Mumbai, demo partner DEMO-V1). The coordinator prepares the extra logins listed there (CMO, Regional Manager, Zonal Head, a Delhi user, a broker who is not an owner, a vendor with no WhatsApp consent).

## 4. Round plan

| Round                 | When (from the backlog)                    | Scope                                                                 | Result                                                       |
| --------------------- | ------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| Preparation           | Before week 13                             | Test data loaded, logins ready, scripts assigned, testers briefed     | Readiness check (section 5)                                  |
| Round 1 (ATOL-710)    | Weeks 13 to 14                             | All P1 scripts that are ready, the 12 end-to-end scripts, the module scripts assigned to each role | Consolidated defect list issued within 2 business days of the last test day |
| Fix batches (ATOL-701, 703, 704, 712) | After round 1                | Critical and High defects fixed and verified by QA; approved screen changes handed to developers | Regression green before each staging promotion (ATOL-708) |
| Round 2 (ATOL-806)    | After the fix batches                      | P2 and P3 scripts that are ready, retest of every failed script, E2E-12 smoke | Written UAT sign-off by ATOL (email)               |

Round 1 week by week: week 13 starts with a 1-hour briefing for testers; testers run their scripts for the week; triage is daily (see defect-triage.md); week 14 finishes the scripts and retests fixes that were promoted; the consolidated defect list is issued within 2 business days after the last test day.

## 5. Entry criteria (all needed to start a round)

1. The build is deployed to staging, and the release candidate number is written on the first page of the result sheet.
2. The staging smoke checklist is green (ATOL-113 checklist, ATOL-805 style smoke for staging).
3. Test data is loaded: demo clients, vendors, own fleet, enquiries, placements and the completed history used for benchmarks.
4. Logins work for every role in the plan, including the extra logins in section 3.
5. Each tester has the script list for their role, the sheet to record results, and the defect-raising steps in `docs/process/uat/README.md` section 2.
6. Items that ATOL must provide are either ready or the scripts that depend on them are marked **Blocked** (section 7).
7. No open Critical defect from the previous test cycle.

## 6. Exit criteria

A round is complete when:

1. Every assigned script has a result: Pass, Fail or Blocked (with the reason).
2. The consolidated defect list has been issued, with every defect given a severity, an owner and a target.
3. For go-live: no open Critical or High defect on any P1 script; fixes are verified by QA (backlog ATOL-701); regression is green (ATOL-708).
4. A module is accepted only if all its P1 scripts passed (or were Blocked for a reason ATOL accepts in writing).
5. Medium and Low defects that remain are listed with a decision (fix now, fix in support, or accept).
6. The ATOL coordinator signs the round result. Final sign-off after round 2 is given in writing by email (ATOL-806).

## 7. Scripts that cannot be completed yet

Some scripts depend on something ATOL has not yet given or on a part that is not built. Keep them in the plan. Mark them **Blocked** and do not fail them for that reason. The full table is `docs/process/uat/README.md` section 5. Groups at the time of writing:

- WhatsApp business number and approved message templates (M08, M17).
- SMS sender for OTP (also used by staff "Forgot password?") and the phone alert set-up (M06, M08, M12, M21).
- The ATOL sales mailbox and email sending (M13 schedules, M18).
- AI access and the monthly limit (M16, M18, M19).
- Maps access for distance and the map view (M22).
- Signed desktop installer and app store accounts (M21).
- The existing ATOL software test copy (M15, Phase 3).
- Help video files and written guides (M23). The tour and the list of videos are tested; recorded videos come later; written guides are delivered by the training pack (ATOL-709).
- Parts that are not built yet and are not failures: for example review actions on the inactive-broker list. The file upload on large (RFQ) and contract enquiries, the staff "Forgot password?" reset, copy of a previous enquiry, the escalation ladder editor, the approvals inbox and the Management app Approvals and Users screens are built and are tested.
- Help videos: every video in the plan is listed in the apps. A video that is not recorded yet shows a message and is not a failure.

## 8. How to run and record

1. Take your assigned scripts from the coordinator.
2. Do the steps in order and compare each result with "Expected result".
3. Write Pass or Fail for each step. A script passes only when every step passes.
4. For every failure raise one defect with: severity, where (app, version, device, language), script ID and step, steps, expected, actual, screenshot, your role and branch. Do not paste passwords, tokens or full phone numbers.
5. Hand the sheet back to the coordinator at the end of each day. The project manager gives each defect an ID of the form `UAT1-001` (round number, then a running number) and enters it in the Defect ID column.
6. Run each UI script in Hindi and English where the script says so. Wrong or unnatural Hindi is a defect (Low, unless it changes the meaning).

## 9. Coverage

Priorities from the module documents: Must stories are P1 and are all covered by a script here; Should stories are P2; Could stories in Phase 2 or 3 are listed where a script exists and are not required for go-live. The traceability is the Story column of every script row.

| Group                     | Modules        | Main scripts                                         |
| ------------------------- | -------------- | ---------------------------------------------------- |
| Set-up and control        | M01, M02, M12, M14, M16 | UAT-M1, M2, M12, M14, M16, E2E-10               |
| Enquiry to placement      | M03, M04, M05, M06 | E2E-01 to E2E-08, UAT-M3 to M6                   |
| Timers, messages          | M07, M08, M17, M18 | E2E-02, E2E-09, UAT-M7, M8, M17, M18             |
| Rates, risk, performance  | M09, M10, M11  | UAT-M9, M10, M11                                     |
| Reports and analysis      | M13, M20       | E2E-11, UAT-M13, M20                                 |
| Apps and extras           | M15, M19, M21, M22, M23 | E2E-03, E2E-04, E2E-12, UAT-M15, M19, M21 to M23 |
