# UAT M06 - Quotation and comparison / UAT M06 - कोटेशन और तुलना

This module covers how rates reach ATOL (partner app, phone call entered by staff, Excel sheet, one-time link), the quote grid with benchmarks, revisions, late quotes and selecting a broker. Test logins are in the [UAT README](README.md). Partner app scripts need an OTP login: see the status line of each script.

इस मॉड्यूल में आता है कि रेट ATOL तक कैसे पहुँचते हैं (पार्टनर ऐप, स्टाफ़ द्वारा भरा फ़ोन रेट, Excel शीट, एक-बार वाला लिंक), मानक रेट वाली कोटेशन तालिका, रेट में बदलाव, देर से आए कोटेशन और ब्रोकर चुनना। लॉगिन [UAT README](README.md) में हैं। पार्टनर ऐप वाली स्क्रिप्ट में OTP लॉगिन चाहिए: हर स्क्रिप्ट की स्थिति देखें।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M6-01 | Broker quote reaches the grid with benchmarks / ब्रोकर का कोटेशन मानक रेट के साथ तालिका में | P1 | Blocked until OTP SMS works (or test OTP from coordinator) |
| UAT-M6-02 | Rate entered on behalf of a broker / ब्रोकर की जगह रेट भरना | P1 | Ready |
| UAT-M6-03 | Revise before and after the deadline / डेडलाइन से पहले और बाद में रेट बदलना | P1 | Blocked until OTP SMS works (or test OTP from coordinator) |
| UAT-M6-04 | Quote offline, send once / ऑफ़लाइन कोटेशन, एक ही बार जाए | P1 | Blocked until OTP SMS works (or test OTP from coordinator) |
| UAT-M6-05 | Excel with 20 quotes, 2 errors / 20 कोटेशन की Excel, 2 गलत | P1 | Ready (differs from catalogue) |
| UAT-M6-06 | One-time quote link / एक-बार वाला कोटेशन लिंक | P2 | Ready |
| UAT-M6-07 | Select a quote, including a late one (added) / कोटेशन चुनना, देर से आया भी (नया) | P1 | Ready |

Demo data: client DEMO-C1 (Shree Ganesh Industries); demo placement PLC-DEMO-001 already has 3 quotes (one revised); ENQ-DEMO-002 line 1 has 2 quotes; eight completed Mumbai-Pune placements give the benchmark. Demo partner: DEMO-V1 "Demo Transport Co", mobile 98765 43210. Coordinator: the partner app OTP goes by SMS, which needs the SMS sender approval; until then give testers a test OTP for the UAT system.

डेमो डेटा: क्लाइंट DEMO-C1 (Shree Ganesh Industries); डेमो प्लेसमेंट PLC-DEMO-001 में 3 कोटेशन पहले से हैं (एक बदला हुआ); ENQ-DEMO-002 की लाइन 1 में 2 कोटेशन हैं; Mumbai-Pune के आठ पूरे हुए प्लेसमेंट मानक रेट देते हैं। डेमो पार्टनर: DEMO-V1 "Demo Transport Co", मोबाइल 98765 43210। कोऑर्डिनेटर: पार्टनर ऐप का OTP SMS से जाता है, जिसके लिए SMS भेजने वाले नाम की मंज़ूरी चाहिए; तब तक टेस्टर को UAT सिस्टम के लिए टेस्ट OTP दें।

---

### UAT-M6-01 — Broker quote reaches the grid with benchmarks (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Broker (partner app, DEMO-V1) and Marketing Executive (mkt.mumbai, web portal) |
| Test data | Coordinator to prepare: a fresh Mumbai-Pune placement posted to DEMO-V1 with the quote time not yet over. Partner mobile 98765 43210 (OTP from coordinator). |
| Status | Blocked until the OTP SMS sender is approved (or the coordinator gives a test OTP). Push alerts also need the push set-up. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Marketing Executive: open **Placements** > the new placement > tab **Quotes** and keep it open. | The grid opens; it says no quotes yet. | | |
| 2 | Broker: open the partner app, sign in with the mobile number and OTP. Under **Requirements for you** open the new requirement. | Route, loading and unloading points and "Quote deadline" are shown. | | |
| 3 | Broker: open the quote screen "Your quotation", type a rate per vehicle, set how many vehicles, choose "Available today", tap **Submit quotation**, then **Yes, send**. | Message "Quotation sent". | | |
| 4 | Marketing Executive: watch the grid without refreshing. Note the time. | The quote shows within 5 seconds, with Source "App". | | |
| 5 | Check the benchmark columns of the row. | "Last" (last placed rate), "3-mo avg", "Vs benchmark" (with band colour and text such as "Slightly high"), and the number of trips (n) are shown. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रोकर (पार्टनर ऐप, DEMO-V1) और Marketing Executive (mkt.mumbai, वेब पोर्टल) |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: DEMO-V1 को भेजा गया नया Mumbai-Pune प्लेसमेंट, जिसका कोटेशन समय अभी खत्म न हुआ हो। पार्टनर मोबाइल 98765 43210 (OTP कोऑर्डिनेटर से)। |
| स्थिति | ब्लॉक — OTP वाले SMS भेजने वाले नाम की मंज़ूरी (या कोऑर्डिनेटर से टेस्ट OTP) मिलने तक। पुश अलर्ट के लिए पुश सेट-अप भी चाहिए। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Marketing Executive: **प्लेसमेंट** > नया प्लेसमेंट > टैब **कोटेशन** खोलें और खुला रखें। | तालिका खुलती है; अभी कोई कोटेशन नहीं दिखता। | | |
| 2 | ब्रोकर: पार्टनर ऐप खोलें, मोबाइल नंबर और OTP से लॉगिन करें। **आपके लिए रिक्वायरमेंट** में नई रिक्वायरमेंट खोलें। | रूट, लोडिंग और उतारने की जगह और "कोटेशन की आखिरी समय-सीमा" दिखती है। | | |
| 3 | ब्रोकर: "आपका कोटेशन" स्क्रीन खोलें, हर गाड़ी का रेट लिखें, गाड़ियों की संख्या डालें, "आज खाली" चुनें, **कोटेशन भेजें** दबाएँ, फिर **हाँ, भेजें**। | "कोटेशन भेज दिया गया" संदेश आता है। | | |
| 4 | Marketing Executive: बिना रीफ्रेश किए तालिका देखें। समय नोट करें। | कोटेशन 5 सेकंड के अंदर दिखता है, "कहाँ से आया" में "ऐप"। | | |
| 5 | उस पंक्ति के मानक रेट वाले कॉलम देखें। | "पिछला" (पिछला तय रेट), "3 माह औसत", "मानक से फ़र्क" (रंग और शब्द जैसे "थोड़ा ज़्यादा" के साथ) और ट्रिप की संख्या (n) दिखती है। | | |

---

### UAT-M6-02 — Rate entered on behalf of a broker (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Demo placement PLC-DEMO-001 (or a fresh Mumbai-Pune placement) sent to Demo Transport Co (DEMO-V1). Phone rate to enter: any rate, for example 22,000. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Placements** > the placement > tab **Quotes** and click **Enter rate**. | The drawer "Enter a rate for a broker" opens. | | |
| 2 | In "Broker" type "Demo" and choose Demo Transport Co. | Only brokers who were sent this requirement are listed. | | |
| 3 | Choose the vehicle line, enter the rate, "Vehicles offered", set "How did you get it" to "Phone call", add a note, click **Save rate**. | Message "Rate saved for Demo Transport Co." | | |
| 4 | Find the row in the grid. | Source shows "Phone call" and the row shows "Entered by" your name. | | |
| 5 | Open the rate changes of that broker (revisions). | The first entry is listed with the rate, time and your name. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | डेमो प्लेसमेंट PLC-DEMO-001 (या नया Mumbai-Pune प्लेसमेंट) जो Demo Transport Co (DEMO-V1) को भेजा गया हो। फ़ोन पर मिला कोई रेट, जैसे 22,000। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **प्लेसमेंट** > प्लेसमेंट > टैब **कोटेशन** खोलें और **रेट भरें** दबाएँ। | "ब्रोकर का रेट भरें" ड्रॉअर खुलता है। | | |
| 2 | "ब्रोकर" में "Demo" लिखकर Demo Transport Co चुनें। | सिर्फ़ वही ब्रोकर दिखते हैं जिन्हें यह माँग भेजी गई थी। | | |
| 3 | गाड़ी की लाइन चुनें, रेट और "कितनी गाड़ियाँ दे रहा है" भरें, "रेट कैसे मिला" में "फ़ोन कॉल" चुनें, नोट लिखें, **रेट सेव करें** दबाएँ। | "Demo Transport Co का रेट सेव हो गया।" संदेश आता है। | | |
| 4 | तालिका में वह पंक्ति खोजें। | "कहाँ से आया" में "फ़ोन कॉल" है और पंक्ति में "{आपका नाम} ने भरा" दिखता है। | | |
| 5 | उस ब्रोकर के रेट के बदलाव (रिविज़न) खोलें। | पहली एंट्री रेट, समय और आपके नाम के साथ दिखती है। | | |

---

### UAT-M6-03 — Revise before and after the deadline (P1)

The result after the deadline depends on the setting **Administration** > **Settings** > tab **Quotes** > "When a quote arrives after the deadline". The default is "Accept and mark as late". Catalogue expects "rejected"; run step 5 with both settings.

| | |
|---|---|
| Priority | P1 |
| Role and app | Broker (partner app, DEMO-V1); System Administrator (admin) for the setting; Marketing Executive (mkt.mumbai) to view |
| Test data | Coordinator to prepare: a fresh Mumbai-Pune placement for DEMO-V1 with a quote deadline about 20 minutes ahead. The broker has already sent a quote (see UAT-M6-01). |
| Status | Blocked until the OTP SMS sender is approved (or the coordinator gives a test OTP). |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Broker: open **My quotes**, open the sent quote. | Text "You can change it until {time}" is shown. | | |
| 2 | Tap change, set a new rate, tap **Save changes**, then **Yes, send**. | Message "Quotation changed". The quote shows "Changed 1 times". | | |
| 3 | Marketing Executive: open the quote grid and the rate changes of the broker. | The row has the "Revised (rev 1)" tag. Both the old and new rate are in the list. | | |
| 4 | Administrator: set "When a quote arrives after the deadline" to "Reject it" and save. Wait until the deadline passes. | Setting saved. | | |
| 5 | Broker: try to change the rate again after the deadline. | The change is refused with "Quote time is over." The earlier rate is kept. | | |
| 6 | Administrator: set the same setting to "Accept and mark as late". Broker changes the rate again. | The change is accepted. The grid row shows the "Late" tag. | | |

**हिन्दी**

कैटलॉग के हिसाब से देर से बदलाव नामंज़ूर होना चाहिए। बने हुए ऐप में यह सेटिंग पर निर्भर है: **एडमिन** > **सेटिंग** > टैब **कोटेशन** > "समय-सीमा के बाद कोटेशन आए तो"। डिफ़ॉल्ट "मंज़ूर करें और देर से का निशान लगाएँ" है। स्टेप 5 और 6 में दोनों सेटिंग से चलाएँ।

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रोकर (पार्टनर ऐप, DEMO-V1); सेटिंग के लिए System Administrator (admin); देखने के लिए Marketing Executive (mkt.mumbai) |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: DEMO-V1 के लिए नया Mumbai-Pune प्लेसमेंट, जिसका कोटेशन का आख़िरी समय करीब 20 मिनट आगे हो। ब्रोकर कोटेशन भेज चुका हो (UAT-M6-01 देखें)। |
| स्थिति | ब्लॉक — OTP वाले SMS भेजने वाले नाम की मंज़ूरी (या कोऑर्डिनेटर से टेस्ट OTP) मिलने तक। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रोकर: **मेरे कोटेशन** खोलें, भेजा हुआ कोटेशन खोलें। | "{समय} तक बदल सकते हैं" लिखा दिखता है। | | |
| 2 | बदलें दबाएँ, नया रेट डालें, **बदलाव सेव करें** दबाएँ, फिर **हाँ, भेजें**। | "कोटेशन बदल दिया गया" संदेश आता है। कोटेशन पर "1 बार बदला गया" दिखता है। | | |
| 3 | Marketing Executive: कोटेशन तालिका और उस ब्रोकर के रेट के बदलाव खोलें। | पंक्ति पर "बदला गया (रिविज़न 1)" का निशान है। सूची में पुराना और नया दोनों रेट दिखते हैं। | | |
| 4 | Administrator: "समय-सीमा के बाद कोटेशन आए तो" को "नामंज़ूर करें" करके सेव करें। आख़िरी समय निकलने तक रुकें। | सेटिंग सेव हो जाती है। | | |
| 5 | ब्रोकर: आख़िरी समय के बाद रेट फिर बदलने की कोशिश करें। | बदलाव नहीं होता, संदेश "कोटेशन का समय खत्म हो गया।" आता है। पहले वाला रेट बना रहता है। | | |
| 6 | Administrator: वही सेटिंग "मंज़ूर करें और देर से का निशान लगाएँ" करें। ब्रोकर फिर रेट बदले। | बदलाव मान लिया जाता है। तालिका की पंक्ति पर "देर से" का निशान दिखता है। | | |

---

### UAT-M6-04 — Quote offline, send once (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Broker, partner app (phone) |
| Test data | Coordinator to prepare: a fresh Mumbai-Pune placement for DEMO-V1 with the quote time still open. Partner mobile 98765 43210 (OTP from coordinator). |
| Status | Blocked until the OTP SMS sender is approved (or the coordinator gives a test OTP). |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in and open the requirement while online. Then switch the phone to aeroplane mode. | The requirement stays open on the screen. | | |
| 2 | Open "Your quotation", enter a rate and vehicles, tap **Submit quotation**, then **Yes, send**. | Message "Saved. It will be sent when you are online." The quote shows "Not sent - will send when online". | | |
| 3 | Switch aeroplane mode off and wait a minute. | The status changes to sent. No "Could not send" message. | | |
| 4 | Marketing Executive: open the quote grid of the placement. | The broker's quote appears exactly once, not twice. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रोकर, पार्टनर ऐप (फ़ोन) |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: DEMO-V1 के लिए नया Mumbai-Pune प्लेसमेंट जिसका कोटेशन समय खुला हो। पार्टनर मोबाइल 98765 43210 (OTP कोऑर्डिनेटर से)। |
| स्थिति | ब्लॉक — OTP वाले SMS भेजने वाले नाम की मंज़ूरी (या कोऑर्डिनेटर से टेस्ट OTP) मिलने तक। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | लॉगिन करें और नेट चालू रहते रिक्वायरमेंट खोलें। फिर फ़ोन को एयरप्लेन मोड में करें। | रिक्वायरमेंट स्क्रीन पर खुली रहती है। | | |
| 2 | "आपका कोटेशन" खोलें, रेट और गाड़ियाँ डालें, **कोटेशन भेजें** दबाएँ, फिर **हाँ, भेजें**। | "सेव हो गया। इंटरनेट आने पर भेज दिया जाएगा।" संदेश आता है। कोटेशन पर "भेजा नहीं गया - नेट आने पर भेजा जाएगा" दिखता है। | | |
| 3 | एयरप्लेन मोड बंद करें और एक मिनट रुकें। | स्थिति "भेजा गया" हो जाती है। "भेज नहीं पाए" संदेश नहीं आता। | | |
| 4 | Marketing Executive: प्लेसमेंट की कोटेशन तालिका खोलें। | ब्रोकर का कोटेशन ठीक एक बार दिखता है, दो बार नहीं। | | |

---

### UAT-M6-05 — Excel with 20 quotes, 2 errors (P1)

Catalogue expects 18 quotes imported and an error file for 2. The built import is all-or-nothing: while any row has an error, nothing can be added. This script follows the built app.

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal, Excel on the computer |
| Test data | Coordinator to prepare: a rate sheet made from the downloaded template, with 20 rows for one placement, 2 rows with a broker name that does not exist. Then a corrected copy. |
| Status | Ready (differs from catalogue) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the placement, tab **Quotes**, click **Upload Excel**. Download the "Rate sheet template" to check the columns. | The page "Import quotes from Excel" opens and the template downloads. | | |
| 2 | Upload the sheet with 2 wrong rows and click **Upload and check**. | A preview shows. The heading says "2 rows have errors" and the row numbers and problems are listed. | | |
| 3 | Click **Download error file**. | An Excel file downloads listing the 2 rows and their reasons. | | |
| 4 | Check the **Add quotes** button. | It cannot be clicked. The message says nothing can be approved until the errors are fixed. | | |
| 5 | Fix the 2 rows in the file, upload again, click **Add quotes** and confirm "Add these quotes?". | Message "Quotes added to the grid." All 20 quotes show in the grid with Source "Excel". | | |

**हिन्दी**

कैटलॉग में लिखा है कि 18 कोटेशन जुड़ें और 2 की गलती फ़ाइल मिले। बने हुए ऐप में इम्पोर्ट "सब या कुछ नहीं" है: किसी भी पंक्ति में गलती हो तो कुछ नहीं जुड़ता। यह स्क्रिप्ट बने हुए ऐप के हिसाब से है।

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल, कंप्यूटर पर Excel |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: डाउनलोड किए टेम्पलेट से बनी रेट शीट, एक प्लेसमेंट की 20 पंक्तियाँ, जिनमें 2 पंक्तियों में ऐसा ब्रोकर नाम हो जो है ही नहीं। फिर उसकी ठीक की हुई कॉपी। |
| स्थिति | तैयार (कैटलॉग से अलग) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट खोलें, टैब **कोटेशन**, **Excel अपलोड करें** दबाएँ। कॉलम देखने के लिए "रेट शीट का टेम्पलेट" डाउनलोड करें। | "Excel से कोटेशन जोड़ें" पेज खुलता है और टेम्पलेट डाउनलोड होता है। | | |
| 2 | 2 गलत पंक्तियों वाली शीट अपलोड करके **अपलोड करें और जाँचें** दबाएँ। | पूर्वावलोकन आता है। शीर्षक में "2 पंक्तियों में गलती है" और पंक्ति नंबर व समस्या की सूची दिखती है। | | |
| 3 | **गलती वाली फ़ाइल डाउनलोड करें** दबाएँ। | एक Excel फ़ाइल डाउनलोड होती है जिसमें 2 पंक्तियाँ और उनके कारण हैं। | | |
| 4 | **कोटेशन जोड़ें** बटन देखें। | बटन दब नहीं सकता। संदेश कहता है कि गलतियाँ ठीक होने तक कुछ मंज़ूर नहीं हो सकता। | | |
| 5 | फ़ाइल में 2 पंक्तियाँ ठीक करें, फिर अपलोड करें, **कोटेशन जोड़ें** दबाएँ और "ये कोटेशन जोड़ें?" पर पक्का करें। | "कोटेशन तालिका में जुड़ गए।" संदेश आता है। सभी 20 कोटेशन तालिका में "कहाँ से आया" = "Excel" के साथ दिखते हैं। | | |

---

### UAT-M6-06 — One-time quote link (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal; a phone or browser for the broker side (no login) |
| Test data | A fresh Mumbai-Pune placement sent to Demo Transport Co (DEMO-V1). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | In the quote grid, under "Not heard from", choose Demo Transport Co and click **Send quote link**. Click **Copy link**. | A box "Quote link" shows the link, with the note that it works once and when it expires. Message "Link copied." | | |
| 2 | Open the link in a browser. Fill the rate and click **Send my rate**. | The page "Send your rate" shows the load details. After sending, a thank-you confirmation shows. | | |
| 3 | Open the same link again. | The page says "This link was already used". No rate box. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल; ब्रोकर की तरफ़ से फ़ोन या ब्राउज़र (बिना लॉगिन) |
| टेस्ट डेटा | Demo Transport Co (DEMO-V1) को भेजा गया नया Mumbai-Pune प्लेसमेंट। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | कोटेशन तालिका में "जवाब नहीं आया" से Demo Transport Co चुनें और **कोटेशन लिंक भेजें** दबाएँ। **लिंक कॉपी करें** दबाएँ। | "कोटेशन लिंक" का बॉक्स लिंक दिखाता है, साथ में लिखा है कि यह एक बार चलेगा और कब खत्म होगा। "लिंक कॉपी हो गया।" संदेश आता है। | | |
| 2 | लिंक ब्राउज़र में खोलें। रेट भरकर **मेरा रेट भेजें** दबाएँ। | "अपना रेट भेजें" पेज पर लोड की जानकारी दिखती है। भेजने के बाद पक्की होने का संदेश आता है। | | |
| 3 | वही लिंक फिर खोलें। | पेज पर "यह लिंक पहले ही इस्तेमाल हो चुका है" दिखता है। रेट भरने का बॉक्स नहीं है। | | |

---

### UAT-M6-07 — Select a quote, including a late one (P1, added)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai), web portal |
| Test data | Demo placement PLC-DEMO-001 (3 quotes). For the late quote: a quote that came after the deadline (use the result of UAT-M6-03 step 6, or coordinator to prepare). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Placements** > PLC-DEMO-001 > tab **Quotes**. Look at the summary. | "Lowest quote", "Average quote" and "{n} quotes" are shown. | | |
| 2 | On a quote click **Select**. In "Select this quote" choose how many vehicles and click **Select broker**. | Message "{broker} selected." The row shows "Selected". | | |
| 3 | On a quote that has the "Late" tag click **Select**. | A note says the quote came after the deadline and asks for a reason. | | |
| 4 | Choose the reason "Reason for accepting a late quote" and click **Select broker**. | The late quote is selected only after a reason is given. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Marketing Executive (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | डेमो प्लेसमेंट PLC-DEMO-001 (3 कोटेशन)। देर वाले कोटेशन के लिए: डेडलाइन के बाद आया कोटेशन (UAT-M6-03 के स्टेप 6 का नतीजा, या कोऑर्डिनेटर तैयार करें)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **प्लेसमेंट** > PLC-DEMO-001 > टैब **कोटेशन** खोलें। सारांश देखें। | "सबसे कम कोटेशन", "औसत कोटेशन" और "{n} कोटेशन" दिखते हैं। | | |
| 2 | किसी कोटेशन पर **चुनें** दबाएँ। "यह कोटेशन चुनें" में गाड़ियों की संख्या चुनकर **ब्रोकर चुनें** दबाएँ। | "{ब्रोकर} चुना गया।" संदेश आता है। पंक्ति में "चुना गया" दिखता है। | | |
| 3 | जिस कोटेशन पर "देर से" का निशान है उस पर **चुनें** दबाएँ। | नोट बताता है कि कोटेशन समय खत्म होने के बाद आया और कारण माँगता है। | | |
| 4 | "देर से आया कोटेशन लेने का कारण" चुनकर **ब्रोकर चुनें** दबाएँ। | देर वाला कोटेशन कारण देने के बाद ही चुना जाता है। | | |
