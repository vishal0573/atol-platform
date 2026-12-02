# 05 - Notification Catalog

Status: Draft v1. Every notification event, by channel and recipient, with the full WhatsApp template text (English and Hindi), push and SMS text, and email subject and body.

Sources: Blueprint sections "Communication Centre" (channels, events, delivery and cost tracking), "WhatsApp Messaging Cost Estimate" (Utility Rs 0.115, Authentication Rs 0.115, Marketing Rs 0.8631 per delivered message, India, before GST; Meta decides the final category at approval), "Email Management", "Branch Tasks, Timers and Escalation".

Language and style follow 04 (spoken Hindi, Latin digits, `₹1,25,000`, `03-Dec-2026`, 12-hour time) and UX rule 1.4 (short sentences).

---

## 1. Principles

1. **WhatsApp first for vendors, in-app first for staff.** Brokers and owners get WhatsApp (the channel they live in) plus push if they use the app. Staff get desktop pop-up, push and in-app; WhatsApp only for escalations and when the app is not active.
2. **Cost control (Blueprint).** Push first for active app users (free); WhatsApp for others or urgent items. Recipients are route-filtered. Reminders are capped per broker (default 2 per requirement). Operational messages are written as **Utility** templates tied to a specific requirement or placement. Marketing templates are used only for announcements and re-engagement.
3. **Approved templates only outside the 24-hour window.** Replies inside the window are free-form (service conversations) and use the same wording.
4. **Language:** each message goes in the recipient's `preferred_language` (hi or en). Vendor default is Hindi. Every template exists in both languages as separate Meta templates: `<name>_en` and `<name>_hi`.
5. **Critical events cannot be muted** (marked **C** below). Non-critical events can be muted by the user in Profile.
6. **Fallback chain for WhatsApp failure:** retry 2 times (1 min, 5 min) -> push if the user has the app -> SMS if enabled and the event is marked SMS-eligible -> shown as "Not reached" in the quote grid and communication centre (status chips in 03, WhatsApp / message delivery).
7. **Quiet hours:** vendors receive non-urgent messages (reminders, announcements, reactivation) 8:00 am to 8:00 pm only; urgent placements and escalations ignore quiet hours. Staff follow branch working hours except for escalations level 3 and 4.
8. **No confidential data** in any channel: no client sell rate, margin, other brokers' rates, or outstanding amounts. Vendors see only their own quote and the requirement details sent to them.
9. **Logging:** every message is logged with event, channel, template, recipient, status (queued, sent, delivered, read, failed), cost and linked requirement (see communication centre W-COM-01).
10. **Deep links:** push and WhatsApp URL buttons open the exact screen (`atol://requirement/{id}`, `https://app.atol.example/q/{token}`; the token is one-time and expires at the deadline).

Legend for the matrix: **WA** WhatsApp (template ID), **Push** mobile push, **Desk** Windows desktop alert, **Mail** email, **SMS** (DLT-registered), **App** in-app inbox. `Y` = sent, `-` = not sent, `opt` = optional by setting, `fb` = fallback only. **C** = critical (not mutable). Phase 1 unless marked P2.

---

## 2. Event x channel x recipient matrix

### 2.1 Requirement lifecycle
| ID | Event | Recipient | WA | Push | Desk | Mail | SMS | App | Notes |
|---|---|---|---|---|---|---|---|---|---|
| EV-01 | Requirement posted (placement or immediate enquiry) **C** | Matched brokers, owners, broker-cum-owners | WA-01 | Y (active app users first) | - | - | fb | Y | Contains one-tap quote Flow and call button. WhatsApp skipped if push was opened within 2 min |
| EV-01 | (same) | Origin, destination and return-vehicle branches; assigned executive | WA-18 (executive only if not active) | Y | Y | - | - | Y | Task created with timers |
| EV-01 | (same) | Branch Managers (RM copied for urgent) | - | Y | Y | - | - | Y | |
| EV-02 | Requirement edited **C** | Brokers who received or quoted | WA-02 | Y | - | - | - | Y | New version; earlier quotes flagged |
| EV-02 | (same) | Assigned staff | - | Y | Y | - | - | Y | |
| EV-03 | Quote deadline near (default 15 min left; max 2 reminders per broker) | Matched brokers who have not quoted | WA-03 | Y | - | - | - | Y | Skipped for those who declined |
| EV-04 | Requirement closed or expired | Brokers who quoted | opt (WA-11) | Y | - | - | - | Y | WA off by default (cost); push always |
| EV-04 | (same) | Owner, marketing, BM | - | Y | Y | - | - | Y | |
| EV-05 | Requirement cancelled **C** | Brokers who received it, selected vehicles' vendors | WA-04 | Y | - | - | fb | Y | |
| EV-05 | (same) | Branches, BM, marketing | - | Y | Y | - | - | Y | |
| EV-06 | Deadline extended | Brokers who received it | WA-05 | Y | - | - | - | Y | |

### 2.2 Quotes and selection
| ID | Event | Recipient | WA | Push | Desk | Mail | SMS | App | Notes |
|---|---|---|---|---|---|---|---|---|---|
| EV-07 | New quote received | Requirement owner (marketing and ops) | - | Y | Y | - | - | Y | Grouped: max 1 per 30 s per requirement |
| EV-08 | Quote revised | Owner | - | Y | Y | - | - | Y | |
| EV-09 | Quote withdrawn | Owner | - | Y | Y | - | - | Y | |
| EV-10 | Staff recorded a quote for broker (assisted entry) | The broker | WA-06 | - | - | - | - | - | So errors are caught at once |
| EV-11 | Quote sent by broker (confirmation) | The broker | WA-07 (WhatsApp-origin quotes only) | In-app snackbar | - | - | - | Y | App quotes show an on-screen success |
| EV-12 | No quotes yet (first-quote timer) | Owner, then BM | - | Y | Y | - | - | Y | Level goes up the ladder |
| EV-13 | Broker selected **C** | The broker | WA-08 | Y | - | - | fb | Y | Asks for vehicle and driver details |
| EV-14 | Broker not selected | The broker | opt (WA-11) | Y | - | - | - | Y | Same template as closed; off by default |
| EV-15 | Vehicle details pending (reminder; max 2) | The broker | WA-09 | Y | - | - | fb | Y | |
| EV-16 | Vehicle confirmed | Owner, marketing | - | Y | Y | - | - | Y | |
| EV-16 | (same) | The broker | WA-10 | Y | - | - | - | Y | Reporting time reminder |
| EV-17 | Placement failed **C** | Owner, BM, marketing | WA-21 (if not active) | Y | Y | - | - | Y | Starts escalation |
| EV-18 | Vendor backed out **C** | Owner, BM | WA-23 (if not active) | Y | Y | - | - | Y | Line returns to pending; next best quote suggested |
| EV-19 | Rate not updated (rate not sent to client in time) **C** | Marketing person, their manager | WA-22 (if not active) | Y | Y | - | - | Y | |

### 2.3 Tasks and escalation
| ID | Event | Recipient | WA | Push | Desk | Mail | SMS | App | Notes |
|---|---|---|---|---|---|---|---|---|---|
| EV-20 | Task assigned | Assignee | WA-18 (if not active) | Y | Y | - | - | Y | |
| EV-21 | Task reassigned | New and previous owner | - | Y | Y | - | - | Y | |
| EV-22 | Acknowledgement overdue **C** | Owner; then BM | WA-19 | Y | Y (sound) | - | - | Y | |
| EV-23 | Escalation level 1 **C** | Branch Manager | WA-20 | Y | Y (sound) | - | - | Y | Yellow |
| EV-24 | Escalation level 2 **C** | Regional Manager | WA-20 | Y | Y (sound) | - | - | Y | Orange |
| EV-25 | Escalation level 3 **C** | Zonal Head / GM / VP | WA-20 | Y | Y (sound) | - | fb | Y | Red |
| EV-26 | Escalation level 4 **C** | MD, Directors | WA-20 | Y | Y (sound) | Y | fb | Y | Dark red; also in the daily summary |
| EV-27 | Escalation resolved | Everyone on the ladder so far | - | Y | - | - | - | Y | |

### 2.4 Vendors and approvals
| ID | Event | Recipient | WA | Push | Desk | Mail | SMS | App | Notes |
|---|---|---|---|---|---|---|---|---|---|
| EV-28 | Vendor invited to the app | Vendor | WA-13 | - | - | - | opt | - | App link and OTP login |
| EV-29 | Vendor activated | Vendor | WA-14 | - | - | - | - | - | |
| EV-30 | Vendor suspended | Vendor; BM | WA-15 | Y | - | - | - | Y | Neutral wording, helpdesk number |
| EV-31 | Vendor blacklisted | Vendor; BM | WA-16 | Y | - | - | - | Y | Neutral wording; reason not shown in the message |
| EV-32 | Approval requested (vendor, costlier selection, blacklist, extension) | Approver | WA-32 (if not active) | Y | Y | - | - | Y | One-tap approve in Management app |
| EV-33 | Approval decided | Requester | WA-33 (if not active) | Y | Y | - | - | Y | |

### 2.5 Inbox, email and promises
| ID | Event | Recipient | WA | Push | Desk | Mail | SMS | App | Notes |
|---|---|---|---|---|---|---|---|---|---|
| EV-34 | New WhatsApp message assigned | Assignee | - | Y | Y | - | - | Y | |
| EV-35 | WhatsApp reply overdue | Assignee; then manager | WA-24 | Y | Y | - | - | Y | |
| EV-36 | New email assigned | Assignee | - | Y | Y | - | - | Y | |
| EV-37 | Email reply overdue **C** | Assignee; then manager up the ladder | - | Y | Y | Y | - | Y | |
| EV-38 | Message delivery failed ("not reached") | Sender / owner | - | Y | Y | - | - | Y | |
| EV-39 | Promise due (P2) | The person who promised | - | Y | Y | Y | - | Y | |
| EV-40 | Follow-up due (P2) | Marketing | - | Y | Y | - | - | Y | |

### 2.6 Account, summaries and system
| ID | Event | Recipient | WA | Push | Desk | Mail | SMS | App | Notes |
|---|---|---|---|---|---|---|---|---|---|
| EV-41 | OTP login | Vendor, staff (optional OTP) | WA-17 | - | - | - | fb | - | Authentication template; SMS fallback after 30 s |
| EV-42 | New device login | The user | - | Y | - | Y | Y | Y | Security; old device logged out |
| EV-43 | Announcement | Chosen audience | WA-26 | Y | - | opt | - | Y | Marketing category |
| EV-44 | Daily management summary (7:30 am) | MD, Directors, CXOs, managers | opt (WA-25) | Y | - | Y | - | Y | Email is the main channel |
| EV-45 | Daily email summary (7:45 am) | Managers | - | - | - | Y | - | Y | Unanswered emails, promises, important client mails |
| EV-46 | Weekly branch scorecard (P2) | BM, RM, ZH | - | - | - | Y | - | Y | |
| EV-47 | Scheduled report (P2) | Subscribers | opt | - | - | Y | - | Y | |
| EV-48 | Client feedback request (P2) | Client contact | WA-28 | - | - | opt | - | - | After a completed placement |
| EV-49 | Vendor document expiring (P2) | Vendor; OPS | WA-29 | Y | - | - | - | Y | RC, licence |
| EV-50 | Inactive vendor nudge | Inactive vendor | WA-30 | - | - | - | - | - | Marketing; max 1 per 30 days |
| EV-51 | Vendor leaderboard (P2) | Vendors | WA-31 | Y | - | - | - | Y | Monthly; marketing |
| EV-52 | Import completed or failed | Uploader, ADM | - | Y | Y | Y (error file) | - | Y | |
| EV-53 | WhatsApp or email cost budget alert (80 percent, 100 percent) | ADM, CFO | - | Y | Y | Y | - | Y | |
| EV-54 | Integration failure (WhatsApp, email, SMS, AI) **C** | ADM | - | Y | Y | Y | - | Y | |
| EV-55 | AI monthly limit near | ADM | - | Y | - | Y | - | Y | |

**Totals:** 55 events (some with several recipient rows), 31 WhatsApp templates (62 with both languages), 6 email templates (each with English and Hindi text).

---

## 3. WhatsApp templates

Conventions:
- Template name pattern: `atol_<name>_<lang>` (for example `atol_requirement_posted_hi`). Language codes `en` and `hi`.
- Variables are written `{{name}}` here for readability. For Meta, they are submitted as positional `{{1}}`, `{{2}}` in the order listed under "Variables"; Meta requires a sample value for each (given in the list). Meta rules respected: no variable at the very start or end, no consecutive variables, no more than 1024 characters in the body, no line breaks inside variables.
- Header: none by default (text headers are not used, to save cost and complexity). Footer: "ATOL - No Distance is too far" where the footer is shown.
- **Category** is our proposal; Meta decides at approval. Utility templates always contain a concrete requirement or placement reference.
- Buttons: `Flow` = WhatsApp Flow (one-tap quote form inside WhatsApp, no app or link needed), `URL` = dynamic URL button (one-time token), `Call` = phone number button, `QR` = quick reply.
- Hindi text uses `।` danda, spoken Hindi and Latin digits.
- Staff templates (WA-18 to WA-25, WA-32, WA-33) are sent only to staff numbers registered in the user master who opted in; they are sent when the user has no active app session.

### WA-01 `requirement_posted` - Utility
**Used by:** EV-01. **Buttons:** Flow "Quote now / कोटेशन भेजें", URL "Open in app / ऐप में खोलें" (`https://app.atol.example/q/{{token}}`), Call "Call ATOL / ATOL को कॉल करें" ({{contact_phone}}).

**EN**
> ATOL - Vehicle requirement {{req_no}}
> Route: {{route}}
> Vehicle: {{vehicle}} x {{qty}}
> Loading: {{loading_time}}
> Quote by: {{deadline}}
> Tap to send your rate, or call {{contact_name}}, ATOL {{branch}}.

**HI**
> ATOL - गाड़ी की रिक्वायरमेंट {{req_no}}
> रूट: {{route}}
> गाड़ी: {{vehicle}} x {{qty}}
> लोडिंग: {{loading_time}}
> कोटेशन भेजने का समय: {{deadline}}
> अपना रेट भेजने के लिए बटन दबाएँ, या ATOL {{branch}} में {{contact_name}} को कॉल करें।

**Variables (sample):** req_no `PL-1042`; route `Mumbai → Bengaluru`; vehicle `32 ft Container`; qty `2`; loading_time `आज/Today 6:00 pm`; deadline `10:45 am`; contact_name `Rakesh`; branch `Mumbai`; token (button) `a8Xk2`; contact_phone (button) `+912212345678`.
**Notes:** Matches the Blueprint sample message. Sent only to matched vendors. The one-time token expires at the deadline; an expired link shows "closed".

### WA-02 `requirement_updated` - Utility
**Used by:** EV-02. **Buttons:** Flow "Update your rate / रेट अपडेट करें", Call.

**EN**
> ATOL - Requirement {{req_no}} has changed
> Route: {{route}}
> What changed: {{change_summary}}
> New quote-by time: {{deadline}}
> Please check and send your rate again if needed.

**HI**
> ATOL - रिक्वायरमेंट {{req_no}} में बदलाव हुआ है
> रूट: {{route}}
> क्या बदला: {{change_summary}}
> कोटेशन भेजने का नया समय: {{deadline}}
> कृपया देखें, और ज़रूरत हो तो अपना रेट दोबारा भेजें।

**Variables:** req_no `PL-1042`; route `Mumbai → Bengaluru`; change_summary `Loading time now 8 pm` / `लोडिंग का समय अब रात 8 बजे`; deadline `11:30 am`.

### WA-03 `deadline_reminder` - Utility
**Used by:** EV-03. **Buttons:** Flow "Quote now", Call.

**EN**
> Reminder: ATOL requirement {{req_no}} closes in {{minutes_left}} minutes.
> Route: {{route}}, {{vehicle}} x {{qty}}.
> You have not sent a rate yet. Tap below to quote, or reply "NA" if you have no vehicle.

**HI**
> याद दिलाना: ATOL रिक्वायरमेंट {{req_no}} {{minutes_left}} मिनट में बंद हो जाएगी।
> रूट: {{route}}, {{vehicle}} x {{qty}}।
> आपने अभी रेट नहीं भेजा है। रेट भेजने के लिए नीचे दबाएँ, या गाड़ी न हो तो "NA" लिखकर भेजें।

**Variables:** req_no, minutes_left `15`, route, vehicle, qty.
**Notes:** Max 2 per broker per requirement. Reply "NA" is handled by the inbox (marks Declined).

### WA-04 `requirement_cancelled` - Utility
**Used by:** EV-05.

**EN**
> ATOL - Requirement {{req_no}} is cancelled.
> Route: {{route}}, {{vehicle}} x {{qty}}.
> Reason: {{reason}}. Please do not send the vehicle. Sorry for the trouble.

**HI**
> ATOL - रिक्वायरमेंट {{req_no}} रद्द हो गई है।
> रूट: {{route}}, {{vehicle}} x {{qty}}।
> कारण: {{reason}}। कृपया गाड़ी न भेजें। असुविधा के लिए खेद है।

**Variables:** req_no; route; vehicle; qty; reason `Customer cancelled the load` / `क्लाइंट ने माल रद्द कर दिया`.

### WA-05 `deadline_extended` - Utility
**Used by:** EV-06. **Buttons:** Flow "Quote now".

**EN**
> ATOL - More time for requirement {{req_no}}.
> Route: {{route}}, {{vehicle}} x {{qty}}.
> New quote-by time: {{deadline}}.

**HI**
> ATOL - रिक्वायरमेंट {{req_no}} के लिए और समय मिला है।
> रूट: {{route}}, {{vehicle}} x {{qty}}।
> कोटेशन भेजने का नया समय: {{deadline}}।

### WA-06 `quote_recorded_by_staff` - Utility
**Used by:** EV-10. **Buttons:** QR "Correct / सही है", QR "Wrong / गलत है".

**EN**
> ATOL has noted your rate for {{req_no}}.
> Route: {{route}}, {{vehicle}}
> Rate: {{rate}} per vehicle, quantity {{qty}}, available {{availability}}.
> Noted by {{staff_name}} after your call. Is this correct?

**HI**
> ATOL ने {{req_no}} के लिए आपका रेट लिख लिया है।
> रूट: {{route}}, {{vehicle}}
> रेट: हर गाड़ी {{rate}}, संख्या {{qty}}, गाड़ी {{availability}} मिलेगी।
> आपके कॉल के बाद {{staff_name}} ने लिखा है। क्या यह सही है?

**Variables:** rate `₹23,500`; availability `today / आज`; staff_name `Rakesh`.
**Notes:** "Wrong" opens a staff task and a call-back.

### WA-07 `quote_received_confirmation` - Utility
**Used by:** EV-11 (quotes sent through the WhatsApp Flow or link).

**EN**
> Your quote for {{req_no}} is received.
> Rate: {{rate}} per vehicle, quantity {{qty}}.
> You can change it until {{deadline}}. We will tell you if you are selected.

**HI**
> {{req_no}} के लिए आपका कोटेशन मिल गया है।
> रेट: हर गाड़ी {{rate}}, संख्या {{qty}}।
> आप {{deadline}} तक बदल सकते हैं। चुने जाने पर हम आपको बताएँगे।

### WA-08 `broker_selected` - Utility
**Used by:** EV-13. **Buttons:** Flow "Add vehicle and driver / गाड़ी और ड्राइवर जोड़ें", Call.

**EN**
> Good news from ATOL. You are selected for {{req_no}}.
> Route: {{route}}, {{vehicle}} x {{qty}}
> Agreed rate: {{rate}} per vehicle
> Reporting: {{reporting_time}} at {{loading_point}}
> Please send vehicle number and driver mobile by {{details_deadline}}.

**HI**
> ATOL की तरफ़ से खुशखबरी। {{req_no}} के लिए आपको चुना गया है।
> रूट: {{route}}, {{vehicle}} x {{qty}}
> तय रेट: हर गाड़ी {{rate}}
> रिपोर्टिंग: {{reporting_time}}, {{loading_point}} पर
> कृपया {{details_deadline}} तक गाड़ी नंबर और ड्राइवर का मोबाइल भेजें।

**Variables:** req_no; route; vehicle; qty; rate `₹23,500`; reporting_time `Today 6:00 pm`; loading_point `JNPT Gate 2`; details_deadline `4:00 pm`.

### WA-09 `vehicle_details_reminder` - Utility
**Used by:** EV-15. **Buttons:** Flow "Add vehicle and driver", Call.

**EN**
> Reminder from ATOL: vehicle details are pending for {{req_no}}.
> Route: {{route}}. Reporting time: {{reporting_time}}.
> Please send the vehicle number and driver mobile now.

**HI**
> ATOL की याद दिलाई: {{req_no}} के लिए गाड़ी की जानकारी बाकी है।
> रूट: {{route}}। रिपोर्टिंग का समय: {{reporting_time}}।
> कृपया अभी गाड़ी नंबर और ड्राइवर का मोबाइल भेजें।

### WA-10 `vehicle_confirmed_ack` - Utility
**Used by:** EV-16.

**EN**
> ATOL has confirmed your vehicle {{vehicle_no}} for {{req_no}}.
> Driver: {{driver_name}}, {{driver_phone}}.
> Please report at {{loading_point}} by {{reporting_time}}.

**HI**
> ATOL ने {{req_no}} के लिए आपकी गाड़ी {{vehicle_no}} पक्की कर दी है।
> ड्राइवर: {{driver_name}}, {{driver_phone}}।
> कृपया {{reporting_time}} तक {{loading_point}} पर पहुँचें।

**Variables:** vehicle_no `MH 04 AB 1234`; driver_name `Suresh`; driver_phone `98765 43210`.

### WA-11 `requirement_closed_not_selected` - Utility (off by default)
**Used by:** EV-04, EV-14.

**EN**
> ATOL - Requirement {{req_no}} ({{route}}) is closed.
> Thank you for your quote of {{rate}}. This time another vehicle was chosen. We will send you more requirements soon.

**HI**
> ATOL - रिक्वायरमेंट {{req_no}} ({{route}}) बंद हो गई है।
> {{rate}} का कोटेशन भेजने के लिए धन्यवाद। इस बार दूसरी गाड़ी चुनी गई है। जल्द ही और रिक्वायरमेंट भेजेंगे।

### WA-13 `vendor_invite` - Utility
**Used by:** EV-28. **Buttons:** URL "Open ATOL Partner app", Call.

**EN**
> Welcome to ATOL Partner, {{vendor_name}}.
> You can now get vehicle requirements and send your rates on your phone.
> Install the app and sign in with this mobile number. Your OTP will come on WhatsApp.

**HI**
> ATOL Partner में आपका स्वागत है, {{vendor_name}}।
> अब आप अपने फ़ोन पर गाड़ी की रिक्वायरमेंट देख सकते हैं और रेट भेज सकते हैं।
> ऐप इंस्टॉल करें और इसी मोबाइल नंबर से लॉगिन करें। OTP WhatsApp पर आएगा।

**Notes:** Meta may treat this as Marketing; budget for it. Sent once per vendor.

### WA-14 `vendor_activated` - Utility
**Used by:** EV-29.

**EN**
> {{vendor_name}}, your ATOL account is active.
> You will now receive vehicle requirements for {{routes}}.
> Need help? Call {{helpdesk_phone}}.

**HI**
> {{vendor_name}}, आपका ATOL अकाउंट चालू हो गया है।
> अब आपको {{routes}} की गाड़ी की रिक्वायरमेंट मिलेंगी।
> मदद चाहिए? {{helpdesk_phone}} पर कॉल करें।

### WA-15 `vendor_suspended` - Utility
**Used by:** EV-30. **Buttons:** Call "Call ATOL".

**EN**
> {{vendor_name}}, your ATOL account is paused from {{from_date}} to {{to_date}}.
> You will not get new requirements during this time. For details, please call {{helpdesk_phone}}.

**HI**
> {{vendor_name}}, आपका ATOL अकाउंट {{from_date}} से {{to_date}} तक रोका गया है।
> इस दौरान आपको नई रिक्वायरमेंट नहीं मिलेंगी। जानकारी के लिए {{helpdesk_phone}} पर कॉल करें।

### WA-16 `vendor_blacklisted` - Utility
**Used by:** EV-31. **Buttons:** Call.

**EN**
> {{vendor_name}}, ATOL has stopped your account. You will not get new requirements.
> To know more or to ask for a review, please call {{helpdesk_phone}}.

**HI**
> {{vendor_name}}, ATOL ने आपका अकाउंट बंद कर दिया है। आपको नई रिक्वायरमेंट नहीं मिलेंगी।
> ज़्यादा जानकारी या दोबारा जाँच के लिए {{helpdesk_phone}} पर कॉल करें।

**Notes:** Legal and relations review of this wording is needed before submission. The reason and evidence are never in the message.

### WA-17 `otp_login` - Authentication
**Used by:** EV-41. **Buttons:** Copy code (Meta one-tap autofill).

Meta authentication templates have fixed wording; the language variant is selected by locale.

**EN** (Meta standard)
> {{otp}} is your verification code. For your security, do not share this code.
> (footer) This code expires in 10 minutes.

**HI** (Meta standard Hindi localisation)
> {{otp}} आपका वेरिफ़िकेशन कोड है। अपनी सुरक्षा के लिए यह कोड किसी को न बताएँ।
> (footer) यह कोड 10 मिनट में खत्म हो जाएगा।

### WA-18 `task_assigned` - Utility (staff)
**Used by:** EV-01, EV-20. **Buttons:** URL "Open task".

**EN**
> New task for you: {{req_no}}
> Route: {{route}}, {{vehicle}} x {{qty}}
> Please acknowledge in {{ack_minutes}} minutes. Deadline: {{deadline}}.

**HI**
> आपके लिए नया काम: {{req_no}}
> रूट: {{route}}, {{vehicle}} x {{qty}}
> कृपया {{ack_minutes}} मिनट में देख लिया दबाएँ। आख़िरी समय: {{deadline}}।

### WA-19 `task_ack_overdue` - Utility (staff)
**Used by:** EV-22. **Buttons:** URL "Open task", Call "Call owner".

**EN**
> Not acknowledged: {{req_no}} ({{route}}) has been waiting for {{minutes_waiting}} minutes with {{owner_name}}.
> It will go to the next level at {{next_level_time}}.

**HI**
> देख लिया नहीं दबाया गया: {{req_no}} ({{route}}) {{owner_name}} के पास {{minutes_waiting}} मिनट से रुकी है।
> {{next_level_time}} पर यह अगले स्तर पर जाएगी।

### WA-20 `escalation_alert` - Utility (staff)
**Used by:** EV-23 to EV-26. **Buttons:** URL "Open", Call "Call {{owner}}" (dynamic).

**EN**
> ESCALATION Level {{level}}: {{req_no}}, {{route}}
> Problem: {{problem}}
> Branch: {{branch}}. Owner: {{owner_name}}. Overdue by {{overdue_minutes}} minutes.
> Please act or reassign.

**HI**
> एस्केलेशन स्तर {{level}}: {{req_no}}, {{route}}
> समस्या: {{problem}}
> ब्रांच: {{branch}}। ज़िम्मेदार: {{owner_name}}। {{overdue_minutes}} मिनट की देर।
> कृपया कार्रवाई करें या किसी और को दें।

**Variables:** level `2`; problem `No vehicle confirmed` / `कोई गाड़ी पक्की नहीं`.

### WA-21 `placement_failed_alert` - Utility (staff)
**Used by:** EV-17.

**EN**
> Placement failed: {{req_no}}, {{route}}, {{vehicle}} x {{pending_qty}} pending.
> Reason: {{reason}}. Branch {{branch}}. Please see the app now.

**HI**
> प्लेसमेंट असफल: {{req_no}}, {{route}}, {{vehicle}} x {{pending_qty}} बाकी।
> कारण: {{reason}}। ब्रांच {{branch}}। कृपया अभी ऐप देखें।

### WA-22 `rate_not_updated_alert` - Utility (staff)
**Used by:** EV-19.

**EN**
> Rate not sent to client: {{req_no}} for {{client}}.
> {{quote_count}} quotes are in and the best is {{best_rate}}. Please send the rate to the client and mark it in the app.

**HI**
> क्लाइंट को रेट नहीं भेजा गया: {{req_no}}, {{client}} के लिए।
> {{quote_count}} कोटेशन आ चुके हैं और सबसे अच्छा {{best_rate}} है। कृपया क्लाइंट को रेट भेजें और ऐप में दर्ज करें।

**Notes:** The best rate is a vendor (buy) rate, visible to staff who see vendor rates; the message never contains the client rate or margin.

### WA-23 `vendor_backed_out_alert` - Utility (staff)
**Used by:** EV-18.

**EN**
> {{vendor_name}} has backed out of {{req_no}} ({{route}}). {{qty}} vehicle(s) are pending again.
> Next best quote: {{next_vendor}} at {{next_rate}}.

**HI**
> {{vendor_name}} ने {{req_no}} ({{route}}) में मना कर दिया है। {{qty}} गाड़ी फिर से बाकी हैं।
> अगला सबसे अच्छा कोटेशन: {{next_vendor}}, {{next_rate}}।

### WA-24 `inbox_reply_overdue` - Utility (staff)
**Used by:** EV-35. **Buttons:** URL "Open conversation".

**EN**
> A WhatsApp message from {{sender_name}} has been waiting {{minutes_waiting}} minutes for your reply.
> Please reply or assign it to someone.

**HI**
> {{sender_name}} का WhatsApp संदेश {{minutes_waiting}} मिनट से आपके जवाब का इंतज़ार कर रहा है।
> कृपया जवाब दें या किसी और को दें।

### WA-25 `daily_summary_digest` - Utility (proposed; may be reclassified as Marketing)
**Used by:** EV-44 (optional, management opt-in). **Buttons:** URL "Open briefing".

**EN**
> ATOL daily summary for {{date}}
> Open requirements: {{open_count}}. Red items: {{red_count}}. Unanswered emails: {{email_count}}.
> Tap to read your full briefing.

**HI**
> {{date}} की ATOL रोज़ की रिपोर्ट
> खुली रिक्वायरमेंट: {{open_count}}। लाल निशान वाले मामले: {{red_count}}। बिना जवाब के ईमेल: {{email_count}}।
> पूरी ब्रीफिंग पढ़ने के लिए दबाएँ।

### WA-26 `announcement` - Marketing
**Used by:** EV-43. **Buttons:** URL "Read more" (optional), QR "Stop messages / संदेश बंद करें".

**EN**
> ATOL announcement
> {{announcement_text}}
> - {{sender_name}}, ATOL

**HI**
> ATOL की सूचना
> {{announcement_text}}
> - {{sender_name}}, ATOL

**Notes:** Free-text variable is limited to 600 characters, no line breaks (use the template's fixed lines). Announcements to vendors about holidays, rate-card changes or new routes are sent through this template.

### WA-28 `client_feedback` - Utility (P2)
**Used by:** EV-48. **Buttons:** QR "Good / अच्छा", QR "Okay / ठीक", QR "Poor / खराब".

**EN**
> Thank you for choosing ATOL. Your load {{req_no}} from {{route}} was delivered by {{vehicle}}.
> How was the service?

**HI**
> ATOL को चुनने के लिए धन्यवाद। {{route}} का आपका माल {{req_no}}, {{vehicle}} से पहुँचाया गया।
> सेवा कैसी रही?

### WA-29 `document_expiry` - Utility (P2)
**Used by:** EV-49. **Buttons:** URL "Upload document".

**EN**
> {{vendor_name}}, the {{document_type}} for vehicle {{vehicle_no}} expires on {{expiry_date}}.
> Please upload the new copy in the app so your vehicle stays eligible.

**HI**
> {{vendor_name}}, गाड़ी {{vehicle_no}} का {{document_type}} {{expiry_date}} को खत्म हो रहा है।
> कृपया ऐप में नई कॉपी डालें ताकि आपकी गाड़ी चलती रहे।

### WA-30 `vendor_reactivation` - Marketing
**Used by:** EV-50. **Buttons:** URL "Open app", QR "Stop messages".

**EN**
> Hello {{vendor_name}}, ATOL has new vehicle requirements on {{routes}}.
> You have not sent a rate for {{inactive_days}} days. Open the app to see today's requirements.

**HI**
> नमस्ते {{vendor_name}}, {{routes}} पर ATOL की नई गाड़ी की रिक्वायरमेंट हैं।
> आपने {{inactive_days}} दिन से रेट नहीं भेजा है। आज की रिक्वायरमेंट देखने के लिए ऐप खोलें।

### WA-31 `vendor_leaderboard` - Marketing (P2)
**Used by:** EV-51. **Buttons:** URL "See ranking".

**EN**
> ATOL Partner ranking for {{month}}: you are number {{rank}} among {{total}} partners.
> Quick replies and fair rates move you up. See the full ranking in the app.

**HI**
> {{month}} की ATOL Partner रैंकिंग: {{total}} पार्टनर में आप {{rank}} नंबर पर हैं।
> जल्दी जवाब और सही रेट से आप ऊपर आ सकते हैं। पूरी रैंकिंग ऐप में देखें।

### WA-32 `approval_request` - Utility (staff)
**Used by:** EV-32. **Buttons:** URL "Review and approve".

**EN**
> Approval needed: {{approval_type}} for {{subject}}.
> Requested by {{requester}} at {{request_time}}. Please review in the app.

**HI**
> मंज़ूरी चाहिए: {{subject}} के लिए {{approval_type}}।
> {{requester}} ने {{request_time}} पर माँगी है। कृपया ऐप में देखें।

### WA-33 `approval_decision` - Utility (staff)
**Used by:** EV-33.

**EN**
> Your request for {{subject}} was {{decision}} by {{approver}}.
> Note: {{note}}

**HI**
> {{subject}} के लिए आपका अनुरोध {{approver}} ने {{decision}} कर दिया।
> टिप्पणी: {{note}}

**Variables:** decision `approved` / `मंज़ूर`, `rejected` / `नामंज़ूर`.

### Template inventory
| Category | Templates | Count |
|---|---|---|
| Utility | WA-01 to WA-11, WA-14 to WA-16, WA-18 to WA-25, WA-28, WA-29, WA-32, WA-33 | 26 |
| Authentication | WA-17 | 1 |
| Marketing | WA-26, WA-30, WA-31 | 3 |
| Utility, likely reclassified as Marketing by Meta | WA-13 (vendor invite), WA-25 (daily digest) | 1 (WA-13; WA-25 already counted in Utility) |
Total distinct templates: **31** (IDs WA-12 and WA-27 are reserved and unused), each in English and Hindi = **62 Meta template submissions**. Budget rule: submit Hindi and English together, re-submit within 24 hours if Meta changes a category.

### WhatsApp rules summary
- Staff templates go to staff only, never to vendors.
- Reply buttons ("Correct", "Wrong", "NA") are handled by the inbox webhook and logged.
- The one-tap quote Flow sends rate, quantity and availability to the quote grid with `source = whatsapp_flow`.
- Inbound free-text replies from vendors go to the shared WhatsApp inbox and AI rate extraction (06, feature 4).

---

## 4. Push notification text (mobile and Desktop alert)

Title max 40 characters, body max 90 characters. Partner pushes are Hindi by default. Android channel groups: `critical`, `requirements`, `quotes`, `system`.

| Event | Channel | EN title / body | HI title / body |
|---|---|---|---|
| EV-01 | requirements | New requirement / Mumbai → Bengaluru, 32 ft x 2. Quote by 10:45 am | नई रिक्वायरमेंट / Mumbai → Bengaluru, 32 ft x 2। 10:45 am तक रेट भेजें |
| EV-02 | requirements | Requirement changed / PL-1042: loading time is now 8 pm | रिक्वायरमेंट बदली / PL-1042: लोडिंग अब रात 8 बजे |
| EV-03 | requirements | 15 min left / PL-1042 closes soon. Send your rate | 15 मिनट बाकी / PL-1042 जल्द बंद होगी। रेट भेजें |
| EV-05 | critical | Requirement cancelled / PL-1042 is cancelled. Do not send the vehicle | रिक्वायरमेंट रद्द / PL-1042 रद्द है। गाड़ी न भेजें |
| EV-06 | requirements | Time extended / PL-1042: quote by 11:30 am | समय बढ़ा / PL-1042: 11:30 am तक कोटेशन भेजें |
| EV-07 | quotes | New quote / Broker A: ₹25,000 for PL-1042 | नया कोटेशन / Broker A: PL-1042 के लिए ₹25,000 |
| EV-12 | quotes | No quotes yet / PL-1042 has no quote after 30 min | अभी कोई कोटेशन नहीं / 30 मिनट बाद भी PL-1042 में कोटेशन नहीं |
| EV-13 | critical | You are selected / PL-1042 at ₹23,500. Add vehicle details | आपको चुना गया / PL-1042, ₹23,500। गाड़ी की जानकारी डालें |
| EV-14 | quotes | Requirement closed / PL-1042: another vehicle was chosen | रिक्वायरमेंट बंद / PL-1042: दूसरी गाड़ी चुनी गई |
| EV-15 | requirements | Vehicle details pending / PL-1042: send number and driver | गाड़ी की जानकारी बाकी / PL-1042: नंबर और ड्राइवर भेजें |
| EV-16 | quotes | Vehicle confirmed / MH 04 AB 1234 for PL-1042 | गाड़ी पक्की / PL-1042 के लिए MH 04 AB 1234 |
| EV-17 | critical | Placement failed / PL-1042: 1 vehicle pending | प्लेसमेंट असफल / PL-1042: 1 गाड़ी बाकी |
| EV-19 | critical | Rate not sent to client / EN-2081: 4 quotes waiting | क्लाइंट को रेट नहीं गया / EN-2081: 4 कोटेशन इंतज़ार में |
| EV-20 | requirements | New task / PL-1044 Pune → Ahmedabad. Acknowledge in 10 min | नया काम / PL-1044 Pune → Ahmedabad। 10 मिनट में देख लिया दबाएँ |
| EV-22 | critical | Not acknowledged / PL-1044 waiting 12 min | देख लिया नहीं दबाया / PL-1044 12 मिनट से रुकी है |
| EV-23 to 26 | critical | Escalation L{{level}} / PL-1044 overdue 8 min, Pune | एस्केलेशन स्तर {{level}} / PL-1044 में 8 मिनट की देर, Pune |
| EV-30 | system | Account paused / Your ATOL account is paused until 30-Dec | अकाउंट रोका गया / आपका ATOL अकाउंट 30-Dec तक रुका है |
| EV-32 | requirements | Approval needed / New vendor: Sharma Transport | मंज़ूरी चाहिए / नया वेंडर: Sharma Transport |
| EV-34 | system | New WhatsApp message / From Rakesh Logistics | नया WhatsApp संदेश / Rakesh Logistics की तरफ़ से |
| EV-36 | system | New email / Enquiry from Acme Foods: Mumbai → Delhi | नया ईमेल / Acme Foods की इन्क्वायरी: Mumbai → Delhi |
| EV-37 | critical | Email reply overdue / Acme Foods waiting 3 h | ईमेल जवाब में देर / Acme Foods 3 घंटे से इंतज़ार में |
| EV-42 | system | New login / Your account was opened on a new phone | नया लॉगिन / आपका अकाउंट नए फ़ोन पर खुला |
| EV-43 | system | ATOL announcement / (first 80 characters of the message) | ATOL की सूचना / (संदेश के पहले 80 अक्षर) |
| EV-44 | system | Today's briefing / 3 red items, 5 unanswered emails | आज की ब्रीफिंग / 3 लाल मामले, 5 बिना जवाब के ईमेल |
| EV-52 | system | Import finished / 482 rows added, 6 need correction | इम्पोर्ट पूरा / 482 पंक्तियाँ जुड़ीं, 6 में सुधार चाहिए |
| EV-54 | critical | WhatsApp is not working / Messages are queued. Check Integration | WhatsApp नहीं चल रहा / संदेश कतार में हैं। इंटीग्रेशन देखें |

Rules: critical channel uses the high-priority Android channel and iOS time-sensitive interruption level; sound for escalations only; tapping opens the exact screen by deep link; grouped notifications collapse by requirement.

---

## 5. SMS text (DLT-registered, fallback only)

SMS is optional (Blueprint). Eligible events: OTP fallback, requirement posted (urgent placement only), broker selected, cancelled, vehicle details pending, escalation L3 and L4, new device login. Sender ID `ATOLTR` (to be registered on the DLT portal with the entity and templates). English fits 160 GSM characters; Hindi uses Unicode, so each part carries 70 characters (67 when concatenated), and Hindi SMS are limited to 2 parts. Content below is the DLT template with `{#var#}` placeholders.

| Event | EN (<=160) | HI (<=134) |
|---|---|---|
| EV-41 OTP | `{#var#} is your ATOL login OTP. Do not share it. Valid for 10 min.` | `{#var#} आपका ATOL लॉगिन OTP है। किसी को न बताएँ। 10 मिनट मान्य।` |
| EV-01 urgent | `ATOL requirement {#var#}: {#var#}, {#var#}. Quote by {#var#}. Open app or call {#var#}.` | `ATOL रिक्वायरमेंट {#var#}: {#var#}, {#var#}। {#var#} तक रेट भेजें। कॉल {#var#}।` |
| EV-13 selected | `ATOL: You are selected for {#var#}, rate {#var#}. Send vehicle details in the app or call {#var#}.` | `ATOL: {#var#} के लिए आप चुने गए, रेट {#var#}। गाड़ी की जानकारी ऐप में भेजें या {#var#} पर कॉल करें।` |
| EV-05 cancelled | `ATOL: Requirement {#var#} is cancelled. Do not send the vehicle.` | `ATOL: रिक्वायरमेंट {#var#} रद्द है। गाड़ी न भेजें।` |
| EV-15 pending | `ATOL: Vehicle details for {#var#} pending. Send now or call {#var#}.` | `ATOL: {#var#} की गाड़ी की जानकारी बाकी है। अभी भेजें या {#var#} पर कॉल करें।` |
| EV-25/26 escalation | `ATOL ESCALATION L{#var#}: {#var#} {#var#} overdue {#var#} min. Please act.` | `ATOL एस्केलेशन स्तर {#var#}: {#var#} {#var#}, {#var#} मिनट देर। कार्रवाई करें।` |
| EV-42 new device | `ATOL: Your account was opened on a new phone. If not you, call {#var#}.` | `ATOL: आपका अकाउंट नए फ़ोन पर खुला। आप नहीं थे तो {#var#} पर कॉल करें।` |

---

## 6. In-app inbox and Desktop alert behaviour

- **In-app (all apps):** every event for the user is stored, searchable, with read state and deep link; announcements pinned at the top; retention 12 months. Badge counts on the bell and bottom navigation.
- **Desktop alert (Windows):** native toast plus in-app pop-up (elevation 3). Normal alerts auto-dismiss after 8 s but remain in the inbox. **Critical alerts stay until acknowledged**, with sound (distinct tones for levels 1 to 4). Buttons: Open, Acknowledge, Snooze 5 min (snooze not available for critical).
- **Mutes:** staff may mute EV-07, EV-08, EV-09, EV-14, EV-34, EV-36 and summaries per event; vendors may mute EV-03 reminders, EV-04, EV-14 and EV-51. Critical events (C) cannot be muted.
- **Dedup and batching:** new quotes are batched per requirement for 30 s; reminders are capped; identical alerts within 2 minutes collapse.
- **Language:** the inbox text is rendered from locale keys `notif.<event>.<channel>.<part>` (04) in the viewer's current language, even if the message was sent in the user's earlier language.

---

## 7. Email templates

Sender: ATOL's own mailboxes (connected via the email integration) for client and vendor mail; a system sender (`noreply@`) for internal summaries. Footer: ATOL full logo, "ATOL - No Distance is too far", helpdesk phone. Each email is sent in the recipient's preferred language; both versions are given. Summaries are plain, mobile-friendly HTML with the same status chips as in the apps. Variables `{{...}}`.

### EM-01 Daily management summary (EV-44)
Send 7:30 am IST to MD, Directors, CXOs, VPs, GMs, Zonal Heads, RMs, BMs (each sees only their area).

**Subject EN:** `ATOL daily summary - {{date}}: {{red_count}} red items, {{email_unanswered}} unanswered emails`
**Subject HI:** `ATOL रोज़ की रिपोर्ट - {{date}}: {{red_count}} लाल मामले, {{email_unanswered}} बिना जवाब के ईमेल`

**Body EN**
> Good morning {{name}},
> Here is your ATOL summary for {{area}} on {{date}}.
>
> **Needs attention**
> - Red items: {{red_count}} (open the list: {{red_link}})
> - Escalations open: {{esc_count}}, highest level {{esc_max_level}}
> - Placements overdue: {{placement_overdue}}
> - Rate not updated: {{rate_not_updated}}
> - Unanswered emails: {{email_unanswered}}; WhatsApp messages waiting: {{wa_waiting}}
>
> **Yesterday**
> - Enquiries received: {{enq_received}}; converted: {{enq_converted}} ({{enq_conv_pct}}%)
> - Placements requested: {{plc_requested}}; placed: {{plc_placed}} ({{plc_success_pct}}%)
> - Vehicles by source: own fleet {{src_own}}, owners {{src_owner}}, brokers {{src_broker}}
>
> **AI briefing**
> {{ai_briefing_text}}
> (AI summary. Please check the numbers in the app.)
>
> [Open the Management app] {{app_link}}

**Body HI**
> सुप्रभात {{name}},
> {{date}} के लिए {{area}} की ATOL रिपोर्ट यह है।
>
> **ध्यान देने वाले मामले**
> - लाल निशान वाले मामले: {{red_count}} (सूची खोलें: {{red_link}})
> - खुले एस्केलेशन: {{esc_count}}, सबसे ऊँचा स्तर {{esc_max_level}}
> - देर वाले प्लेसमेंट: {{placement_overdue}}
> - रेट अपडेट नहीं हुए: {{rate_not_updated}}
> - बिना जवाब के ईमेल: {{email_unanswered}}; इंतज़ार में WhatsApp संदेश: {{wa_waiting}}
>
> **कल का काम**
> - मिली इन्क्वायरी: {{enq_received}}; बिज़नेस बना: {{enq_converted}} ({{enq_conv_pct}}%)
> - माँगे गए प्लेसमेंट: {{plc_requested}}; तय हुए: {{plc_placed}} ({{plc_success_pct}}%)
> - गाड़ियाँ स्रोत के अनुसार: अपनी {{src_own}}, मालिक {{src_owner}}, ब्रोकर {{src_broker}}
>
> **AI ब्रीफिंग**
> {{ai_briefing_text}}
> (यह AI का सारांश है। कृपया ऐप में आँकड़े जाँच लें।)
>
> [Management ऐप खोलें] {{app_link}}

### EM-02 Daily email summary (EV-45)
Send 7:45 am IST to managers and mailbox owners.

**Subject EN:** `Email summary {{date}}: {{unanswered}} unanswered, {{promises_due}} promises due`
**Subject HI:** `ईमेल रिपोर्ट {{date}}: {{unanswered}} बिना जवाब, {{promises_due}} वादे पूरे करने हैं`

**Body EN**
> Hello {{name}},
> **Unanswered emails ({{unanswered}})**
> {{#each unanswered_list}} - {{client}}: "{{subject}}" waiting {{waiting_time}}, owner {{owner}}
> **Promises due today ({{promises_due}})**
> {{#each promises}} - {{person}} promised "{{promise_text}}" to {{client}} by {{due_time}}
> **Important client emails**
> {{#each important}} - {{client}}: {{ai_summary}}
> [Open the shared inbox] {{inbox_link}}

**Body HI**
> नमस्ते {{name}},
> **बिना जवाब के ईमेल ({{unanswered}})**
> {{#each unanswered_list}} - {{client}}: "{{subject}}", {{waiting_time}} से इंतज़ार, ज़िम्मेदार {{owner}}
> **आज पूरे करने वाले वादे ({{promises_due}})**
> {{#each promises}} - {{person}} ने {{client}} से "{{promise_text}}" {{due_time}} तक का वादा किया
> **ज़रूरी क्लाइंट ईमेल**
> {{#each important}} - {{client}}: {{ai_summary}}
> [शेयर्ड इनबॉक्स खोलें] {{inbox_link}}

### EM-03 Escalation level 4 alert (EV-26)
**Subject EN:** `CRITICAL L4: {{req_no}} {{route}} - {{problem}}`
**Subject HI:** `गंभीर स्तर 4: {{req_no}} {{route}} - {{problem}}`

**Body EN**
> A critical item has reached Level 4.
> Requirement: {{req_no}}, {{route}}, {{vehicle}} x {{qty}}
> Branch: {{branch}}. Owner: {{owner_name}}. Overdue by {{overdue_minutes}} minutes.
> History: {{ladder_history}}
> [Open the escalation] {{link}}

**Body HI**
> एक गंभीर मामला स्तर 4 तक पहुँच गया है।
> रिक्वायरमेंट: {{req_no}}, {{route}}, {{vehicle}} x {{qty}}
> ब्रांच: {{branch}}। ज़िम्मेदार: {{owner_name}}। {{overdue_minutes}} मिनट की देर।
> अब तक: {{ladder_history}}
> [एस्केलेशन खोलें] {{link}}

### EM-04 Weekly branch scorecard (EV-46, P2)
**Subject EN:** `Weekly scorecard - {{branch}} - week of {{week_start}}`
**Subject HI:** `साप्ताहिक स्कोरकार्ड - {{branch}} - {{week_start}} वाला सप्ताह`

**Body EN**
> Hello {{name}},
> Your branch {{branch}} this week: response time {{avg_response}} (last week {{prev_response}}), placement success {{plc_success}}% (n = {{plc_count}}), quote collection {{quote_rate}}%, SLA breaches {{sla_breaches}}.
> Rank: {{rank}} of {{branch_total}} in your region.
> [Open the full scorecard] {{link}}

**Body HI**
> नमस्ते {{name}},
> इस सप्ताह आपकी ब्रांच {{branch}}: जवाब देने का समय {{avg_response}} (पिछले सप्ताह {{prev_response}}), प्लेसमेंट सफलता {{plc_success}}% (n = {{plc_count}}), कोटेशन मिलने की दर {{quote_rate}}%, समय सीमा चूकना {{sla_breaches}}।
> आपके रीजन में रैंक: {{branch_total}} में {{rank}}।
> [पूरा स्कोरकार्ड खोलें] {{link}}

### EM-05 Import result (EV-52)
**Subject EN:** `Import {{status}}: {{file_name}} - {{ok_rows}} added, {{error_rows}} need correction`
**Subject HI:** `इम्पोर्ट {{status}}: {{file_name}} - {{ok_rows}} जुड़ीं, {{error_rows}} में सुधार चाहिए`

**Body EN**
> Your import of {{file_name}} ({{import_type}}) is {{status}}.
> Rows checked: {{total_rows}}. Added: {{ok_rows}}. Need correction: {{error_rows}}.
> Nothing was partly imported. Download the error file, fix it and upload again: {{error_file_link}}

**Body HI**
> आपकी {{file_name}} ({{import_type}}) की इम्पोर्ट {{status}} है।
> जाँची गई पंक्तियाँ: {{total_rows}}। जुड़ीं: {{ok_rows}}। सुधार चाहिए: {{error_rows}}।
> कुछ भी आधा इम्पोर्ट नहीं हुआ। एरर फ़ाइल डाउनलोड करें, ठीक करके दोबारा अपलोड करें: {{error_file_link}}

### EM-06 Client acknowledgement (optional, pending Q-25)
Sent from the connected enquiry mailbox when an enquiry email is received (setting off by default).

**Subject EN:** `We have received your enquiry - ATOL ref {{enq_no}}`
**Subject HI:** `हमें आपकी इन्क्वायरी मिल गई है - ATOL संदर्भ {{enq_no}}`

**Body EN**
> Dear {{client_name}},
> Thank you for your enquiry. Your reference is {{enq_no}}. Our team at {{branch}} will reply by {{reply_by}}.
> Regards, {{owner_name}}, ATOL
> No Distance is too far

**Body HI**
> प्रिय {{client_name}},
> आपकी इन्क्वायरी के लिए धन्यवाद। आपका संदर्भ नंबर {{enq_no}} है। {{branch}} की हमारी टीम {{reply_by}} तक जवाब देगी।
> सादर, {{owner_name}}, ATOL
> No Distance is too far

---

## 8. Implementation notes
- Table `notification_event` (id, key, default channels, critical flag, mutable flag, ladder rules), `notification_template` (event, channel, language, provider template name, category, status, version), `message_log` (see 02 W-COM-01). Template text is stored in the same locale JSON system as 04 for push, SMS and in-app; WhatsApp bodies are mirrored from the Meta-approved version and compared in CI to catch drift.
- Rendering uses the recipient's `preferred_language`; the sender may override (announcements allow "send in both languages", which makes two sends).
- All sends are queue jobs (BullMQ), idempotent by (event, recipient, version), with rate limits per Meta tier and a per-broker reminder cap.
- Meta approval checklist per template: category, language, sample values, no promotional language in Utility, no variable at start or end, no URL shorteners, call and URL buttons verified.
