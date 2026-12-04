# UAT M17 - WhatsApp centre / UAT M17 - WhatsApp सेंटर

**English:** These scripts check how ATOL talks to brokers on WhatsApp: the approved message sent for a requirement, the one-tap quote form inside WhatsApp, the shared inbox, replies after the 24-hour window, brokers who opted out, and assigning a chat to an executive. Most of them need ATOL's WhatsApp business number to be live. Test logins are in [README](README.md).

**हिन्दी:** ये स्क्रिप्ट जाँचती हैं कि ATOL ब्रोकरों से WhatsApp पर कैसे बात करता है: रिक्वायरमेंट पर जाने वाला मंज़ूर मैसेज, WhatsApp के अंदर एक-टैप वाला कोटेशन फ़ॉर्म, साझा इनबॉक्स, 24 घंटे बाद जवाब, जिन ब्रोकरों ने सहमति वापस ली, और चैट किसी एक्ज़ीक्यूटिव को सौंपना। ज़्यादातर के लिए ATOL का WhatsApp बिज़नेस नंबर चालू होना ज़रूरी है। लॉगिन की जानकारी [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M17-01 | Requirement goes to a broker with consent as an approved message | P1 | Blocked until WhatsApp business number is live and templates are approved |
| UAT-M17-02 | One-tap quote form in WhatsApp creates a quote | P1 | Blocked until WhatsApp business number is live |
| UAT-M17-03 | Reply outside 24 hours allows only an approved template | P1 | Blocked until WhatsApp is live and at least one template is approved (screen checks can be done now) |
| UAT-M17-04 | Broker who opted out is skipped and logged | P1 | Blocked until WhatsApp business number is live (consent check can be done now) |
| UAT-M17-05 | Message with a wrong security signature is rejected | P1 | Blocked until WhatsApp business number is live (technical check by delivery team) |
| UAT-M17-06 | Assign a conversation to an executive and link it to a requirement | P2 | Ready |

---

### UAT-M17-01 — Requirement goes to a broker with consent as an approved message (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal; broker DEMO-V1 on a real phone with WhatsApp |
| Test data | Client DEMO-C1, route Mumbai-Pune, broker DEMO-V1 (Demo Transport Co, mobile 98765 43210) with WhatsApp consent ON. Coordinator to prepare: the broker's phone number must be a real WhatsApp number held by a tester, and the requirement message must be approved in both English and Hindi. |
| Status | Blocked until ATOL's WhatsApp business number is live and the requirement message templates are approved by WhatsApp. Until then, steps 1-3 and 6 can be checked. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Broker network > Vendors**, open DEMO-V1 and check **WhatsApp consent**. | It shows **WhatsApp allowed**. | | |
| 2 | Open **Placements**, post a placement for DEMO-C1, Mumbai-Pune, 1 vehicle. Go to the step **Who gets this placement**. | The list of brokers is shown before sending. DEMO-V1 is in it. | | |
| 3 | Confirm and send. Note the time. | The placement is created. DEMO-V1's message shows **Queued**. | | |
| 4 | On the tester's phone, open WhatsApp. | A message arrives from ATOL's business number in the broker's language (Hindi for DEMO-V1) with the route and vehicle details. | | |
| 5 | Back on the web portal, open **Broker network > Communication > Message log and cost**, tab **Delivery log**. | The message to DEMO-V1 moves through **Sent**, **Delivered** and **Read** as the phone receives and opens it. | | |
| 6 | Open the message in the log and check what it says. | The message has no client rate, margin or outstanding amount. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल; ब्रोकर DEMO-V1 असली फ़ोन पर WhatsApp के साथ |
| टेस्ट डेटा | क्लाइंट DEMO-C1, रूट Mumbai-Pune, ब्रोकर DEMO-V1 (Demo Transport Co, मोबाइल 98765 43210), WhatsApp सहमति चालू। कोऑर्डिनेटर तैयार करें: ब्रोकर का नंबर किसी टेस्टर का असली WhatsApp नंबर हो, और रिक्वायरमेंट का मैसेज अंग्रेज़ी और हिन्दी दोनों में मंज़ूर हो। |
| स्थिति | ब्लॉक — ATOL का WhatsApp बिज़नेस नंबर चालू होने और रिक्वायरमेंट के मैसेज WhatsApp से मंज़ूर होने तक। तब तक स्टेप 1-3 और 6 जाँचे जा सकते हैं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **ब्रोकर नेटवर्क > वेंडर** खोलें, DEMO-V1 खोलें और **WhatsApp की सहमति** देखें। | **WhatsApp की अनुमति है** दिखता है। | | |
| 2 | **प्लेसमेंट** खोलें, DEMO-C1, Mumbai-Pune, 1 गाड़ी का प्लेसमेंट भेजें। **Who gets this placement** वाले स्टेप तक जाएँ (किसे प्लेसमेंट जाएगा)। | भेजने से पहले ब्रोकरों की सूची दिखती है। DEMO-V1 उसमें है। | | |
| 3 | पक्का करके भेजें। समय नोट करें। | प्लेसमेंट बन जाता है। DEMO-V1 का मैसेज **कतार में** दिखता है। | | |
| 4 | टेस्टर के फ़ोन पर WhatsApp खोलें। | ATOL के बिज़नेस नंबर से ब्रोकर की भाषा (DEMO-V1 के लिए हिन्दी) में मैसेज आता है, जिसमें रूट और गाड़ी की जानकारी है। | | |
| 5 | वेब पोर्टल पर **ब्रोकर नेटवर्क > संवाद (मैसेज) > संदेश लॉग और खर्च** खोलें, टैब **भेजे गए संदेश**। | फ़ोन पर मैसेज पहुँचने और खोलने के साथ स्थिति **भेजा**, **पहुँच गया**, **देख लिया** में बदलती है। | | |
| 6 | लॉग में मैसेज खोलकर पढ़ें। | मैसेज में क्लाइंट रेट, मार्जिन या बकाया रकम नहीं है। | | |

---

### UAT-M17-02 — One-tap quote form in WhatsApp creates a quote (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Broker (DEMO-V1) in WhatsApp; Operations Executive (exec.mumbai), web portal |
| Test data | Placement from UAT-M17-01 (Mumbai-Pune, 2 vehicles), broker DEMO-V1 with a real WhatsApp phone. Coordinator to prepare: the quote form must be set up and switched on by the delivery team. |
| Status | Blocked until ATOL's WhatsApp business number is live and the in-WhatsApp quote form is switched on. Nothing can be checked before that. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | On the broker's phone, open the requirement message and tap the button to give a quote. | A short form opens inside WhatsApp with the route, vehicle and deadline. | | |
| 2 | Enter a rate that is clearly wrong, for example 5. Tap Submit. | The form refuses the rate and asks for a valid one. | | |
| 3 | Enter a valid rate (for example 25000), quantity 2, "available now". Tap Submit. | The form confirms the quote was received. | | |
| 4 | As the Operations Executive, open **Placements**, open the placement and the **Quotes** tab. | DEMO-V1's quote is listed with the rate and quantity, within a few seconds. | | |
| 5 | Check the source of that quote. | Source shows **WhatsApp form**. The quote also appears in the broker's own conversation as a form reply. | | |
| 6 | Forward the same message to another phone and try the button there. | It is refused. Only the broker the message was sent to can quote. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रोकर (DEMO-V1) WhatsApp में; ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | UAT-M17-01 वाला प्लेसमेंट (Mumbai-Pune, 2 गाड़ी), ब्रोकर DEMO-V1 असली WhatsApp फ़ोन के साथ। कोऑर्डिनेटर तैयार करें: WhatsApp के अंदर का कोटेशन फ़ॉर्म डिलीवरी टीम से सेट और चालू करवा लें। |
| स्थिति | ब्लॉक — ATOL का WhatsApp बिज़नेस नंबर चालू होने और WhatsApp के अंदर का कोटेशन फ़ॉर्म चालू होने तक। उससे पहले कुछ जाँचा नहीं जा सकता। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रोकर के फ़ोन पर रिक्वायरमेंट का मैसेज खोलें और कोटेशन देने का बटन दबाएँ। | WhatsApp के अंदर एक छोटा फ़ॉर्म खुलता है, जिसमें रूट, गाड़ी और आख़िरी समय है। | | |
| 2 | साफ़ गलत रेट भरें, जैसे 5, और Submit दबाएँ। | फ़ॉर्म रेट नहीं लेता और सही रेट माँगता है। | | |
| 3 | सही रेट (जैसे 25000), संख्या 2, "अभी उपलब्ध" भरें और Submit दबाएँ। | फ़ॉर्म बताता है कि कोटेशन मिल गया। | | |
| 4 | ऑपरेशंस एक्ज़ीक्यूटिव से **प्लेसमेंट** खोलें, प्लेसमेंट खोलें और टैब **कोटेशन** देखें। | कुछ ही सेकंड में DEMO-V1 का कोटेशन रेट और संख्या के साथ दिखता है। | | |
| 5 | उस कोटेशन का स्रोत देखें। | स्रोत **WhatsApp फ़ॉर्म** दिखता है। कोटेशन ब्रोकर की बातचीत में भी फॉर्म के जवाब के रूप में दिखता है। | | |
| 6 | वही मैसेज किसी दूसरे फ़ोन पर फ़ॉरवर्ड करके वहाँ बटन आज़माएँ। | मना कर दिया जाता है। सिर्फ़ वही ब्रोकर कोटेशन दे सकता है जिसे मैसेज भेजा गया था। | | |

---

### UAT-M17-03 — Reply outside 24 hours allows only an approved template (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Demo conversations in the WhatsApp inbox: the broker chat whose last message is "गाड़ी कल मिलेगी" (about 30 hours old, so the 24-hour window is closed) and the open chat "Bhai Mumbai Delhi 32 ft ka rate 45000 lagega" (inside the window). Coordinator to prepare: at least one message template approved by WhatsApp (the demo templates are drafts until approved). |
| Status | Blocked until WhatsApp is live and at least one template is approved. Steps 1-4 can be checked now; step 5 needs a live number. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Broker network > Communication > WhatsApp inbox**. | The inbox lists the demo conversations. If WhatsApp is not connected, a banner says **WhatsApp is not connected yet** but saved chats are still readable. | | |
| 2 | Open the chat whose last message is 30 hours old. | The chat shows **24 h window closed** and the note that only an approved template can be sent now. | | |
| 3 | Look at the reply box. | Free typing is not offered. The **Send template** button is offered instead. | | |
| 4 | Click **Send template**. | The window **Send an approved template** opens. Only approved templates are listed; if none is approved it says **No templates are available yet**. | | |
| 5 | Choose an approved template, fill every value, check the **Preview** and click **Send template**. | The message **Template message queued.** shows, and the template appears in the chat. | | |
| 6 | Open the chat that has a recent broker message (inside the window). | It shows **Can reply** and you can type a free reply and click **Send**. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | WhatsApp इनबॉक्स की डेमो बातचीत: वह ब्रोकर चैट जिसका आख़िरी मैसेज "गाड़ी कल मिलेगी" है (करीब 30 घंटे पुराना, यानी 24 घंटे की अवधि खत्म) और खुली चैट "Bhai Mumbai Delhi 32 ft ka rate 45000 lagega" (अवधि के अंदर)। कोऑर्डिनेटर तैयार करें: WhatsApp से मंज़ूर कम से कम एक टेम्पलेट (डेमो टेम्पलेट मंज़ूरी तक ड्राफ्ट रहते हैं)। |
| स्थिति | ब्लॉक — WhatsApp चालू होने और कम से कम एक टेम्पलेट मंज़ूर होने तक। स्टेप 1-4 अभी जाँचे जा सकते हैं; स्टेप 5 के लिए चालू नंबर चाहिए। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **ब्रोकर नेटवर्क > संवाद (मैसेज) > WhatsApp इनबॉक्स** खोलें। | इनबॉक्स में डेमो बातचीत दिखती है। WhatsApp जुड़ा न हो तो **WhatsApp अभी जुड़ा नहीं है** का बैनर दिखता है, पर सेव की हुई चैट पढ़ी जा सकती है। | | |
| 2 | वह चैट खोलें जिसका आख़िरी मैसेज 30 घंटे पुराना है। | चैट में **24 घंटे की अवधि खत्म** दिखता है और बताया जाता है कि अब सिर्फ़ मंज़ूर टेम्पलेट भेजा जा सकता है। | | |
| 3 | जवाब वाला बॉक्स देखें। | सीधे लिखने का विकल्प नहीं है। उसकी जगह **टेम्पलेट भेजें** बटन है। | | |
| 4 | **टेम्पलेट भेजें** दबाएँ। | **मंज़ूर टेम्पलेट भेजें** वाली विंडो खुलती है। सिर्फ़ मंज़ूर टेम्पलेट दिखते हैं; कोई मंज़ूर न हो तो **अभी कोई टेम्पलेट नहीं है** लिखा आता है। | | |
| 5 | कोई मंज़ूर टेम्पलेट चुनें, सभी जगह भरें, **पहले से देखें** में जाँचें और **टेम्पलेट भेजें** दबाएँ। | **टेम्पलेट संदेश भेजने के लिए लगा दिया गया।** दिखता है और टेम्पलेट चैट में आ जाता है। | | |
| 6 | वह चैट खोलें जिसमें ब्रोकर का ताज़ा मैसेज है (अवधि के अंदर)। | **जवाब दे सकते हैं** दिखता है और आप सीधे लिखकर **भेजें** दबा सकते हैं। | | |

---

### UAT-M17-04 — Broker who opted out is skipped and logged (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: one broker with WhatsApp consent switched OFF (edit a test broker in **Broker network > Vendors**, or ask the delivery team), mapped to Mumbai-Pune. DEMO-V1 stays with consent ON for comparison. |
| Status | Blocked until ATOL's WhatsApp business number is live. The consent flag and the vendor-finder warning (steps 1-2) can be checked now. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Broker network > Vendors**, open the opted-out test broker. | It shows **No WhatsApp consent**. | | |
| 2 | Open **Reports > Vendor finder**, choose Mumbai-Pune and find that broker. | The WhatsApp button is not available and says **Has not agreed to WhatsApp**. The phone call option is still there. | | |
| 3 | Post a placement for Mumbai-Pune and go to **Who gets this placement**. | The opted-out broker is marked as not reachable on WhatsApp (phone only). DEMO-V1 is a normal recipient. | | |
| 4 | Confirm and send. | The placement is created. | | |
| 5 | Open **Message log and cost**, tab **Delivery log**, and look for the opted-out broker. | No WhatsApp message went to that broker. The entry shows **Suppressed (quiet hours or opt-out)** with the reason, and DEMO-V1's message shows as sent. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: एक ब्रोकर जिसकी WhatsApp सहमति बंद हो (**ब्रोकर नेटवर्क > वेंडर** में टेस्ट ब्रोकर बदलें, या डिलीवरी टीम से कहें), जो Mumbai-Pune से जुड़ा हो। तुलना के लिए DEMO-V1 की सहमति चालू रहे। |
| स्थिति | ब्लॉक — ATOL का WhatsApp बिज़नेस नंबर चालू होने तक। सहमति का निशान और वेंडर खोजें की चेतावनी (स्टेप 1-2) अभी जाँची जा सकती है। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **ब्रोकर नेटवर्क > वेंडर** खोलें, सहमति बंद वाला टेस्ट ब्रोकर खोलें। | **WhatsApp की सहमति नहीं** दिखता है। | | |
| 2 | **रिपोर्ट > वेंडर खोजें** खोलें, Mumbai-Pune चुनें और उस ब्रोकर को ढूँढें। | WhatsApp बटन नहीं चलता और **व्हाट्सऐप पर संदेश की सहमति नहीं** लिखा है। फ़ोन कॉल का विकल्प रहता है। | | |
| 3 | Mumbai-Pune का प्लेसमेंट बनाएँ और **किसे प्लेसमेंट जाएगा** वाले स्टेप पर जाएँ। | सहमति बंद वाला ब्रोकर "सिर्फ़ फ़ोन" के रूप में चिह्नित है। DEMO-V1 सामान्य प्राप्तकर्ता है। | | |
| 4 | पक्का करके भेजें। | प्लेसमेंट बन जाता है। | | |
| 5 | **संदेश लॉग और खर्च** खोलें, टैब **भेजे गए संदेश**, और सहमति बंद वाले ब्रोकर को देखें। | उस ब्रोकर को WhatsApp मैसेज नहीं गया। प्रविष्टि में कारण के साथ **रोका गया** दिखता है, और DEMO-V1 का मैसेज भेजा हुआ दिखता है। | | |

---

### UAT-M17-05 — Message with a wrong security signature is rejected (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Delivery team (technical check); Administrator (admin) confirms on web portal |
| Test data | Technical check: done by the delivery team with a test message that carries a wrong signature. Coordinator to confirm the result. |
| Status | Blocked until ATOL's WhatsApp business number is live. This is a technical check; business users only confirm what they see. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Note the number of conversations and messages in **WhatsApp inbox**. | Counts noted. | | |
| 2 | Ask the delivery team to send a test incoming message that has a wrong security signature. | The delivery team reports that the message was refused. | | |
| 3 | Refresh **WhatsApp inbox**. | No new conversation or message appears. | | |
| 4 | Ask the delivery team to send the same test message with the correct signature. | The message appears in the inbox. | | |
| 5 | Sign in as the Administrator and open **Administration > Audit log**; look for the refused message. | The refusal is recorded. If it is not visible here, the delivery team shows the record. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | डिलीवरी टीम (तकनीकी जाँच); एडमिन (admin) वेब पोर्टल पर पुष्टि करता है |
| टेस्ट डेटा | तकनीकी जाँच: डिलीवरी टीम गलत सिग्नेचर वाला टेस्ट मैसेज भेजकर करती है। कोऑर्डिनेटर नतीजे की पुष्टि करें। |
| स्थिति | ब्लॉक — ATOL का WhatsApp बिज़नेस नंबर चालू होने तक। यह तकनीकी जाँच है; बिज़नेस यूज़र सिर्फ़ वही पुष्टि करते हैं जो उन्हें स्क्रीन पर दिखता है। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **WhatsApp इनबॉक्स** में बातचीत और मैसेज की गिनती नोट करें। | गिनती नोट हो गई। | | |
| 2 | डिलीवरी टीम से कहें कि गलत सिक्योरिटी सिग्नेचर वाला आने वाला टेस्ट मैसेज भेजे। | डिलीवरी टीम बताती है कि मैसेज मना कर दिया गया। | | |
| 3 | **WhatsApp इनबॉक्स** रीफ्रेश करें। | कोई नई बातचीत या मैसेज नहीं दिखता। | | |
| 4 | डिलीवरी टीम से वही टेस्ट मैसेज सही सिग्नेचर के साथ भिजवाएँ। | मैसेज इनबॉक्स में दिखता है। | | |
| 5 | एडमिन से लॉगिन करके **एडमिन > ऑडिट लॉग** खोलें और मना किए गए मैसेज की प्रविष्टि देखें। | मना किए जाने का रिकॉर्ड मिलता है। यहाँ न दिखे तो डिलीवरी टीम रिकॉर्ड दिखाए। | | |

---

### UAT-M17-06 — Assign a conversation to an executive and link it to a requirement (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch Manager (bm.mumbai), web portal; Operations Executive (exec.mumbai) to confirm |
| Test data | Demo chat from the unknown number 919000000099 ("Hello, do you have a 20 ft container for Pune?", not assigned, 2 unread). Placement PLC-DEMO-001 or enquiry ENQ-DEMO-001; broker DEMO-V1. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Branch Manager. Open **Broker network > Communication > WhatsApp inbox** and open the chat from the unknown number (filter **Unread** helps). | The chat opens and shows **Unassigned**. | | |
| 2 | Click **Assign**, search for the Operations Executive and click **Assign** again. | **Conversation assigned.** shows and the **Owner** is the executive. | | |
| 3 | Click **Link**, choose the vendor DEMO-V1 and the requirement PLC-DEMO-001, and save. | **Links saved.** shows. The chat shows **Linked to** the vendor and the requirement. | | |
| 4 | Sign out. Sign in as the Operations Executive (exec.mumbai), open the **WhatsApp inbox** filter **Mine**. | The chat is in the list. Opening it shows the same owner and links. | | |
| 5 | Open placement PLC-DEMO-001 and look for the linked conversation. | The conversation is visible from the requirement as well. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल; पुष्टि के लिए ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) |
| टेस्ट डेटा | अनजान नंबर 919000000099 की डेमो चैट ("Hello, do you have a 20 ft container for Pune?", किसी को सौंपी नहीं गई, 2 बिना देखे)। प्लेसमेंट PLC-DEMO-001 या इन्क्वायरी ENQ-DEMO-001; ब्रोकर DEMO-V1। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से लॉगिन करें। **ब्रोकर नेटवर्क > संवाद (मैसेज) > WhatsApp इनबॉक्स** खोलें और अनजान नंबर वाली चैट खोलें (**बिना देखे** फ़िल्टर से मिल जाएगी)। | चैट खुलती है और **किसी को नहीं दिया** दिखता है। | | |
| 2 | **किसी को दें** दबाएँ, ऑपरेशंस एक्ज़ीक्यूटिव का नाम खोजें और **सौंपें** दबाएँ। | **बातचीत सौंप दी गई।** दिखता है और **ज़िम्मेदार** में एक्ज़ीक्यूटिव का नाम आता है। | | |
| 3 | **जोड़ें** दबाएँ, वेंडर DEMO-V1 और ज़रूरत PLC-DEMO-001 चुनकर सेव करें। | **जुड़ाव सेव हो गया।** दिखता है। चैट में वेंडर और ज़रूरत का **से जुड़ा है** दिखता है। | | |
| 4 | लॉग आउट करें। ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) से लॉगिन करके **WhatsApp इनबॉक्स** में फ़िल्टर **मेरे** चुनें। | चैट सूची में है। खोलने पर वही ज़िम्मेदार और जुड़ाव दिखते हैं। | | |
| 5 | प्लेसमेंट PLC-DEMO-001 खोलकर जुड़ी हुई बातचीत देखें। | बातचीत ज़रूरत वाली स्क्रीन से भी दिखती है। | | |
