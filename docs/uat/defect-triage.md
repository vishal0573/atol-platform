# Defect triage

Ticket ATOL-707 (UAT support and daily defect triage). The bug report template is `.github/ISSUE_TEMPLATE/bug_report.md`; severity levels follow the support service levels (Annexure D of the agreement) as recorded in `docs/process/03-definition-of-ready-done.md`.

## 1. Severity

| Severity | Meaning                                                           | Fix before go-live | Triage response    |
| -------- | ----------------------------------------------------------------- | ------------------ | ------------------ |
| Critical | Platform down, or placements cannot be posted or quoted           | Yes                | Same day           |
| High     | Major function fails for a branch or user group, no workaround    | Yes                | 1 working day      |
| Medium   | Function fails but a workaround exists                            | May follow in support | 3 working days  |
| Low      | Cosmetic: label, spelling, alignment, colour, formatting          | May follow in support | Next release    |

Examples for testers:

- Critical: nobody can sign in; a placement cannot be posted; a broker cannot send a quote; the server is not reachable.
- High: confirm vehicle fails for all users; escalation never fires; client rate is visible to operations staff (a data leak is always High or Critical).
- Medium: a filter does not work but the register can still be exported; a report total is wrong by a rounding of the display.
- Low: a Hindi word reads oddly but the meaning is clear; a button is a few pixels off.

Triage response is the time to read, confirm the severity, reproduce and assign the defect. It is not the time to fix. Fix targets are in section 4.

## 2. Daily triage meeting during a round

- **When:** every working day of the round, 30 minutes, after testers hand in their sheets (normally late afternoon).
- **Who:** project manager (chair), QA lead, one developer lead per area (API, web, mobile), ATOL UAT coordinator. Testers join for their own defects when asked.
- **Input:** the defects raised since the last meeting, with screenshots and steps.

Agenda:

1. New Critical and High defects first. Confirm they are real and reproducible.
2. For each new defect: confirm severity (using the table above), module and ticket, owner, and target fix batch. Ask the tester for missing detail the same day.
3. Mark duplicates and link them to the first defect.
4. Mark "not a defect" cases (works as specified, not built yet, or needs ATOL data) with the reason, and tell the tester. Change requests go to the change process, not to the defect list.
5. Review defects fixed and promoted to staging since yesterday: QA retests; the tester confirms for visible changes.
6. Review items waiting on ATOL (data, accounts, decisions) and agree who chases them.
7. Update the daily summary (section 5).

## 3. Defect life cycle

| Status          | Meaning                                                            |
| --------------- | ------------------------------------------------------------------ |
| New             | Raised by a tester, not yet triaged                                |
| Needs info      | Waiting for the tester to add detail (target 1 working day)        |
| Confirmed       | Reproduced, severity and owner agreed                              |
| In fix          | A developer is working on it                                       |
| Ready to test   | Fix is on staging; QA retests                                      |
| Verified        | QA and, for visible changes, the tester agree it is fixed          |
| Closed          | Verified and listed as closed in the round list                    |
| Deferred        | Medium or Low accepted for a later release, with ATOL agreement    |
| Rejected        | Not a defect (reason written)                                      |
| Duplicate       | Linked to another defect                                           |

Rules:

- Every defect has one owner and one severity at all times.
- The severity can only be changed in triage, and the reason is written.
- A fix is not "Verified" until the script that found it passes again, and a regression run is green before the staging promotion (ATOL-708).
- A defect that comes back after Verified is re-opened with a link to the first one.

## 4. Targets

| Severity | Triage response | Fix target during the UAT window                                      |
| -------- | --------------- | --------------------------------------------------------------------- |
| Critical | Same day        | Fixed or worked around as soon as possible; testing of the affected area pauses until a fix is promoted |
| High     | 1 working day   | In the next fix batch, and before go-live                              |
| Medium   | 3 working days  | Planned in a fix batch if time allows, otherwise agreed with ATOL for the support period |
| Low      | Next release    | Collected into a list; fixed in a later release                        |

The UAT window defects fixed in ATOL-701 (API), ATOL-703 (web), ATOL-704 (mobile) and UX changes in ATOL-712. All Critical and High defects from round 1 must be closed and verified by QA before go-live.

## 5. Daily summary (sent to the ATOL coordinator after the meeting)

- Scripts run today, passed, failed, blocked (by module).
- New defects by severity, with IDs of the Critical and High ones.
- Defects fixed and ready to test, defects verified.
- Open defects by severity (running total).
- Blockers waiting on ATOL, with the owner and the date asked.
- Plan for tomorrow.

## 6. Consolidated defect list

After the last test day of a round, the project manager issues one consolidated list within 2 business days (ATOL-710). Use [defect-list-template.md](defect-list-template.md). It replaces the daily lists, includes every defect of the round with its current status, and is the basis for the round result and for the milestone pack.

## 7. Writing a good defect

Follow the bug template: severity, environment (app, version, device and operating system, language), module and ticket, numbered steps, expected result, actual result with a screenshot and any error code or request number, and the role and scope of the user. Do not include personal data, passwords, tokens or full phone numbers.
