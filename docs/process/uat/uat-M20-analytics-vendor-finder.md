# UAT M20 - Advanced analytics and vendor finder / UAT M20 - एडवांस्ड एनालिटिक्स और वेंडर खोजें

**English:** These scripts check the vendor finder (past vendors for a route, cheapest first, with one-tap call and WhatsApp) and the management analytics: drilling from zone to branch to executive, the route heatmap, comparing two periods, and rate trend alerts. Analytics scripts need the 24-month demo history loaded (the delivery team does this; the figures are test figures). Test logins are in [README](README.md).

**हिन्दी:** ये स्क्रिप्ट वेंडर खोजें (किसी रूट पर पहले काम कर चुके वेंडर, सबसे सस्ते पहले, एक टैप में कॉल और WhatsApp के साथ) और मैनेजमेंट एनालिटिक्स जाँचती हैं: ज़ोन से ब्रांच से एक्ज़ीक्यूटिव तक जाना, रूट हीटमैप, दो अवधियों की तुलना, और रेट रुझान अलर्ट। एनालिटिक्स की स्क्रिप्ट के लिए 24 महीने का डेमो इतिहास लोड होना चाहिए (डिलीवरी टीम करती है; आँकड़े टेस्ट वाले हैं)। लॉगिन की जानकारी [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M20-01 | Vendor finder ranks past vendors by lowest rate | P1 | Ready |
| UAT-M20-02 | One-tap call and WhatsApp from the vendor finder | P1 | Ready (test on a real phone) |
| UAT-M20-03 | Drill from zone to branch to executive; totals reconcile | P2 | Ready |
| UAT-M20-04 | Route heatmap draws 24 months quickly | P2 | Ready |
| UAT-M20-05 | Compare two periods side by side | P2 | Ready |
| UAT-M20-06 | Trend alert fires when the average moves past the threshold | P2 | Ready (needs a Chief Marketing Officer test user; alert comes after the daily check) |

---

### UAT-M20-01 — Vendor finder ranks past vendors by lowest rate (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Route Mumbai-Pune with the demo completed placements PLC-DEMO-H01 to H08 (rates 15,000 to 19,000) and the demo vendors on them (Jai Bhawani Roadlines, Maa Durga Logistics, Demo Transport Co / DEMO-V1). Use the vehicle type used on those placements (coordinator to confirm its name). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Reports > Vendor finder**. | The page asks you to choose a route and a vehicle type (**Choose a route and a vehicle type to see past vendors.**). | | |
| 2 | Choose the route Mumbai-Pune and the vehicle type. Set **History window** to **Last 12 months**. | A table of past vendors appears with **Lowest**, **Average**, **Last**, **Trips**, **Last trip** and **Won / quoted**. | | |
| 3 | Check the order with **Rank by** set to **Lowest rate**. | The vendor with the lowest rate is first and carries the **Cheapest** tag. Rates go up down the list. | | |
| 4 | Check a vendor with only one or two trips. | It is marked **few trips**. | | |
| 5 | Change **Rank by** to **Most trips**, then to **Last rate**. | The order changes each time. | | |
| 6 | Look at the **3-month average rate** line and choose a route with no history (for example a rarely used pair). | The benchmark line shows for Mumbai-Pune. The route with no history shows **No past vendor for this route and vehicle type.** with a link to the broker network, and no zero values. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | रूट Mumbai-Pune, डेमो पूरे हुए प्लेसमेंट PLC-DEMO-H01 से H08 (रेट 15,000 से 19,000) और उन पर लगे डेमो वेंडर (Jai Bhawani Roadlines, Maa Durga Logistics, Demo Transport Co / DEMO-V1)। उन्हीं प्लेसमेंट वाला गाड़ी का प्रकार लें (नाम कोऑर्डिनेटर पक्का करें)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **रिपोर्ट > वेंडर खोजें** खोलें। | पेज रूट और गाड़ी का प्रकार चुनने को कहता है (**पुराने वेंडर देखने के लिए रूट और गाड़ी का प्रकार चुनें।**)। | | |
| 2 | रूट Mumbai-Pune और गाड़ी का प्रकार चुनें। **कितने पुराने ट्रिप** में **पिछले 12 महीने** चुनें। | पुराने वेंडर की तालिका आती है, जिसमें **सबसे कम**, **औसत**, **पिछला**, **ट्रिप**, **पिछली ट्रिप** और **मिले / दिए कोटेशन** हैं। | | |
| 3 | **क्रम** में **सबसे कम रेट** रखकर क्रम जाँचें। | सबसे कम रेट वाला वेंडर पहले है और उस पर **सबसे सस्ता** का निशान है। सूची में नीचे जाते रेट बढ़ते हैं। | | |
| 4 | ऐसा वेंडर देखें जिसकी सिर्फ़ एक-दो ट्रिप हैं। | उस पर **कम ट्रिप** लिखा है। | | |
| 5 | **क्रम** को **सबसे ज़्यादा ट्रिप** और फिर **पिछला रेट** करें। | हर बार क्रम बदलता है। | | |
| 6 | **3 महीने का औसत रेट** वाली पंक्ति देखें, और ऐसा रूट चुनें जिसका इतिहास नहीं है (कोई कम इस्तेमाल वाली जोड़ी)। | Mumbai-Pune के लिए बेंचमार्क पंक्ति दिखती है। बिना इतिहास वाले रूट पर **इस रूट और गाड़ी के प्रकार पर कोई वेंडर नहीं मिला।** लिखा आता है, ब्रोकर नेटवर्क का लिंक है और कोई शून्य आँकड़ा नहीं है। | | |

---

### UAT-M20-02 — One-tap call and WhatsApp from the vendor finder (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), Team mobile app (Android phone with WhatsApp); also web portal |
| Test data | Vendor DEMO-V1 (Demo Transport Co, mobile 98765 43210) on the Mumbai-Pune history; an opted-out vendor if the coordinator has one prepared. Use a test phone that can call. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | On the Team app open **Vendor finder**, choose Mumbai-Pune and the vehicle type. | The vendor list appears, cheapest first. | | |
| 2 | Tap the call button (**Call**) on DEMO-V1. | The phone's dialer opens with 98765 43210 filled in. Nothing is dialled until you press call. | | |
| 3 | Go back and tap the **WhatsApp** button on DEMO-V1. | WhatsApp opens a chat with DEMO-V1's number. | | |
| 4 | On the web portal open **Reports > Vendor finder**, choose the same route, and click **Show contact** for DEMO-V1. | The phone number is shown only after you click. Call and WhatsApp buttons work from there too. | | |
| 5 | Find a vendor with no WhatsApp consent or no number (if available). | The WhatsApp button explains why it cannot open (**Has not agreed to WhatsApp** or **No WhatsApp number**). Call still works if a number exists. | | |
| 6 | Turn off the phone's internet and tap call on the Team app. | A clear message says internet is needed. The app does not crash. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), टीम मोबाइल ऐप (WhatsApp वाला Android फ़ोन); साथ में वेब पोर्टल |
| टेस्ट डेटा | Mumbai-Pune के इतिहास वाला वेंडर DEMO-V1 (Demo Transport Co, मोबाइल 98765 43210); कोऑर्डिनेटर ने तैयार किया हो तो सहमति बंद वाला वेंडर। कॉल कर सकने वाला टेस्ट फ़ोन लें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | टीम ऐप में **वेंडर खोजें** खोलें, Mumbai-Pune और गाड़ी का प्रकार चुनें। | वेंडर की सूची सबसे सस्ते पहले आती है। | | |
| 2 | DEMO-V1 पर कॉल का बटन (**कॉल करें**) दबाएँ। | फ़ोन का डायलर 98765 43210 भरे हुए खुलता है। कॉल तब तक नहीं लगती जब तक आप न दबाएँ। | | |
| 3 | वापस जाकर DEMO-V1 पर **WhatsApp** बटन दबाएँ। | WhatsApp में DEMO-V1 के नंबर की चैट खुलती है। | | |
| 4 | वेब पोर्टल पर **रिपोर्ट > वेंडर खोजें** में वही रूट चुनें और DEMO-V1 के लिए **संपर्क दिखाएँ** दबाएँ। | फ़ोन नंबर दबाने के बाद ही दिखता है। वहाँ से भी कॉल और WhatsApp के बटन चलते हैं। | | |
| 5 | ऐसा वेंडर देखें जिसकी WhatsApp सहमति नहीं है या नंबर नहीं है (हो तो)। | WhatsApp बटन बताता है कि क्यों नहीं खुल सकता (**व्हाट्सऐप पर संदेश की सहमति नहीं** या **व्हाट्सऐप नंबर नहीं**)। नंबर हो तो कॉल चलता है। | | |
| 6 | फ़ोन का इंटरनेट बंद करके टीम ऐप में कॉल दबाएँ। | साफ़ संदेश आता है कि इंटरनेट चाहिए। ऐप बंद नहीं होता। | | |

---

### UAT-M20-03 — Drill from zone to branch to executive; totals reconcile (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | MD (md), web portal |
| Test data | The 24-month demo history for the branches Mumbai, Pune, Delhi, Chennai and Kolkata (loaded by the delivery team). Choose a period inside the last 24 months. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the MD. Open **Reports > Drill-down**. Choose a period. | The page opens at company level and lists the zones with **Enquiries received**, **Conversion**, **Placements requested**, **Placed** and **Placement success**. | | |
| 2 | Check the **Total** row against the zone rows. | The page says **Totals match the sum of the rows**. | | |
| 3 | Click a zone row (or its bar), for example West. | The branches of that zone are listed. Their total equals the zone's figure. | | |
| 4 | Click a branch row, for example Mumbai. | The executives of that branch are listed. Their total equals the branch's figure. | | |
| 5 | Click **Open enquiries** at a level. | The enquiries register opens for the same scope and period, and its count matches the figure you drilled from. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | MD (md), वेब पोर्टल |
| टेस्ट डेटा | ब्रांच Mumbai, Pune, Delhi, Chennai और Kolkata का 24 महीने का डेमो इतिहास (डिलीवरी टीम लोड करती है)। पिछले 24 महीनों के अंदर की कोई अवधि चुनें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से लॉगिन करें। **रिपोर्ट > ज़ोन से ब्रांच तक** खोलें। अवधि चुनें। | पेज कंपनी स्तर पर खुलता है और ज़ोन की सूची **मिली पूछताछ**, **कन्वर्ज़न**, **माँगे गए प्लेसमेंट**, **प्लेस हुए** और **प्लेसमेंट सफलता** के साथ दिखाता है। | | |
| 2 | **कुल** पंक्ति को ज़ोन की पंक्तियों से मिलाएँ। | पेज पर **कुल जोड़ पंक्तियों के जोड़ से मेल खाता है** लिखा है। | | |
| 3 | किसी ज़ोन की पंक्ति (या उसके बार) पर क्लिक करें, जैसे West। | उस ज़ोन की ब्रांच दिखती हैं। उनका जोड़ ज़ोन के आँकड़े के बराबर है। | | |
| 4 | किसी ब्रांच की पंक्ति पर क्लिक करें, जैसे Mumbai। | उस ब्रांच के कार्यकारी (एक्ज़ीक्यूटिव) दिखते हैं। उनका जोड़ ब्रांच के आँकड़े के बराबर है। | | |
| 5 | किसी भी स्तर पर **पूछताछ खोलें** दबाएँ। | उसी दायरे और अवधि की इन्क्वायरी रजिस्टर खुलता है और उसकी गिनती उस आँकड़े के बराबर है जहाँ से आप आए थे। | | |

---

### UAT-M20-04 — Route heatmap draws 24 months quickly (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | MD (md), web portal on the office internet |
| Test data | The 24-month demo history (loaded by the delivery team). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the MD. Open **Reports > Route heatmap**. | The heatmap opens with routes down the side and months across. The default is the last 24 months. | | |
| 2 | Look at the line **Drawn in ... ms** and note the time. Also time it with a stopwatch from the click. | The heatmap is drawn in under 2 seconds (2,000 ms). | | |
| 3 | Switch **What to show** between **Trips per month** and **Average rate**. | The map redraws with the new figure; darker cells mean more. | | |
| 4 | Change **Months** to **Last 12 months** and **Last 6 months**, then back to 24. | The map changes each time and stays quick. | | |
| 5 | Hover or tap a cell. | The exact value and trip count show. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | MD (md), ऑफ़िस के इंटरनेट पर वेब पोर्टल |
| टेस्ट डेटा | 24 महीने का डेमो इतिहास (डिलीवरी टीम लोड करती है)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से लॉगिन करें। **रिपोर्ट > रूट हीटमैप** खोलें। | हीटमैप खुलता है: रूट बाईं ओर, महीने ऊपर। शुरू में पिछले 24 महीने होते हैं। | | |
| 2 | पंक्ति **... मि.से. में बना।** देखकर समय नोट करें। क्लिक से स्टॉपवॉच पर भी समय लें। | हीटमैप 2 सेकंड (2,000 मि.से.) से कम में बन जाता है। | | |
| 3 | **क्या दिखाएँ** में **हर महीने फेरे** और **औसत रेट** के बीच बदलें। | नया आँकड़ा लेकर नक्शा फिर बनता है; गहरा रंग यानी ज़्यादा। | | |
| 4 | **महीने** को **पिछले 12 महीने** और **पिछले 6 महीने** करें, फिर 24 पर लौटें। | हर बार नक्शा बदलता है और तेज़ रहता है। | | |
| 5 | किसी खाने पर माउस ले जाएँ या टैप करें। | सही मान और फेरों की संख्या दिखती है। | | |

---

### UAT-M20-05 — Compare two periods side by side (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | MD (md), web portal |
| Test data | The 24-month demo history. Pick a recent month and the same month last year. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the MD. Open **Reports > Drill-down** and choose a period (for example last month). | The figures for the period show. | | |
| 2 | In **Compare with** choose **Same dates last year**. | The block **Two periods side by side** shows **This period**, **Compared with** and **Change** for each figure. | | |
| 3 | Check one figure by hand: take both numbers and work out the difference. | **Change** matches your own calculation (a percentage points change for rates). It reads higher, lower or no change. | | |
| 4 | Choose **The period just before**, then **Choose dates** and pick two dates. | The comparison column changes to the chosen period each time. If you did not pick dates, it asks you to **Choose the dates to compare with.** | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | MD (md), वेब पोर्टल |
| टेस्ट डेटा | 24 महीने का डेमो इतिहास। हाल का कोई महीना और पिछले साल का वही महीना लें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से लॉगिन करें। **रिपोर्ट > ज़ोन से ब्रांच तक** खोलें और कोई अवधि चुनें (जैसे बीता महीना)। | उस अवधि के आँकड़े दिखते हैं। | | |
| 2 | **तुलना किससे** में **पिछले साल उन्हीं तारीख़ों में** चुनें। | **दो अवधियाँ साथ-साथ** में हर आँकड़े के लिए **यह अवधि**, **तुलना की अवधि** और **बदलाव** दिखते हैं। | | |
| 3 | एक आँकड़ा हाथ से जाँचें: दोनों संख्याएँ लेकर अंतर निकालें। | **बदलाव** आपकी गणना से मिलता है (रेट वाले आँकड़े में प्रतिशत अंक का बदलाव)। साथ में ज़्यादा, कम या कोई बदलाव नहीं लिखा होता है। | | |
| 4 | **ठीक पिछली अवधि** चुनें, फिर **तारीख़ें चुनें** में दो तारीख़ें चुनें। | तुलना वाला कॉलम हर बार चुनी हुई अवधि पर बदलता है। तारीख़ें न चुनें तो **तुलना की तारीख़ें चुनें।** लिखकर कहता है। | | |

---

### UAT-M20-06 — Trend alert fires when the average moves past the threshold (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Chief Marketing Officer (to change settings) and MD (md, to see the alert), web portal |
| Test data | Coordinator to prepare: a test user with the Chief Marketing Officer role (not in the standard demo logins). The Administrator cannot open this page, and the MD can read but not change the settings. The 24-month demo history gives routes whose average moves. Alerts are checked once a day; the delivery team can run the check on request. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Chief Marketing Officer. Open **Reports > Trend alerts**. | The page **Rate trend alerts** shows the settings and any alerts of the last days. | | |
| 2 | Click **Change settings**. Enter 0 as **Change that raises an alert (%)** and try to save. | It is refused. The allowed range is 1 to 100. The same applies to the day ranges (7-90, 30-365). | | |
| 3 | Set the threshold to a low value, for example 3, keep **Alerts switched on** and save. | **Alert settings saved.** shows. | | |
| 4 | Ask the delivery team to run the daily check, then open **Trend alerts** again. | Routes whose average moved more than 3% are listed with **Up x%** or **Down x%**, the averages before and after and the trip counts. Routes with too few trips are not listed. | | |
| 5 | Sign in as the MD and open the bell notifications. | A notification such as **Rates are rising on ...** or **Rates are falling on ...** is there. It shows a percentage only, never a rate. | | |
| 6 | Open the notification, or click **See on the heatmap**. | The heatmap or alert page opens for that route. | | |
| 7 | As the Chief Marketing Officer set the threshold back to its original value and save. | Settings are saved. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | चीफ़ मार्केटिंग ऑफ़िसर (सेटिंग बदलने के लिए) और MD (md, अलर्ट देखने के लिए), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: चीफ़ मार्केटिंग ऑफ़िसर भूमिका वाला एक टेस्ट यूज़र (सामान्य डेमो लॉगिन में नहीं है)। एडमिन यह पेज खोल नहीं सकता, और MD सेटिंग पढ़ सकता है, बदल नहीं सकता। 24 महीने के डेमो इतिहास में ऐसे रूट हैं जिनका औसत बदलता है। अलर्ट दिन में एक बार जाँचे जाते हैं; डिलीवरी टीम माँगने पर जाँच चला सकती है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | चीफ़ मार्केटिंग ऑफ़िसर से लॉगिन करें। **रिपोर्ट > रुझान अलर्ट** खोलें। | पेज **रेट रुझान अलर्ट** सेटिंग और पिछले दिनों के अलर्ट दिखाता है। | | |
| 2 | **सेटिंग बदलें** दबाएँ। **अलर्ट देने वाला बदलाव (%)** में 0 डालकर सेव करने की कोशिश करें। | मना कर देता है। सीमा 1 से 100 है। दिनों की सीमाओं पर भी यही लागू है (7-90, 30-365)। | | |
| 3 | सीमा कम रखें, जैसे 3, **अलर्ट चालू** रखें और सेव करें। | **अलर्ट सेटिंग सहेजी गईं।** दिखता है। | | |
| 4 | डिलीवरी टीम से रोज़ की जाँच चलवाएँ, फिर **रुझान अलर्ट** दोबारा खोलें। | जिन रूट का औसत 3% से ज़्यादा बदला वे **x% बढ़ा** या **x% घटा**, पहले और बाद के औसत और फेरों की संख्या के साथ दिखते हैं। कम फेरों वाले रूट नहीं दिखते। | | |
| 5 | MD से लॉगिन करके घंटी की सूचनाएँ खोलें। | **... पर रेट बढ़ रहे हैं** जैसी सूचना है। उसमें सिर्फ़ प्रतिशत है, रेट नहीं। | | |
| 6 | सूचना खोलें, या **हीटमैप पर देखें** दबाएँ। | उस रूट के लिए हीटमैप या अलर्ट पेज खुलता है। | | |
| 7 | चीफ़ मार्केटिंग ऑफ़िसर से सीमा पहले वाली कीमत पर लौटाकर सेव करें। | सेटिंग सेव होती हैं। | | |
