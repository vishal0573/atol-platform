# Production smoke tests (ATOL-805)

Who: QA with the developer on duty. When: after every production deploy, at cutover (T-0), and after a rollback. Takes about 15 minutes: 1 minute automated, the rest manual.

## 1. Automated (`infra/scripts/smoke.mjs`)

Read-only by default. Needs a dedicated **smoke account** (a real login with the lowest role that can read every area below, no admin rights, no OTP). Credentials go in the environment, never on the command line, and are not written down in tickets.

```
SMOKE_USER=<smoke account> SMOKE_PASSWORD=<from the vault> \
  node /srv/atol/current/infra/scripts/smoke.mjs --base https://app.<domain> --expect-sha <sha>
```

It checks, and prints PASS or FAIL for each (exit code 0 only when all pass): `/health` (database and Redis), `/version` (version, `gitSha` equals `--expect-sha`, migration level), `/metrics` refuses anonymous calls, Swagger is not public in production, login, then one read each of `/me`, requirements and enquiries, placements, vendors, vehicles, tasks, dashboards, the message log, masters lookups and notifications. `--write` with `SMOKE_ALLOW_WRITE=1` adds one harmless write (marks the smoke account's own notifications read). `--json` gives machine-readable output. Run against production it is safe; it creates nothing but a session.

## 2. Manual checklist (production, real browser and phone)

Tick each; note the time and who. Use a test branch and test vendor (flagged "test" in masters) for anything that writes, never real vendors.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Open `https://app.<domain>` on desktop Chrome | Login page loads, lock icon valid, no console errors | |
| 2 | Sign in as a branch manager; switch to Hindi and back | Dashboard loads under 3 s, Hindi labels show | |
| 3 | Open Requirements, filter by status, open one | List and detail load; confidential rates hidden for roles without access | |
| 4 | Post a test requirement on the test branch | Saved, number issued, timer visible, audit entry written | |
| 5 | Test vendor receives the broadcast (WhatsApp or app) | Message in the message log with status and cost | |
| 6 | Submit a test quote from the partner app | Quote appears on the requirement within seconds (live update) | |
| 7 | Place the test requirement; cancel it | Placement states correct; audit trail shows both | |
| 8 | Tasks and escalations: open the task list | Test task visible with its timer | |
| 9 | Reports: open one dashboard, export one report | Numbers load, file downloads | |
| 10 | Notifications: bell shows the test events | Read state works | |
| 11 | Desktop app (Electron): sign in | Same data as the web portal | |
| 12 | Mobile apps: partner, team, management sign in | Home screen loads; offline "not sent" state appears with airplane mode | |
| 13 | WhatsApp webhook handshake from the Meta console | Verified | |
| 14 | `pm2 status` | `atol-api` and `atol-worker` online, restart counts not growing | |
| 15 | `check-system.mjs --env-file /srv/atol/shared/.env` | All lines OK, every queue has a consumer | |
| 16 | Backup: `cat /data/backups/status.json` | `backup` ok within 26 hours; restore test within the last month | |
| 17 | Certificate and domain | Valid for more than 21 days | |
| 18 | Alert mail: run the disk drill from [alerts](alerts.md) | Mail reaches the admin addresses | |

## Result

Green means rows all PASS and every manual row ticked. Anything else: record the severity from the [hypercare](hypercare.md) table, and for Critical or High follow [rollback](rollback.md). The signed smoke sheet (date, release sha, tester) is filed with the cutover record.
