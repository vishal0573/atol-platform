# Hypercare (after go-live)

Hypercare is the first weeks after go-live (ATOL-810): faster response, a daily review, and a named person on call. It ends when ATOL and the PM agree in writing, and normal support starts.

## On-call roster (template, publish before T-0)

| Week / dates | Primary (developer) | Backup (developer) | ATOL ops contact | ATOL coordinator | PM |
|---|---|---|---|---|---|
| T-0 to T+7 | | | | | |
| T+8 to T+14 | | | | | |
| T+15 to end | | | | | |

Fill the names and phone numbers in the version kept in the ops folder, not in git. Rules: the primary answers within 15 minutes between 07:00 and 22:00 IST for Critical and High; the backup takes over if there is no answer in 15 minutes; a handover message (open issues, deploys planned) is sent at each change. Alert mail and the on-call phone are tested at the start of each week ([alerts drill](alerts.md)).

## Severity levels

From the bug template (`.github/ISSUE_TEMPLATE/bug_report.md`) and the support SLA (Annexure D):

| Severity | Meaning | Triage / response in hypercare |
|---|---|---|
| Critical | Platform down, or placements cannot be posted or quoted | Immediately, any hour in the on-call window; fix or [roll back](rollback.md) first, explain later |
| High | Major function fails for a branch or user group, no workaround | Same day; 1 working day to fix or give a workaround |
| Medium | Function fails, a workaround exists | Triage in the daily review; 3 working days |
| Low | Cosmetic, label, formatting | Next release |

Every defect is a ticket from the bug template with severity, environment, version (from `/api/v1/version`), steps, request id and the user's role and branch. No personal data or tokens in tickets.

## Daily review (15 minutes, 10:00 IST, developer, ATOL ops contact, PM)

Check, in this order, and note anything unusual in the ops log:

1. `node /srv/atol/current/infra/scripts/check-system.mjs --env-file /srv/atol/shared/.env`: disk, memory, queues, backup all OK; any alert mail since yesterday and what was done.
2. Backup: `/data/backups/status.json` ok within 26 hours.
3. `pm2 status`: restart counts; `pm2 logs --err --lines 100` for repeating errors.
4. Failed jobs and message failures: queue failures per [alerts](alerts.md); WhatsApp failure rate, template quality, budget.
5. Escalations and timers that fired late (tasks overdue by branch).
6. Defects: new ones, severity, owner, fix date; Critical or High carried over from yesterday.
7. Usage: users who signed in, requirements posted, quotes received, per pilot branch; branches that did not use it and why.
8. Questions and training gaps raised by branches; update the help text or hold a short refresher.
9. Releases planned: only fixes; each goes staging first, then [deploy](deploy.md) with a smoke run, outside branch peak hours.

## Reviews

T+1, T+3 and T+7 reviews follow [cutover](cutover.md). Weekly after that: defect trend by severity, mean time to fix, alerts fired and their causes, restore test result, capacity (disk growth, queue lag), pilot KPIs.

## Exit criteria

Two consecutive weeks with no Critical or High defect, all alerts understood, restore test passed, handover checklist signed ([handover](handover-checklist.md)), support contacts and escalation path published to ATOL.
