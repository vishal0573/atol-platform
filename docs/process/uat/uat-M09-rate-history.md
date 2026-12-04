# UAT M09 - Rate history and intelligence / UAT M09 - रेट का इतिहास और विश्लेषण

**English:** These scripts check the rate benchmarks shown on the quote grid, the **Rate history** page and the **Rate analysis** page (seasonal, regional and exceptions). Test logins are in [../uat/README.md](README.md).

**हिन्दी:** ये स्क्रिप्ट कोटेशन ग्रिड पर दिखने वाले मानक रेट, **रेट का इतिहास** पेज और **रेट विश्लेषण** पेज (मौसमी, क्षेत्रीय और अपवाद) की जाँच करती हैं। लॉगिन की जानकारी [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M9-01 | Benchmark columns on a quote grid for a route with history | P1 | Ready |
| UAT-M9-02 | Route with no history shows an empty state | P1 | Ready |
| UAT-M9-03 | Completed placement counts; failed placement does not | P1 | Ready |
| UAT-M9-04 | Seasonal and regional analysis for a route | P2 | Ready |
| UAT-M9-05 | Exceptions list flags unusual rates | P2 | Ready |

---

### UAT-M9-01 — Benchmark columns on a quote grid for a route with history (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai), web portal |
| Test data | Placement PLC-DEMO-001 (Mumbai-Pune, three broker quotes, one revised). Eight completed placements PLC-DEMO-H01 to H08 on Mumbai-Pune give the history. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the marketing executive. Open **Placements** and open PLC-DEMO-001. | The placement detail opens. | | |
| 2 | Open the **Quotes** tab. | The quote grid lists the brokers with their rates. | | |
| 3 | Look at the benchmark columns, including **Vs benchmark**. | Each quote shows **Last placed rate**, **3-month average** and the difference from the benchmark, with the number of trips used (for example n = 8). | | |
| 4 | Open **Rate history** from the main menu. Choose route Mumbai-Pune and the vehicle type of PLC-DEMO-001. | The **Benchmark** panel shows **Last placed rate**, **This month so far**, 1, 3, 6 and 12-month averages, lowest, median and highest in 12 months, and the same month last year. | | |
| 5 | Compare the last placed rate and the 3-month average with the figures on the quote grid. | The figures are the same. | | |
| 6 | Look at the chart **Average rate by month** and the list **Completed placements**. | The chart has points for the seeded months. Months with few trips show hollow dots. Each completed placement is listed with date, broker, rate. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | प्लेसमेंट PLC-DEMO-001 (Mumbai-Pune, तीन ब्रोकर कोटेशन, एक बदला हुआ)। Mumbai-Pune पर पूरे हुए आठ प्लेसमेंट PLC-DEMO-H01 से H08 इतिहास बनाते हैं। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग एक्ज़ीक्यूटिव से लॉगिन करें। **प्लेसमेंट** खोलें और PLC-DEMO-001 खोलें। | प्लेसमेंट की जानकारी खुलती है। | | |
| 2 | **कोटेशन** टैब खोलें। | कोटेशन ग्रिड में ब्रोकर और उनके रेट दिखते हैं। | | |
| 3 | मानक रेट वाले कॉलम देखें, जिनमें **मानक से फ़र्क** भी है। | हर कोटेशन के साथ **पिछला तय रेट**, **3 महीने का औसत** और मानक से फ़र्क दिखता है, और कितने ट्रिप से निकला (जैसे n = 8)। | | |
| 4 | मुख्य मेन्यू से **रेट का इतिहास** खोलें। रूट Mumbai-Pune और PLC-DEMO-001 की गाड़ी का प्रकार चुनें। | **मानक रेट** पैनल में **पिछला तय रेट**, **इस महीने अब तक**, 1, 3, 6 और 12 महीने का औसत, 12 महीनों में सबसे कम, बीच का और सबसे ज़्यादा रेट, और पिछले साल इसी महीने का रेट दिखता है। | | |
| 5 | पिछला तय रेट और 3 महीने का औसत कोटेशन ग्रिड के आँकड़ों से मिलाएँ। | आँकड़े एक जैसे हैं। | | |
| 6 | चार्ट **महीने के हिसाब से औसत रेट** और सूची **पूरे हुए प्लेसमेंट** देखें। | चार्ट में भरे हुए महीनों के बिंदु हैं। कम ट्रिप वाले महीनों के बिंदु खोखले हैं। हर पूरा हुआ प्लेसमेंट तारीख, ब्रोकर और रेट के साथ दिखता है। | | |

---

### UAT-M9-02 — Route with no history shows an empty state (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai), web portal |
| Test data | Coordinator to prepare: a route that has no completed placements (for example a new route created in Masters, or a route not in the seed). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Rate history**. Choose the route with no history and any vehicle type. | The **Benchmark** panel says "No completed placement yet for this route and vehicle type." | | |
| 2 | Check every figure in the panel. | No rupee amount and no zero is shown; fields say **No data** or are empty. | | |
| 3 | Look at the chart and the list below. | Chart says "No rates in the last 12 months."; list says "No completed placements match these filters." | | |
| 4 | Open a quote grid that has a quote for this route (coordinator to create one if needed). | The benchmark columns show **No placement history**, not 0. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: ऐसा रूट जिस पर कोई पूरा प्लेसमेंट नहीं है (जैसे मास्टर में बनाया नया रूट)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रेट का इतिहास** खोलें। बिना इतिहास वाला रूट और कोई भी गाड़ी का प्रकार चुनें। | **मानक रेट** पैनल में लिखा है "इस रूट और गाड़ी के प्रकार के लिए अभी कोई पूरा प्लेसमेंट नहीं।" | | |
| 2 | पैनल का हर आँकड़ा देखें। | कोई रुपये की रकम या शून्य नहीं दिखता; जगह पर **डेटा नहीं** लिखा है या खाली है। | | |
| 3 | नीचे का चार्ट और सूची देखें। | चार्ट में "पिछले 12 महीनों में कोई रेट नहीं।" और सूची में "इन फ़िल्टर से कोई पूरा प्लेसमेंट नहीं मिला।" जैसा संदेश है। | | |
| 4 | ऐसे रूट का कोटेशन ग्रिड खोलें जिस पर कोई कोटेशन है (ज़रूरत हो तो कोऑर्डिनेटर बनाए)। | मानक रेट के कॉलम में **पहले का कोई रेट नहीं** दिखता है, 0 नहीं। | | |

---

### UAT-M9-03 — Completed placement counts; failed placement does not (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai) to complete and fail placements; Marketing Executive (mkt.mumbai) to read the benchmark, web portal |
| Test data | Two new Mumbai-Pune placements prepared by the coordinator, each with one vehicle already allocated (call them A and B). Note the benchmark before you start. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the marketing executive, open **Rate history** for Mumbai-Pune and note **Last placed rate**, the 3-month average and the trip count. | Figures noted. | | |
| 2 | As the operations executive, complete placement A with a rate that differs clearly from the average. | Placement A shows as completed. | | |
| 3 | As the operations executive, mark placement B as failed, choosing a reason. | Placement B shows as failed with the reason. | | |
| 4 | As the marketing executive, refresh **Rate history** for Mumbai-Pune. | **Last placed rate** is now the rate of A; the trip count is one higher; A is in **Completed placements**. | | |
| 5 | Search the **Completed placements** list for B. | B is not listed and its rate is not in any average. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | प्लेसमेंट पूरा/फेल करने के लिए ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai); मानक रेट देखने के लिए मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर के तैयार किए दो नए Mumbai-Pune प्लेसमेंट, दोनों में एक गाड़ी लगी हुई (इन्हें A और B कहें)। शुरू करने से पहले मानक रेट नोट कर लें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग एक्ज़ीक्यूटिव से Mumbai-Pune का **रेट का इतिहास** खोलें। **पिछला तय रेट**, 3 महीने का औसत और ट्रिप की गिनती नोट करें। | आँकड़े नोट हो गए। | | |
| 2 | ऑपरेशंस एक्ज़ीक्यूटिव से प्लेसमेंट A को औसत से साफ़ अलग रेट पर पूरा करें। | प्लेसमेंट A पूरा दिखता है। | | |
| 3 | ऑपरेशंस एक्ज़ीक्यूटिव से प्लेसमेंट B को कारण चुनकर फेल मार्क करें। | प्लेसमेंट B कारण के साथ फेल दिखता है। | | |
| 4 | मार्केटिंग एक्ज़ीक्यूटिव से Mumbai-Pune का **रेट का इतिहास** रीफ्रेश करें। | **पिछला तय रेट** अब A का रेट है; ट्रिप की गिनती एक बढ़ी है; A **पूरे हुए प्लेसमेंट** में है। | | |
| 5 | **पूरे हुए प्लेसमेंट** सूची में B खोजें। | B सूची में नहीं है और उसका रेट किसी औसत में नहीं गिना गया। | | |

---

### UAT-M9-04 — Seasonal and regional analysis for a route (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Marketing Executive (mkt.mumbai) or Branch Manager (bm.mumbai), web portal |
| Test data | Seeded completed placements PLC-DEMO-H01 to H08 on Mumbai-Pune (check their months in **Rate history** first). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Reports**, then **Rate analysis**. On the **Seasonal** tab choose route Mumbai-Pune. | Chart **Average rate by calendar month** shows one line per year. | | |
| 2 | Compare each month's average with the months in **Rate history**. | The chart and the table (Average, Median, Lowest, Highest, Trips) match the seeded months. | | |
| 3 | Open the **Regional** tab and change **Compare by** between Region, Zone, Branch and Broker. | The chart and table change; the note shows the period; the page says every figure is a broker rate and client rates are never shown. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai) या ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | Mumbai-Pune पर पहले से भरे पूरे प्लेसमेंट PLC-DEMO-H01 से H08 (पहले **रेट का इतिहास** में उनके महीने देख लें)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रिपोर्ट**, फिर **रेट विश्लेषण** खोलें। **मौसमी** टैब में रूट Mumbai-Pune चुनें। | चार्ट **कैलेंडर महीने के अनुसार औसत रेट** में हर साल की एक रेखा है। | | |
| 2 | हर महीने का औसत **रेट का इतिहास** के महीनों से मिलाएँ। | चार्ट और तालिका (औसत, मध्यक, सबसे कम, सबसे ज़्यादा, फेरे) भरे हुए महीनों से मेल खाते हैं। | | |
| 3 | **क्षेत्रीय** टैब खोलें और **तुलना का आधार** क्षेत्र, ज़ोन, ब्रांच और ब्रोकर में बदलें। | चार्ट और तालिका बदलते हैं; नोट में अवधि दिखती है; पेज बताता है कि हर आँकड़ा वेंडर रेट है और क्लाइंट रेट कभी नहीं दिखता। | | |

---

### UAT-M9-05 — Exceptions list flags unusual rates (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch Manager (bm.mumbai), web portal |
| Test data | Coordinator to prepare: one completed Mumbai-Pune placement with a rate far above the usual (for example double). The seeded routes alone may show no exceptions. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Reports**, then **Rate analysis**, then the **Exceptions** tab. Choose Mumbai-Pune. | The tab opens with the **Sensitivity** setting (standard deviations). | | |
| 2 | Look for the prepared placement. | It is listed with **Rate paid**, **Usual rate**, **Against usual** and "Above usual". | | |
| 3 | Make the sensitivity stricter, then looser. | The list gets shorter, then longer. A normal rate is never listed at the stricter setting. | | |
| 4 | Check a route with fewer trips than the minimum. | It is not checked; if nothing is unusual the page says "No exceptions." | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: Mumbai-Pune का एक पूरा प्लेसमेंट जिसका रेट सामान्य से बहुत ऊपर हो (जैसे दोगुना)। सिर्फ़ पहले से भरे रूट पर शायद कोई अपवाद न दिखे। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रिपोर्ट**, फिर **रेट विश्लेषण**, फिर **अपवाद** टैब खोलें। Mumbai-Pune चुनें। | टैब **संवेदनशीलता** (मानक विचलन) के साथ खुलता है। | | |
| 2 | तैयार किया हुआ प्लेसमेंट खोजें। | वह **दिया गया रेट**, **सामान्य रेट**, **सामान्य से अंतर** और "सामान्य से ऊपर" के साथ दिखता है। | | |
| 3 | संवेदनशीलता पहले सख़्त करें, फिर ढीली। | सूची पहले छोटी, फिर बड़ी होती है। सख़्त सेटिंग पर सामान्य रेट कभी नहीं दिखता। | | |
| 4 | ऐसा रूट देखें जिसके फेरे ज़रूरी न्यूनतम से कम हैं। | उसकी जाँच नहीं होती; कुछ असामान्य न हो तो पेज लिखता है "कोई अपवाद नहीं।" | | |
