# Guide 06: System Administrator

ATOL Transport Operations Platform. Training guide for the ATOL administrator. All names and numbers here are **sample** data.

## 1. Who this guide is for

The administrator looks after people, access, settings and templates. You use the **web portal** (left menu: **Administration**). The Management app also lets you read announcements and use Help.

## 2. What you can see and cannot do

| You can                                                                                  | You cannot                                                                                   |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Create and edit zones, regions, branches, levels, employees                              | See business data such as client rates, margin or outstanding                                |
| Create and edit masters: locations, routes, vehicle types, clients, reason codes         | See vendor (buy) rates on quotes                                                             |
| Manage roles, permissions, and confidential field groups                                 | Change roles or field groups on your own. MD or a Director must approve. Every change is audited |
| See users' devices, sign people out                                                      | Change **your own** roles. Another administrator must do it                                  |
| Settings: timers, matching, quotes, working hours, app versions, email                   | Edit or delete the audit log. It can only be read                                            |
| Templates, message log and cost, AI usage and limit                                      | Make any decision about a placement or enquiry                                               |
| Read the audit log for system events                                                     | Send or read email on behalf of users                                                         |
| Watch the integration with the existing software                                         |                                                                                              |

You hold configuration, not business data. This is on purpose.

## 3. Sign in, language and devices

1. Open the ATOL web address. Type **User ID** and **Password**. Tap **Sign in**. Type the OTP if asked.
2. Change language with the switch at the top. All screens work in English and Hindi.
3. User menu, **My devices**, shows where you are signed in. Use **Sign out other devices** if a PC was left open.
4. After idle time the portal asks "Still there?".

## 4. Daily and weekly tasks, step by step

### 4.1 Add or change a person (screens W-ORG, W-USR)

1. **Administration**, then **Employees** (Org).
2. Add the employee with vertical, designation, area and reporting manager.
3. Save. Then give access: **Administration**, **User access**.

**When someone leaves:** open the employee and tap **Mark as exited**. Pick the person who takes over open work and direct reports. History stays. Then sign them out everywhere (4.3).

**Leave cover:** open the employee, tab **Leave delegates**, set the delegate and dates.

### 4.2 Roles and permissions (W-USR-03)

1. **Administration**, then **Roles and permissions**. Open a role to see what it allows, grouped by area such as Enquiries, Placements, Quotes, Audit log.
2. To give a person a role: **User access**, search by name, email or mobile, tab **Roles**, tap **Add role**, choose the role and the area, then save.
3. The screen warns: saving signs the person out of every device. Confirm. They sign in again with the new rights.
4. You cannot edit your own roles.
5. ATOL rule: role changes need the MD or a Director to agree first. Keep their message as proof.

### 4.3 Sign a person or a phone out (lost phone)

1. **User access**, find the person, tab **Devices**.
2. Tap sign out for one device, or **Sign out this person from every device**. Confirm.
3. If the person left ATOL, also use **Mark as exited** (4.1).

### 4.4 Confidential fields (W-USR-03)

1. **Administration**, then **Confidential fields**.
2. The table shows each field group against each role: client rate, margin, outstanding, others' performance.
3. Change only after MD or Director approval. Each change is audited. The server removes the field from replies, exports and notices.

### 4.5 Masters and Excel import (W-MST-07)

1. **Administration**, then **Masters**. Tabs: **Locations**, **Routes**, **Vehicle types**, **Clients**, **Reason codes**.
2. Do not delete. Use **Deactivate**; the history stays. Duplicates are flagged (for example "32ft" and "32 ft").
3. To load many rows: **Excel import**. Load in order: locations, routes, vehicle types, clients, vendors.
4. Download the template. Fill it. Upload. The screen checks every row and shows a preview. If some rows are wrong, download the error file with row numbers, fix, upload again.
5. Only when all rows are right, tap approve. Nothing is half-loaded.

### 4.6 Settings (W-RUL)

1. **Administration**, then **Settings**. Tabs: **Timers**, **Matching**, **Quotes**, **Working hours**, **App versions**, **Email**.
2. At the top choose **Applies to**: company-wide or one branch. A branch value overrides the company value. **Reset** goes back.
3. Timers: acknowledge, first quote and quote deadline for placements, immediate enquiries and large or contract enquiries. Acknowledge must come before first quote, and first quote before the deadline. Option: count working hours only.
4. Matching: how many vendors a requirement goes to.
5. Quotes: the late-quote rule.
6. Working hours and holidays: **Holidays** under Org. Timers skip them.
7. App versions: lowest app version allowed. Users on older versions are asked to update.
8. Every change shows "Setting saved." and is written to the audit log.

The escalation ladder timings follow the timers. A separate ladder editor is not yet on the portal; ask the project team for a change.

### 4.7 Templates, message log and cost

1. **Communication**, then **Templates**: WhatsApp and SMS wording. Only approved templates go to people outside the 24-hour window.
2. **Message log and cost**: every message with status and cost. A rise in failures means check the channel.
3. **WhatsApp inbox** shows replies from vendors.

### 4.8 AI settings and limit

1. **Administration**, then **AI usage and budget**.
2. See the month's use against the limit. Switch AI on or off.
3. When AI is off or the limit is used, users see "Do this by hand". The rest of the platform keeps working. AI only suggests; a person sends.

### 4.9 Audit log

1. **Administration**, then **Audit log**.
2. Filter by record type, user, action, branch and dates (12 months at a time). Tap **Show changes** to see old and new values.
3. Use it to answer "who changed this and when".

### 4.10 Integration with the existing software

1. **Administration**, then **Legacy integration**.
2. Tabs: **Overview**, **Sync log**, **Token log**, **Outstanding**. Mode can be off, API or file exchange.
3. A red notice "Client outstanding is out of date" means the last good sync is old. Retry from the sync log.

### 4.11 Help videos and the tour

1. **Help** (the "?" button), tab **Manage videos**, tap **Add video**.
2. Fill the title, **Screen ID** (for example V-W-01), language, a video link or upload an MP4 (up to 100 MB). Tick **Active** to show it.
3. Videos are only shown when active. Every language needs its own row.
4. Guided tours show once per person. A person can replay with **Show tour again**.

### 4.12 Announcements

**Announcements**, **New announcement**. Write English and Hindi, choose audience, send. See read counts under **Sent by me**.

### 4.13 Weekly

1. Check Message log and cost and AI usage.
2. Check Legacy integration for failed syncs.
3. Review sign-ins and devices of leavers.
4. Check app versions after a new release.

## 5. What to do when

| Problem                          | What to do                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| A user forgot the password       | The portal has no reset button yet. Contact the ATOL project team with the person's name. Do not share passwords by message.                     |
| A partner says OTP not coming    | Ask them to wait for the timer and tap **Resend OTP**. Check their number in the vendor record. Try the other channel (WhatsApp or SMS). Escalate if it persists. |
| Staff say "no permission"        | Open **User access**, check role and area. Fix after approval. They must sign in again.                                                         |
| Wrong data in a master           | Edit it. Do not delete. The history shows the change.                                                                                           |
| Import rejected                  | Download the error file. Fix the rows named. Upload again.                                                                                      |
| Messages not leaving             | Check Message log and cost. Messages are queued and sent when the channel recovers. Check template approval status.                             |
| AI not working                   | Check AI usage and budget: switched off or limit reached. Work continues by hand.                                                               |
| Lost or stolen phone             | Sign out every device of that person at once (4.3).                                                                                             |
| Employee left                    | Mark as exited, hand over work, sign out everywhere.                                                                                            |
| "Changed by another user"        | Refresh and try again.                                                                                                                          |
| I cannot see Manage videos or New announcement | These need extra rights. Ask the MD or a Director to approve and grant them.                                                              |

## 6. Who to call

- ATOL project team and helpdesk: Help, **Call helpdesk**.
- MD or a Director: approval for roles and confidential fields.

## 7. Words you will see

| English            | Hindi                |
| ------------------ | -------------------- |
| Role               | रोल                  |
| Confidential field | गोपनीय फ़ील्ड         |
| Audit log          | ऑडिट लॉग             |
| Template           | टेम्पलेट             |
| Deactivate         | बंद करें             |
| Settings           | सेटिंग               |
