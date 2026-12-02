# 07 - Help Content Plan: Guided Tours and Help Videos

Status: Draft v1. Hindi-first plan for guided tours and short help videos in every app, by role. Source: Blueprint (Ease of Use: "a guided tour at first login, short help videos in Hindi and English, and a tap-to-call helpdesk"; Additional Features: "Help videos and guided tour", Phase 1). Screen IDs refer to 02. Language and tone rules follow 01 and 04.

---

## 1. Principles
1. **Hindi first, English second.** Videos are recorded in Hindi first (spoken Hindi, the way a branch trainer would explain), then English. Both have burned-in captions in the same language, so they work with the sound off in a noisy truck stop.
2. **Short:** 30 to 60 seconds, one task per video, one person speaking, a real phone screen with taps highlighted (a finger circle), no background music on Partner videos.
3. **Show the real app with ATOL concept data** (Mumbai -> Bengaluru, 32 ft container, PL-1042). Use numbers a broker recognises (₹23,500).
4. **Where it appears:** a "?" button on each screen opens the matching video (`helpId` per screen), Profile > Help lists all videos by task, and the first-login tour offers "Watch a 45-second video". Also sent on WhatsApp in the vendor invitation (link, not file, to save data).
5. **Low data:** each video is under 3 MB (720p H.264, 24 fps, 9:16 for mobile, 16:9 for desktop and web); downloaded on Wi-Fi when the user chooses "Save for offline"; thumbnails and captions cached.
6. **Sound and accessibility:** clear voice, captions as separate VTT tracks plus burned-in, transcript available, no flashing, finger highlight in a high-contrast colour (ATOL lime `#B5CC3A` ring with dark outline).
7. **Maintenance:** each video has an ID, owner, app version and screens it covers; when a screen changes, the video is re-recorded or flagged "outdated" (CI check compares screen IDs).
8. **Measure:** play rate, completion rate, "did this help?" thumbs, and support calls per 100 users before and after.

## 2. Tool choices (proven packages)
| Need | Web and Desktop | Flutter |
|---|---|---|
| Guided tour | Ant Design `Tour` component | `showcaseview` (spotlight steps) |
| Video playback | `react-player` (HTML5) | `video_player` + `chewie` |
| Captions | WebVTT tracks | `video_player` closed captions (VTT) |
| Offline cache | Service worker (web), file cache (Desktop) | `flutter_cache_manager` |
| "Seen" state | Server-side `user_help_state` (tour completed, version) | Same API |
| Helpdesk call | `tel:` link | `url_launcher` |

## 3. Guided tour design rules
- Starts automatically at first login after language choice; can be skipped; **never repeats** unless the user taps "Show tour again" in Profile > Help, or a new major version adds steps ("What is new", 2 to 3 steps).
- 4 to 6 steps for Partner; 5 to 8 for staff and management; one idea per step; the tooltip is short (under 20 words), has a large "आगे / Next" button and "छोड़ें / Skip".
- Last step always shows the helpdesk call button and the video library.
- Tours are driven by role, so a Branch Manager sees different steps from a marketing executive.
- Each tour step text is an i18n key `help.tour.<app>.<role>.<n>.title` and `.body`.

---

## 4. Tours by app and role

### 4.1 ATOL Partner app (brokers, owners, broker-cum-owners)
Tour ID `tour.partner.v1`, 5 steps.
| Step | Screen | Highlight | Hindi text | English text |
|---|---|---|---|---|
| 1 | P-DSH-01 | Requirement card | यहाँ ATOL की नई रिक्वायरमेंट आती हैं। कार्ड दबाकर खोलें। | New ATOL requirements come here. Tap a card to open it. |
| 2 | P-DSH-01 | Timer chip | यह "कोटेशन भेजने का समय" है। इससे पहले रेट भेजें। | This is the quote-by time. Send your rate before it ends. |
| 3 | P-QUO-02 | Rate field and mic | रेट अंकों में लिखें, या माइक दबाकर बोलें। | Type the rate in numbers, or tap the mic and speak. |
| 4 | P-QUO-02 | Submit button | "कोटेशन भेजें" दबाएँ। समय खत्म होने से पहले आप बदल भी सकते हैं। | Tap "Submit quotation". You can change it before time ends. |
| 5 | Bottom bar | My quotes, Profile | "मेरे कोटेशन" में आपके सारे रेट दिखते हैं। मदद के लिए Profile में कॉल बटन है। | "My quotes" shows all your rates. Help and call are in Profile. |

### 4.2 ATOL Team app, operations (traffic) executive
Tour ID `tour.team.ops.v1`, 6 steps.
| Step | Screen | Hindi text | English text |
|---|---|---|---|
| 1 | T-ESC-01 | आपके सारे काम टाइमर के साथ यहाँ हैं। लाल मतलब देर। | All your tasks are here with timers. Red means late. |
| 2 | T-ESC-02 | काम खोलकर "देख लिया" दबाएँ, ताकि बात ऊपर न जाए। | Open a task and tap "Acknowledge" so it does not escalate. |
| 3 | T-QUO-01 | हर ब्रोकर की स्थिति: भेजा, देखा, कॉल किया, कोटेशन आया। | Each broker's status: sent, seen, called, quoted. |
| 4 | T-QUO-02 | ब्रोकर का फ़ोन आए तो उसका रेट यहाँ बोलकर लिखें। | When a broker phones, enter their rate here, even by voice. |
| 5 | T-PLC-04 | गाड़ी नंबर और ड्राइवर का मोबाइल डालकर गाड़ी पक्की करें। | Enter vehicle number and driver mobile to confirm the vehicle. |
| 6 | More | वेंडर खोजें और अपनी गाड़ियों की उपलब्धता यहाँ है। | Vendor finder and own-fleet availability are here. |

### 4.3 ATOL Team app, marketing executive
Tour ID `tour.team.mkt.v1`, 6 steps: (1) My enquiries and timers T-ENQ-01; (2) New enquiry by steps T-ENQ-02 and "copy previous"; (3) Create enquiry from a pasted message T-ENQ-04; (4) Quotes and benchmark T-ENQ-03; (5) "Mark rate sent to client" and why it matters (stops "rate not updated"); (6) Inbox with AI draft replies T-INB-02. Texts follow the same pattern (Hindi 15 to 20 words per step).

### 4.4 ATOL Management app (MD, Directors, CXOs, VP, GM, Zonal Heads, RMs, BMs, Admin)
Tour ID `tour.mgmt.v1`, 6 steps.
| Step | Screen | Hindi text | English text |
|---|---|---|---|
| 1 | M-DSH-01 | आपके एरिया की पूरी स्थिति एक नज़र में। किसी भी संख्या को दबाकर सूची देखें। | Your area at a glance. Tap any number to see the list. |
| 2 | M-DSH-02 | सुबह की AI ब्रीफिंग। यह सिर्फ़ सारांश है, आँकड़े सूची में जाँचें। | The morning AI briefing. It is a summary; check figures in the lists. |
| 3 | M-APR-01 | मंज़ूरियाँ एक टैप में। रकम देखकर मंज़ूर या मना करें। | Approvals in one tap. Check the amount, then approve or reject. |
| 4 | M-ESC-01 | ऊपर आए मामले। देखें, किसी को दें, या सीधे कॉल करें। | Escalated items. Acknowledge, reassign, or call directly. |
| 5 | M-INB-01 | बिना जवाब के ईमेल और WhatsApp। जवाब दें या किसी को सौंपें। | Unanswered emails and WhatsApp. Reply or assign. |
| 6 | More | वेंडर खोजें, घोषणा भेजें, और (बाद में) सवाल पूछें। | Vendor finder, announcements and (later) ask a question. |
Administrators get an extra step on M-ADM-01 (activate, deactivate, log out a lost phone).

### 4.5 Web Admin Portal
Tour IDs by role, built with AntD `Tour`.
| Role | Tour ID | Steps (screen) |
|---|---|---|
| All staff | `tour.web.common.v1` | Sidebar and language switch (W-SET-01); global search Ctrl+K; notification bell; help "?" button; profile and density |
| Administrator | `tour.web.admin.v1` | Organisation (W-ORG-01..04); Masters and Excel import (W-MST-07); Users and roles (W-USR-03); Timers and escalation (W-RUL-01/02); Templates (W-COM-02); AI settings (W-AI-01); Audit log (W-AUD-01); Integration monitor (W-INT-01) |
| MD, Directors, CXOs | `tour.web.exec.v1` | Command centre (W-DSH-01); funnels (W-ANA-02); escalation centre (W-ESC-02); reports (W-RPT-01); communication cost (W-COM-04) |
| Branch Manager and above | `tour.web.mgr.v1` | Branch workspace (W-ESC-01); reassign; approvals (W-APR-01); vendor review (W-BRK-07); scorecards |

### 4.6 Windows Desktop app
| Role | Tour ID | Steps |
|---|---|---|
| Operations executive | `tour.desktop.ops.v1` | My tasks and pop-up alerts (D-ESC-01/02); quick post placement (D-PLC-01) with Ctrl+Shift+N; quote grid and click-to-call (D-QUO-01); F2 and Enter for fast rates; compare and select (D-QUO-02); instant route rate check (D-RTE-01); shortcut sheet `?` |
| Marketing executive | `tour.desktop.mkt.v1` | Quick enquiry (D-ENQ-01) Ctrl+N and copy previous; Excel import (D-IMP-01); email inbox with AI draft (D-EML-01); mark rate sent; route rate check |
| Branch Manager | `tour.desktop.bm.v1` | Dashboard (D-DSH-01); tasks and workload; reassign; WhatsApp inbox (D-WAP-01) |

---

## 5. Help video library (full list)

ID pattern `V-<app>-<nn>`: P Partner, T Team, M Management, W Web, D Desktop. Priority: **TOP** = one of the top 10 with a full script in section 6. All videos exist in Hindi first, then English. Duration 30 to 60 s unless noted.

### 5.1 Partner app (brokers and owners)
| ID | Title (Hindi / English) | Role | Screens | Priority |
|---|---|---|---|---|
| V-P-01 | ऐप में लॉगिन कैसे करें / How to sign in | Broker, owner | P-AUTH-01..03 | TOP (1) |
| V-P-02 | 1 मिनट में कोटेशन भेजें / Send a quote in one minute | Broker, owner | P-QUO-01..04 | TOP (2) |
| V-P-03 | WhatsApp से एक टैप में रेट भेजें / Quote from WhatsApp in one tap | Broker, owner | WhatsApp Flow | TOP (3) |
| V-P-04 | इंटरनेट न हो तो क्या होगा / What if there is no internet | Broker, owner | P-SET-02, chips | TOP (4) |
| V-P-05 | चुने जाने पर गाड़ी और ड्राइवर जोड़ें / Add vehicle and driver when selected | Broker, owner | P-PLC-02..06 | TOP (5) |
| V-P-06 | कोटेशन बदलें या वापस लें / Edit or withdraw a quote | Broker, owner | P-QUO-05..07 | |
| V-P-07 | बोलकर रेट डालें / Enter a rate by voice | Broker, owner | P-QUO-02 | |
| V-P-08 | गाड़ी नहीं है तो मना कैसे करें / How to say you have no vehicle | Broker, owner | P-QUO-08 | |
| V-P-09 | मेरा स्कोर और रैंकिंग / My score and ranking | Broker, owner | P-PRF-02 | |
| V-P-10 | अपनी गाड़ी खाली है, यह बताएँ / Tell ATOL your vehicle is free | Owner | P-PRF-03 | |
| V-P-11 | भाषा बदलें / Change language | Broker, owner | P-PRF-01 | |
| V-P-12 | ATOL को कॉल करें / Call ATOL helpdesk | Broker, owner | P-HLP-03 | |
| V-P-13 | नोटिफिकेशन ठीक से कैसे पाएँ / Get notifications properly (battery and permission settings) | Broker, owner | Android settings | |
| V-P-14 | नया फ़ोन या नया नंबर / New phone or new number | Broker, owner | P-AUTH-05 | |

### 5.2 Team app
| ID | Title | Role | Screens | Priority |
|---|---|---|---|---|
| V-T-01 | अपना काम देखें और "देख लिया" दबाएँ / See your tasks and acknowledge | Ops, marketing | T-ESC-01/02 | TOP (6) |
| V-T-02 | ब्रोकर के कॉल पर उसका रेट लिखें / Enter a rate for a broker after a call | Ops | T-QUO-01..04 | TOP (7) |
| V-T-03 | नया एन्क्वायरी या प्लेसमेंट डालें / Post a new enquiry or placement | Ops, marketing | T-ENQ-02, T-PLC-02 | TOP (8) |
| V-T-04 | पिछली एन्क्वायरी कॉपी करें / Copy a previous enquiry | Marketing, ops | T-ENQ-02 | |
| V-T-05 | मैसेज चिपकाकर एन्क्वायरी बनाएँ / Create an enquiry by pasting a message | Marketing | T-ENQ-04 | |
| V-T-06 | गाड़ी पक्की करें / Confirm the vehicle | Ops | T-PLC-04 | |
| V-T-07 | रेट क्लाइंट को भेजा, यह कैसे दर्ज करें / Mark rate sent to client | Marketing | T-ENQ-03 | |
| V-T-08 | ईमेल का जवाब AI ड्राफ्ट से / Reply to an email with an AI draft | Marketing, ops | T-INB-02 | |
| V-T-09 | WhatsApp संदेश से रेट उठाएँ / Take a rate from a WhatsApp message | Ops | T-INB-03 | |
| V-T-10 | ऊपर भेजा गया मामला (एस्केलेशन) क्या है / What is an escalation | Ops, marketing | T-ESC-03/04 | |
| V-T-11 | काम को रोकें (पॉज़) और कारण लिखें / Pause the clock with a reason | Ops, marketing | T-ESC-05 | |
| V-T-12 | वेंडर और रूट का रेट खोजें / Find vendors and route rates | Ops, marketing | T-VND-01, T-RTE-01 | |
| V-T-13 | अपनी गाड़ियों की उपलब्धता / Own-fleet availability | Ops | T-FLT-01 | |

### 5.3 Management app
| ID | Title | Role | Screens | Priority |
|---|---|---|---|---|
| V-M-01 | मंज़ूरी और एस्केलेशन एक टैप में / Approvals and escalations in one tap | MD..BM | M-APR, M-ESC | TOP (9) |
| V-M-02 | सुबह की ब्रीफिंग और सवाल पूछना / Morning briefing and asking questions | MD..RM | M-DSH-02, M-ANA-10 | TOP (10) |
| V-M-03 | अपने एरिया का डैशबोर्ड / Your area dashboard | MD..BM | M-DSH-01, M-ANA-01 | |
| V-M-04 | ब्रांच की रैंकिंग देखें / See branch ranking | MD..RM | M-ANA-02/04 | |
| V-M-05 | बिना जवाब के ईमेल और WhatsApp / Unanswered emails and WhatsApp | MD..BM | M-INB-01..03 | |
| V-M-06 | नया वेंडर मंज़ूर करें / Approve a new vendor | BM+ | M-APR-02 | |
| V-M-07 | ब्लैकलिस्ट का अनुरोध मंज़ूर या नामंज़ूर करें / Decide a blacklist request | BM+ | M-APR-02 | |
| V-M-08 | घोषणा भेजें (हिंदी-अंग्रेज़ी) / Send an announcement | MD, DIR, BM | M-ANN-01 | |
| V-M-09 | खोया फ़ोन: यूज़र लॉगआउट करें / Lost phone: log a user out | Admin | M-ADM-01/02 | |
| V-M-10 | वेंडर खोजें और सीधे कॉल करें / Vendor finder and call | MD..BM | M-VND-01 | |

### 5.4 Web Admin Portal
| ID | Title | Role | Screens |
|---|---|---|---|
| V-W-01 | वेब पोर्टल का परिचय / Tour of the web portal | All staff | W-SET-01 |
| V-W-02 | Excel से मास्टर डेटा इम्पोर्ट करें / Import master data from Excel | Admin | W-MST-07 |
| V-W-03 | यूज़र बनाएँ और रोल दें / Create users and assign roles | Admin | W-USR-01..03 |
| V-W-04 | गोपनीय फ़ील्ड कौन देखेगा / Who sees confidential fields | Admin | W-USR-03 |
| V-W-05 | टाइमर और एस्केलेशन सेट करें / Set timers and escalation | Admin | W-RUL-01/02 |
| V-W-06 | WhatsApp और ईमेल टेम्पलेट / WhatsApp and email templates | Admin | W-COM-02 |
| V-W-07 | रिपोर्ट चलाएँ और एक्सपोर्ट करें / Run and export a report | Managers | W-RPT-01/02 |
| V-W-08 | रेट का इतिहास और बेंचमार्क / Rate history and benchmark | Ops, marketing | W-RTE-01 |
| V-W-09 | क्वोट ग्रिड में तुलना करें / Compare quotes in the grid | Ops, marketing | W-QUO-01 |
| V-W-10 | ब्लैकलिस्ट का अनुरोध / Raise a blacklist request | BM+ | W-BLK-02 |
| V-W-11 | शेयर्ड ईमेल इनबॉक्स / The shared email inbox | Marketing, ops | W-EML-01/02 |
| V-W-12 | AI सेटिंग और सीमा / AI settings and limit | Admin | W-AI-01 |
| V-W-13 | ऑडिट लॉग में खोजें / Search the audit log | Admin, MD | W-AUD-01 |
| V-W-14 | फ़नल और एनालिटिक्स / Funnels and analytics (P2) | MD..BM | W-ANA-02..08 |

### 5.5 Desktop app
| ID | Title | Role | Screens |
|---|---|---|---|
| V-D-01 | डेस्कटॉप ऐप की शुरुआत और शॉर्टकट / Getting started and shortcuts | Ops, marketing | D-SET-01, D-HLP-01 |
| V-D-02 | अलर्ट पॉप-अप और "देख लिया" / Alert pop-ups and acknowledge | Ops, marketing, BM | D-ESC-02 |
| V-D-03 | तेज़ी से प्लेसमेंट डालें / Post a placement fast | Ops | D-PLC-01 |
| V-D-04 | क्वोट ग्रिड: कॉल, नोट, तेज़ रेट एंट्री / Quote grid: call, note, fast entry | Ops | D-QUO-01/03 |
| V-D-05 | तुलना करके ब्रोकर चुनें / Compare and select a broker | Ops, marketing | D-QUO-02 |
| V-D-06 | Excel इम्पोर्ट और एक्सपोर्ट / Excel import and export | Ops, marketing | D-IMP-01 |
| V-D-07 | रूट का रेट तुरंत देखें / Instant route rate | Ops, marketing | D-RTE-01 |
| V-D-08 | WhatsApp इनबॉक्स / WhatsApp inbox | Ops, marketing | D-WAP-01 |
| V-D-09 | ऑटो-अपडेट और क्रैश रिपोर्ट / Auto-update and crash report | All | D-SET-02 |

**Library total: 14 Partner + 13 Team + 10 Management + 14 Web + 9 Desktop = 60 videos** (each in Hindi and English = 120 files). Production wave 1 (go-live): the 10 TOP videos plus V-P-06, V-P-07, V-P-08, V-P-11, V-P-12, V-T-04..T-08, V-M-03, V-W-01..W-03 (about 26). Wave 2 within 8 weeks after go-live: the rest of Phase 1 features. Wave 3 (Phase 2): analytics, ask-in-plain-language, vendor suggestion, promise tracking, leaderboard.

---

## 6. Scripts for the top 10 videos (30 to 60 seconds, Hindi first)

Format for each: duration, scene list with on-screen action, Hindi voice-over (VO), English VO (same timings), burned-in caption rule (same as VO). Hindi VO is about 90 to 120 words for 50 to 60 s. Trainer voice: calm and friendly, one speaker (male or female voice chosen with ATOL), speaking pace about 120 words per minute. All screens show ATOL concept data.

### V-P-01 - ऐप में लॉगिन कैसे करें / How to sign in (45 s)
**Scenes:** (1) Splash with ATOL logo, language tiles; (2) tap हिन्दी; (3) enter mobile number on the keypad; (4) tap "OTP भेजें"; (5) WhatsApp notification with OTP; (6) auto-filled OTP; (7) lands on Requirements.
**Hindi VO:**
> नमस्ते। ATOL Partner ऐप में लॉगिन करना बहुत आसान है।
> सबसे पहले अपनी भाषा चुनें। हिन्दी दबाएँ।
> अब अपना मोबाइल नंबर डालें। वही नंबर, जो ATOL में दर्ज है।
> "OTP भेजें" दबाएँ।
> OTP आपके WhatsApp पर आएगा। ऐप उसे अपने आप भर लेगा। न भरे तो 6 अंक खुद डालें।
> बस, आप अंदर हैं। यहाँ ATOL की नई रिक्वायरमेंट दिखेंगी।
> भाषा बाद में बदलनी हो तो Profile में जाएँ।
> कोई दिक्कत हो तो हेल्पडेस्क को कॉल करें।
**English VO:** Hello. Signing in to ATOL Partner is easy. First choose your language. Enter the mobile number registered with ATOL and tap "Send OTP". The OTP arrives on WhatsApp and the app fills it in; if not, type the 6 digits. You are in, and new ATOL requirements appear here. Change language later in Profile. For any problem, call the helpdesk.
**Captions:** same as VO, 2 lines max per caption.

### V-P-02 - 1 मिनट में कोटेशन भेजें / Send a quote in one minute (55 s)
**Scenes:** (1) Alert on lock screen; (2) requirement card with timer; (3) details screen; (4) tap "कोटेशन भेजें"; (5) type 23500 (words echo appears); (6) quantity, "आज खाली"; (7) Submit; (8) confirm dialog; (9) success screen.
**Hindi VO:**
> ATOL से नई रिक्वायरमेंट आई है। अलर्ट दबाएँ।
> ऊपर रूट देखें: Mumbai से Bengaluru, 32 फ़ुट कंटेनर, 2 गाड़ी। पीला निशान बताता है कितना समय बाकी है।
> "कोटेशन भेजें" दबाएँ।
> रेट अंकों में डालें, जैसे 23500। नीचे शब्दों में भी दिखेगा, तो ज़ीरो की गलती नहीं होगी।
> कितनी गाड़ी दे सकते हैं, यह डालें। गाड़ी आज खाली है या किसी और दिन, चुनें।
> "कोटेशन भेजें" दबाएँ। रेट और रूट दोबारा देखकर "हाँ, भेजें" दबाएँ।
> हो गया। समय खत्म होने से पहले आप रेट बदल भी सकते हैं।
**English VO:** A new requirement from ATOL. Tap the alert. Check the route, vehicle and quantity; the yellow chip shows the time left. Tap "Submit quotation". Type your rate in numbers, like 23500; it also appears in words so you avoid a zero mistake. Enter how many vehicles and when they are free. Tap submit, check the details, and tap "Yes, send". Done. You can change your rate until time ends.

### V-P-03 - WhatsApp से एक टैप में रेट भेजें / Quote from WhatsApp in one tap (45 s)
**Scenes:** (1) ATOL WhatsApp message; (2) tap "कोटेशन भेजें" button; (3) Flow form opens: rate, quantity, availability; (4) send; (5) confirmation message.
**Hindi VO:**
> ऐप नहीं है? कोई बात नहीं। आप WhatsApp से भी रेट भेज सकते हैं।
> ATOL का मैसेज आएगा। उसमें रूट, गाड़ी और समय लिखा होगा।
> नीचे "कोटेशन भेजें" बटन दबाएँ।
> छोटा फ़ॉर्म खुलेगा। रेट, गाड़ी की संख्या और कब खाली है, यह भरें।
> "भेजें" दबाएँ।
> ATOL का जवाब आएगा कि आपका कोटेशन मिल गया। समय से पहले बदलना हो तो वही बटन फिर दबाएँ।
> या ATOL ट्रैफिक को कॉल कर दें। हम आपका रेट लिख लेंगे।
**English VO:** No app? You can send a rate on WhatsApp too. Open the ATOL message with the route, vehicle and time, tap "Submit quotation", fill the small form with rate, quantity and availability, and tap send. ATOL replies that your quote is received. To change it before the deadline, tap the same button. Or call ATOL traffic and we will note your rate.

### V-P-04 - इंटरनेट न हो तो क्या होगा / What if there is no internet (45 s)
**Scenes:** (1) Offline banner; (2) quote submitted; (3) chip "भेजा नहीं गया" with cloud-off icon; (4) signal returns; (5) chip changes to "भेज दिया"; (6) deadline passed example with "ATOL को कॉल करें".
**Hindi VO:**
> रास्ते में नेटवर्क चला जाता है, तो भी घबराएँ नहीं।
> ऊपर पीली पट्टी दिखेगी: "इंटरनेट नहीं है"।
> आप कोटेशन भर सकते हैं। वह फ़ोन में सेव हो जाएगा।
> उस पर लिखा दिखेगा "भेजा नहीं गया", यानी अभी ATOL तक नहीं पहुँचा।
> नेटवर्क आते ही वह अपने आप चला जाएगा, और लिखा आएगा "भेज दिया"।
> हरा निशान आने तक भरोसा न करें। समय कम हो तो "ATOL को कॉल करें" दबाकर सीधे बता दें।
**English VO:** Lost network on the road? Do not worry. A yellow bar says "No internet". You can still fill your quote; it is saved on your phone and marked "Not sent", meaning ATOL has not got it yet. When the network returns it goes automatically and changes to "Sent". Wait for the green tick. If time is short, tap "Call ATOL" and tell them directly.

### V-P-05 - चुने जाने पर गाड़ी और ड्राइवर जोड़ें / Add vehicle and driver when selected (55 s)
**Scenes:** (1) "आपको चुना गया" push; (2) placement detail; (3) tap "गाड़ी जोड़ें"; (4) type vehicle number (auto-spacing); (5) pick driver, enter mobile; (6) review; (7) confirm; (8) success with reporting time.
**Hindi VO:**
> बधाई! ATOL ने आपको चुना है। अलर्ट दबाएँ।
> रेट, लोडिंग की जगह और रिपोर्टिंग का समय देखें।
> "गाड़ी जोड़ें" दबाएँ।
> गाड़ी का नंबर डालें, जैसे MH 04 AB 1234। ऐप अपने आप खाली जगह लगा देगा।
> अब ड्राइवर का नाम और मोबाइल नंबर डालें।
> सब ठीक है तो "पक्का करें" दबाएँ।
> ATOL को आपकी गाड़ी मिल गई। रिपोर्टिंग का समय याद रखें। गाड़ी न भेज सकें तो पहले ही "नहीं भेज सकते" दबाएँ।
**English VO:** Congratulations, ATOL has selected you. Open the alert and check the rate, loading point and reporting time. Tap "Add vehicle". Type the vehicle number like MH 04 AB 1234; spaces are added for you. Enter the driver's name and mobile. If all is right, tap "Confirm". ATOL has your vehicle; remember the reporting time. If you cannot send the vehicle, tell us early with "Cannot supply".

### V-T-01 - अपना काम देखें और "देख लिया" दबाएँ / See tasks and acknowledge (45 s)
**Scenes:** (1) Task dashboard with colour chips and timers; (2) red item; (3) open task; (4) "देख लिया" button; (5) status chip changes to "काम चालू".
**Hindi VO:**
> यह आपका टास्क पेज है। हर काम के साथ टाइमर है।
> हरा मतलब समय है, पीला मतलब जल्दी करें, लाल मतलब देर हो गई।
> सबसे ऊपर लाल काम देखें और उसे खोलें।
> सबसे पहले "देख लिया" दबाएँ। इससे सिस्टम को पता चलता है कि आपने काम देख लिया है।
> दबाते ही रंग बदल जाएगा और ऊपर बात नहीं जाएगी।
> अगर आप नहीं देखेंगे, तो काम अपने आप ब्रांच मैनेजर के पास चला जाएगा।
> मदद चाहिए तो "मदद चाहिए" दबाएँ।
**English VO:** This is your task page, with a timer on every job. Green means there is time, yellow means hurry, red means late. Open the red task first and tap "Acknowledge". The system then knows you have seen it, and it will not go upward. If nobody acknowledges, it moves to the Branch Manager automatically. Need help? Tap "Need help".

### V-T-02 - ब्रोकर के कॉल पर उसका रेट लिखें / Enter a rate for a broker after a call (55 s)
**Scenes:** (1) quote grid with broker rows and status chain; (2) tap call; (3) tap mic and speak rate; (4) rate appears with words echo; (5) select quantity and time; (6) confirm; (7) status "कोटेशन आया"; (8) WhatsApp confirmation to broker.
**Hindi VO:**
> ब्रोकर का फ़ोन आया और उसने रेट बताया? उसका रेट ऐप में खुद लिखें।
> कोटेशन ग्रिड में उस ब्रोकर की लाइन खोलें। कॉल करना हो तो फ़ोन का बटन दबाएँ।
> माइक दबाकर रेट बोलें: "तेईस हज़ार पाँच सौ"।
> ऐप 23,500 लिखकर दिखाएगा। सही है तो आगे बढ़ें।
> गाड़ी की संख्या और कब मिलेगी, यह भरें, और "पक्का करें" दबाएँ।
> ब्रोकर को WhatsApp पर रेट का मैसेज चला जाएगा, ताकि कोई गलती हो तो वह उसी समय बता दे।
> यहाँ आपका नाम "लिखने वाला" के रूप में दर्ज होगा।
**English VO:** A broker phoned with a rate? Enter it yourself. Open that broker's row in the quote grid, call if needed, tap the mic and say the rate. The app writes 23,500; if it is right, move on. Fill quantity and availability, and tap Confirm. The broker gets a WhatsApp message with the recorded rate so any mistake is caught at once. Your name is recorded as the person who entered it.

### V-T-03 - नया एन्क्वायरी या प्लेसमेंट डालें / Post a new enquiry or placement (60 s)
**Scenes:** (1) New enquiry; (2) copy previous; (3) route: type PIN, city fills; (4) vehicle tiles; (5) quantity stepper; (6) time; (7) recipients preview; (8) Post; (9) placement difference (30-60 minute timer).
**Hindi VO:**
> एन्क्वायरी और प्लेसमेंट में फ़र्क याद रखें। एन्क्वायरी में सिर्फ़ रेट चाहिए। प्लेसमेंट में गाड़ी अभी लगवानी है।
> "नया" दबाएँ। पिछली जैसी हो तो "पिछली कॉपी करें" दबाएँ।
> पिन कोड डालें। शहर और राज्य अपने आप भर जाएँगे।
> गाड़ी का प्रकार तस्वीर से चुनें। संख्या प्लस-माइनस से डालें।
> लोडिंग की तारीख और समय चुनें।
> आख़िर में ब्रोकर की सूची देखें। ज़रूरत हो तो जोड़ें या हटाएँ।
> "अभी भेजें" दबाएँ। प्लेसमेंट पर 30 से 60 मिनट का टाइमर चलेगा।
**English VO:** Remember the difference: an enquiry asks for rates; a placement needs a vehicle now. Tap New, or Copy previous. Enter the PIN code and the city and state fill in. Pick the vehicle by picture, set the quantity with plus and minus, and choose loading date and time. Check the broker list and add or remove if needed. Tap Post now. A placement runs a 30 to 60 minute timer.

### V-M-01 - मंज़ूरी और एस्केलेशन एक टैप में / Approvals and escalations in one tap (50 s)
**Scenes:** (1) Overview with approvals badge; (2) approval list; (3) open a costlier-vendor approval (shows benchmark and amount); (4) tap Approve and confirm; (5) escalations screen with level chips L1 to L4; (6) open one; (7) call owner or reassign.
**Hindi VO:**
> आपको हर काम के लिए ऑफिस जाने की ज़रूरत नहीं। मंज़ूरी फ़ोन पर ही हो जाती है।
> नीचे "मंज़ूरी" दबाएँ। बाकी मंज़ूरियाँ यहाँ हैं।
> एक खोलें। रकम, रेट की तुलना और वजह देखें।
> ठीक है तो "मंज़ूरी दें" दबाएँ। रकम दोबारा दिखेगी, उसे देखकर पक्का करें। मना करना हो तो कारण लिखें।
> अब "एस्केलेशन" देखें। पीला स्तर 1 है, नारंगी 2, लाल 3, गहरा लाल 4।
> किसी मामले को खोलें। सीधे ज़िम्मेदार व्यक्ति को कॉल करें, या किसी और को सौंप दें।
**English VO:** You do not need to be in the office for every approval. Tap Approvals, open one, check the amount, the rate comparison and the reason. If fine, tap Approve and confirm the amount shown. To reject, give a reason. Now open Escalations: yellow is level 1, orange 2, red 3, dark red 4. Open an item and call the responsible person directly, or reassign it.

### V-M-02 - सुबह की ब्रीफिंग और सवाल पूछना / Morning briefing and asking questions (50 s)
**Scenes:** (1) briefing card with headline and bullets; (2) tap a bullet to open the list; (3) "सुनें" listen button; (4) Ask screen with mic; (5) speak a question; (6) answer plus the list; (7) a note: "AI सारांश".
**Hindi VO:**
> हर सुबह आपके लिए एक छोटी ब्रीफिंग तैयार होती है। इसमें आज का ज़रूरी काम सबसे ऊपर है।
> किसी भी लाइन को दबाएँ, तो पीछे की पूरी सूची खुल जाएगी।
> पढ़ने का समय नहीं? "सुनें" दबाएँ।
> सवाल पूछना हो तो "पूछें" में जाएँ। माइक दबाकर बोलें: "पिछले 3 महीने में Mumbai से Delhi 32 फ़ुट का सबसे कम रेट क्या था?"
> जवाब के साथ पूरी सूची भी मिलेगी।
> याद रखें, यह AI का सारांश है। आँकड़े सूची में जाँच लें।
**English VO:** Every morning a short briefing is prepared for you, with the most important items first. Tap any line to open the full list behind it. No time to read? Tap Listen. To ask a question, open Ask, tap the mic and say, for example, "What was the lowest 32 ft rate from Mumbai to Delhi in the last 3 months?" You get the answer and the full list. Remember, it is an AI summary; check figures in the list.

(Phase 2 note: V-M-02 is recorded in two parts. The briefing part ships in Phase 1; the Ask part ships with the Phase 2 feature.)

---

## 7. Production plan and checklist

### 7.1 Roles and steps
| Step | Owner | Notes |
|---|---|---|
| Script review (Hindi) | ATOL branch trainer plus Splicity content lead | Spoken-Hindi check, glossary terms (04) |
| Recording of screens | Splicity QA on the release candidate, concept data | 1080 x 1920 phone capture, 1920 x 1080 desktop |
| Voice-over | A Hindi voice artist (recorded in a quiet room) and an English voice artist | Single voice per language across the library |
| Captions | Burned-in plus VTT; proofread by a native speaker | Max 2 lines, 32 characters per line on mobile |
| Edit and export | Splicity | 720p, under 3 MB, 24 fps, AAC mono 64 kbps |
| Review by two real users | A broker and a traffic executive | Can they do the task after watching once? Fix if not |
| Publish | Help service (CMS table `help_video`) | Fields: id, title_hi, title_en, app, roles, screens, duration, url_hi, url_en, captions, version, status |

### 7.2 Quality checklist for each video
1. Under 60 seconds; one task; starts with the problem ("ब्रोकर का फ़ोन आया...").
2. Hindi is spoken Hindi; terms match 04; numbers in Latin digits; Indian formats.
3. The finger highlight and the on-screen caption match the voice-over timing.
4. No real customer, vendor or driver data; concept data only (Mumbai, Bengaluru, PL-1042).
5. Text on screen readable at arm's length on a 5-inch phone.
6. Ends with one clear next step.
7. Both languages produced; captions proofread.
8. Mapped to screen IDs; the "?" button opens it.
9. File size under 3 MB; plays offline when saved.

### 7.3 Success measures
| Measure | Target |
|---|---|
| First-login tour completion (Partner) | 85 percent or more |
| Videos played at least once by new Partner users in week 1 | 60 percent |
| Completion rate of top-10 videos | 70 percent or more |
| Thumbs up on "Did this help?" | 80 percent or more |
| Support calls per 100 active vendors per month, before and after | Down 30 percent after 2 months |
| First-time quote under 45 seconds (usability test, 01) | 90 percent of testers |

### 7.4 Additional help content (not video)
- **Tap-to-call helpdesk** button on login, Profile, deadline screens and error states (number and hours from settings).
- **One-page quick cards** (PDF and image, Hindi and English) for brokers: "How to quote on WhatsApp" and "What the colours mean" (status colours in 03, section 2). Printable for branch counters.
- **In-app "What the colours mean" sheet:** a legend of status colours with icon and Hindi label, opened from the "?" on any list.
- **Release notes:** "What is new" 2 to 3 steps after major updates, with a 20-second video if the change is visible.
