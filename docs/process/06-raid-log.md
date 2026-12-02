# 06 - RAID Log (Risks, Assumptions, Issues, Dependencies)

Review every sprint; the top 5 items go into the weekly report (`08-meeting-and-reporting.md`). P = probability, I = impact (H/M/L). "Week" = project week 1-16 (week 0 = signing). Owners: PM, BE (backend lead), WEB, MOB, QA, OPS (DevOps), ATOL (coordinator), UX.

## Risks

| ID | Risk | P | I | Mitigation | Owner | Due / review week | Status |
|---|---|---|---|---|---|---|---|
| R-01 | Scope exceeds capacity: backlog totals 437 person-days of development (incl. buffer and the Sprint 0 foundation add-on) against about 334 available | H | H | Weekly burn-down; trim overlap between foundation tickets and F0/M21; options: third backend developer weeks 5-14, move a Flutter developer to API/web from week 11, defer Phase 2 extras with ATOL's written agreement, file-based Phase 3 first, reuse Ant Design Pro modules. Decision before Sprint 3 | PM | Week 4 (decide); trigger if S4 burn-down over 10% behind | Open |
| R-02 | ATOL master data late or poor quality | H | H | Templates on day 1; 3 dry runs (weeks 4, 10, 12); data clinic call; day-for-day extension recorded | PM / ATOL | Week 2, 4, 10, 12 | Open |
| R-03 | Meta business verification or WhatsApp template approval delays | M | H | Start week 1; utility-style wording; push and SMS fallback; Flows optional for go-live | OPS | Verification submitted week 2; approved week 7 | Open |
| R-04 | Apple D-U-N-S / App Store review delay or rejection | M | M | D-U-N-S in week 1-2; TestFlight early; Android-first pilot if iOS late | MOB | D-U-N-S week 2; submission week 12 | Open |
| R-05 | Legacy software provider gives no API by week 6 | H | M | Clause 4.24 file-based fallback decided by week 10 | PM | Week 6 (status), week 10 (decision) | Open |
| R-06 | Discovery answers change core rules after the Scope Baseline | M | H | Baseline sign-off week 2; change-request procedure | PM | Week 2 | Open |
| R-07 | Low broker adoption of the app | H | H | WhatsApp one-tap quoting, Hindi, ATOL field drive, assisted entry always available, adoption KPIs | ATOL / PM | Pilot (weeks 15-16), month 3 | Open |
| R-08 | WhatsApp cost higher than expected | M | M | Recipient limits, push first, budget alerts, utility templates | BE | Week 8 (cost report live) | Open |
| R-09 | AI free-tier limits or quality issues | M | M | Provider switch (Gemini, OpenAI, Grok); budget guard; manual fallback; recommend paid key for production | BE | Week 10 | Open |
| R-10 | Zoho Mail API limits or admin approval delay | M | M | IMAP/SMTP fallback; test mailbox early | BE | Week 7 (approval), week 10 | Open |
| R-11 | Key developer unavailable (illness, exit) | M | H | Pairing, code review, ADRs and docs, cross-skilling Flutter and web | PM | Ongoing; review each sprint | Open |
| R-12 | Performance issues at scale (bursts to thousands of brokers) | L | H | Queue-based sending, load test weeks 12-14, indexes and caching | BE / OPS | Week 12-14 | Open |
| R-13 | Permission leak of confidential rates and margins | L | H | Server-side field groups; permission and IDOR suite; export review; `/security-review` | BE / QA | Weeks 4, 12 | Open |
| R-14 | Single VPS failure | L | H | Nightly local backups plus NAS copy; restore runbook (RTO 4 h); monitoring; restore test weekly | OPS | Week 14 | Open |
| R-15 | UAT feedback late or not consolidated | M | M | UAT schedule agreed week 10; deemed acceptance clause | PM | Week 10 | Open |
| R-16 | Hindi translation quality poor | M | L | Fluent reviewer; ATOL review of key screens; AI only for first draft | UX / PM | Week 12 | Open |
| R-17 | Scope creep through "small" requests (for example client app) | H | M | Everything outside baseline goes to the change-request log with an estimate in 5 Business Days | PM | Weekly | Open |
| R-18 | Windows code-signing certificate validation delays or SmartScreen reputation warnings on first installers | M | M | Order OV certificate by week 8; distribute through ATOL IT; note EV option | WEB | Week 10 | Open |
| R-19 | Mobile offline-first sync defects (duplicate or lost quotes) | M | H | Idempotency keys, outbox tests, airplane-mode scenarios in every sprint | MOB / QA | Weeks 8, 12 | Open |
| R-20 | Timer and escalation errors around working hours and holidays | M | H | Fake-clock test suite; working-hours fixtures; job idempotency | BE / QA | Week 8 | Open |
| R-21 | Sprint 0 shared UI foundations overlap original F0 and M21 estimates, inflating the plan | M | M | First refinement trims duplicates; owner confirms net effort | WEB / MOB | Week 1 | Open |

## Assumptions

| ID | Assumption | Validate by | Owner | Status |
|---|---|---|---|---|
| A-01 | Duration 16 weeks from the Start Date (later of kickoff payment and ATOL's initial inputs) | Week 0 | PM | Open |
| A-02 | Scope is Phases 1-3 per agreement Annexure A (A1-A24) | Week 2 baseline | PM | Open |
| A-03 | Productive capacity 5.5 working days per week at 80% focus per FTE | Sprint 2 velocity | PM | Open |
| A-04 | ATOL meets its obligations: data within 10 days, feedback within 3 Business Days, UAT feedback within 7 Business Days, Phase 3 API within 6 weeks, accounts opened on time | Weekly report | PM | Open |
| A-05 | Hosting is an aaPanel Linux VPS in ATOL's name with local backups only | Week 1 | OPS | Open |
| A-06 | Team: 2 backend, 1 web/desktop, 1 Flutter (2 from week 5), QA from week 3, part-time UX and DevOps | Week 1 | PM | Open |
| A-07 | Estimates are lean (experienced developers, reuse of our components) with 15% buffer for fixes and UAT rework | Sprint 3 | PM | Open |
| A-08 | Free-tier AI is acceptable for pilot; production may need paid usage | Week 10 | PM / ATOL | Open |
| A-09 | Brokers have WhatsApp and Android phones; iPhone minority | Pilot | ATOL | Open |
| A-10 | Meta WhatsApp Cloud API is used directly (no business solution provider) | Week 3 | OPS | Open |

## Issues (open problems)

| ID | Issue | Impact | Action | Owner | Due | Status |
|---|---|---|---|---|---|---|
| I-01 | Backlog exceeds capacity (see R-01) | Schedule | Choose protection options before Sprint 3 | PM | Week 4 | Open |
| I-02 | Package catalog and design docs (08-10) must be final before UI stories start | Rework | Confirm docs complete at Sprint 0 exit | PM | Week 0 | Open |
| I-03 | Q-01 to Q-26 unanswered until the workshop | Blocked stories | Workshop week 1; log answers in decision log | PM | Week 2 | Open |

(Log new issues here with the next I-nn ID; close with date and resolution.)

## Dependencies (ATOL and third parties)

| ID | Dependency | Provided by | Due week | Source | If late | Owner | Status |
|---|---|---|---|---|---|---|---|
| D-01 | Project coordinator and decision-maker named | ATOL | 0 | Clause 10.1 | Discovery cannot start | PM | Open |
| D-02 | Master data in our Excel templates | ATOL | Within 10 days of signing | Clause 10.1 | Foundation slips; Start Date moves | PM / ATOL | Open |
| D-03 | Answers to Q-01 to Q-26, sample enquiries and placements | ATOL | Final at workshop week 1 | Clause 10.1 | Baseline not signed at week 2 | PM | Open |
| D-04 | Mailbox access and AI consent (Q-25, Q-26) | ATOL | 10 days; keys by week 7 | Clause 10.1 | Email/AI start after week 8 | PM | Open |
| D-05 | VPS (production and staging) | ATOL | 1 | Clause 10.2 | Staging deployment blocked | OPS | Open |
| D-06 | DNS access (app., staging.) | ATOL | 2 | Clause 10.2 | URLs and SSL blocked | OPS | Open |
| D-07 | Meta Business verification and WhatsApp number | ATOL | Start 3, approved 7 | Clause 10.2 | Messaging blocked | OPS | Open |
| D-08 | D-U-N-S number then Apple Developer (organisation) | ATOL | D-U-N-S 2; Apple 6 | Clause 10.2 | iOS release blocked | MOB | Open |
| D-09 | Google Play Console (organisation) | ATOL | 6 | Clause 10.2 | Android release blocked | MOB | Open |
| D-10 | Windows code-signing certificate (OV) | ATOL | 10 | Clause 10.2 | Unsigned desktop installer | WEB | Open |
| D-11 | Zoho Mail admin: API client approval and mailbox list | ATOL | 7 | Clause 10.2 | Email management delayed | BE | Open |
| D-12 | AI provider keys (Gemini, OpenAI, Grok) | ATOL | 7 | Clause 10.2 | AI features delayed | BE | Open |
| D-13 | Google Cloud billing and Maps key | ATOL | 6 | Clause 10.2 | Distance and map view blocked | BE | Open |
| D-14 | MSG91 account and DLT entity/templates | ATOL | 10 | Clause 10.2 | SMS fallback and OTP blocked | BE | Open |
| D-15 | Firebase project (push) | ATOL | 4 | Clause 10.2 | Push blocked | MOB | Open |
| D-16 | Existing-software API or interface and contacts | ATOL | 6 | Clause 4.24 | Switch to file-based exchange | PM | Open |
| D-17 | Past 12-24 months of placement rates | ATOL | 4 | Clause 10.1 | Benchmarks thin at go-live | PM | Open |
| D-18 | Feedback and approvals within 3 Business Days | ATOL | Ongoing | Clause 10.4 | Timeline extends day for day | PM | Open |
| D-19 | UAT users and pilot branches available | ATOL | 13-16 | Clause 10.5 | UAT and pilot slip | PM | Open |
| D-20 | UAT feedback within 7 Business Days of release | ATOL | 13-15 | Clause 12.2 | Deemed accepted after 10 Business Days | PM | Open |
| D-21 | Broker contact consent and field adoption drive | ATOL | Before pilot | Clause 10.6-10.7 | Low adoption and high WhatsApp cost | ATOL | Open |
| D-22 | Design docs (architecture, product, design) final | Splicity | 0 | Internal | UI stories not ready | PM | Open |

Any late dependency goes into the weekly report with the day-for-day extension it causes.
