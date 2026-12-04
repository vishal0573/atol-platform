# UAT M03 - Enquiry management / इन्क्वायरी (पूछताछ) मैनेजमेंट

This file covers posting enquiries, who receives them, the "rate sent to client" step, pause / extend / close / reopen, conversion to placements and scheduled posting. For test logins and how to record results, see [README](README.md).

इस फ़ाइल में इन्क्वायरी भेजना, किसे जाती है, "क्लाइंट को रेट भेजा" स्टेप, रोकना / समय बढ़ाना / बंद करना / दोबारा खोलना, प्लेसमेंट बनाना और बाद के समय पर भेजना है। लॉगिन और रिज़ल्ट लिखने का तरीका [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M3-01 | Post a single enquiry | P1 | Ready |
| UAT-M3-02 | RFQ is never shown to brokers | P1 | Ready |
| UAT-M3-03 | Rate sent in time and rate sent late | P1 | Ready (needs waiting time, see script) |
| UAT-M3-04 | Pause, extend, close and reopen | P1 | Ready |
| UAT-M3-05 | Convert an enquiry to a placement | P1 | Ready |
| UAT-M3-06 | Schedule an enquiry for later | P2 | Ready |

Menu path: **Enquiries** (पूछताछ) in the left menu. Demo data: client DEMO-C1; enquiries ENQ-DEMO-001 (Draft, Mumbai-Pune), ENQ-DEMO-002 (Posted, two routes, has quotes), ENQ-DEMO-003 (Rate not updated), ENQ-DEMO-004 (RFQ, Posted).

---

### UAT-M3-01 — Post a single enquiry (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai@atol.local), web portal |
| Test data | Client DEMO-C1, route Mumbai to Pune, any vehicle type, 1 vehicle, loading date tomorrow or later (within 90 days). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Enquiries and click "New enquiry". Choose "Single vehicle". | The form opens. Single enquiry allows one route and one vehicle. | | |
| 2 | Choose the client (search "DEMO-C1"), a contact, From Mumbai, To Pune, a vehicle type, quantity 1 and a loading date and time in the future. | The screen shows "Route found" with the distance. | | |
| 3 | Click "Save and choose who gets it". | The page "Who gets this enquiry" opens, with Branches and managers, and Brokers and lorry owners. | | |
| 4 | Click "Post now". Confirm if asked. | "Enquiry <number> posted." appears. | | |
| 5 | Open the Enquiries list and find the new number. | The enquiry is listed with status "Posted", the client, the route, and the Owner (the logged-in executive). | | |
| 6 | Open the enquiry, tab "Timeline". | The timeline has "Created" and "Posted" entries. | | |
| 7 | Sign in as the Administrator, open Administration > Audit log and filter by this enquiry number. | Entries for the creation and posting are there, with who and when. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव (mkt.mumbai@atol.local), वेब पोर्टल |
| टेस्ट डेटा | क्लाइंट DEMO-C1, रूट Mumbai से Pune, कोई भी गाड़ी का प्रकार, 1 गाड़ी, लोडिंग की तारीख़ आने वाले दिन या उसके बाद (90 दिन के अंदर)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पूछताछ खोलें और "नई इन्क्वायरी" दबाएँ। "एक गाड़ी" चुनें। | फ़ॉर्म खुलता है। एक गाड़ी की इन्क्वायरी में एक रूट और एक गाड़ी ही हो सकती है। | | |
| 2 | क्लाइंट चुनें ("DEMO-C1" खोजें), संपर्क चुनें, कहाँ से Mumbai, कहाँ तक Pune, गाड़ी का प्रकार, संख्या 1 और आगे की लोडिंग तारीख़ व समय भरें। | स्क्रीन पर "रूट मिला" दूरी के साथ दिखता है। | | |
| 3 | "सेव करें और चुनें किसे जाएगी" दबाएँ। | "यह इन्क्वायरी किसे जाएगी" पेज खुलता है, जिसमें "ब्रांच और मैनेजर" और "ब्रोकर और गाड़ी मालिक" हैं। | | |
| 4 | "अभी भेजें" दबाएँ। कहे तो पक्का करें। | "इन्क्वायरी <नंबर> भेज दी गई।" दिखता है। | | |
| 5 | इन्क्वायरी की सूची खोलकर नया नंबर देखें। | इन्क्वायरी स्थिति "भेजा गया", क्लाइंट, रूट और ज़िम्मेदार (लॉगिन वाला executive) के साथ दिखती है। | | |
| 6 | इन्क्वायरी खोलकर "इतिहास" टैब देखें। | इतिहास में "बनाई गई" और "भेजी गई" की एंट्री हैं। | | |
| 7 | एडमिन से लॉगिन करके एडमिन > ऑडिट लॉग खोलें और इसी इन्क्वायरी नंबर से फ़िल्टर करें। | बनाने और भेजने की एंट्री किसने और कब के साथ दिखती हैं। | | |

---

### UAT-M3-02 — RFQ is never shown to brokers (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive on the web portal; then the demo broker (Demo Transport Co, DEMO-V1) in the Partner app |
| Test data | ENQ-DEMO-004 (RFQ, already Posted) or a new RFQ for DEMO-C1. Partner app login with mobile 98765 43210 (OTP from the coordinator). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As Marketing, open Enquiries > New enquiry and choose "Large (RFQ)". | A note says: This type is sent to branches only. It is not sent to brokers. | | |
| 2 | Save it and look at "Who gets this enquiry". | The list "Brokers and lorry owners" says: Not sent to brokers for this type of enquiry. Only branches and managers are listed. | | |
| 3 | Post it. Open the enquiry, tab "Recipients". | Only branches and managers are recipients. No broker is listed. | | |
| 4 | Open the Partner app as the demo broker (98765 43210). Look at the requirements list. | The RFQ is not in the list. | | |
| 5 | Sign in as the Mumbai Branch Manager on the web portal and open Enquiries. | The RFQ is visible, because Mumbai is in scope. | | |
| 6 | Sign in as a user of a branch outside the enquiry's scope (coordinator to provide, for example Delhi). | The RFQ is not visible. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव वेब पोर्टल पर; फिर डेमो ब्रोकर (Demo Transport Co, DEMO-V1) पार्टनर ऐप में |
| टेस्ट डेटा | ENQ-DEMO-004 (RFQ, पहले से "भेजा गया") या DEMO-C1 की नई RFQ। पार्टनर ऐप लॉगिन मोबाइल 98765 43210 से (OTP कोऑर्डिनेटर से)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग से पूछताछ > नई इन्क्वायरी खोलें और "बड़ी (RFQ)" चुनें। | नोट दिखता है: यह सिर्फ़ ब्रांच को जाती है। ब्रोकर को नहीं भेजी जाती। | | |
| 2 | सेव करें और "यह इन्क्वायरी किसे जाएगी" देखें। | "ब्रोकर और गाड़ी मालिक" में लिखा है: इस प्रकार की इन्क्वायरी ब्रोकर को नहीं भेजी जाती। सिर्फ़ ब्रांच और मैनेजर सूची में हैं। | | |
| 3 | इसे भेजें। इन्क्वायरी खोलकर "किसे भेजा" टैब देखें। | सिर्फ़ ब्रांच और मैनेजर पाने वाले हैं। कोई ब्रोकर नहीं है। | | |
| 4 | डेमो ब्रोकर (98765 43210) से पार्टनर ऐप खोलें और रिक्वायरमेंट की सूची देखें। | RFQ सूची में नहीं है। | | |
| 5 | वेब पोर्टल पर Mumbai ब्रांच मैनेजर से लॉगिन करके पूछताछ खोलें। | RFQ दिखती है, क्योंकि Mumbai उसके दायरे में है। | | |
| 6 | ऐसे यूज़र से लॉगिन करें जिसकी ब्रांच इन्क्वायरी के दायरे से बाहर है (कोऑर्डिनेटर दे, जैसे Delhi)। | RFQ नहीं दिखती। | | |

---

### UAT-M3-03 — Rate sent in time and rate sent late (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai@atol.local), web portal; Management user for the funnel |
| Test data | In time: ENQ-DEMO-002 (Posted, has quotes) or a fresh enquiry that has at least one quote. Late: ENQ-DEMO-003 (already shows "Rate not updated"). If you need a fresh late case, the coordinator waits for the time limit to pass (the standard limit is set in Administration > Settings) before step 4. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open ENQ-DEMO-002 (it has quotes). Click "Rate sent to client". | A box opens with "Sent by" (WhatsApp, Email, Phone call, In person) and a Note. | | |
| 2 | Choose a channel and save, before the time limit. | "Saved: rate sent to client." The status becomes "Rate sent to client". The time and the user are recorded. | | |
| 3 | Open the tab "Timeline". | An entry "Rate sent to client" shows who and when. | | |
| 4 | Open ENQ-DEMO-003. | The page says: "Rate not updated: the rate has not been sent to the client in time" and shows when it was due. | | |
| 5 | Click "Rate sent to client" and save. | Status changes to "Rate sent to client" but the flag "Rate sent late" stays and the page says the rate was sent late. | | |
| 6 | In the Enquiries list tick "Rate not updated only". | Enquiries still flagged late are listed. | | |
| 7 | Sign in as a management user and open Reports > Funnels. | The late enquiry is counted in the funnel as rate not updated / late. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव (mkt.mumbai@atol.local), वेब पोर्टल; फ़नल के लिए मैनेजमेंट यूज़र |
| टेस्ट डेटा | समय पर: ENQ-DEMO-002 ("भेजा गया", कोटेशन आए हैं) या कम से कम एक कोटेशन वाली नई इन्क्वायरी। देर से: ENQ-DEMO-003 (पहले से "रेट अपडेट नहीं" दिखती है)। नया देर वाला केस चाहिए तो कोऑर्डिनेटर स्टेप 4 से पहले समय सीमा निकलने तक रुके (सामान्य सीमा एडमिन > सेटिंग में तय होती है)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ENQ-DEMO-002 खोलें (इसमें कोटेशन हैं)। "क्लाइंट को रेट भेजा" दबाएँ। | बॉक्स खुलता है जिसमें "किस माध्यम से" (व्हाट्सऐप, ईमेल, फ़ोन कॉल, आमने-सामने) और नोट है। | | |
| 2 | समय सीमा से पहले माध्यम चुनकर सेव करें। | "सेव हुआ: क्लाइंट को रेट भेजा।" स्थिति "रेट क्लाइंट को भेजा" हो जाती है। समय और यूज़र दर्ज होते हैं। | | |
| 3 | "इतिहास" टैब खोलें। | "क्लाइंट को रेट भेजा गया" की एंट्री किसने और कब के साथ दिखती है। | | |
| 4 | ENQ-DEMO-003 खोलें। | पेज पर लिखा है: "रेट अपडेट नहीं: क्लाइंट को रेट समय पर नहीं भेजा गया" और कब तक भेजना था। | | |
| 5 | "क्लाइंट को रेट भेजा" दबाकर सेव करें। | स्थिति "रेट क्लाइंट को भेजा" हो जाती है, पर "रेट देर से भेजा" का निशान रहता है और पेज बताता है कि रेट देर से भेजा गया। | | |
| 6 | इन्क्वायरी की सूची में "सिर्फ़ रेट अपडेट नहीं वाली" चुनें। | जो अब भी देर के निशान वाली हैं, वही दिखती हैं। | | |
| 7 | मैनेजमेंट यूज़र से रिपोर्ट > फ़नल खोलें। | देर वाली इन्क्वायरी फ़नल में "रेट अपडेट नहीं" / देर के रूप में गिनी जाती है। | | |

---

### UAT-M3-04 — Pause, extend, close and reopen (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai@atol.local); Branch Manager (bm.mumbai@atol.local) for reopen; web portal |
| Test data | Use a fresh enquiry posted for DEMO-C1 (Mumbai to Pune) so the demo data stays clean. Close reasons come from the Masters > Reason codes list. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the posted enquiry. Click "Pause" and try to save without a reason. | A reason is required. Choose a reason and save: "Enquiry paused." Status "Paused". | | |
| 2 | Click "Resume". | "Enquiry resumed." The status returns to Posted (or Quoting). | | |
| 3 | Click "Extend deadline". Enter a time that is earlier than the current one, then a later time. | The earlier time is refused ("Choose a time after the current one"). The later time is accepted: "Deadline extended." | | |
| 4 | Click "Close". Choose the outcome "Lost" and a reason. Save. | "Enquiry closed." Status "Closed - lost" with the reason. Try closing without choosing an outcome first: it is not allowed. | | |
| 5 | On the closed enquiry try "Edit details" and "Pause". | The enquiry cannot be edited ("This enquiry can no longer be edited"); invalid actions are not offered or are refused. | | |
| 6 | As the Executive try "Reopen". Then as the Branch Manager click "Reopen" and give a reason. | The Executive cannot reopen ("Only managers can reopen"). The Manager can: "Enquiry reopened." and the Timeline shows "Reopened". | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव (mkt.mumbai@atol.local); दोबारा खोलने के लिए ब्रांच मैनेजर (bm.mumbai@atol.local); वेब पोर्टल |
| टेस्ट डेटा | डेमो डेटा साफ़ रखने के लिए DEMO-C1 की नई भेजी हुई इन्क्वायरी (Mumbai से Pune) लें। बंद करने के कारण मास्टर > कारण कोड की सूची से आते हैं। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | भेजी हुई इन्क्वायरी खोलें। "रोकें" दबाएँ और बिना कारण के सेव करने की कोशिश करें। | कारण ज़रूरी है। कारण चुनकर सेव करें: "इन्क्वायरी रोकी गई।" स्थिति "रुका हुआ"। | | |
| 2 | "फिर चालू करें" दबाएँ। | "इन्क्वायरी फिर चालू।" स्थिति वापस "भेजा गया" (या "कोटेशन आ रहे हैं") हो जाती है। | | |
| 3 | "आख़िरी समय बढ़ाएँ" दबाएँ। पहले अभी के समय से पहले का समय लिखें, फिर बाद का समय। | पहले वाला नहीं माना जाता ("अभी के समय के बाद का समय चुनें")। बाद वाला मान लिया जाता है: "आख़िरी समय बढ़ा दिया।" | | |
| 4 | "बंद करें" दबाएँ। नतीजा "हारी" और कारण चुनकर सेव करें। | "इन्क्वायरी बंद हुई।" स्थिति "बंद - बिज़नेस नहीं मिला" कारण के साथ। नतीजा चुने बिना बंद करना भी आज़माएँ: नहीं होता। | | |
| 5 | बंद इन्क्वायरी पर "जानकारी बदलें" और "रोकें" आज़माएँ। | इन्क्वायरी बदली नहीं जा सकती ("इस इन्क्वायरी को अब बदला नहीं जा सकता"); गलत कार्रवाइयाँ दिखती ही नहीं या मना हो जाती हैं। | | |
| 6 | Executive से "दोबारा खोलें" आज़माएँ। फिर ब्रांच मैनेजर से "दोबारा खोलें" दबाकर कारण दें। | Executive नहीं खोल सकता ("सिर्फ़ मैनेजर दोबारा खोल सकते हैं")। मैनेजर खोल सकता है: "इन्क्वायरी दोबारा खुली।" और इतिहास में "दोबारा खोली गई" दिखता है। | | |

---

### UAT-M3-05 — Convert an enquiry to a placement (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai@atol.local), web portal |
| Test data | An enquiry in status "Rate sent to client" with several vehicles, for example ENQ-DEMO-002 after UAT-M3-03 (route 1 has 2 vehicles, route 2 has 1). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the enquiry in status "Rate sent to client". Click "Convert to placement". | A box asks "Vehicles to place now" for each route, with a note that the rest can be converted later. | | |
| 2 | Enter 1 vehicle for the first route (less than the total). Click "Create placement". | "1 placement created." | | |
| 3 | Open the tab "Placements". | The new placement is listed, linked to this enquiry. The tab "Routes and vehicles" shows "x of y converted". | | |
| 4 | Click the placement to open it. | The route, vehicle type, quantity, client and loading details match the enquiry. Vendor rates quoted earlier are not copied. | | |
| 5 | Go back and convert the remaining vehicles. | The remaining count goes to zero; status becomes "Converted". | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव (mkt.mumbai@atol.local), वेब पोर्टल |
| टेस्ट डेटा | "रेट क्लाइंट को भेजा" स्थिति की कई गाड़ियों वाली इन्क्वायरी, जैसे UAT-M3-03 के बाद ENQ-DEMO-002 (रूट 1 में 2 गाड़ी, रूट 2 में 1)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | "रेट क्लाइंट को भेजा" स्थिति वाली इन्क्वायरी खोलें। "प्लेसमेंट बनाएँ" दबाएँ। | बॉक्स हर रूट के लिए "अभी कितनी गाड़ियाँ" पूछता है, और नोट बताता है कि बाकी बाद में बदली जा सकती हैं। | | |
| 2 | पहले रूट के लिए कुल से कम, 1 गाड़ी लिखें। "प्लेसमेंट बनाएँ" दबाएँ। | "1 प्लेसमेंट बना।" | | |
| 3 | "प्लेसमेंट" टैब खोलें। | नया प्लेसमेंट इस इन्क्वायरी से जुड़ा दिखता है। "रूट और गाड़ियाँ" टैब में "y में से x बदली गईं" दिखता है। | | |
| 4 | प्लेसमेंट पर क्लिक करके खोलें। | रूट, गाड़ी का प्रकार, संख्या, क्लाइंट और लोडिंग की जानकारी इन्क्वायरी से मिलती है। पहले आए वेंडर रेट कॉपी नहीं होते। | | |
| 5 | वापस जाकर बाकी गाड़ियाँ भी बदलें। | बाकी की गिनती शून्य हो जाती है; स्थिति "प्लेसमेंट बना" हो जाती है। | | |

---

### UAT-M3-06 — Schedule an enquiry for later (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Marketing Executive (mkt.mumbai@atol.local), web portal |
| Test data | A new Draft enquiry (or ENQ-DEMO-001, the demo Draft for Mumbai-Pune). Plan about 10 to 15 minutes of waiting. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the Draft and click "Review and post". On "Who gets this enquiry" click "Schedule" and choose a time a few minutes ahead in "Post at". Confirm with "Schedule". | "Scheduled." The status shows "Scheduled" with the "Scheduled for" time. A past time is refused ("Choose a time in the future"). | | |
| 2 | Open the enquiry and check "Cancel schedule" is offered. (Do not click it.) | The action is available. | | |
| 3 | Wait until the scheduled time and refresh the Enquiries list. | The status becomes "Posted" by itself. | | |
| 4 | Open the tab "Timeline". | "Posted" is recorded at about the scheduled time. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव (mkt.mumbai@atol.local), वेब पोर्टल |
| टेस्ट डेटा | नई "ड्राफ़्ट" इन्क्वायरी (या ENQ-DEMO-001, Mumbai-Pune का डेमो ड्राफ़्ट)। लगभग 10 से 15 मिनट इंतज़ार के लिए तैयार रहें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ड्राफ़्ट खोलें और "देखें और भेजें" दबाएँ। "यह इन्क्वायरी किसे जाएगी" पर "बाद में भेजें" चुनें और "भेजने का समय" में कुछ मिनट आगे का समय चुनें। "शेड्यूल करें" से पक्का करें। | "शेड्यूल हो गई।" स्थिति "तय समय पर" और "भेजने का समय" के साथ दिखती है। बीता समय नहीं माना जाता ("आगे का समय चुनें")। | | |
| 2 | इन्क्वायरी खोलकर देखें कि "शेड्यूल हटाएँ" का बटन है। (दबाएँ नहीं।) | कार्रवाई उपलब्ध है। | | |
| 3 | तय समय तक इंतज़ार करें और इन्क्वायरी की सूची रीफ्रेश करें। | स्थिति अपने-आप "भेजा गया" हो जाती है। | | |
| 4 | "इतिहास" टैब खोलें। | "भेजी गई" की एंट्री तय समय के आसपास की है। | | |
