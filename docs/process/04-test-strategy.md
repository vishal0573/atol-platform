# 04 - Test Strategy

Owner: QA engineer, with the backend lead and DevOps. Aligned with the implementation plan quality section and the Definition of Done in `03-definition-of-ready-done.md`.

## 1. Principles
- Test the rules that make ATOL money and trust: matching, timers and escalation, permissions and confidential fields, quote handling, audit.
- Every API endpoint has an e2e test including a permission-denied and a data-scope (IDOR) case.
- Hindi and English are tested together; low-end Android and iPhone are part of the definition of tested.
- Providers (WhatsApp, Zoho, AI, SMS, Maps) are mocked in CI and exercised against sandboxes on staging.

## 2. Test pyramid per app

| App | Unit (many) | Integration / API (some) | E2E / UI (few) | Manual / exploratory |
|---|---|---|---|---|
| `apps/api` | Jest: matching rules, benchmarks, escalation chain resolution, permission and field-group logic, parsers, DTO validation | Supertest against Postgres + Redis service containers: every endpoint, validation, permission denial, data scope; BullMQ jobs with fake timers | Cross-module flows via API (post, quote, confirm, escalate) | Provider sandboxes on staging |
| `apps/web` | Jest/Vitest + React Testing Library: components, form wrapper, formatters, state components | MSW-mocked API for page-level tests (all UI states) | Playwright: 10-15 critical flows, EN and HI, desktop and narrow width | Exploratory per sprint, accessibility spot checks |
| `apps/desktop` | Main/preload unit tests | Packaged-build smoke (launch, login, notification, update check) | Playwright (Electron) for login and one alert flow | Install/upgrade on a clean Windows machine |
| `apps/mobile` | `flutter_test`: widgets, providers, outbox logic, l10n | Widget tests with fake Dio | `integration_test`: OTP login, quote form, offline outbox send-later, Hindi rendering | Device matrix: low-end Android, mid Android, iPhone; weak-network checks |
| `packages/shared` | Jest for utilities and generated types | Contract check: OpenAPI diff in CI | - | - |

## 3. Tools

| Purpose | Tool |
|---|---|
| Unit (TS) | Jest (API, shared); Vitest or Jest with React Testing Library (web) |
| API e2e | Supertest with a dedicated test database, reset per suite |
| Web/desktop e2e | Playwright (traces and video on failure, nightly on staging) |
| Mobile | `flutter_test`, `integration_test`, Firebase Test Lab or local devices |
| Load | k6 |
| Security | OWASP ZAP baseline, `pnpm audit`/Dependabot, gitleaks, manual checklist |
| Accessibility / performance | Lighthouse, axe-core in Playwright, `web-perf` skill audit |
| Test cases and runs | Test-case tracker (GitHub Projects or a shared sheet) using the IDs in section 7 |
| Mocks | MSW (web), nock (API outbound), WireMock-style fakes for WhatsApp/Zoho/AI |

## 4. Coverage targets

| Area | Target | Gate |
|---|---|---|
| Domain services (matching, benchmarks, timers, escalation, permissions) | 80% line, 100% of documented rules have a test | CI fails below 80% on these folders |
| API endpoints | 100% have e2e incl. permission-denied and scope case | PR checklist |
| BullMQ processors | 100% (retry and idempotency) | CI |
| Web | Critical flows 100%; components 60% | Nightly |
| Mobile | Key screens (login, quote, outbox, requirement list) | Release checklist |
| Overall (TS) | 70% lines, no drop greater than 2% per PR | CI |

Planned case volume (from the implementation plan): about 780 automated and manual cases across M1-M23, with about 60 scenario scripts used in UAT.

## 5. Test data and seed strategy
- **Seed (local, CI, staging):** one company, 4 zones (E/N/S/W), 8 regions, 20 branches, full hierarchy with every level filled for one vertical and levels switched off for another, 150 employees, 40 locations with aliases, 60 routes, 12 vehicle types, 200 vendors (owners, brokers, broker-cum-owners) with route mappings, 80 vehicles/drivers, own fleet of 15, 30 clients, 24 months of placement history with rates (for benchmarks), holidays and working hours.
- **Seeds are deterministic** (fixed random seed, fixed dates relative to a "now" fixture) so benchmark and dashboard figures can be hand-verified.
- **Role fixtures:** one user per role and scope (MD, Director, CMO, CFO, VP, GM, Zonal Head, RM, Branch Manager, executive, backup, marketing, operations, admin, broker, owner, broker-cum-owner).
- **Sample ATOL emails and WhatsApp messages** (anonymised, Hindi and English) for AI and extraction tests, labelled by QA.
- **Staging data:** test data plus an anonymised copy of ATOL masters (phone numbers and names scrambled; WhatsApp sandbox numbers only). Production data never goes to staging unmasked.
- **Time control:** fake clocks for timers; branch working-hours fixtures for edge cases (17:50 start, holiday, Saturday half day).
- **Data dry runs 1, 2, 3** (weeks 4, 10, 12) double as data-migration tests with reconciliation reports.

## 6. Test levels per sprint (cadence)
- Every PR: unit + API e2e + lint + i18n + OpenAPI diff. Nightly: Playwright on staging, regression suite. Each sprint: mobile integration tests, device spot check, exploratory session, sprint regression before the demo. Weeks 12-14: load, security, full regression. Weeks 13-15: UAT rounds 1 and 2.

## 7. UAT test-case catalogue

The full bilingual scripts for these cases (steps, expected results, test data, assignment) are in [uat/](uat/README.md) (ATOL-645).

Conventions: IDs `UAT-<module>-nn`. Each case is run in Hindi and English where UI is involved. Steps are condensed; the full script for each case is written in sprint S6 (ticket for UAT scripts) with test data references. Priority P1 = go-live blocker. "Ops" = operations user, "Mktg" = marketing user, "BM" = Branch Manager.

### M1 Organisation, hierarchy, zones
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M1-01 | P1 | Admin creates zone, region and branch; assigns branch to region | Branch appears in org chart under the right zone; codes unique |
| UAT-M1-02 | P1 | Add employee with reporting line to a Branch Manager | Employee in team list; BM sees employee |
| UAT-M1-03 | P1 | Switch off the "Zonal Head" level for a vertical; trigger an escalation | Escalation skips the off level and goes to the next active superior |
| UAT-M1-04 | P1 | Create a reporting-line cycle (A reports to B, B to A) | Save rejected with a clear message in EN and HI |
| UAT-M1-05 | P2 | Set a delegate for a date range; log in as delegate before and after expiry | Delegate acts only within the range |
| UAT-M1-06 | P2 | Try to delete a branch that has employees | Blocked with a reason |

### M2 Master data and Excel import
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M2-01 | P1 | Upload the locations Excel with 3 invalid rows out of 100 | Preview shows 3 errors; error file downloadable with row numbers and reasons |
| UAT-M2-02 | P1 | Fix the file, re-upload, approve | 100 rows loaded; import history shows counts; audit entry written |
| UAT-M2-03 | P1 | Search "Bengaluru" and "Bangalore" in the location picker | Both return the same canonical location |
| UAT-M2-04 | P1 | Create a route whose end location does not exist | Rejected; message names the missing location |
| UAT-M2-05 | P2 | Add duplicate vehicle type "32ft" and "32 ft" | Duplicate flagged |
| UAT-M2-06 | P2 | Add a holiday and check a timer crossing it | Timer skips the holiday |

### M3 Enquiry management
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M3-01 | P1 | Mktg posts a single enquiry for a client | Enquiry listed with status and owner; audit written |
| UAT-M3-02 | P1 | Post an RFQ; log in as a broker | RFQ visible only to internal branches in scope; never to brokers |
| UAT-M3-03 | P1 | Mark "rate sent to client" within the limit and another after the limit | First records time and user; second shows "rate not updated" flag and appears in the funnel |
| UAT-M3-04 | P1 | Pause, extend, close and reopen an enquiry with reason codes | Each valid transition works; invalid ones are blocked |
| UAT-M3-05 | P1 | Convert an enquiry to a placement | Linked placement created with enquiry details |
| UAT-M3-06 | P2 | Schedule an enquiry for later | Becomes active at the scheduled time |

### M4 Vehicle placement
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M4-01 | P1 | Ops posts a placement for 5 vehicles to multiple brokers | Recipient list shown before send; messages queued |
| UAT-M4-02 | P1 | Fill 3 of 5 vehicles from two brokers; keep 2 open | Status partially filled; allocation lines show source |
| UAT-M4-03 | P1 | Confirm without vehicle number and driver mobile (rule on) | Blocked with a clear message |
| UAT-M4-04 | P1 | Mark a placement failed without reason | Reason required |
| UAT-M4-05 | P1 | Ops views allocation; confidential rate field | Ops user sees no client rate or margin |
| UAT-M4-06 | P2 | Mark placement lost with a reason code | Appears in the lost-business register |

### M5 Supply network and matching
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M5-01 | P1 | Post a placement for a route where own fleet has a vehicle | Own fleet offered first |
| UAT-M5-02 | P1 | Post for a route; check brokers mapped to either end | Matched vendors on both route ends and return route appear |
| UAT-M5-03 | P1 | Mark an own-fleet vehicle unavailable for a date range | Not offered during the range |
| UAT-M5-04 | P1 | Blacklist a vehicle, then run matching | Vehicle excluded from matching; its broker still matched (blacklisting is per entity, M11). Drivers are not part of matching; a blacklisted driver is refused on an allocation |
| UAT-M5-05 | P2 | Link one owner to two brokers | Owner reachable via either; allocation records source |
| UAT-M5-06 | P2 | Add vendor without WhatsApp consent | Not messaged on WhatsApp; push or phone path shown |

### M6 Quotation and comparison
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M6-01 | P1 | Broker submits a quote in the Partner app | Quote on marketing grid within 5 seconds with benchmark columns |
| UAT-M6-02 | P1 | Ops enters a phoned rate on behalf of a broker | Source "assisted", entered_by and on_behalf_of recorded |
| UAT-M6-03 | P1 | Broker revises quote before deadline, then after | Revision kept; after deadline rejected with clear message |
| UAT-M6-04 | P1 | Broker quotes offline, then reconnects | Quote shown as "not sent" then sent exactly once |
| UAT-M6-05 | P1 | Upload an Excel with 20 quotes, 2 unmatched vendors | 18 imported; error file for 2 |
| UAT-M6-06 | P2 | Open a one-time quote link twice | Works once; second use blocked |

### M7 Tasks, timers, escalation
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M7-01 | P1 | Post a placement; executive acknowledges within timer | Task acknowledged; no escalation |
| UAT-M7-02 | P1 | Do not acknowledge until timer expires | Alert to backup, then BM, then RM per chain; each step logged |
| UAT-M7-03 | P1 | Start a 30-minute timer at 17:50 on a working day | Timer continues next working morning, not overnight |
| UAT-M7-04 | P1 | Vacant level in the chain | Escalation skips it |
| UAT-M7-05 | P2 | BM reassigns a task | History retained; new owner notified |
| UAT-M7-06 | P2 | Pause a task and resume | Timer paused and resumed correctly |

### M8 Communication centre
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M8-01 | P1 | Post a requirement | First push leaves within 10 seconds; delivery status recorded |
| UAT-M8-02 | P1 | Open notification inbox on web and mobile | Items match; tapping opens target; mark read works |
| UAT-M8-03 | P1 | Admin opens communication cost report | Cost per branch, channel and month shown |
| UAT-M8-04 | P2 | Fail WhatsApp delivery on a critical alert | SMS fallback once; cost logged |
| UAT-M8-05 | P2 | Desktop alert while window minimised | Native notification shown; click focuses item |

### M9 Rate history and intelligence
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M9-01 | P1 | Open a quote grid for a route with history | Last, month-to-date, 1/3/6/12-month averages, variance and sample size shown |
| UAT-M9-02 | P1 | Route with no history | Explicit empty state, no zero values |
| UAT-M9-03 | P1 | Complete a placement; reopen benchmarks | New rate included; failed placements excluded |
| UAT-M9-04 | P2 | Seasonal and regional analysis for a route | Charts match seeded months |
| UAT-M9-05 | P2 | Exceptions list | Rates beyond 2 standard deviations flagged |

### M10 Performance scorecards (Phase 2)
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M10-01 | P2 | MD opens branch league table | Ranks match seeded data; respects data scope |
| UAT-M10-02 | P2 | Open an employee scorecard | Ack time, escalations, conversions shown |
| UAT-M10-03 | P2 | Open vendor scorecard | Quote speed and win rate shown |
| UAT-M10-04 | P2 | Inactive-broker review list | Brokers without quotes in N days listed |
| UAT-M10-05 | P2 | Broker views own scorecard in Partner app | Own rank only, no other broker names |

### M11 Blacklist and risk
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M11-01 | P1 | BM requests blacklist of a driver with reason | Request pending approval |
| UAT-M11-02 | P1 | Approver (Regional Manager by default) approves | Driver cannot be added to any allocation; blocked with the reason |
| UAT-M11-03 | P1 | Request reinstatement | Requires approval; history retained |
| UAT-M11-04 | P1 | Try to allocate a blacklisted vehicle on a placement line | Blocked with reason |
| UAT-M11-05 | P2 | Blacklist an owner | Owner's vehicles all excluded |

### M12 Access control and confidentiality
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M12-01 | P1 | Ops user opens placement, quote grid, exports | Client rate and margin absent from screens, API responses and exports |
| UAT-M12-02 | P1 | Branch user requests another branch record by URL | Not found; no data leak |
| UAT-M12-03 | P1 | Zonal Head lists records | Sees only the own zone |
| UAT-M12-04 | P1 | Admin remotely logs out a device | Device signed out on next request |
| UAT-M12-05 | P1 | Change a user's role | New permissions after next refresh; audit written |
| UAT-M12-06 | P2 | Five wrong passwords | Account locked for 15 minutes |

### M13 Dashboards and reports
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M13-01 | P1 | CMO opens enquiry funnel by branch | Figures reconcile to seeded counts; target shown |
| UAT-M13-02 | P1 | Drill from funnel to register | Filtered register opens with same total |
| UAT-M13-03 | P1 | Export register to Excel as restricted role | No confidential columns |
| UAT-M13-04 | P1 | Vehicle share by source (own, owner, broker) | Percentages sum to 100 and match allocations |
| UAT-M13-05 | P2 | Create a scheduled weekly report | Delivered to named roles on schedule |
| UAT-M13-06 | P1 | Open dashboard on office internet | Loads under 2 seconds |

### M14 Audit log
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M14-01 | P1 | Edit a quote rate | Audit row with actor, time, before and after |
| UAT-M14-02 | P1 | Filter audit by entity and actor | Correct rows; diff readable |
| UAT-M14-03 | P1 | Non-admin opens audit viewer | Denied |
| UAT-M14-04 | P1 | Try to edit or delete an audit row via API | Not possible |
| UAT-M14-05 | P2 | Export audit to Excel | Confidential values masked for restricted roles |

### M15 Import/export and legacy (Phase 3)
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M15-01 | P3 | Confirm a placement | Placement token issued |
| UAT-M15-02 | P3 | Legacy test submits entry with valid token | Accepted |
| UAT-M15-03 | P3 | Submit with invalid or reused token | Rejected and logged |
| UAT-M15-04 | P3 | Run sync; break connection mid-run | Retries 3 times then alerts admin |
| UAT-M15-05 | P3 | File-based exchange round trip (fallback) | CSV validated, counts match |
| UAT-M15-06 | P3 | Outstanding display older than 24 hours | Stale flag shown |

### M16 Configuration and inbox
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M16-01 | P1 | Admin changes an escalation timer | Applies within a minute, no release; audited |
| UAT-M16-02 | P1 | Enter a timer value outside allowed range | Validation error |
| UAT-M16-03 | P1 | Set WhatsApp and AI monthly budget | Limits enforced and alerts sent |
| UAT-M16-04 | P1 | Old app version opens | Blocking update screen |
| UAT-M16-05 | P2 | Toggle a feature flag | Feature appears/disappears; audited |

### M17 WhatsApp centre
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M17-01 | P1 | Post requirement to a broker with consent | Approved EN or HI template delivered; status updates |
| UAT-M17-02 | P1 | Broker answers via WhatsApp Flow one-tap quote | Quote on grid with source WhatsApp Flow |
| UAT-M17-03 | P1 | Reply from shared inbox outside 24 hours | Only approved template can be sent |
| UAT-M17-04 | P1 | Send to a broker who opted out | Skipped and logged |
| UAT-M17-05 | P1 | Webhook with invalid signature | Rejected |
| UAT-M17-06 | P2 | Assign conversation to executive and link to requirement | Visible on both |

### M18 Email management (Zoho Mail)
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M18-01 | P1 | Client email arrives in connected mailbox | Thread in shared inbox within 2 minutes |
| UAT-M18-02 | P1 | Assign thread to executive | Task created; owner shown |
| UAT-M18-03 | P1 | Leave thread unanswered past SLA | Escalates to GM; shows in dashboard |
| UAT-M18-04 | P1 | Create enquiry from email | Draft enquiry pre-filled; user confirms |
| UAT-M18-05 | P1 | Reply from ATOL mailbox via composer | Sent through Zoho; appears in thread |
| UAT-M18-06 | P2 | Daily summary email | Lists unanswered and breaches |

### M19 AI assistance
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M19-01 | P1 | Request AI draft reply | Draft shown; never sent without human approval |
| UAT-M19-02 | P1 | Check logged prompt | Phone numbers and names masked |
| UAT-M19-03 | P1 | Exhaust monthly AI budget | Fallback to manual; admin alerted |
| UAT-M19-04 | P1 | Switch provider (Gemini to OpenAI to Grok) in settings | Next call uses new provider |
| UAT-M19-05 | P1 | Disable AI entirely | All screens still work manually |
| UAT-M19-06 | P2 | WhatsApp reply "rate 42000" read by AI | Draft quote needing confirmation; outliers flagged |

### M20 Advanced analytics, vendor finder
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M20-01 | P1 | Vendor finder for a route and vehicle type | Past vendors ranked by lowest rate with last rate and phone |
| UAT-M20-02 | P1 | One-tap call/WhatsApp from finder | Opens dialer or chat for that vendor |
| UAT-M20-03 | P2 | Drill from zone to branch to executive | Totals reconcile at each level |
| UAT-M20-04 | P2 | Heatmap route by month | Renders 24 months under 2 seconds |
| UAT-M20-05 | P2 | Period comparison | Two periods side by side with variance |
| UAT-M20-06 | P2 | Trend alert threshold | Alert fires when average moves beyond threshold |

### M21 Mobile apps and desktop
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M21-01 | P1 | Install the three apps from Play and TestFlight | Distinct names and icons; OTP login works |
| UAT-M21-02 | P1 | Quote on weak network / airplane mode | Saved; sent later once; "not sent" state shown |
| UAT-M21-03 | P1 | Voice input of a rate in Hindi | Field filled; editable |
| UAT-M21-04 | P1 | Push received and tapped | Opens correct requirement |
| UAT-M21-05 | P1 | Install signed desktop app; release an update | Updates automatically without admin rights |
| UAT-M21-06 | P1 | Text scale 130% on a low-end Android | No overflow; touch targets 48dp |

### M22 PIN codes, distance, maps
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M22-01 | P1 | Type a valid PIN in a location form | City, district, state auto-filled |
| UAT-M22-02 | P1 | Invalid PIN | Clear error |
| UAT-M22-03 | P1 | Route distance shown | Cached; no extra provider call on reopen |
| UAT-M22-04 | P1 | PIN lookup offline on mobile | Works from cache |
| UAT-M22-05 | P2 | Map view with filters | Markers and filters work |

### M23 Announcements, help, feedback
| ID | Pri | Steps | Expected |
|---|---|---|---|
| UAT-M23-01 | P1 | MD posts an announcement in Hindi to all brokers | Delivered; read count visible |
| UAT-M23-02 | P1 | First login guided tour | Runs once; skippable |
| UAT-M23-03 | P1 | Open help video from a screen | Plays in the user's language |
| UAT-M23-04 | P2 | Client feedback after placement | Stored; feeds scorecard |
| UAT-M23-05 | P2 | Upload and share a document | Visible only to permitted roles |
| UAT-M23-06 | P2 | Follow-up reminder | Fires at set time |

## 8. Performance targets and k6 scenarios

| Measure | Target | k6 scenario |
|---|---|---|
| Post a requirement | under 2 s response | `post-requirement`: 50 concurrent posters, ramp 5 min, hold 10 min |
| First message out after posting | under 10 s | `broadcast-burst`: 2,000 recipients; measure queue timing log |
| New quote visible on marketing screen | under 5 s | `quote-fanout`: 100 open grids over WebSocket, 200 quotes in 5 min |
| Screen load on office internet | under 2 s | Playwright/Lighthouse timings on top 10 screens |
| Concurrent staff | 300 sessions | `staff-mixed`: browse, filter, list, dashboards |
| Scale | few hundred staff, several thousand brokers | `broker-peak`: 1,000 brokers open requirements and quote within 10 minutes |
| Availability | 99.5% monthly in business hours | Uptime Kuma report after go-live |
| Escalation accuracy | 100% of due jobs fire within 60 s of due time | `timers-soak`: 5,000 delayed jobs; compare due vs fired |

Pass criteria: p95 within target, error rate under 1%, no queue backlog growth after burst, CPU under 75% and RAM under 80% on production-sized staging. Run in weeks 12-14 and after any major query or index change.

## 9. Security tests
- Permission matrix: every role x endpoint x scope; IDOR tests on every `:id` route; confidential fields absent from responses, exports and websocket payloads.
- Authentication: OTP throttling and expiry, lockout, refresh-token rotation and reuse detection, device logout, JWT tampering.
- Input: DTO validation fuzzing, file upload type and size checks, Excel formula injection in imports and exports.
- Webhooks: signature verification (WhatsApp, Flows), replay protection, rate limiting.
- OWASP ZAP baseline on staging; `pnpm audit` and Dependabot clean of High/Critical; gitleaks on every PR.
- How to run the permission and IDOR suite and the ZAP baseline: see "Permission, IDOR and ZAP baseline" below.
- Server checklist: SSH keys only, UFW, fail2ban, DB and Redis on localhost, backups encrypted, aaPanel port restricted, HTTPS with HSTS.
- Mobile/desktop: tokens in secure storage, no secrets in bundles, Electron context isolation and no Node integration in renderer.
- AI privacy: masking verified in logged prompts; no personal data to providers.
- Run `/security-review` on every PR in the sensitive areas (see 02).

### Permission, IDOR and ZAP baseline (ATOL-641)

**Suite**: `apps/api/test/idor.e2e-spec.ts` (helpers in `apps/api/test/idor/`). Postgres and Redis must be up (`docker compose up -d`); it uses the isolated `atol_e2e` database like every other e2e spec and builds its own two branches (different zones), two partners and their data, so it never relies on "the first row".

```
cd apps/api
pnpm exec jest --config test/jest-e2e.json --runInBand test/idor.e2e-spec   # about 3 minutes
```

- Routes are read from controller metadata at runtime (`test/idor/routes.ts`), nothing is listed by hand. The first test fails when a route has no access metadata, when a route with path parameters has no entry in `test/idor/expectations.ts`, when an `@Public()` route has no entry in `test/idor/public-routes.ts`, or when an entry no longer matches a route.
- Per `:id` route: an out-of-scope staff user gets 404 (never 403 or 200) and the database is unchanged; a partner session gets 403/404; a foreign child under the caller's own parent (for example another client's contact) is 404; the in-scope caller really reaches the record (positive control). Everywhere: anonymous is 401, a user without the permission is 403, staff and partner tokens do not cross. Public routes reject random tokens, bad signatures and missing API keys.
- Confidential fields (client rate, margin, outstanding) are scanned for in detail responses of roles without the group, and in partner responses.
- Adding a route: add its entry (`scoped` unless the data is not branch-owned by design; a `shared` entry needs a written reason). A body is needed for write routes so the request passes validation and reaches the scope check.
- The local Docker port relay sometimes drops connections (P1001, ECONNRESET): the suite retries; rerun if it still reports a 500.

**ZAP baseline** (passive scan, no attack traffic): `infra/security/zap-baseline.sh` runs `ghcr.io/zaproxy/zaproxy:stable` in Docker against a running API and, optionally, the built web app. Rules and justified ignores are in `.zap/rules.tsv`.

```
# API on port 3100 (production-like headers need NODE_ENV=production), web build served by vite preview
pnpm --filter @atol/web build && pnpm --filter @atol/web exec vite preview --port 4173 --host 0.0.0.0
OUT_DIR=/path/outside/repo API_URL=http://host.docker.internal:3100 WEB_URL=http://host.docker.internal:4173   infra/security/zap-baseline.sh
```

Reports (HTML, MD, JSON) go to `OUT_DIR`, which must be outside the repository. The release gate is "no High alert"; Medium and Low findings are triaged in the report notes.

## 10. Release checklist

Before tagging a release candidate:
- [ ] All tickets in the milestone Done per `03`; no open Critical or High defects.
- [ ] CI green on the release commit: lint, types, unit, API e2e, i18n keys, OpenAPI diff, dependency audit.
- [ ] Playwright regression and mobile integration tests green on staging.
- [ ] Permission and IDOR suite green; ZAP baseline clean of High.
- [ ] Prisma migrations reviewed, backward-compatible for one release, tested on a copy of production data.
- [ ] Performance smoke (k6 `post-requirement` and `quote-fanout`) within targets.
- [ ] Hindi review of new strings and templates done; WhatsApp templates approved where used.
- [ ] Release notes and changelog generated; version numbers bumped per app (see 05).
- [ ] Backup taken and restore verified within the last 7 days; rollback script tested.
- [ ] Mobile builds uploaded to Play internal testing and TestFlight and smoke-tested on low-end Android and iPhone; desktop installer signed and update tested from previous version.
- [ ] Feature flags in intended state; monitoring and alerts on; on-call named.
- [ ] PM approval recorded; ATOL informed of release window and notes.

After release:
- [ ] Production smoke test; error rate, queue, WhatsApp delivery and email sync lag watched for 1 hour; day-1 review.
