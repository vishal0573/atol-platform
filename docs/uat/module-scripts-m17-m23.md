# Module scripts M17 to M23

Same columns and rules as [module-scripts-m01-m08.md](module-scripts-m01-m08.md). Full steps are in `docs/process/uat/uat-Mxx-*.md`. **Blocked-possible** means the script depends on something ATOL must provide first (README section 7). Do not fail it for that reason.

## M17 WhatsApp centre

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M17-01 | US-M17-08, US-M08-05   | P1  | Operations, web            | Number and templates approved     | 1) Post a requirement to a broker with consent.                    | An approved English or Hindi message is delivered. Status updates. **Blocked-possible** |  |           |
| UAT-M17-02 | US-M17-01              | P1  | Broker, WhatsApp           | One-tap form switched on          | 1) Open the message. 2) Send a rate from the form.                 | Quote appears on the grid, source "WhatsApp form". **Blocked-possible** |   |           |
| UAT-M17-03 | US-M17-02, US-M17-05   | P1  | Operations, web            | Conversation older than 24 hours  | 1) Reply from the shared inbox.                                    | Only an approved template can be sent. **Blocked-possible**       |             |           |
| UAT-M17-04 | US-M17-09              | P1  | Operations, web            | Broker opted out                  | 1) Send to the broker.                                             | Skipped and logged.                                               |             |           |
| UAT-M17-05 | US-M17-03, US-M17-04, US-M17-06 | P1 | Operations, web  | A conversation                    | 1) Assign it with a reply timer. 2) Take a rate from a reply. 3) Link it to a requirement. | Visible on both. The rate is a draft you must confirm.  |             |           |
| UAT-M17-06 | US-M17-10              | P2  | Branch Manager, web        | Conversations                     | 1) Open the response report.                                       | Response times show per person.                                   |             |           |

## M18 Email management

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M18-01 | US-M18-01, US-M18-02, US-M18-13 | P1 | Administrator, web  | Sales mailbox connected           | 1) Send a client email to the mailbox.                             | Thread shows in the shared inbox within 2 minutes with attachments. **Blocked-possible** |  |           |
| UAT-M18-02 | US-M18-05, US-M18-08   | P1  | Manager, web               | A thread                          | 1) Assign it to an executive. 2) Link it to an enquiry.            | Owner and reply timer show. A task exists.                        |             |           |
| UAT-M18-03 | US-M18-07              | P1  | Manager, web               | Short reply timer                 | 1) Leave a thread unanswered.                                      | Reminder, then escalation up the line.                            |             |           |
| UAT-M18-04 | US-M18-03, US-M18-04   | P1  | Marketing, web             | AI on, or manual route            | 1) Create an enquiry from an email.                                | A draft enquiry is pre-filled. The user checks and confirms.      |             |           |
| UAT-M18-05 | US-M18-06, US-M18-09   | P1  | Marketing, web             | Mailbox connected                 | 1) Write a reply from a bilingual template. 2) Send.               | Sent from the ATOL mailbox and shown in the thread. **Blocked-possible** |      |           |
| UAT-M18-06 | US-M18-10, US-M18-11   | P2  | Branch Manager, web        | Threads                           | 1) Open the daily summary and the email scorecard.                 | Unanswered and breaches are listed.                               |             |           |

## M19 AI assistance

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M19-01 | US-M19-01, US-M19-06   | P1  | Marketing, web             | AI on                             | 1) Paste a customer message. 2) Ask for a draft reply.             | Form fills or a draft shows. Nothing is sent without a person. **Blocked-possible** |  |           |
| UAT-M19-02 | US-M19-06, US-M19-08   | P1  | Administrator, web         | AI on                             | 1) Open the AI call record.                                        | Names and phone numbers are masked. The call is recorded.         |             |           |
| UAT-M19-03 | US-M19-07              | P1  | Administrator, web         | Monthly limit reached             | 1) Use an AI feature.                                              | Feature is off with a message. Staff work by hand. Admin is alerted. |          |           |
| UAT-M19-04 | US-M19-07              | P1  | Administrator, web         | AI switched off                   | 1) Use every screen.                                               | All screens work manually.                                        |             |           |
| UAT-M19-05 | US-M19-02, US-M19-03, US-M19-04, US-M19-05 | P1 | Marketing, web and Team app | AI on    | 1) Dictate a rate in Hindi. 2) Translate a message. 3) Read the briefing. 4) Check a quote. | Results are suggestions, editable, and marked as AI. **Blocked-possible** |  |           |

## M20 Advanced analytics and vendor finder

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M20-01 | US-M20-04, US-M20-06   | P1  | Operations, web            | Route history                     | 1) Open Vendor finder for a route and vehicle type.                | Past vendors are ranked with reliability, phone, and last rate only if the role may see rates. |  |           |
| UAT-M20-02 | US-M20-05              | P1  | Operations, web or Team app | Finder open                      | 1) Tap call or chat.                                               | The dialler or chat opens for that vendor.                        |             |           |
| UAT-M20-03 | US-M20-01, US-M20-02, US-M20-03, US-M20-13 | P1 | CMO, web    | Seeded data                | 1) Open funnels and vehicle share. 2) Change a target.             | Figures reconcile. Target change applies and is audited.          |             |           |
| UAT-M20-04 | US-M20-07, US-M20-08, US-M20-12 | P2 | MD, web                | Seeded data                       | 1) Drill from zone to branch to executive. 2) Compare two periods. | Totals reconcile at each level.                                   |             |           |
| UAT-M20-05 | US-M20-09, US-M20-10, US-M20-11 | P2 | MD, web                | Seeded data                       | 1) Open a heatmap. 2) Set a trend alert. 3) Save a view.           | Heatmap loads quickly. Alert fires past the threshold. View is saved. |         |           |

## M21 Mobile, desktop and web apps

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M21-01 | US-M21-01, US-M21-11, US-M21-17 | P1 | Broker, Partner app; staff, Team and Management apps | Test installs | 1) Install the three apps. 2) Sign in. 3) Switch language. | Names and icons are distinct. Mobile and OTP sign-in works. **Blocked-possible** |  |           |
| UAT-M21-02 | US-M21-10              | P1  | Broker, Partner app        | Requirement open                  | 1) Quote with weak network or aeroplane mode.                      | Saved, "not sent" shown, sent once later.                         |             |           |
| UAT-M21-03 | US-M21-14              | P1  | Broker, Partner app        | Hindi, voice input on             | 1) Speak a rate. 2) Set text size 130%.                            | The rate field fills and can be edited. No clipped text. Buttons at least 48dp. |   |           |
| UAT-M21-04 | US-M21-02, US-M21-06   | P1  | Staff, Team app            | Phone alerts set up               | 1) Receive an alert. 2) Tap it.                                    | The right requirement or task opens. **Blocked-possible**         |             |           |
| UAT-M21-05 | US-M21-12              | P1  | Operations, desktop        | Signed installer                  | 1) Install. 2) Receive an update.                                  | Installs and updates without admin rights. **Blocked-possible**   |             |           |
| UAT-M21-06 | US-M21-07, US-M21-08, US-M21-09, US-M21-13, US-M21-16 | P1 | Staff and Manager | Apps installed | 1) Post an enquiry from the Team app. 2) Open the Management home. 3) Open the web portal. | Each app does the jobs listed for its role. Biometric unlock works where the phone supports it. |   |           |

## M22 PIN code, distance and maps

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M22-01 | US-M22-01              | P1  | Marketing, web and Team app | Signed in                        | 1) Type a valid PIN.                                               | City, district and state fill in.                                 |             |           |
| UAT-M22-02 | US-M22-01              | P1  | Marketing, web             | Signed in                         | 1) Type an invalid PIN.                                            | A clear error.                                                    |             |           |
| UAT-M22-03 | US-M22-02, US-M22-05   | P1  | Administrator, web         | Maps on                           | 1) Open a route. 2) Override the distance.                         | Distance shows at once and does not change. Override is kept. **Blocked-possible** |  |           |
| UAT-M22-04 | US-M22-04              | P1  | Team app                   | PIN used before                   | 1) Look up a PIN offline.                                          | Works from saved data.                                            |             |           |
| UAT-M22-05 | US-M22-03              | P2  | Branch Manager, web        | Maps on                           | 1) Open the map and filters.                                       | Markers and filters work. **Blocked-possible**                    |             |           |

## M23 Announcements, help, feedback

| ID         | Story                  | Pri | Role and app               | Precondition                      | Steps                                                              | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ---------------------- | --- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M23-01 | US-M23-01, US-M23-08   | P1  | MD, web                    | Test brokers                      | 1) Post an announcement in Hindi and English. 2) Open read counts. | Delivered. Read and unread counts show. Warning if Hindi is empty. |             |           |
| UAT-M23-02 | US-M23-02              | P1  | New user, any app          | First sign-in                     | 1) Complete or skip the tour. 2) Sign in again.                    | Tour runs once and can be skipped. "Show the tour again" works.   |             |           |
| UAT-M23-03 | US-M23-02, US-M23-09   | P1  | Any user                   | Videos uploaded                   | 1) Open a video from the "?" button or Help. 2) Try offline.       | Plays in the user's language. Offline shows a message. Call helpdesk opens the dialler. |  |           |
| UAT-M23-04 | US-M23-04              | P2  | Marketing, web             | Completed placement               | 1) Open client feedback.                                           | A rating is stored and shown. Partly built: see README. |             |           |
| UAT-M23-05 | US-M23-06, US-M23-05   | P2  | Marketing, web             | Signed in                         | 1) Upload a document with expiry. 2) View the leaderboard.         | Only permitted roles see it. Leaderboard shows ranks without rates. |           |           |
| UAT-M23-06 | US-M23-07, US-M23-03, US-M23-10 | P2 | Marketing, web         | Signed in                         | 1) Add a follow-up. 2) Save a template. 3) Search across records.  | Reminder fires. Template pre-fills. Search finds clients, enquiries, placements and vendors in scope. |  |           |
