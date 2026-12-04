# UAT M15 - Legacy software link (Phase 3) | पुराने सॉफ़्टवेयर से जुड़ाव (फ़ेज़ 3)

This file covers the link with ATOL's existing software: the placement token, data sync and the read-only client outstanding display, watched on Administration > Legacy integration. Test logins and how to record results are in [README.md](README.md).

All six scripts are Blocked in round 1: the link is switched off until ATOL confirms how its existing software connects (API or file exchange) and provides a test copy of that software. The screens can be looked at, and the scripts can be rehearsed against the delivery team's practice (simulated) legacy system if the coordinator arranges it.

इस फ़ाइल में ATOL के मौजूदा सॉफ़्टवेयर से जुड़ाव के टेस्ट हैं: प्लेसमेंट टोकन, डेटा सिंक और सिर्फ़ देखने वाला क्लाइंट बकाया, जो एडमिन > लेगेसी इंटीग्रेशन में दिखता है। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है।

पहले राउंड में ये सभी छह स्क्रिप्ट ब्लॉक हैं: जब तक ATOL यह पक्का नहीं करता कि उसका मौजूदा सॉफ़्टवेयर कैसे जुड़ेगा (API या फ़ाइल एक्सचेंज) और उसकी टेस्ट कॉपी नहीं देता, यह जुड़ाव बंद रहता है। स्क्रीन देखी जा सकती हैं, और कोऑर्डिनेटर चाहें तो डिलीवरी टीम के नकली (सिमुलेटेड) पुराने सिस्टम पर स्क्रिप्ट का अभ्यास हो सकता है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M15-01 | Placement token is issued | P3 | Blocked until ATOL's legacy software details and test copy are provided |
| UAT-M15-02 | Legacy entry with a valid token is accepted | P3 | Blocked (same reason) |
| UAT-M15-03 | Invalid or reused token is rejected and logged | P3 | Blocked (same reason) |
| UAT-M15-04 | Sync retries 3 times then alerts the administrator | P3 | Blocked (same reason) |
| UAT-M15-05 | File-based exchange round trip | P3 | Blocked (same reason) |
| UAT-M15-06 | Outstanding older than 24 hours is marked stale | P3 | Blocked (same reason) |

---

### UAT-M15-01 — Placement token is issued (P3)

| | |
|---|---|
| Priority | P3 |
| Role and app | Operations Executive (exec.mumbai@atol.local) to complete the placement; Administrator (admin@atol.local) to check. Web portal. |
| Test data | A confirmed placement with all vehicles confirmed, for example PLC-DEMO-001 (coordinator to confirm the vehicles), and the integration mode switched to "API" or "File exchange" by the delivery team. |
| Status | Blocked until ATOL's legacy software details and a test copy are provided (the link is "Off") |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the Administrator open Administration > Legacy integration. | The page opens. In round 1 it shows "The legacy integration is switched off". Once switched on, the mode shows "API" or "File exchange". | | |
| 2 | As the Operations Executive complete the placement (all vehicles confirmed and the trip done). | The placement shows as completed. | | |
| 3 | As the Administrator open the "Overview" tab. | "Tokens open" has gone up by one for each completed trip. | | |
| 4 | Open the "Token log" tab. | The new token is listed (only a hidden form of the token is shown). | | |

Difference to note: the catalogue says the token is issued when a placement is confirmed; the built behaviour issues it when the placement is completed, one token per confirmed trip. Test to the built behaviour and tell the coordinator if ATOL wants it at confirmation.

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P3 |
| भूमिका और ऐप | प्लेसमेंट पूरा करने के लिए ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local); जाँच के लिए एडमिनिस्ट्रेटर (admin@atol.local)। वेब पोर्टल। |
| टेस्ट डेटा | ऐसा प्लेसमेंट जिसकी सारी गाड़ियाँ कन्फर्म हों, जैसे PLC-DEMO-001 (गाड़ियाँ कन्फर्म करना कोऑर्डिनेटर देखें), और डिलीवरी टीम ने जुड़ाव का मोड "API" या "फ़ाइल एक्सचेंज" पर किया हो। |
| स्थिति | ब्लॉक — ATOL के पुराने सॉफ़्टवेयर की जानकारी और टेस्ट कॉपी मिलने तक (जुड़ाव "बंद" है) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिनिस्ट्रेटर से एडमिन > लेगेसी इंटीग्रेशन खोलें। | पेज खुलता है। पहले राउंड में "लेगेसी इंटीग्रेशन बंद है" दिखता है। चालू होने पर मोड "API" या "फ़ाइल एक्सचेंज" दिखता है। | | |
| 2 | ऑपरेशंस एक्ज़ीक्यूटिव से प्लेसमेंट पूरा करें (सारी गाड़ियाँ कन्फर्म और ट्रिप पूरी)। | प्लेसमेंट पूरा दिखता है। | | |
| 3 | एडमिनिस्ट्रेटर से "सारांश" टैब खोलें। | हर पूरी हुई ट्रिप पर "खुले टोकन" एक बढ़ गया है। | | |
| 4 | "टोकन लॉग" टैब खोलें। | नया टोकन सूची में है (टोकन का सिर्फ़ छिपा हुआ रूप दिखता है)। | | |

फ़र्क ध्यान दें: कैटलॉग में लिखा है कि प्लेसमेंट कन्फर्म होने पर टोकन बनता है; असल में यह प्लेसमेंट पूरा होने पर बनता है, हर कन्फर्म ट्रिप पर एक। असल व्यवहार के हिसाब से टेस्ट करें और अगर ATOL को कन्फर्म होते ही चाहिए तो कोऑर्डिनेटर को बताएँ।

---

### UAT-M15-02 — Legacy entry with a valid token is accepted (P3)

| | |
|---|---|
| Priority | P3 |
| Role and app | Administrator (admin@atol.local), web portal; the entry is made in ATOL's test legacy software |
| Test data | A token from UAT-M15-01; ATOL's test copy of the legacy software (not available yet). |
| Status | Blocked until ATOL's test copy of the legacy software is available |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | In the test legacy software, create the entry using the placement token from UAT-M15-01. | The legacy software accepts the entry. | | |
| 2 | In the portal open Administration > Legacy integration > "Token log". | A line with Call "Token use" and Result "Accepted" appears for that token. | | |
| 3 | On the "Overview" tab check the token counts. | "Tokens used" is up by one and "Tokens open" down by one. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P3 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल; एंट्री ATOL के टेस्ट पुराने सॉफ़्टवेयर में होगी |
| टेस्ट डेटा | UAT-M15-01 का टोकन; ATOL के पुराने सॉफ़्टवेयर की टेस्ट कॉपी (अभी उपलब्ध नहीं)। |
| स्थिति | ब्लॉक — ATOL के पुराने सॉफ़्टवेयर की टेस्ट कॉपी मिलने तक |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पुराने टेस्ट सॉफ़्टवेयर में UAT-M15-01 का प्लेसमेंट टोकन डालकर एंट्री बनाएँ। | पुराना सॉफ़्टवेयर एंट्री स्वीकार कर लेता है। | | |
| 2 | पोर्टल में एडमिन > लेगेसी इंटीग्रेशन > "टोकन लॉग" खोलें। | उस टोकन की एक लाइन दिखती है: कॉल "टोकन इस्तेमाल", नतीजा "स्वीकृत"। | | |
| 3 | "सारांश" टैब पर टोकन की गिनती देखें। | "इस्तेमाल हुए टोकन" एक बढ़ा और "खुले टोकन" एक घटा है। | | |

---

### UAT-M15-03 — Invalid or reused token is rejected and logged (P3)

| | |
|---|---|
| Priority | P3 |
| Role and app | Administrator (admin@atol.local), web portal; entries made in ATOL's test legacy software |
| Test data | The token already used in UAT-M15-02, and a made-up wrong token. |
| Status | Blocked until ATOL's test copy of the legacy software is available |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | In the test legacy software, create an entry with a wrong token (change one character). | The entry is refused. | | |
| 2 | Create another entry with the token already used in UAT-M15-02. | The entry is refused. | | |
| 3 | In the portal open "Token log" and tick "Rejected calls only". | Both attempts are listed with Result "Rejected" and a Reason such as "Mistyped token", "Unknown token" or "Already used". | | |
| 4 | Check "Rejected calls (24 h)" on the "Overview" tab. | The count has gone up by 2. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P3 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल; एंट्री ATOL के टेस्ट पुराने सॉफ़्टवेयर में |
| टेस्ट डेटा | UAT-M15-02 में इस्तेमाल हो चुका टोकन, और एक मनगढ़ंत गलत टोकन। |
| स्थिति | ब्लॉक — ATOL के पुराने सॉफ़्टवेयर की टेस्ट कॉपी मिलने तक |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पुराने टेस्ट सॉफ़्टवेयर में गलत टोकन (एक अक्षर बदलकर) से एंट्री बनाएँ। | एंट्री मना हो जाती है। | | |
| 2 | UAT-M15-02 में इस्तेमाल हो चुके टोकन से दूसरी एंट्री बनाएँ। | एंट्री मना हो जाती है। | | |
| 3 | पोर्टल में "टोकन लॉग" खोलकर "सिर्फ़ अस्वीकृत कॉल" चुनें। | दोनों कोशिशें नतीजा "अस्वीकृत" और कारण (जैसे "टोकन गलत लिखा गया", "अज्ञात टोकन" या "पहले ही इस्तेमाल हो चुका") के साथ दिखती हैं। | | |
| 4 | "सारांश" टैब पर "अस्वीकृत कॉल (24 घंटे)" देखें। | गिनती 2 बढ़ी है। | | |

---

### UAT-M15-04 — Sync retries 3 times then alerts the administrator (P3)

| | |
|---|---|
| Priority | P3 |
| Role and app | Administrator (admin@atol.local), web portal |
| Test data | ATOL's test legacy software; the delivery team breaks the connection during a run. |
| Status | Blocked until ATOL's test copy of the legacy software is available |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Ask the delivery team to start a sync and cut the connection to the test legacy software while it runs. | The run starts. | | |
| 2 | Open Administration > Legacy integration > "Sync log". | The run shows "Running", then "Waiting to retry" with a line like "1/3, next try ...". | | |
| 3 | Wait for the retries (a few minutes apart). Keep the connection cut. | After the third retry the run shows "Failed". | | |
| 4 | Open the bell / notifications as the Administrator. | An alert "Legacy sync failed" is present. | | |
| 5 | Restore the connection and click "Retry" on the failed line, then confirm "Run this sync again?". | "Retry started"; the run finishes as "Done". | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P3 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल |
| टेस्ट डेटा | ATOL का टेस्ट पुराना सॉफ़्टवेयर; डिलीवरी टीम रन के बीच कनेक्शन तोड़ेगी। |
| स्थिति | ब्लॉक — ATOL के पुराने सॉफ़्टवेयर की टेस्ट कॉपी मिलने तक |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | डिलीवरी टीम से कहें कि सिंक शुरू करे और चलते समय टेस्ट पुराने सॉफ़्टवेयर से कनेक्शन काट दे। | रन शुरू होता है। | | |
| 2 | एडमिन > लेगेसी इंटीग्रेशन > "सिंक लॉग" खोलें। | रन "चल रहा है" और फिर "दोबारा कोशिश का इंतज़ार" दिखाता है, साथ में "1/3, अगली कोशिश ..." जैसी लाइन। | | |
| 3 | कनेक्शन कटा रखकर दोबारा कोशिशों का इंतज़ार करें (कुछ मिनट के अंतर पर)। | तीसरी कोशिश के बाद रन "विफल" दिखता है। | | |
| 4 | एडमिनिस्ट्रेटर से सूचनाएँ (घंटी) खोलें। | "Legacy sync failed" वाली सूचना मौजूद है। | | |
| 5 | कनेक्शन वापस जोड़ें, विफल लाइन पर "दोबारा चलाएँ" दबाएँ और "यह सिंक फिर से चलाएँ?" पर पुष्टि करें। | "दोबारा कोशिश शुरू हुई"; रन "पूरा" हो जाता है। | | |

---

### UAT-M15-05 — File-based exchange round trip (P3)

| | |
|---|---|
| Priority | P3 |
| Role and app | Administrator (admin@atol.local), web portal; files handled by the delivery team |
| Test data | A small exchange file prepared by the coordinator with the delivery team (a few clients with outstanding amounts, plus one deliberately wrong row). Mode must be "File exchange". |
| Status | Blocked until ATOL decides on file exchange and supplies the file format and sample file |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Check Administration > Legacy integration shows Mode "File exchange". | Mode is shown correctly. | | |
| 2 | Ask the delivery team to place the sample file in the exchange location. | The file is picked up. | | |
| 3 | Open the "Sync log" tab. | A run started by "File drop" appears with "n ok, 1 failed of n+1" and status "Partly done". | | |
| 4 | Click "Details" on that run. | The wrong row is listed with the reason. The good rows were loaded. | | |
| 5 | Open the "Outstanding" tab and search for a client from the file. | The outstanding amount and "As of" time match the file. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P3 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल; फ़ाइलें डिलीवरी टीम संभालेगी |
| टेस्ट डेटा | कोऑर्डिनेटर और डिलीवरी टीम की बनाई छोटी एक्सचेंज फ़ाइल (कुछ क्लाइंट और उनका बकाया, और जानबूझकर एक गलत पंक्ति)। मोड "फ़ाइल एक्सचेंज" होना चाहिए। |
| स्थिति | ब्लॉक — ATOL के फ़ाइल एक्सचेंज तय करने और फ़ाइल का रूप तथा नमूना फ़ाइल देने तक |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > लेगेसी इंटीग्रेशन में मोड "फ़ाइल एक्सचेंज" देखें। | मोड सही दिखता है। | | |
| 2 | डिलीवरी टीम से नमूना फ़ाइल एक्सचेंज की जगह पर रखवाएँ। | फ़ाइल उठा ली जाती है। | | |
| 3 | "सिंक लॉग" टैब खोलें। | "फ़ाइल ड्रॉप" से शुरू हुआ एक रन दिखता है: "n ठीक, 1 विफल", स्थिति "आंशिक रूप से पूरा"। | | |
| 4 | उस रन पर "ब्योरा" दबाएँ। | गलत पंक्ति कारण के साथ दिखती है। सही पंक्तियाँ लोड हो चुकी हैं। | | |
| 5 | "बकाया" टैब खोलकर फ़ाइल वाला कोई क्लाइंट खोजें। | बकाया रकम और "की स्थिति" का समय फ़ाइल से मिलता है। | | |

---

### UAT-M15-06 — Outstanding older than 24 hours is marked stale (P3)

| | |
|---|---|
| Priority | P3 |
| Role and app | Administrator (admin@atol.local); a user who may see outstanding (Branch Manager bm.mumbai@atol.local). Web portal. |
| Test data | Client DEMO-C1 with an outstanding amount loaded by a sync (see UAT-M15-05); the delivery team ages the last good sync to more than 24 hours, or the coordinator waits a day. |
| Status | Blocked until ATOL's legacy software details and test data are provided |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Right after a good sync, open Administration > Legacy integration > "Outstanding" and find DEMO-C1. | The amount is shown with the "As of" time and no "Stale" mark. | | |
| 2 | After more than 24 hours with no good sync, open the same tab. | The row shows "Stale". A banner "Client outstanding is out of date" is shown. | | |
| 3 | Tick "Stale or missing only". | Only stale or missing clients are listed. | | |
| 4 | As the Branch Manager open the client DEMO-C1 where outstanding is shown. | The outstanding is shown read-only, with the stale flag. It cannot be edited. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P3 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local); बकाया देख सकने वाला यूज़र (ब्रांच मैनेजर bm.mumbai@atol.local)। वेब पोर्टल। |
| टेस्ट डेटा | क्लाइंट DEMO-C1, जिसका बकाया सिंक से लोड हुआ हो (UAT-M15-05 देखें); डिलीवरी टीम आख़िरी सफल सिंक को 24 घंटे से पुराना कर दे, या कोऑर्डिनेटर एक दिन रुके। |
| स्थिति | ब्लॉक — ATOL के पुराने सॉफ़्टवेयर की जानकारी और टेस्ट डेटा मिलने तक |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | सफल सिंक के तुरंत बाद एडमिन > लेगेसी इंटीग्रेशन > "बकाया" खोलकर DEMO-C1 ढूँढें। | रकम "की स्थिति" के समय के साथ दिखती है, "पुराना" का निशान नहीं। | | |
| 2 | 24 घंटे से ज़्यादा बिना सफल सिंक के वही टैब खोलें। | पंक्ति पर "पुराना" दिखता है। ऊपर "क्लाइंट बकाया पुराना है" की पट्टी दिखती है। | | |
| 3 | "सिर्फ़ पुराने या गायब" चुनें। | सिर्फ़ पुराने या गायब बकाया वाले क्लाइंट सूची में आते हैं। | | |
| 4 | ब्रांच मैनेजर से क्लाइंट DEMO-C1 खोलें, जहाँ बकाया दिखता है। | बकाया सिर्फ़ देखने के लिए है, पुराने का निशान साथ में है। इसे बदला नहीं जा सकता। | | |
