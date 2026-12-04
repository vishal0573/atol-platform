# ATOL UAT scripts / ATOL यूज़र एक्सेप्टेंस टेस्ट स्क्रिप्ट

Ticket ATOL-645. 135 scripts, written in English and Hindi, one file per module. The catalogue is in [04-test-strategy.md](../04-test-strategy.md) section 7. Status: draft for review with the ATOL UAT coordinator.

टिकट ATOL-645. 135 स्क्रिप्ट, अंग्रेज़ी और हिन्दी दोनों में, हर मॉड्यूल की अलग फ़ाइल। केस की सूची [04-test-strategy.md](../04-test-strategy.md) के सेक्शन 7 में है। स्थिति: ATOL UAT कोऑर्डिनेटर के साथ रिव्यू के लिए ड्राफ़्ट।

## English

### 1. How to run a script

1. The coordinator gives you the script IDs you are assigned (table in section 6) and a login (section 3).
2. Open the module file. Each script has an English part and, directly below it, the same script in Hindi. Use the language you are comfortable with. Where a script says "run in both languages", switch the language (EN / हिन्दी) at the top of the screen and repeat.
3. Check **Test data** and **Status**. If Status says **Blocked until ...**, do not run the blocked steps (see section 5). If Test data says "Coordinator to prepare", ask the coordinator first.
4. Do the steps in order. After each step, compare what you see with **Expected result**.
5. In the **Pass / Fail** column write Pass or Fail for each step. Use **Notes** for the record number, the time, and what you saw if it was different.
6. A script passes only if every step passes. If a step fails, do not skip it silently: note it, take a screenshot, raise a defect (section 2), and continue with the next steps if you can.
7. Hand the filled sheet (or a photo of it) back to the coordinator, who records the result in the assignment table.

### 2. Recording a defect

Raise one defect per problem. The coordinator opens it in the project tracker using the bug template. Give:

- **Severity**: Critical, High, Medium or Low (see the table below).
- **Where**: web portal, desktop, Partner app, Team app or Management app; the app version if shown; phone or computer model; language (EN or HI).
- **Script ID and step number**, for example UAT-M3-03 step 4, and the module.
- **Steps to reproduce**, **expected result**, **actual result**. Add screenshots. If the screen shows an error code or a request number, copy it.
- **Your role and branch**, for example Operations Executive, Mumbai.
- Do not paste full phone numbers, passwords or personal data in the defect.

| Severity | Meaning |
|---|---|
| Critical | The platform is down, or placements cannot be posted or quoted. |
| High | A major function fails and there is no workaround. |
| Medium | A function fails but there is a workaround. |
| Low | Cosmetic: spelling, alignment, colour. |

A P1 script (go-live blocker) with an open Critical or High defect means the module is not accepted. Wrong or unnatural Hindi is a defect too (Low unless it changes the meaning).

### 3. Test logins by role

Passwords are not written here. Ask the UAT coordinator for the "password from the UAT coordinator". Each tester uses their own copy of the login given for their role. Change nothing in another tester's data unless the script says so.

| Role | Login | Use for |
|---|---|---|
| System Administrator | admin@atol.local | Organisation, masters, settings, audit, access, integration |
| Managing Director | md@atol.local | Management view, reports, announcements, scorecards |
| Branch Manager, Mumbai | bm.mumbai@atol.local | Branch approvals, blacklist requests, task reassignment |
| Operations Executive, Mumbai | exec.mumbai@atol.local | Placements, allocation, assisted quotes, tasks |
| Marketing Executive, Mumbai | mkt.mumbai@atol.local | Enquiries, quote selection, follow-ups |
| Partner (demo owner, Demo Transport Co, DEMO-V1) | mobile 98765 43210, signs in with an OTP in the Partner app | Quotes, scorecard, offline quotes |

Not seeded (the coordinator prepares them before round 1): Chief Marketing Officer, Regional Manager, Zonal Operational Head (West), a Delhi branch user, a broker (not an owner) vendor, a vendor with no WhatsApp consent, and a second test user for role changes. Scripts say "Coordinator to prepare" where needed.

Demo data used in the scripts: clients DEMO-C1, DEMO-C2, DEMO-C3; vendor DEMO-V1 (Demo Transport Co) and own-fleet and broker demo vendors; enquiries ENQ-DEMO-001 to 004; placements PLC-DEMO-001 and 002; completed Mumbai-Pune placements PLC-DEMO-H01 to H08 (150 km); branches Mumbai, Pune, Delhi, Chennai, Kolkata in the West, North, South and East zones. The times on the demo placements were set when the data was loaded, so for any timer check create a fresh placement.

### 4. Apps and environment

| App | Used by | How to open |
|---|---|---|
| Web portal | Staff, management, admin | Address of the UAT site from the coordinator, on a computer; works on tablets too |
| Desktop app (Windows) | Operations and marketing staff | Installer from the coordinator |
| Partner app (Android and iPhone) | Brokers and vehicle owners | Install link or file from the coordinator; sign in with mobile number and OTP |
| Team app (Android and iPhone) | Operations and marketing staff | Install link or file from the coordinator |
| Management app (Android and iPhone) | Management and branch managers | Install link or file from the coordinator |

Use only the UAT environment. It holds demo data; never enter real client or vendor details. Use a normal office internet connection, unless the script asks for weak network or airplane mode. All dates on screen are in IST.

### 5. Not ready for round 1

These scripts depend on something ATOL has not yet provided, or on a feature that is not built or behaves differently from the catalogue. Keep them in the plan, but do not fail them for the reason given. The coordinator re-schedules them once the item is ready. "Ready" lines below are scripts that can start but have a part that cannot be checked yet.

Items ATOL needs to provide: WhatsApp business number and approved message templates; SMS sender approval (for OTP); push notification set-up; the ATOL sales mailbox; AI access keys; maps service key; app store accounts and the signing certificate for the desktop installer; the legacy software details and a test copy; the client feedback and help videos.

| Script | Priority | What is not ready |
|---|---|---|
| UAT-M5-04 Blacklisted driver is refused; the vehicle is blocked only on its own | P1 | Ready |
| UAT-M5-06 Vendor without WhatsApp consent | P2 | Blocked until WhatsApp is live (steps 1 to 3 can be done now) |
| UAT-M6-01 Broker quote reaches the grid with benchmarks | P1 | Blocked until the OTP SMS sender is approved (or the coordinator gives a test OTP). Push alerts also need the push set-up. |
| UAT-M6-03 Revise before and after the deadline | P1 | Blocked until the OTP SMS sender is approved (or the coordinator gives a test OTP). |
| UAT-M6-04 Quote offline, send once | P1 | Blocked until the OTP SMS sender is approved (or the coordinator gives a test OTP). |
| UAT-M6-05 Excel with 20 quotes, 2 errors | P1 | Ready (differs from catalogue) |
| UAT-M7-02 No acknowledgement: escalation chain | P1 | Ready (alerts on phones need the push set-up; the Notifications list on the portal works now) |
| UAT-M7-03 Timer and working hours | P1 | Ready (differs from catalogue default) |
| UAT-M8-01 First message goes out quickly after a requirement is posted | P1 | Blocked until ATOL provides the WhatsApp business number and the phone-alert (push) set-up. Until then only steps 1-3 can be checked (recipient list, queued status). |
| UAT-M8-04 SMS fallback when WhatsApp fails on a critical alert | P2 | Blocked until ATOL completes WhatsApp go-live and SMS sender approval. Once unblocked, check that exactly one SMS is sent after the retries and that its cost appears in **Message cost**. |
| UAT-M10-04 Inactive-broker review list | P2 | Ready for the list. The review actions (keep, deactivate, contact) and the monthly automatic status change are not built yet; do not mark that part as failed. |
| UAT-M10-05 Broker views own score in the Partner app | P2 | Ready. Check carefully step 4: the app also has a **Top 10 brokers** board (see note). |
| UAT-M11-02 Approver approves; driver is blocked | P1 | Ready, once the approver login is ready. |
| UAT-M11-03 Request reinstatement | P1 | Ready, once the approver login is ready. |
| UAT-M11-04 Blacklisted vehicle or broker cannot be used | P1 | Ready, once the approver login is ready. |
| UAT-M11-05 Blacklist an owner | P2 | Ready, once the approver login is ready. |
| UAT-M12-03 Zonal Head sees only own zone | P1 | Ready, once the Zonal Head login is ready. |
| UAT-M13-05 Scheduled weekly report | P2 | Blocked until the ATOL mailbox / email sending is connected (the report is sent by email) |
| UAT-M15-01 Placement token is issued | P3 | Blocked until ATOL's legacy software details and a test copy are provided (the link is "Off") |
| UAT-M15-02 Legacy entry with a valid token is accepted | P3 | Blocked until ATOL's test copy of the legacy software is available |
| UAT-M15-03 Invalid or reused token is rejected and logged | P3 | Blocked until ATOL's test copy of the legacy software is available |
| UAT-M15-04 Sync retries 3 times then alerts the administrator | P3 | Blocked until ATOL's test copy of the legacy software is available |
| UAT-M15-05 File-based exchange round trip | P3 | Blocked until ATOL decides on file exchange and supplies the file format and sample file |
| UAT-M15-06 Outstanding older than 24 hours is marked stale | P3 | Blocked until ATOL's legacy software details and test data are provided |
| UAT-M16-03 Monthly budget for WhatsApp and AI | P1 | Blocked until WhatsApp go-live (Meta approval and number) and AI access are provided by ATOL. The AI limit screen can be looked at now; the WhatsApp budget has no setting screen in this build (the delivery team sets it). |
| UAT-M16-04 Old app version sees an update screen | P1 | Ready for the web portal. Mobile steps are Blocked until the test app builds can be installed (app store accounts and signed builds from ATOL). |
| UAT-M17-01 Requirement goes to a broker with consent as an approved message | P1 | Blocked until ATOL's WhatsApp business number is live and the requirement message templates are approved by WhatsApp. Until then, steps 1-3 and 6 can be checked. |
| UAT-M17-02 One-tap quote form in WhatsApp creates a quote | P1 | Blocked until ATOL's WhatsApp business number is live and the in-WhatsApp quote form is switched on. Nothing can be checked before that. |
| UAT-M17-03 Reply outside 24 hours allows only an approved template | P1 | Blocked until WhatsApp is live and at least one template is approved. Steps 1-4 can be checked now; step 5 needs a live number. |
| UAT-M17-04 Broker who opted out is skipped and logged | P1 | Blocked until ATOL's WhatsApp business number is live. The consent flag and the vendor-finder warning (steps 1-2) can be checked now. |
| UAT-M17-05 Message with a wrong security signature is rejected | P1 | Blocked until ATOL's WhatsApp business number is live. This is a technical check; business users only confirm what they see. |
| UAT-M18-01 Client email appears in the shared inbox within 2 minutes | P1 | Blocked until ATOL provides the sales mailbox and the administrator connects it. Steps 1-2 (screens and demo threads) can be checked now. |
| UAT-M18-03 Unanswered email passes its reply time and escalates | P1 | Ready. The escalation steps are sent by timed jobs; if nothing has fired after the expected time, ask the delivery team to run the check. |
| UAT-M18-04 Create an enquiry from an email | P1 | Blocked until ATOL provides the AI keys and AI is switched on (**Administration > AI usage and budget**). Without AI, steps 1 and 4-5 (the manual route) can be checked now. |
| UAT-M18-05 Reply from the ATOL mailbox through the composer | P1 | Blocked until ATOL's sales mailbox is connected. Steps 1-3 (writing, checks, saving a draft) can be checked on the demo thread. |
| UAT-M18-06 Daily email summary | P2 | Ready. The summary is made once each morning; ask the delivery team to run it if you cannot wait. |
| UAT-M19-01 AI drafts an email reply; nothing is sent without a person approving | P1 | Blocked until ATOL provides the AI keys and the administrator switches AI on. |
| UAT-M19-02 Personal details are masked in what AI is sent | P1 | Blocked until ATOL provides the AI keys. This is a technical check; the business user can see that the call was recorded, and the delivery team shows the recorded text. |
| UAT-M19-03 Monthly AI limit reached: staff work by hand and admin is alerted | P1 | Blocked until ATOL provides the AI keys. |
| UAT-M19-04 Switch the AI provider in settings | P1 | Blocked until ATOL provides AI keys for at least two providers. |
| UAT-M19-06 Rate read from a WhatsApp reply becomes a draft that needs confirming | P2 | Ready for reading by rules (steps 1-5). Reading by AI (step 6) is Blocked until AI keys are provided and **WhatsApp messages** is allowed under **What AI may read** in **AI usage and budget**. |
| UAT-M21-01 Install the three apps and log in with OTP | P1 | Blocked until OTP sending by SMS or WhatsApp is approved, and the app store accounts for Android and iPhone are ready. Until then, install from the install file given by the coordinator and check names, icons and the login screens only. |
| UAT-M21-04 Receive a push alert and tap it | P1 | Blocked until push notifications are set up for the apps (ATOL account for the push service). Until then, check the in-app list "Notifications" (सूचनाएँ) in steps 4 and 5 only. |
| UAT-M21-05 Install the signed desktop app and receive an update | P1 | Blocked until ATOL provides the company signing certificate for the installer and the address where updates are published. Until then, an unsigned test installer can be used to check steps 2 to 4; Windows may show an "unknown publisher" warning, which is expected only for the unsigned test version. |
| UAT-M22-03 Route distance shown and kept | P1 | Blocked until ATOL switches on the maps service for distance calculation. Until then, steps 1 to 3 (viewing saved distances) can be done. Technical check for step 6: delivery team confirms that opening a saved route makes no new distance lookup; the tester only confirms the value is shown instantly and does not change. |
| UAT-M22-05 Map view with filters | P2 | Blocked until ATOL switches on the maps service and the map key. Until then the screen shows "Maps are not configured" and a list of vendors and open requirements; steps 1 and 4 can be checked now, steps 2 and 3 need the map. |
| UAT-M23-01 MD posts an announcement in Hindi to all brokers | P1 | Ready for the in-app announcement. Sending the same announcement on WhatsApp is blocked until ATOL's WhatsApp number is live, so leave the WhatsApp tick box empty. |
| UAT-M23-03 Open a help video from a screen | P1 | Ready (needs the coordinator's videos). Written guides are not built yet, so only videos and the tour are tested. |
| UAT-M23-04 Client feedback after a placement | P2 | Blocked until (a) the screen for staff to create the feedback link and (b) the automatic WhatsApp request 24 hours after completion are built; the WhatsApp request also needs ATOL's WhatsApp go-live. Until then, only steps 2 to 5 can be tested using a link given by the delivery team. |
| UAT-M23-06 Follow-up reminder | P2 | Ready (the reminder is checked in the portal bell; reminders by phone push or WhatsApp are not part of this test) |

### 6. Assignment table

Coordinator: fill in the tester name, then record the result (Pass / Fail / Blocked) after each round. Round 1 holds the go-live blockers (P1) that are ready; round 2 holds the P2 and P3 scripts. Blocked scripts move to the round after the item is ready.

| Script | Role | Tester name | Round | Result |
|---|---|---|---|---|
| [UAT-M1-01](uat-M01-organisation.md) Create zone, region and branch (P1) | System Administrator, web portal |  | 1 |  |
| [UAT-M1-02](uat-M01-organisation.md) Add employee under a Branch Manager (P1) | System Administrator, then Branch Manager (Mumbai), web portal |  | 1 |  |
| [UAT-M1-03](uat-M01-organisation.md) Switched-off level is skipped in escalation (P1) | System Administrator, web portal |  | 1 |  |
| [UAT-M1-04](uat-M01-organisation.md) Reporting loop is rejected (P1) | System Administrator, web portal |  | 1 |  |
| [UAT-M1-05](uat-M01-organisation.md) Leave delegate for a date range (P2) | System Administrator or Branch Manager (to set) |  | 2 |  |
| [UAT-M1-06](uat-M01-organisation.md) Branch with employees cannot be closed (P2) | System Administrator, web portal |  | 2 |  |
| [UAT-M2-01](uat-M02-master-data.md) Excel with invalid rows shows errors (P1) | System Administrator, web portal |  | 1 |  |
| [UAT-M2-02](uat-M02-master-data.md) Corrected file approved and loaded (P1) | System Administrator, web portal |  | 1 |  |
| [UAT-M2-03](uat-M02-master-data.md) Bengaluru and Bangalore find the same place (P1) | Marketing Executive (mkt.mumbai@atol.local), web portal |  | 1 |  |
| [UAT-M2-04](uat-M02-master-data.md) Route to a place that does not exist (P1) | System Administrator, web portal |  | 1 |  |
| [UAT-M2-05](uat-M02-master-data.md) Duplicate vehicle type is flagged (P2) | System Administrator, web portal |  | 2 |  |
| [UAT-M2-06](uat-M02-master-data.md) Holiday is skipped by timers (P2) | System Administrator (holiday), Operations Executive (task), web portal |  | 2 |  |
| [UAT-M3-01](uat-M03-enquiry.md) Post a single enquiry (P1) | Marketing Executive (mkt.mumbai@atol.local), web portal |  | 1 |  |
| [UAT-M3-02](uat-M03-enquiry.md) RFQ is never shown to brokers (P1) | Marketing Executive on the web portal |  | 1 |  |
| [UAT-M3-03](uat-M03-enquiry.md) Rate sent in time and rate sent late (P1) | Marketing Executive (mkt.mumbai@atol.local), web portal |  | 1 |  |
| [UAT-M3-04](uat-M03-enquiry.md) Pause, extend, close and reopen (P1) | Marketing Executive (mkt.mumbai@atol.local) |  | 1 |  |
| [UAT-M3-05](uat-M03-enquiry.md) Convert an enquiry to a placement (P1) | Marketing Executive (mkt.mumbai@atol.local), web portal |  | 1 |  |
| [UAT-M3-06](uat-M03-enquiry.md) Schedule an enquiry for later (P2) | Marketing Executive (mkt.mumbai@atol.local), web portal |  | 2 |  |
| [UAT-M4-01](uat-M04-placement.md) Post a placement for 5 vehicles (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M4-02](uat-M04-placement.md) Partly filled placement (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M4-03](uat-M04-placement.md) Confirm needs vehicle number and driver mobile (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M4-04](uat-M04-placement.md) Mark failed needs a reason (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M4-05](uat-M04-placement.md) Ops cannot see client rate or margin (P1) | Operations Executive (exec.mumbai) and Managing Director (md), web por... |  | 1 |  |
| [UAT-M4-06](uat-M04-placement.md) Failed placement appears in the registers (P2) | Operations Executive (exec.mumbai), web portal |  | 2 |  |
| [UAT-M4-07](uat-M04-placement.md) Vendor backs out of a vehicle (P2) | Operations Executive (exec.mumbai), web portal |  | 2 |  |
| [UAT-M5-01](uat-M05-supply-matching.md) Own fleet offered first (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M5-02](uat-M05-supply-matching.md) Vendors on both route ends and return route (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M5-03](uat-M05-supply-matching.md) Own vehicle unavailable for a date range (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M5-04](uat-M05-supply-matching.md) Blacklisted driver is refused; the vehicle is blocked only on its own (P1) | Operations Executive (exec.mumbai), Branch Manager (bm.mumbai), web po... |  | 1 |  |
| [UAT-M5-05](uat-M05-supply-matching.md) One owner linked to two brokers (P2) | Operations Executive (exec.mumbai), web portal |  | 2 |  |
| [UAT-M5-06](uat-M05-supply-matching.md) Vendor without WhatsApp consent (P2) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M6-01](uat-M06-quotation.md) Broker quote reaches the grid with benchmarks (P1) | Broker (partner app, DEMO-V1) and Marketing Executive (mkt.mumbai, web... |  | After unblock |  |
| [UAT-M6-02](uat-M06-quotation.md) Rate entered on behalf of a broker (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M6-03](uat-M06-quotation.md) Revise before and after the deadline (P1) | Broker (partner app, DEMO-V1) |  | After unblock |  |
| [UAT-M6-04](uat-M06-quotation.md) Quote offline, send once (P1) | Broker, partner app (phone) |  | After unblock |  |
| [UAT-M6-05](uat-M06-quotation.md) Excel with 20 quotes, 2 errors (P1) | Operations Executive (exec.mumbai), web portal, Excel on the computer |  | 1 |  |
| [UAT-M6-06](uat-M06-quotation.md) One-time quote link (P2) | Operations Executive (exec.mumbai), web portal |  | 2 |  |
| [UAT-M6-07](uat-M06-quotation.md) Select a quote, including a late one (P1) | Marketing Executive (mkt.mumbai), web portal |  | 1 |  |
| [UAT-M7-01](uat-M07-tasks-escalation.md) Acknowledge within the timer (P1) | Marketing Executive (mkt.mumbai) posts |  | 1 |  |
| [UAT-M7-02](uat-M07-tasks-escalation.md) No acknowledgement: escalation chain (P1) | Operations Executive (exec.mumbai) and Branch Manager (bm.mumbai), web... |  | 1 |  |
| [UAT-M7-03](uat-M07-tasks-escalation.md) Timer and working hours (P1) | System Administrator (admin) for settings |  | 1 |  |
| [UAT-M7-04](uat-M07-tasks-escalation.md) Vacant level is skipped (P1) | Operations Executive (exec.mumbai), Branch Manager (bm.mumbai), System... |  | 1 |  |
| [UAT-M7-05](uat-M07-tasks-escalation.md) Branch Manager reassigns a task (P2) | Branch Manager (bm.mumbai), Marketing Executive (mkt.mumbai) as new ow... |  | 2 |  |
| [UAT-M7-06](uat-M07-tasks-escalation.md) Pause and resume a task (P2) | Operations Executive (exec.mumbai), web portal |  | 2 |  |
| [UAT-M8-01](uat-M08-communication.md) First message goes out quickly after a requirement is posted (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M8-02](uat-M08-communication.md) Notification inbox matches on web and mobile (P1) | Operations Executive (exec.mumbai), web portal and Team mobile app |  | 1 |  |
| [UAT-M8-03](uat-M08-communication.md) Message cost report by branch, channel and month (P1) | System Administrator (admin), web portal |  | 1 |  |
| [UAT-M8-04](uat-M08-communication.md) SMS fallback when WhatsApp fails on a critical alert (P2) | System Administrator (admin) and Operations Executive (exec.mumbai), w... |  | After unblock |  |
| [UAT-M8-05](uat-M08-communication.md) Desktop alert while the window is minimised (P2) | Operations Executive (exec.mumbai), desktop app (Windows) and a second... |  | 2 |  |
| [UAT-M9-01](uat-M09-rate-history.md) Benchmark columns on a quote grid for a route with history (P1) | Marketing Executive (mkt.mumbai), web portal |  | 1 |  |
| [UAT-M9-02](uat-M09-rate-history.md) Route with no history shows an empty state (P1) | Marketing Executive (mkt.mumbai), web portal |  | 1 |  |
| [UAT-M9-03](uat-M09-rate-history.md) Completed placement counts; failed placement does not (P1) | Operations Executive (exec.mumbai) to complete and fail placements |  | 1 |  |
| [UAT-M9-04](uat-M09-rate-history.md) Seasonal and regional analysis for a route (P2) | Marketing Executive (mkt.mumbai) or Branch Manager (bm.mumbai), web po... |  | 2 |  |
| [UAT-M9-05](uat-M09-rate-history.md) Exceptions list flags unusual rates (P2) | Branch Manager (bm.mumbai), web portal |  | 2 |  |
| [UAT-M10-01](uat-M10-scorecards.md) MD opens the branch league table (P2) | Managing Director (md), web portal |  | 2 |  |
| [UAT-M10-02](uat-M10-scorecards.md) Open an employee scorecard (P2) | Branch Manager (bm.mumbai), web portal |  | 2 |  |
| [UAT-M10-03](uat-M10-scorecards.md) Open a broker (vendor) scorecard (P2) | Managing Director (md) or Branch Manager (bm.mumbai), web portal |  | 2 |  |
| [UAT-M10-04](uat-M10-scorecards.md) Inactive-broker review list (P2) | Regional Manager or Branch Manager (bm.mumbai) with access to the list... |  | 2 |  |
| [UAT-M10-05](uat-M10-scorecards.md) Broker views own score in the Partner app (P2) | Partner (DEMO-V1, mobile 98765 43210), Partner mobile app |  | 2 |  |
| [UAT-M11-01](uat-M11-blacklist.md) Branch Manager requests blacklist of a driver (P1) | Branch Manager (bm.mumbai), web portal |  | 1 |  |
| [UAT-M11-02](uat-M11-blacklist.md) Approver approves; driver is blocked (P1) | Regional Manager or Zonal Head (login from the coordinator), web portal |  | 1 |  |
| [UAT-M11-03](uat-M11-blacklist.md) Request reinstatement (P1) | Branch Manager (bm.mumbai), then the approver, web portal |  | 1 |  |
| [UAT-M11-04](uat-M11-blacklist.md) Blacklisted vehicle or broker cannot be used (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M11-05](uat-M11-blacklist.md) Blacklist an owner (P2) | Branch Manager (bm.mumbai) and the approver, web portal |  | 2 |  |
| [UAT-M12-01](uat-M12-access-control.md) Operations user sees no client rate or margin (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M12-02](uat-M12-access-control.md) Branch user cannot open another branch's record (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M12-03](uat-M12-access-control.md) Zonal Head sees only own zone (P1) | Zonal Operational Head of the West zone (login from the coordinator), ... |  | 1 |  |
| [UAT-M12-04](uat-M12-access-control.md) Admin signs out a device remotely (P1) | System Administrator (admin), web portal |  | 1 |  |
| [UAT-M12-05](uat-M12-access-control.md) Change a user's role (P1) | System Administrator (admin), web portal |  | 1 |  |
| [UAT-M12-06](uat-M12-access-control.md) Five wrong passwords lock the account (P2) | Marketing Executive (mkt.mumbai) or another test login, web portal |  | 2 |  |
| [UAT-M13-01](uat-M13-dashboards-reports.md) Enquiry funnel by branch reconciles with the register (P1) | CMO (or MD), web portal |  | 1 |  |
| [UAT-M13-02](uat-M13-dashboards-reports.md) Drill from funnel to register (P1) | CMO (or MD), web portal |  | 1 |  |
| [UAT-M13-03](uat-M13-dashboards-reports.md) Excel export hides confidential columns (P1) | Operations Executive (exec.mumbai@atol.local), web portal. Compare wit... |  | 1 |  |
| [UAT-M13-04](uat-M13-dashboards-reports.md) Vehicle share by source (P1) | MD (md@atol.local), web portal |  | 1 |  |
| [UAT-M13-05](uat-M13-dashboards-reports.md) Scheduled weekly report (P2) | MD (md@atol.local), web portal |  | After unblock |  |
| [UAT-M13-06](uat-M13-dashboards-reports.md) Dashboard loads in under 2 seconds (P1) | MD, Branch Manager (bm.mumbai@atol.local), web portal on office internet |  | 1 |  |
| [UAT-M14-01](uat-M14-audit-log.md) Editing a quote rate is recorded (P1) | Operations Executive (exec.mumbai@atol.local) to make the change |  | 1 |  |
| [UAT-M14-02](uat-M14-audit-log.md) Filter by record type and by user (P1) | Administrator (admin@atol.local), web portal |  | 1 |  |
| [UAT-M14-03](uat-M14-audit-log.md) A user without access cannot open the Audit log (P1) | Branch Manager (bm.mumbai@atol.local) and Operations Executive (exec.m... |  | 1 |  |
| [UAT-M14-04](uat-M14-audit-log.md) Audit entries cannot be edited or deleted (P1) | Administrator (admin@atol.local), web portal |  | 1 |  |
| [UAT-M14-05](uat-M14-audit-log.md) Export to Excel masks confidential values (P2) | Administrator (admin@atol.local) |  | 2 |  |
| [UAT-M15-01](uat-M15-legacy-integration.md) Placement token is issued (P3) | Operations Executive (exec.mumbai@atol.local) to complete the placement |  | After unblock |  |
| [UAT-M15-02](uat-M15-legacy-integration.md) Legacy entry with a valid token is accepted (P3) | Administrator (admin@atol.local), web portal |  | After unblock |  |
| [UAT-M15-03](uat-M15-legacy-integration.md) Invalid or reused token is rejected and logged (P3) | Administrator (admin@atol.local), web portal |  | After unblock |  |
| [UAT-M15-04](uat-M15-legacy-integration.md) Sync retries 3 times then alerts the administrator (P3) | Administrator (admin@atol.local), web portal |  | After unblock |  |
| [UAT-M15-05](uat-M15-legacy-integration.md) File-based exchange round trip (P3) | Administrator (admin@atol.local), web portal |  | After unblock |  |
| [UAT-M15-06](uat-M15-legacy-integration.md) Outstanding older than 24 hours is marked stale (P3) | Administrator (admin@atol.local) |  | After unblock |  |
| [UAT-M16-01](uat-M16-configuration.md) Change a timer without a new release (P1) | Administrator (admin@atol.local), web portal |  | 1 |  |
| [UAT-M16-02](uat-M16-configuration.md) Timer value outside the allowed range (P1) | Administrator (admin@atol.local), web portal |  | 1 |  |
| [UAT-M16-03](uat-M16-configuration.md) Monthly budget for WhatsApp and AI (P1) | Administrator (admin@atol.local), web portal |  | After unblock |  |
| [UAT-M16-04](uat-M16-configuration.md) Old app version sees an update screen (P1) | Administrator (admin@atol.local) on the web portal to set the version |  | 1 |  |
| [UAT-M16-05](uat-M16-configuration.md) Switch a feature on and off (P2) | Administrator (admin@atol.local), web portal |  | 2 |  |
| [UAT-M17-01](uat-M17-whatsapp.md) Requirement goes to a broker with consent as an approved message (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M17-02](uat-M17-whatsapp.md) One-tap quote form in WhatsApp creates a quote (P1) | Broker (DEMO-V1) in WhatsApp |  | After unblock |  |
| [UAT-M17-03](uat-M17-whatsapp.md) Reply outside 24 hours allows only an approved template (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M17-04](uat-M17-whatsapp.md) Broker who opted out is skipped and logged (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M17-05](uat-M17-whatsapp.md) Message with a wrong security signature is rejected (P1) | Delivery team (technical check) |  | After unblock |  |
| [UAT-M17-06](uat-M17-whatsapp.md) Assign a conversation to an executive and link it to a requirement (P2) | Branch Manager (bm.mumbai), web portal |  | 2 |  |
| [UAT-M18-01](uat-M18-email.md) Client email appears in the shared inbox within 2 minutes (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M18-02](uat-M18-email.md) Assign an email to an executive and a task is created (P1) | Branch Manager (bm.mumbai), web portal |  | 1 |  |
| [UAT-M18-03](uat-M18-email.md) Unanswered email passes its reply time and escalates (P1) | Branch Manager (bm.mumbai) and MD (md), web portal |  | 1 |  |
| [UAT-M18-04](uat-M18-email.md) Create an enquiry from an email (P1) | Marketing Executive (mkt.mumbai), web portal |  | After unblock |  |
| [UAT-M18-05](uat-M18-email.md) Reply from the ATOL mailbox through the composer (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M18-06](uat-M18-email.md) Daily email summary (P2) | Branch Manager (bm.mumbai) and MD (md), web portal |  | 2 |  |
| [UAT-M19-01](uat-M19-ai-assistance.md) AI drafts an email reply; nothing is sent without a person approving (P1) | Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M19-02](uat-M19-ai-assistance.md) Personal details are masked in what AI is sent (P1) | Delivery team (technical check) |  | After unblock |  |
| [UAT-M19-03](uat-M19-ai-assistance.md) Monthly AI limit reached: staff work by hand and admin is alerted (P1) | Administrator (admin) and Operations Executive (exec.mumbai), web portal |  | After unblock |  |
| [UAT-M19-04](uat-M19-ai-assistance.md) Switch the AI provider in settings (P1) | Administrator (admin), web portal |  | After unblock |  |
| [UAT-M19-05](uat-M19-ai-assistance.md) Switch AI off completely: all screens still work by hand (P1) | Administrator (admin), Operations Executive (exec.mumbai), Marketing E... |  | 1 |  |
| [UAT-M19-06](uat-M19-ai-assistance.md) Rate read from a WhatsApp reply becomes a draft that needs confirming (P2) | Operations Executive (exec.mumbai), web portal |  | 2 |  |
| [UAT-M20-01](uat-M20-analytics-vendor-finder.md) Vendor finder ranks past vendors by lowest rate (P1) | Operations Executive (exec.mumbai), web portal |  | 1 |  |
| [UAT-M20-02](uat-M20-analytics-vendor-finder.md) One-tap call and WhatsApp from the vendor finder (P1) | Operations Executive (exec.mumbai), Team mobile app (Android phone wit... |  | 1 |  |
| [UAT-M20-03](uat-M20-analytics-vendor-finder.md) Drill from zone to branch to executive; totals reconcile (P2) | MD (md), web portal |  | 2 |  |
| [UAT-M20-04](uat-M20-analytics-vendor-finder.md) Route heatmap draws 24 months quickly (P2) | MD (md), web portal on the office internet |  | 2 |  |
| [UAT-M20-05](uat-M20-analytics-vendor-finder.md) Compare two periods side by side (P2) | MD (md), web portal |  | 2 |  |
| [UAT-M20-06](uat-M20-analytics-vendor-finder.md) Trend alert fires when the average moves past the threshold (P2) | Chief Marketing Officer (to change settings) and MD (md, to see the al... |  | 2 |  |
| [UAT-M21-01](uat-M21-mobile-desktop-apps.md) Install the three apps and log in with OTP (P1) | Partner (broker or owner) in the Partner app |  | After unblock |  |
| [UAT-M21-02](uat-M21-mobile-desktop-apps.md) Quote with weak network or airplane mode (P1) | Partner (broker), Partner app |  | 1 |  |
| [UAT-M21-03](uat-M21-mobile-desktop-apps.md) Say the rate in Hindi (P1) | Partner (broker), Partner app (the phone must have a working microphon... |  | 1 |  |
| [UAT-M21-04](uat-M21-mobile-desktop-apps.md) Receive a push alert and tap it (P1) | Partner (broker), Partner app |  | After unblock |  |
| [UAT-M21-05](uat-M21-mobile-desktop-apps.md) Install the signed desktop app and receive an update (P1) | Operations executive, Windows desktop app (installed by the user, not ... |  | After unblock |  |
| [UAT-M21-06](uat-M21-mobile-desktop-apps.md) Large text size on a low-end Android phone (P1) | Partner (broker), Partner app |  | 1 |  |
| [UAT-M22-01](uat-M22-pin-distance-maps.md) Type a valid PIN in a location form (P1) | System administrator, web portal (Administration > Masters > Locations) |  | 1 |  |
| [UAT-M22-02](uat-M22-pin-distance-maps.md) Invalid PIN (P1) | System administrator, web portal (Administration > Masters > Locations) |  | 1 |  |
| [UAT-M22-03](uat-M22-pin-distance-maps.md) Route distance shown and kept (P1) | System administrator, web portal (Administration > Masters > Routes) |  | After unblock |  |
| [UAT-M22-04](uat-M22-pin-distance-maps.md) PIN lookup without internet on the Team app (P1) | Marketing executive or operations executive, Team app |  | 1 |  |
| [UAT-M22-05](uat-M22-pin-distance-maps.md) Map view with filters (P2) | Branch manager, web portal (Broker network > Map) |  | After unblock |  |
| [UAT-M22-06](uat-M22-pin-distance-maps.md) Correct a route distance by hand (added) (P2) | System administrator, web portal (Administration > Masters > Routes) |  | 2 |  |
| [UAT-M23-01](uat-M23-announcements-help-feedback.md) MD posts an announcement in Hindi to all brokers (P1) | Managing Director, web portal (Broker network > Communication > Announ... |  | 1 |  |
| [UAT-M23-02](uat-M23-announcements-help-feedback.md) First login guided tour (P1) | Any new user |  | 1 |  |
| [UAT-M23-03](uat-M23-announcements-help-feedback.md) Open a help video from a screen (P1) | Any user, web portal |  | 1 |  |
| [UAT-M23-04](uat-M23-announcements-help-feedback.md) Client feedback after a placement (P2) | Marketing executive or branch manager, web portal (Reports > Client fe... |  | After unblock |  |
| [UAT-M23-05](uat-M23-announcements-help-feedback.md) Upload and share a document (P2) | Branch manager, web portal (Broker network > Documents) |  | 2 |  |
| [UAT-M23-06](uat-M23-announcements-help-feedback.md) Follow-up reminder (P2) | Marketing executive, web portal (Escalations > Follow-ups) |  | 2 |  |
| [UAT-M23-07](uat-M23-announcements-help-feedback.md) Announcement in English only, and who can send (added) (P2) | Marketing executive and branch manager, web portal (Broker network > C... |  | 2 |  |

### 7. Module files

| File | Scripts |
|---|---|
| [uat-M01-organisation.md](uat-M01-organisation.md) | 6 |
| [uat-M02-master-data.md](uat-M02-master-data.md) | 6 |
| [uat-M03-enquiry.md](uat-M03-enquiry.md) | 6 |
| [uat-M04-placement.md](uat-M04-placement.md) | 7 |
| [uat-M05-supply-matching.md](uat-M05-supply-matching.md) | 6 |
| [uat-M06-quotation.md](uat-M06-quotation.md) | 7 |
| [uat-M07-tasks-escalation.md](uat-M07-tasks-escalation.md) | 6 |
| [uat-M08-communication.md](uat-M08-communication.md) | 5 |
| [uat-M09-rate-history.md](uat-M09-rate-history.md) | 5 |
| [uat-M10-scorecards.md](uat-M10-scorecards.md) | 5 |
| [uat-M11-blacklist.md](uat-M11-blacklist.md) | 5 |
| [uat-M12-access-control.md](uat-M12-access-control.md) | 6 |
| [uat-M13-dashboards-reports.md](uat-M13-dashboards-reports.md) | 6 |
| [uat-M14-audit-log.md](uat-M14-audit-log.md) | 5 |
| [uat-M15-legacy-integration.md](uat-M15-legacy-integration.md) | 6 |
| [uat-M16-configuration.md](uat-M16-configuration.md) | 5 |
| [uat-M17-whatsapp.md](uat-M17-whatsapp.md) | 6 |
| [uat-M18-email.md](uat-M18-email.md) | 6 |
| [uat-M19-ai-assistance.md](uat-M19-ai-assistance.md) | 6 |
| [uat-M20-analytics-vendor-finder.md](uat-M20-analytics-vendor-finder.md) | 6 |
| [uat-M21-mobile-desktop-apps.md](uat-M21-mobile-desktop-apps.md) | 6 |
| [uat-M22-pin-distance-maps.md](uat-M22-pin-distance-maps.md) | 6 |
| [uat-M23-announcements-help-feedback.md](uat-M23-announcements-help-feedback.md) | 7 |

## हिन्दी

### 1. स्क्रिप्ट कैसे चलाएँ

1. कोऑर्डिनेटर आपको स्क्रिप्ट ID देंगे (सेक्शन 6 की टेबल) और एक लॉगिन (सेक्शन 3)।
2. मॉड्यूल की फ़ाइल खोलें। हर स्क्रिप्ट पहले अंग्रेज़ी में है और ठीक उसके नीचे वही स्क्रिप्ट हिन्दी में है। जिस भाषा में सहज हों, वही पढ़ें। जहाँ लिखा हो कि दोनों भाषाओं में चलाएँ, वहाँ स्क्रीन के ऊपर भाषा (EN / हिन्दी) बदलकर दोबारा करें।
3. **टेस्ट डेटा** और **स्थिति** देखें। अगर स्थिति में **... मिलने तक ब्लॉक** लिखा है, तो ब्लॉक वाले स्टेप न चलाएँ (सेक्शन 5)। अगर टेस्ट डेटा में "Coordinator to prepare" लिखा है, तो पहले कोऑर्डिनेटर से पूछें।
4. स्टेप क्रम से करें। हर स्टेप के बाद जो दिखे उसे **अपेक्षित नतीजा** से मिलाएँ।
5. **पास / फ़ेल** कॉलम में हर स्टेप के लिए पास या फ़ेल लिखें। **टिप्पणी** में रिकॉर्ड नंबर, समय, और अगर कुछ अलग दिखा तो वह लिखें।
6. स्क्रिप्ट तभी पास है जब हर स्टेप पास हो। कोई स्टेप फ़ेल हो तो चुपचाप आगे न बढ़ें: उसे लिखें, स्क्रीनशॉट लें, डिफ़ेक्ट दर्ज करवाएँ (सेक्शन 2), और हो सके तो अगले स्टेप जारी रखें।
7. भरी हुई शीट (या उसकी फ़ोटो) कोऑर्डिनेटर को दें। वे नतीजा असाइनमेंट टेबल में लिखेंगे।

### 2. डिफ़ेक्ट कैसे दर्ज करें

हर समस्या के लिए एक डिफ़ेक्ट। कोऑर्डिनेटर इसे प्रोजेक्ट ट्रैकर में बग टेम्पलेट से खोलेंगे। ये जानकारी दें:

- **गंभीरता (Severity)**: Critical, High, Medium या Low (नीचे टेबल)।
- **कहाँ**: वेब पोर्टल, डेस्कटॉप, पार्टनर ऐप, टीम ऐप या मैनेजमेंट ऐप; ऐप का वर्शन अगर दिखे; फ़ोन या कंप्यूटर का मॉडल; भाषा (EN या HI)।
- **स्क्रिप्ट ID और स्टेप नंबर**, जैसे UAT-M3-03 स्टेप 4, और मॉड्यूल।
- **कैसे दोहराएँ**, **अपेक्षित नतीजा**, **असली नतीजा**। स्क्रीनशॉट लगाएँ। अगर स्क्रीन पर एरर कोड या रिक्वेस्ट नंबर दिखे तो उसे कॉपी करें।
- **आपकी भूमिका और ब्रांच**, जैसे ऑपरेशंस एग्ज़ीक्यूटिव, मुंबई।
- डिफ़ेक्ट में पूरा फ़ोन नंबर, पासवर्ड या निजी जानकारी न लिखें।

| गंभीरता | मतलब |
|---|---|
| Critical | प्लेटफ़ॉर्म बंद है, या प्लेसमेंट पोस्ट या कोट नहीं हो सकते। |
| High | कोई बड़ा काम नहीं हो रहा और कोई दूसरा रास्ता नहीं है। |
| Medium | काम नहीं हो रहा, लेकिन दूसरा रास्ता है। |
| Low | सिर्फ़ दिखावट: वर्तनी, अलाइनमेंट, रंग। |

अगर P1 स्क्रिप्ट (गो-लाइव रोकने वाली) पर कोई Critical या High डिफ़ेक्ट खुला है, तो वह मॉड्यूल स्वीकार नहीं होगा। गलत या अटपटी हिन्दी भी डिफ़ेक्ट है (मतलब बदले तो ही ऊँची गंभीरता, वरना Low)।

### 3. भूमिका के अनुसार टेस्ट लॉगिन

पासवर्ड यहाँ नहीं लिखे हैं। "password from the UAT coordinator", यानी पासवर्ड UAT कोऑर्डिनेटर से लें। हर टेस्टर अपनी भूमिका का लॉगिन इस्तेमाल करे। जब तक स्क्रिप्ट न कहे, दूसरे टेस्टर का डेटा न बदलें।

| भूमिका | लॉगिन | किसलिए |
|---|---|---|
| सिस्टम एडमिन | admin@atol.local | संगठन, मास्टर, सेटिंग, ऑडिट, एक्सेस, इंटीग्रेशन |
| मैनेजिंग डायरेक्टर | md@atol.local | मैनेजमेंट व्यू, रिपोर्ट, घोषणाएँ, स्कोरकार्ड |
| ब्रांच मैनेजर, मुंबई | bm.mumbai@atol.local | ब्रांच की मंज़ूरी, ब्लैकलिस्ट रिक्वेस्ट, टास्क बदलना |
| ऑपरेशंस एग्ज़ीक्यूटिव, मुंबई | exec.mumbai@atol.local | प्लेसमेंट, गाड़ी तय करना, ब्रोकर की जगह रेट भरना, टास्क |
| मार्केटिंग एग्ज़ीक्यूटिव, मुंबई | mkt.mumbai@atol.local | इन्क्वायरी, कोटेशन चुनना, फ़ॉलो-अप |
| पार्टनर (डेमो गाड़ी मालिक, Demo Transport Co, DEMO-V1) | मोबाइल 98765 43210, पार्टनर ऐप में OTP से लॉगिन | कोटेशन, स्कोर, ऑफ़लाइन कोटेशन |

पहले से मौजूद नहीं हैं (राउंड 1 से पहले कोऑर्डिनेटर बनाएँगे): चीफ़ मार्केटिंग ऑफ़िसर, रीजनल मैनेजर, ज़ोनल ऑपरेशनल हेड (वेस्ट), दिल्ली ब्रांच का यूज़र, ब्रोकर (मालिक नहीं) वेंडर, बिना WhatsApp सहमति वाला वेंडर, और रोल बदलने के लिए एक और टेस्ट यूज़र। जहाँ ज़रूरी है, स्क्रिप्ट में "Coordinator to prepare" लिखा है।

स्क्रिप्ट में इस्तेमाल हुआ डेमो डेटा: क्लाइंट DEMO-C1, DEMO-C2, DEMO-C3; वेंडर DEMO-V1 (Demo Transport Co) और अपनी गाड़ी व ब्रोकर के डेमो वेंडर; इन्क्वायरी ENQ-DEMO-001 से 004; प्लेसमेंट PLC-DEMO-001 और 002; पूरे हो चुके मुंबई-पुणे प्लेसमेंट PLC-DEMO-H01 से H08 (150 किमी); वेस्ट, नॉर्थ, साउथ और ईस्ट ज़ोन की ब्रांच मुंबई, पुणे, दिल्ली, चेन्नई, कोलकाता। डेमो प्लेसमेंट के समय डेटा लोड होते वक़्त के हैं, इसलिए टाइमर की जाँच के लिए नया प्लेसमेंट बनाएँ।

### 4. ऐप और माहौल

| ऐप | कौन इस्तेमाल करता है | कैसे खोलें |
|---|---|---|
| वेब पोर्टल | स्टाफ़, मैनेजमेंट, एडमिन | कोऑर्डिनेटर से मिला UAT साइट का पता, कंप्यूटर पर; टैबलेट पर भी चलता है |
| डेस्कटॉप ऐप (Windows) | ऑपरेशंस और मार्केटिंग स्टाफ़ | कोऑर्डिनेटर से मिला इंस्टॉलर |
| पार्टनर ऐप (Android और iPhone) | ब्रोकर और गाड़ी मालिक | कोऑर्डिनेटर से मिला इंस्टॉल लिंक या फ़ाइल; मोबाइल नंबर और OTP से लॉगिन |
| टीम ऐप (Android और iPhone) | ऑपरेशंस और मार्केटिंग स्टाफ़ | कोऑर्डिनेटर से मिला इंस्टॉल लिंक या फ़ाइल |
| मैनेजमेंट ऐप (Android और iPhone) | मैनेजमेंट और ब्रांच मैनेजर | कोऑर्डिनेटर से मिला इंस्टॉल लिंक या फ़ाइल |

सिर्फ़ UAT माहौल इस्तेमाल करें। इसमें डेमो डेटा है; असली क्लाइंट या वेंडर की जानकारी कभी न भरें। सामान्य ऑफ़िस इंटरनेट इस्तेमाल करें, जब तक स्क्रिप्ट कमज़ोर नेटवर्क या एयरप्लेन मोड न कहे। स्क्रीन की सभी तारीख़ें और समय IST में हैं।

### 5. राउंड 1 के लिए तैयार नहीं

नीचे दी गई स्क्रिप्ट ऐसी चीज़ पर निर्भर हैं जो ATOL ने अभी नहीं दी, या ऐसे फ़ीचर पर जो बना नहीं है या केस सूची से अलग चलता है। इन्हें प्लान में रखें, लेकिन बताई गई वजह के लिए फ़ेल न करें। चीज़ तैयार होने पर कोऑर्डिनेटर इन्हें दोबारा शेड्यूल करेंगे। सूची (सेक्शन 5 की अंग्रेज़ी टेबल) में हर स्क्रिप्ट की वजह लिखी है; "Ready" वाली लाइनों में स्क्रिप्ट शुरू हो सकती है, पर उसका एक हिस्सा अभी जाँचा नहीं जा सकता।

ATOL से चाहिए: WhatsApp बिज़नेस नंबर और मंज़ूर मैसेज टेम्पलेट; OTP के लिए SMS सेंडर की मंज़ूरी; पुश नोटिफ़िकेशन सेट-अप; ATOL का सेल्स मेलबॉक्स; AI की एक्सेस कुंजी; मैप सेवा की कुंजी; ऐप स्टोर अकाउंट और डेस्कटॉप इंस्टॉलर का साइनिंग सर्टिफ़िकेट; पुराने सॉफ़्टवेयर की जानकारी और टेस्ट कॉपी; हेल्प वीडियो।

### 6. असाइनमेंट टेबल

ऊपर सेक्शन 6 की टेबल (Script, Role, Tester name, Round, Result) में कोऑर्डिनेटर टेस्टर का नाम भरेंगे और हर राउंड के बाद नतीजा (Pass / Fail / Blocked) लिखेंगे। राउंड 1 में तैयार P1 स्क्रिप्ट (गो-लाइव रोकने वाली) हैं; राउंड 2 में P2 और P3। ब्लॉक स्क्रिप्ट चीज़ तैयार होने के बाद के राउंड में जाती हैं (After unblock)।
