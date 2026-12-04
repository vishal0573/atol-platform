# Sprint 6 full regression (ATOL-640)

Run date: 2026-12-04, local developer machine, branch `develop` at `2094416`.

Exit rule for S6: no open Critical defect, and every High defect has an owner and a fix date.
Result: **met**. No Critical or High defect came out of this run.

## Results by app

| App | Checks | Result |
| --- | --- | --- |
| API | typecheck, lint | clean |
| API | unit tests | 581 passed |
| API | end-to-end, 29 suites | 28 suites pass, 1 skipped by design (see below) |
| Web | lint, typecheck, build | clean |
| Web | unit and component tests | 301 passed (50 files) |
| Desktop | lint, typecheck | clean |
| Desktop | tests | 27 passed |
| Mobile (partner, team, management) | analyze | clean |
| Mobile | unit, widget and golden tests | 492 passed |
| Repo | format check, EN/HI translation check (4038 keys) | clean |

## End-to-end notes

- The first full run (`--runInBand`, about 20 minutes) reported 18 failing suites and 85 failing tests.
  Every failure was a lost database connection on the local Docker network relay
  (`ECONNRESET`, `P1001 Can't reach database`) or a timeout or HTTP 500 that followed one.
- Each of the 18 suites was then run on its own against the same database. All 18 passed:
  org 9, whatsapp 32, rate-analysis 10, quotes 23, tasks 20, legacy 20, followup 8, blacklist 8,
  access 13, reports-scheduler 4, sessions 6, email 27, supply 17, messaging 5, scope-mask 7,
  auth 10, masters 10, notifications 6.
- The 10 suites that passed in the first run include the S6 suites: `idor` (425 routes), `hardening` and `s6`.
- `analytics-perf` only runs with `ANALYTICS_PERF=1` on a 24-month seeded database. It was last run for ATOL-515.
- Jest reports open handles after the full run. This is a test-harness tidy-up, not a product defect,
  and is tracked for S7.

The relay drops appear only on this Windows Docker setup. CI runs the database as a service
container, which has not shown them. If they appear in CI, add a connection retry to the e2e Prisma client.

## Maps check in the running app

With the Maps keys loaded, the API and web were started and driven in a browser as the administrator.

- Map of vendors and requirements: base map, Hindi and English place names and vendor and O/D pins all render.
  A headless browser shows a grey background because it does not fetch map tiles; a normal browser does.
- Route form, Recalculate distance: Delhi to Kolkata updated to 1,456.1 km, source Maps.
- With about 1,000 requirement pins on the development data, pins in the same city sit on top of each other.
  Pin clustering is added to the S7 list below.

## Open items carried to S7

These are known and already tracked. None of them blocks S6.

| Item | Severity | Where it is tracked |
| --- | --- | --- |
| Post-requirement and staff-list response-time tails above target under load | Medium | D-LT-1..7 in `09-load-test-results.md`, ATOL-702 |
| Dependency audit reports high advisories; no audit step in CI | Medium | `10-security-hardening-checklist.md` |
| Webhook and report jobs run in the API process, not the worker | Low | `10-security-hardening-checklist.md` |
| Jest open handles after the full e2e run | Low | this report |
| Map pins overlap at busy cities; the classic Google marker is deprecated (still supported) | Low | this report |
