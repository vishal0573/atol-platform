# 08 - Meetings and Reporting

## 1. Rhythm

| Forum | When | Who | Output |
|---|---|---|---|
| Daily stand-up | Every working day, 15 min | Team | Blockers raised and owned |
| Sprint planning | Day 1 of each 2-week sprint, 60 min | Whole team | Sprint backlog and goal (tickets meet Definition of Ready) |
| Backlog refinement | Mid-sprint, 45 min | PM, leads, QA | Next sprint's tickets ready |
| Sprint demo | Last day of sprint, 45 min | Team + ATOL coordinator | Feedback list; accepted tickets |
| Retrospective | After demo, 30 min | Team | 1-2 improvement actions |
| Weekly report | Every Saturday | PM to ATOL coordinator | Report below |
| Fortnightly ATOL review | Every 2 weeks, after the demo | PM, leads, ATOL coordinator and decision-maker | Decisions, risks, dependencies, change requests |
| Milestone steering (optional) | At M2 (week 6), M3 (week 13), M4 (week 16) | Owner, ATOL MD/Director | Milestone acceptance |
| UAT triage | Daily 15 min during UAT | PM, QA, leads | Severity, owner, fix date |

## 2. Weekly report template

```
ATOL Platform - Weekly Report - Week __ of 16 (Sprint S_)       Date: __
Overall status: GREEN / AMBER / RED          Next milestone: M_ (week __)

1. Done this week            - tickets (ATOL-nnn) and outcomes
2. Planned next week         - tickets and goals
3. Demo / review             - date, staging build link
4. Risks and issues (top 5)  - R-nn / I-nn, status, action, owner
5. Needed from ATOL          - item, due date, impact if late (day-for-day)
6. Decisions taken           - D-nn, summary
7. Change requests           - CR-nn, estimate, status
8. Metrics                   - tickets done / planned, development days burned vs plan,
                               open defects by severity (Critical/High/Medium/Low),
                               test pass rate, staging uptime
9. Dependencies and accounts - tracker status (VPS, DNS, Meta, Apple, Play, Zoho, AI, MSG91, signing)
```

Rules: issued every Saturday even if nothing changed; RED requires a recovery action in the same report; anything late from ATOL names the day-for-day extension it causes. Do not include costing or commercial detail beyond what the agreement requires.

## 3. Fortnightly ATOL review - agenda (60 min)

1. Actions from last review (5 min).
2. Sprint demo recap and feedback list from the last 2 weeks (15 min): accepted, changes requested, new ideas.
3. Plan for the next sprint: goal and key tickets (10 min).
4. Dependencies and ATOL actions: accounts, data, approvals, UAT users; overdue items and their impact (10 min).
5. Risks and issues: top 5 from the RAID log; decisions needed (10 min).
6. Change requests: new, estimates, approvals (5 min).
7. Open questions (Q-xx) and decisions to record (5 min).
8. AOB and next dates; minutes issued within 1 Business Day; decisions copied to `07-decision-log.md`.

## 4. Milestone acceptance procedure

Milestones: M1 on signing (kickoff), M2 week 6 (Foundation: login, roles, organisation, masters, Excel import on staging), M3 week 13 (Workflows and apps), M4 week 16 (Go-Live: UAT sign-off, production, pilot, training, source code and documentation handover). Commercial follow-up is handled by the owner outside this repo.

1. **Readiness (PM, 3 working days before):** all milestone tickets Done per `03`; no open Critical/High; release checklist (`04` section 10) complete for staging; demo script and test logins ready; acceptance pack assembled (deliverables list, test summary, known issues with dates, release notes).
2. **Submission:** PM sends the acceptance pack and staging link to the ATOL coordinator and decision-maker; demo session held within 2 Business Days.
3. **Review window:** ATOL reviews and returns one consolidated list. Feedback within 3 Business Days for M2; UAT feedback within 7 Business Days of release for M3/M4. Silence beyond the contractual period is treated as deemed acceptance, per the agreement (the PM sends a reminder on the last day before that period ends).
4. **Rework:** defects against the agreed scope are fixed and re-submitted; new asks go through change requests. Each fix batch is regression-tested before resubmission.
5. **Acceptance:** written acceptance (email or signed sheet) by the ATOL decision-maker; PM records it in the decision log and informs the owner so the commercial step can follow.
6. **M4 specifics:** UAT sign-off pack (scripts executed, defects, severity), cutover go/no-go meeting, pilot live, training done, source code, build scripts, deployment docs, credentials vault and runbooks handed over; hypercare and the support period start.

## 5. Change-request procedure

The agreement governs scope and pricing; this is the working procedure.

1. **Log:** any request outside the Scope Baseline (blueprint v1.x and Annexure A) is logged as `CR-nn` (GitHub issue label `type:change-request`) with requester, description, reason and affected modules. Clarifications within existing scope are not CRs.
2. **Classify (PM, within 1 Business Day):** clarification (no CR), change inside Annexure A intent (discuss), or new scope (CR).
3. **Estimate (within 5 Business Days):** effort by stream (backend, web/desktop, mobile, QA), schedule impact, risk and trade-off (what moves if it is added). Charges follow the rate and rules in the agreement.
4. **Review:** presented at the fortnightly ATOL review or by email; ATOL decision-maker approves or rejects in writing.
5. **Approved:** CR gets ticket IDs in the backlog with its own label; sprint planning slots it; the RAID log and weekly report show schedule impact; the decision is logged in `07`.
6. **Rejected or deferred:** recorded with reason; revisit date if deferred.
7. **Emergency changes** (production incident) follow the hotfix flow in `05` and are reconciled in the next review.
8. Support-period requests classified as defects or minor changes follow Annexure D; larger requests become CRs.

## 6. Sprint exit criteria (from the implementation plan)

| Sprint | Exit criteria |
|---|---|
| S0/S1 | Scope Baseline signed; Q-01 to Q-26 answered or owned with a date; staging live |
| S2 | Dry run 1 imported with under 5% rejected rows; permission tests pass; WhatsApp verification submitted |
| S3 | M2 accepted or review started; first requirement reaches a test broker |
| S4 | Utility templates approved; no Critical/High open on core flow |
| S5 | Phase 3 path decided; data dry run 2 done; all Phase 1 stories in development |
| S6 | Feature freeze (end of week 12); store submissions made; dry run 3 green |
| S7 | UAT round 1 complete; no open Critical; High defects with fix dates; apps approved in stores |
| S8 | Go-live readiness checklist ticked; M4 accepted; hypercare started |

## 7. Hypercare reporting
For 2-4 weeks after go-live: daily check-in with the ATOL coordinator, daily review of Sentry errors, failed jobs, WhatsApp failures, email sync lag and AI budget; release notes in the war-room group; exit after 5 consecutive business days without Critical/High.
