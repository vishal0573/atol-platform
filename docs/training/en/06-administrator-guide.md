# Guide 06: System Administrator

ATOL Transport Operations Platform. Training guide for the ATOL administrator. All names and numbers here are **sample** data.

## 1. Who this guide is for

The administrator looks after people, access, settings and templates. You use the **web portal** (left menu: **Administration**). The Management app (phone) has **Users**, **Approvals**, announcements and Help. Use it when you are away from a computer.

## 2. What you can see and cannot do

| You can                                                                                                              | You cannot                                                                                        |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Create and edit zones, regions, branches, levels, employees                                                          | See business data such as client rates, margin or outstanding                                     |
| Create and edit masters: locations, routes, vehicle types, clients, reason codes                                     | See vendor (buy) rates on quotes, or open enquiries, placements and quotes                        |
| Add, approve and edit vendors, owners, vehicles and drivers                                                          | Reply to WhatsApp or email, or make any decision about a placement or enquiry                     |
| Manage roles, permissions, and confidential field groups                                                             | Change roles or field groups on your own. MD or a Director must agree first. Every change is audited |
| See users' devices, sign people out, deactivate or activate a user, reset a staff password                           | Change **your own** roles, reset **your own** password here, or deactivate the last administrator. Another administrator does it |
| Settings: timers, matching, quotes, working hours, app versions, email, **escalation ladder**                        | Edit or delete the audit log. It can only be read                                                 |
| Templates, message log and cost, AI usage and limit                                                                  |                                                                                                   |
| Read the WhatsApp inbox and the blacklist register (read only), send announcements                                   |                                                                                                   |
| Read the audit log for system events                                                                                 |                                                                                                   |
| Watch the integration with the existing software, retry a failed sync                                                |                                                                                                   |

You hold configuration, not business data. This is on purpose.

## 3. Sign in, language and devices

1. Open the ATOL web address. Type **User ID** and **Password**. Tap **Sign in**. Type the OTP if asked.
2. Change language with the switch at the top. All screens work in English and Hindi.
3. User menu, **My devices**, shows where you are signed in. Use **Sign out other devices** if a PC was left open.
5. If you forget your password, you cannot use **Forgot password?**. Administrators use two-step login. Ask another administrator for a temporary password (section 4.3).
4. After idle time the portal asks "Still there?".

## 4. Daily and weekly tasks, step by step

### 4.1 Add or change a person (screens W-ORG, W-USR)

1. **Administration**, then **Employees** (Org).
2. Add the employee with vertical, designation, area and reporting manager.
3. Save. Then give access: **Administration**, **User access**.

**When someone leaves:** open the employee and tap **Mark as exited**. Pick the person who takes over open work and direct reports. History stays. The person is signed out on all devices. Open tasks are flagged for reassignment and the manager and Branch Manager are told. Nothing is moved by itself. The manager reassigns each task.

**Leave cover:** open the employee, tab **Leave delegates**, set the delegate and dates.

### 4.2 Roles and permissions (W-USR-03)

1. **Administration**, then **Roles and permissions**. Open a role to see what it allows, grouped by area such as Enquiries, Placements, Quotes, Audit log.
2. To give a person a role: **User access**, search by name, email or mobile, tab **Roles**, tap **Add role**, choose the role and the area, then save.
3. The screen warns: saving signs the person out of every device. Confirm. They sign in again with the new rights.
4. You cannot edit your own roles.
5. Role changes are not applied at once. The button says **Send for approval**. Write the reason and send. An MD or a Director decides it under **Approvals**, and only then does the change apply. You cannot approve your own request. Only at first set-up, before any MD or Director login has been created, you save directly and the reason is kept in the audit log. A change to the MD role is decided by a Director, and a change to the Director role by an MD: nobody approves a change to a role they hold themselves.
6. A request that stays claimed for more than 10 minutes without being applied shows **Stuck since**. Open it, read the explanation, and use **Release claim** with a reason. First check the record history, because the change may already have been applied.

### 4.3 Sign out, deactivate and reset a password

**Sign a person or a phone out (lost phone)**

1. **User access**, find the person, tab **Devices**.
2. Tap sign out for one device, or **Sign this person out from every device**. Confirm.
3. If the person left ATOL, also use **Mark as exited** (4.1).

**Reset a staff password (user forgot it, or uses two-step login)**

1. **User access**, find the person, tab **Devices**. Tap **Reset password**.
2. Read the question "Make a new temporary password for this person?" Confirm.
3. A box **Temporary password** shows the password once. Tap **Copy**. Give it to the person in person or by phone. Do not send it in a group chat.
4. Tap **I have noted it**. It cannot be shown again and is not saved.
5. The person is signed out everywhere. At the next sign-in they must set a new password.

This works for active staff only, not for partners, and not for your own account. Staff without two-step login can reset by themselves with **Forgot password?** (OTP to the registered mobile). MD, Directors, CMO, CFO, administrators and anyone with two-step login must come to you.

**On the phone (Management app > Users)**

1. Tap **Users**. Search by name, mobile or email. Tabs show Staff or Partner and Active or Deactivated.
2. Tap a person. You can use:
   - **Deactivate**: write a reason (at least 5 letters). The person is logged out everywhere. Open tasks are flagged for reassignment. The last active administrator cannot be deactivated, and neither can the last active MD or Director, because access changes need one of them to approve. The same holds for **Mark as exited**. If every MD and Director has already left, use **Activate** on one of their logins so that a pending request can be decided.
   - **Activate**: brings back a deactivated person.
   - **Log out this phone**, under "Phones signed in".
   - **Reset password**: gives a **Temporary password**. Tap **Copy password**, then **Done**.
   - **Reset access** (logs out everywhere) and, for a partner, **Reset device** (the next OTP login registers the new phone).
3. You need internet. Without it: "No internet. Nothing was changed."

### 4.4 Confidential fields (W-USR-03)

1. **Administration**, then **Confidential fields**.
2. The table shows each field group against each role: client rate, margin, outstanding, others' performance.
3. Changes are sent with **Send for approval** and apply after an MD or a Director approves. Each change is audited. The server removes the field from replies, exports and notices.

### 4.5 Masters and Excel import (W-MST-07)

1. **Administration**, then **Masters**. Tabs: **Locations**, **Routes**, **Vehicle types**, **Clients**, **Reason codes**.
2. Do not delete. Use **Deactivate**; the history stays. Duplicates are flagged (for example "32ft" and "32 ft").
3. To load many rows: **Excel import**. Load in order: locations, routes, vehicle types, clients, vendors.
4. Download the template. Fill it. Upload. The screen checks every row and shows a preview. If some rows are wrong, download the error file with row numbers, fix, upload again.
5. Only when all rows are right, tap approve. Nothing is half-loaded.

### 4.6 Settings (W-RUL)

1. **Administration**, then **Settings**. Tabs: **Timers**, **Matching**, **Quotes**, **Working hours**, **App versions**, **Email**, **Escalation ladder**.
2. At the top choose **Applies to**: company-wide or one branch. A branch value overrides the company value. **Reset** goes back.
3. Timers: acknowledge, first quote and quote deadline for placements, immediate enquiries and large or contract enquiries. Acknowledge must come before first quote, and first quote before the deadline. Option: count working hours only.
4. Matching: how many vendors a requirement goes to.
5. Quotes: the late-quote rule.
6. Working hours and holidays: **Holidays** under Org. Timers skip them.
7. App versions: lowest app version allowed. Users on older versions are asked to update.
8. Every change shows "Setting saved." and is written to the audit log.

### 4.6a Escalation ladder (tab in Settings)

The ladder says who is told, when and how, when a task is not acknowledged.

1. **Administration**, **Settings**, tab **Escalation ladder**.
2. Choose **Ladder for**: All verticals and All priorities (the standard ladder), or add a ladder for one vertical and priority (Normal, Urgent, Critical) with **Add ladder**. The most specific ladder is used.
3. Choose **How offsets are counted**: follow each requirement's timer setting, working minutes, or clock minutes (24 x 7).
4. Set the offset in minutes for each step: **Reminder**, **Level 1**, **Level 2**, **Level 3**, **Critical**. Each must be later than the step before. Critical is at the deadline.
5. For each step choose who is told (for example Branch Manager at Level 1, Regional Manager at Level 2, Zonal Head at Level 3) and how: **Push** and/or **WhatsApp**. Tap **Add a level** to add more people at one step, for example Directors or the MD at Critical.
6. Under "Who this reaches in a branch" check the names. A level that is switched off or has no person is skipped. The next higher level is told.
7. Write a reason (optional). Tap **Save ladder**. You see "Escalation ladder saved."
8. **Restore standard ladder** goes back to the standard times. **Discard changes** drops your edits.

Important: a change applies to **new tasks only**. A task that has started keeps the ladder it started with. For one urgent live task, use manual escalation. Every save makes a new version in the audit log. If someone else saved first, you see "Someone else changed the ladder." Tap **Reload** and edit again. Until you first save, the built-in standard ladder is used.

### 4.6b Feature flags and requests for new scope

**Feature flags.** Some features can be switched on or off without a new release.

1. **Administration**, then **Feature flags**. Each row is one feature with its phase and an On/Off switch.
2. Move the switch. You see a message such as "Own fleet first switched off." The change applies within a few seconds and is written to the audit log with the old and new position.
3. A feature that belongs to a later phase (Phase 2 or 3) and is not licensed yet is shown greyed with its phase label. Its switch cannot be moved, and the system refuses the change even if someone tries another way.
4. Only the System Administrator sees this screen.

**Requests for new scope.** Use this when ATOL needs something that is outside the signed agreement. It is not the same as an administrator change that waits for approval under **Approvals**.

1. **Administration**, then **Requests for new scope**.
2. Tap **Raise a request for new scope**. Write a short title and what is needed and why (at least 10 characters). Tap **Submit** once. Your name and the date are stored with it.
3. Tap **Export** to get an Excel file for the project team. It follows the search and status you have chosen.
4. When the matter is settled, tap **Close** on the row and add a note. Requests are never deleted; a closed one stays in the list.

### 4.7 Templates, message log and cost

1. **Broker network**, then **Communication**, then **Templates**: WhatsApp and SMS wording. Only approved templates go to people outside the 24-hour window.
2. **Message log and cost**: every message with status and cost. A rise in failures means check the channel.
3. **WhatsApp inbox** shows replies from vendors. You can read it. Staff such as marketing, branch and regional managers reply.
4. Phone notifications go first. For a requirement to a partner, WhatsApp follows after 5 minutes if the notification was not seen. For urgent or critical requirements both go at once. The 5 minutes is a setting.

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
2. Fill the title, **Screen ID** (for example V-W-01), language, a video link or upload an MP4 (up to 100 MB). Tick **Active** to show it. All 15 help videos are listed in the apps. Until a video is recorded and linked, the list shows a placeholder and "This video cannot be played in the app yet."
3. Videos are only shown when active. Every language needs its own row. The "?" button on each screen opens the video for that screen by its Screen ID. If there is none, it says "There is no video for this screen yet."
4. Guided tours show once per person. A person can replay with **Show tour again**.

### 4.12 Announcements

**Announcements** (under **Broker network**, then **Communication**), **New announcement**. Write English and Hindi, choose audience, send. See read counts under **Sent by me**. The administrator can send announcements.

### 4.13 Weekly

1. Check Message log and cost and AI usage.
2. Check Legacy integration for failed syncs.
3. Review sign-ins and devices of leavers.
4. Check app versions after a new release.

## 5. What to do when

| Problem                          | What to do                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| A user forgot the password       | Staff without two-step login use **Forgot password?**. For MD, Directors, CMO, CFO, administrators and two-step users, reset the password (4.3) and give the temporary password. |
| A partner says OTP not coming    | Ask them to wait for the timer and tap **Resend OTP**. Check their number in the vendor record. Try the other channel (WhatsApp or SMS). Escalate if it persists. |
| Staff say "no permission"        | Open **User access**, check role and area. Fix after approval. They must sign in again.                                                         |
| Wrong data in a master           | Edit it. Do not delete. The history shows the change.                                                                                           |
| Import rejected                  | Download the error file. Fix the rows named. Upload again.                                                                                      |
| Messages not leaving             | Check Message log and cost. Messages are queued and sent when the channel recovers. Check template approval status.                             |
| AI not working                   | Check AI usage and budget: switched off or limit reached. Work continues by hand.                                                               |
| Lost or stolen phone             | Sign out every device of that person at once (4.3).                                                                                             |
| Employee left                    | Mark as exited (or Deactivate on the phone). Open tasks are flagged. Ask the manager to reassign them.                                         |
| "Changed by another user"        | Refresh and try again.                                                                                                                          |
| I cannot see Manage videos        | This needs extra rights. Ask the MD or a Director to agree, then grant it.                                                                      |

## 6. Who to call

- ATOL helpdesk: Help, **Call helpdesk**.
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
