# UAT M08 - Communication centre and notifications / UAT M08 - कम्युनिकेशन सेंटर और सूचनाएँ

**English:** These scripts check that messages and alerts reach people: the first message when a requirement is posted, the notification inbox on web and mobile, the message cost report, the fallback when WhatsApp fails, and desktop alerts. Test logins are in [../uat/README.md](README.md).

**हिन्दी:** ये स्क्रिप्ट जाँचती हैं कि मैसेज और अलर्ट लोगों तक पहुँचते हैं: रिक्वायरमेंट भेजते ही पहला मैसेज, वेब और मोबाइल पर सूचनाओं का इनबॉक्स, मैसेज खर्च की रिपोर्ट, WhatsApp फेल होने पर दूसरा रास्ता, और डेस्कटॉप अलर्ट। लॉगिन की जानकारी [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M8-01 | First message goes out quickly after a requirement is posted | P1 | Blocked until WhatsApp and phone-alert (push) set-up is done by ATOL |
| UAT-M8-02 | Notification inbox matches on web and mobile | P1 | Ready |
| UAT-M8-03 | Message cost report by branch, channel and month | P1 | Ready |
| UAT-M8-04 | SMS fallback when WhatsApp fails on a critical alert | P2 | Blocked until WhatsApp go-live and SMS sender approval |
| UAT-M8-05 | Desktop alert while the window is minimised | P2 | Ready |

---

### UAT-M8-01 — First message goes out quickly after a requirement is posted (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal; Partner (DEMO-V1) on Partner mobile app |
| Test data | Client DEMO-C1, route Mumbai-Pune, broker DEMO-V1 (Demo Transport Co, mobile 98765 43210). Partner app installed on a test phone with alerts allowed |
| Status | Blocked until ATOL provides the WhatsApp business number and the phone-alert (push) set-up. Until then only steps 1-3 can be checked (recipient list, queued status). |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Placements** and click **Post placement**. Fill client DEMO-C1, route Mumbai-Pune, 1 vehicle. | The form accepts the details. | | |
| 2 | Go to the review step (**Who gets this placement**). | The list of brokers who will get the requirement is shown before anything is sent. DEMO-V1 is in the list. | | |
| 3 | Confirm and send. Note the clock time. | The placement is created and shown with its status. Messages show as waiting to go out. | | |
| 4 | On the test phone, watch for the alert from the Partner app. Note the time it arrives. | The first alert arrives within 10 seconds of step 3. | | |
| 5 | Open the placement in the web portal and look at the **Recipients** list. | DEMO-V1 shows a delivery status (sent, delivered or read) with a time. | | |
| 6 | Tap the alert on the phone. | The Partner app opens that requirement. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल; पार्टनर (DEMO-V1), पार्टनर मोबाइल ऐप |
| टेस्ट डेटा | क्लाइंट DEMO-C1, रूट Mumbai-Pune, ब्रोकर DEMO-V1 (Demo Transport Co, मोबाइल 98765 43210)। टेस्ट फ़ोन पर पार्टनर ऐप, नोटिफिकेशन चालू |
| स्थिति | ब्लॉक — ATOL से WhatsApp बिज़नेस नंबर और फ़ोन अलर्ट (पुश) का सेटअप मिलने तक। तब तक सिर्फ़ स्टेप 1-3 जाँचे जा सकते हैं (भेजने वालों की सूची, कतार की स्थिति)। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **प्लेसमेंट** खोलें और **प्लेसमेंट डालें** का बटन दबाएँ। क्लाइंट DEMO-C1, रूट Mumbai-Pune, 1 गाड़ी भरें। | फ़ॉर्म जानकारी ले लेता है। | | |
| 2 | रिव्यू स्टेप पर जाएँ (**यह प्लेसमेंट किसे जाएगा**)। | कुछ भेजने से पहले उन ब्रोकरों की सूची दिखती है जिन्हें रिक्वायरमेंट जाएगी। DEMO-V1 सूची में है। | | |
| 3 | पक्का करके भेजें। घड़ी का समय नोट करें। | प्लेसमेंट बन जाता है और उसकी स्थिति दिखती है। मैसेज "जाने की कतार में" दिखते हैं। | | |
| 4 | टेस्ट फ़ोन पर पार्टनर ऐप का अलर्ट देखें। आने का समय नोट करें। | पहला अलर्ट स्टेप 3 के 10 सेकंड के अंदर आता है। | | |
| 5 | वेब पोर्टल में प्लेसमेंट खोलें और भेजे गए लोगों की सूची देखें। | DEMO-V1 के आगे डिलीवरी की स्थिति (भेजा, पहुँचा या पढ़ा) और समय दिखता है। | | |
| 6 | फ़ोन पर अलर्ट पर टैप करें। | पार्टनर ऐप वही रिक्वायरमेंट खोलता है। | | |

---

### UAT-M8-02 — Notification inbox matches on web and mobile (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal and Team mobile app |
| Test data | The seeded Mumbai notifications (task and escalation alerts for PLC-DEMO-001). If the inbox is empty, first post a placement as in UAT-M8-01 so alerts are created. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | On the web portal, click the bell at the top of the screen. | The list of notifications opens; the bell shows the number of unread ones. | | |
| 2 | Click **See all notifications**. Note the first 5 titles and which are marked **New**. | The **Notifications** page opens with the newest first. | | |
| 3 | Open the Team mobile app with the same login and open **Notifications**. | The same items appear with the same titles, in the same order. | | |
| 4 | On the web, click one item that points to a placement or task. | The right placement or task opens. | | |
| 5 | On the mobile, tap an item. | The correct screen opens (requirement, task or approval). | | |
| 6 | Click **Mark all as read** on the web. Then refresh the mobile list. | Web shows "All notifications marked as read." The mobile list shows no new items and the bell count is zero on both. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल और टीम मोबाइल ऐप |
| टेस्ट डेटा | Mumbai की पहले से भरी सूचनाएँ (PLC-DEMO-001 के टास्क और एस्केलेशन अलर्ट)। इनबॉक्स खाली हो तो पहले UAT-M8-01 की तरह एक प्लेसमेंट भेजें ताकि अलर्ट बनें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | वेब पोर्टल में ऊपर घंटी पर क्लिक करें। | सूचनाओं की सूची खुलती है; घंटी पर बिना देखी सूचनाओं की गिनती दिखती है। | | |
| 2 | **सभी सूचनाएँ देखें** पर क्लिक करें। पहले 5 शीर्षक और कौन-सी **नई** हैं, नोट करें। | **सूचनाएँ** पेज खुलता है, सबसे नई सबसे ऊपर। | | |
| 3 | उसी लॉगिन से टीम मोबाइल ऐप खोलें और **सूचनाएँ** खोलें। | वही सूचनाएँ, वही शीर्षक और वही क्रम दिखता है। | | |
| 4 | वेब पर किसी ऐसी सूचना पर क्लिक करें जो प्लेसमेंट या टास्क की है। | सही प्लेसमेंट या टास्क खुलता है। | | |
| 5 | मोबाइल पर एक सूचना पर टैप करें। | सही स्क्रीन खुलती है (रिक्वायरमेंट, टास्क या मंज़ूरी)। | | |
| 6 | वेब पर **सब देख लिया** दबाएँ। फिर मोबाइल की सूची रीफ्रेश करें। | वेब पर "सभी सूचनाएँ देख ली गईं।" दिखता है। मोबाइल में कोई नई सूचना नहीं और दोनों जगह घंटी की गिनती शून्य। | | |

---

### UAT-M8-03 — Message cost report by branch, channel and month (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator (admin), web portal |
| Test data | Messages already sent from the Mumbai branch during testing. If nothing was sent this month, the report shows an empty message. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the administrator. Open **Broker network**, then **Communication**, then **Message cost**. | The **Message cost** page opens. | | |
| 2 | Look at the summary tiles at the top. | **Messages**, **Billable**, **Cost**, **GST** and **Total with GST** are shown for the chosen months. | | |
| 3 | Open **Cost by branch and channel**. | Each branch has a line per channel (WhatsApp, SMS, Email). Messages with no branch are under **No branch**. | | |
| 4 | Open **Cost by month**. Change the **Months** choice. | One row or bar per month; the figures change with the choice. | | |
| 5 | Add up the branch figures for one month and compare with the total. | The branch figures add up to the total. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर (admin), वेब पोर्टल |
| टेस्ट डेटा | टेस्टिंग के दौरान Mumbai ब्रांच से भेजे गए मैसेज। इस महीने कुछ नहीं भेजा हो तो रिपोर्ट में खाली संदेश दिखेगा। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से लॉगिन करें। **ब्रोकर नेटवर्क**, फिर **संवाद (मैसेज)**, फिर **मैसेज का खर्च** खोलें। | **मैसेज का खर्च** पेज खुलता है। | | |
| 2 | ऊपर के सारांश टाइल देखें। | चुने गए महीनों के लिए **मैसेज**, **बिल वाले**, **खर्च**, **GST** और **GST सहित कुल** दिखते हैं। | | |
| 3 | **ब्रांच और चैनल के हिसाब से खर्च** खोलें। | हर ब्रांच के आगे हर चैनल (व्हाट्सऐप, एसएमएस, ईमेल) की एक लाइन। जिन मैसेज की ब्रांच नहीं है वे **कोई ब्रांच नहीं** में हैं। | | |
| 4 | **महीने के हिसाब से खर्च** खोलें। **महीने** का चुनाव बदलें। | हर महीने की एक लाइन या बार; चुनाव बदलने पर आँकड़े बदलते हैं। | | |
| 5 | एक महीने की ब्रांच-वार रकम जोड़कर कुल से मिलाएँ। | ब्रांच की रकम का जोड़ कुल के बराबर है। | | |

---

### UAT-M8-04 — SMS fallback when WhatsApp fails on a critical alert (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | System Administrator (admin) and Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: an urgent requirement and a broker whose WhatsApp number will fail (for example a switched-off or invalid number). |
| Status | Blocked until ATOL completes WhatsApp go-live and SMS sender approval. Once unblocked, check that exactly one SMS is sent after the retries and that its cost appears in **Message cost**. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Post an urgent requirement to the broker with the failing number. | The WhatsApp message fails and is retried a few times. | | |
| 2 | Open the placement **Recipients** list. | After the retries the broker shows the SMS route, once only. If SMS also fails, the broker shows **Not reached**. | | |
| 3 | As the administrator, open **Message cost** for this month. | The SMS appears as one billable message with its cost; no second SMS for the same alert. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर (admin) और ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: एक अर्जेंट रिक्वायरमेंट और ऐसा ब्रोकर जिसका WhatsApp नंबर फेल होगा (जैसे बंद या गलत नंबर)। |
| स्थिति | ब्लॉक — ATOL से WhatsApp चालू होने और SMS भेजने वाले नाम की मंज़ूरी मिलने तक। मिलने के बाद जाँचें कि कोशिशों के बाद ठीक एक SMS गया और उसका खर्च **मैसेज का खर्च** में दिखता है। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | फेल होने वाले नंबर के ब्रोकर को अर्जेंट रिक्वायरमेंट भेजें। | WhatsApp मैसेज फेल होता है और कुछ बार दोबारा कोशिश होती है। | | |
| 2 | प्लेसमेंट की भेजे गए लोगों की सूची देखें। | कोशिशों के बाद ब्रोकर के आगे SMS का रास्ता सिर्फ़ एक बार दिखता है। SMS भी फेल हो तो **Not reached** (पहुँचा नहीं) दिखता है। | | |
| 3 | एडमिन से इस महीने का **मैसेज का खर्च** खोलें। | SMS एक बिल वाले मैसेज की तरह खर्च के साथ दिखता है; एक ही अलर्ट के लिए दूसरा SMS नहीं। | | |

---

### UAT-M8-05 — Desktop alert while the window is minimised (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), desktop app (Windows) and a second browser for the sender |
| Test data | Desktop app installer from the coordinator. A second user (bm.mumbai) to trigger an alert, for example by reassigning a task to the executive. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in to the desktop app as the executive. Open the bell menu, then **Notification settings**, and check **Desktop alerts**. | It says alerts appear as Windows pop-ups from the ATOL desktop app, and desktop alerts are on. | | |
| 2 | Minimise the desktop app window. | The app goes to the taskbar. | | |
| 3 | As the Branch Manager in a browser, open **Escalations**, then **Tasks**, and reassign a task to the executive (**Reassign**). | The executive gets a new notification. | | |
| 4 | Look at the Windows screen. | A Windows pop-up with the alert title appears. | | |
| 5 | Click the pop-up. | The desktop app comes to the front and opens that item. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), डेस्कटॉप ऐप (Windows) और भेजने वाले के लिए दूसरा ब्राउज़र |
| टेस्ट डेटा | कोऑर्डिनेटर से डेस्कटॉप ऐप का इंस्टॉलर। अलर्ट बनाने के लिए दूसरा यूज़र (bm.mumbai), जैसे एक्ज़ीक्यूटिव को टास्क देना। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | डेस्कटॉप ऐप में एक्ज़ीक्यूटिव से लॉगिन करें। **सूचना की सेटिंग** खोलें और **डेस्कटॉप अलर्ट** देखें। | लिखा है कि अलर्ट ATOL डेस्कटॉप ऐप से Windows पॉप-अप की तरह आएँगे, और डेस्कटॉप अलर्ट चालू है। | | |
| 2 | डेस्कटॉप ऐप की विंडो छोटी (minimise) करें। | ऐप टास्कबार में चला जाता है। | | |
| 3 | ब्रांच मैनेजर से ब्राउज़र में **एस्केलेशन**, फिर **Tasks** (टास्क) खोलें और एक टास्क एक्ज़ीक्यूटिव को दें (**किसी और को दें**)। | एक्ज़ीक्यूटिव को नई सूचना मिलती है। | | |
| 4 | Windows की स्क्रीन देखें। | अलर्ट के शीर्षक के साथ Windows पॉप-अप आता है। | | |
| 5 | पॉप-अप पर क्लिक करें। | डेस्कटॉप ऐप सामने आता है और वही आइटम खुलता है। | | |
