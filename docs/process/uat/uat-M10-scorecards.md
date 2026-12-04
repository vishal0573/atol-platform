# UAT M10 - Performance scorecards (Phase 2) / UAT M10 - परफ़ॉर्मेंस स्कोरकार्ड (फ़ेज़ 2)

**English:** These scripts check the league tables for branches, regions, zones and employees, individual employee and broker scorecards, the inactive-broker list, and what a broker sees in the Partner app. Test logins are in [../uat/README.md](README.md).

**हिन्दी:** ये स्क्रिप्ट ब्रांच, क्षेत्र, ज़ोन और कर्मचारियों की रैंकिंग टेबल, कर्मचारी और ब्रोकर के स्कोरकार्ड, निष्क्रिय ब्रोकर की सूची, और पार्टनर ऐप में ब्रोकर को क्या दिखता है, यह जाँचती हैं। लॉगिन की जानकारी [README](README.md) में है।

Note for testers: scores are worked out every night. If a league table is empty, ask the coordinator, or use **Recompute now** on the scorecards page (if you can see it), then reload. / ध्यान दें: स्कोर हर रात गिने जाते हैं। रैंकिंग टेबल खाली हो तो कोऑर्डिनेटर से कहें, या स्कोरकार्ड पेज पर **अभी दोबारा गिनें** (अगर दिखे) दबाकर पेज दोबारा खोलें।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M10-01 | MD opens the branch league table | P2 | Ready |
| UAT-M10-02 | Open an employee scorecard | P2 | Ready |
| UAT-M10-03 | Open a broker (vendor) scorecard | P2 | Ready |
| UAT-M10-04 | Inactive-broker review list | P2 | Ready for the list; review actions (keep, deactivate, contact) not built |
| UAT-M10-05 | Broker views own score in the Partner app | P2 | Ready (see note on the Top 10 board) |

---

### UAT-M10-01 — MD opens the branch league table (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Managing Director (md), web portal; then Branch Manager (bm.mumbai) |
| Test data | Branches Mumbai, Pune, Delhi, Chennai, Kolkata with seeded activity. Coordinator to confirm the scores have been computed for the current month. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the MD. Open **Reports**, then **Scorecards and league**. | The **Scorecards and league tables** page opens. | | |
| 2 | Choose league view **Branches**, period type **Month**, the current period. | A ranked list of branches with **Score**, **Rank**, **Trend** and **Records**. The top branch and score are in the summary line. | | |
| 3 | Check that the order follows the score (highest first) and compare with the figures the coordinator holds for the seeded data. | Ranks match the expected list. A branch with no work shows **No activity** and **Not ranked**. | | |
| 4 | Switch to **Regions** and **Zones**. | Region and zone scores are the average of their branches (the note says so). | | |
| 5 | Sign out; sign in as the Branch Manager (bm.mumbai) and open the same page. | The Branch Manager sees only what the role allows (for example own branch and own team); other branches' performance is not shown. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मैनेजिंग डायरेक्टर (md), वेब पोर्टल; फिर ब्रांच मैनेजर (bm.mumbai) |
| टेस्ट डेटा | Mumbai, Pune, Delhi, Chennai, Kolkata ब्रांच की भरी हुई गतिविधि। कोऑर्डिनेटर पक्का करे कि इस महीने के स्कोर गिने जा चुके हैं। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से लॉगिन करें। **रिपोर्ट**, फिर **स्कोरकार्ड और रैंकिंग** खोलें। | **स्कोरकार्ड और रैंकिंग टेबल** पेज खुलता है। | | |
| 2 | रैंकिंग का प्रकार **ब्रांच**, अवधि का प्रकार **महीना** और मौजूदा अवधि चुनें। | ब्रांच की रैंक वाली सूची, **स्कोर**, **रैंक**, **रुझान** और **रिकॉर्ड** के साथ। सबसे ऊपर की ब्रांच और स्कोर सारांश में लिखा है। | | |
| 3 | देखें कि क्रम स्कोर के हिसाब से है (सबसे ज़्यादा ऊपर) और कोऑर्डिनेटर के पास के अपेक्षित आँकड़ों से मिलाएँ। | रैंक अपेक्षित सूची से मेल खाती है। जिस ब्रांच में कोई काम नहीं हुआ उसके आगे **कोई गतिविधि नहीं** और **रैंक नहीं** है। | | |
| 4 | **क्षेत्र** और **ज़ोन** पर जाएँ। | क्षेत्र और ज़ोन का स्कोर उनकी ब्रांच का औसत है (नोट में लिखा है)। | | |
| 5 | लॉगआउट करके ब्रांच मैनेजर (bm.mumbai) से यही पेज खोलें। | ब्रांच मैनेजर को सिर्फ़ उतना दिखता है जितना उसके रोल को अनुमति है (जैसे अपनी ब्रांच और टीम); दूसरी ब्रांच की परफ़ॉर्मेंस नहीं दिखती। | | |

---

### UAT-M10-02 — Open an employee scorecard (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch Manager (bm.mumbai), web portal |
| Test data | Employee "Mumbai Operations Executive" (exec.mumbai) with the seeded tasks and escalations on PLC-DEMO-001. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Reports**, then **Scorecards and league**. Choose league view **Employees**. | The employee league for the branch appears. | | |
| 2 | Click the row of the Mumbai Operations Executive, then **Open the full scorecard**. | The scorecard opens with the score, rank and **Score over time**. | | |
| 3 | Read **What makes up the score**. | Measures such as **Acknowledged on time**, **Within time limit** and **Placement success** are shown with counts (for example "median 12 min") and the share each counts for. A measure with no data says **No data** and is left out. | | |
| 4 | Compare the acknowledgement time with the task history of the executive. | The figures agree with the seeded tasks. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कर्मचारी "Mumbai Operations Executive" (exec.mumbai), PLC-DEMO-001 के पहले से भरे टास्क और एस्केलेशन के साथ। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रिपोर्ट**, फिर **स्कोरकार्ड और रैंकिंग** खोलें। रैंकिंग का प्रकार **कर्मचारी** चुनें। | ब्रांच के कर्मचारियों की रैंकिंग दिखती है। | | |
| 2 | Mumbai Operations Executive की पंक्ति पर क्लिक करें, फिर **पूरा स्कोरकार्ड खोलें**। | स्कोरकार्ड स्कोर, रैंक और **समय के साथ स्कोर** के साथ खुलता है। | | |
| 3 | **स्कोर किससे बना है** पढ़ें। | **समय पर स्वीकार किया**, **समय सीमा के भीतर** और **प्लेसमेंट सफलता** जैसे माप गिनती (जैसे "औसत 12 मिनट") और स्कोर में हिस्से के साथ दिखते हैं। जिस माप का डेटा नहीं है उस पर **कोई डेटा नहीं** लिखा है और वह शामिल नहीं। | | |
| 4 | स्वीकार करने का समय एक्ज़ीक्यूटिव के टास्क इतिहास से मिलाएँ। | आँकड़े पहले से भरे टास्क से मेल खाते हैं। | | |

---

### UAT-M10-03 — Open a broker (vendor) scorecard (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Managing Director (md) or Branch Manager (bm.mumbai), web portal |
| Test data | Broker DEMO-V1 (Demo Transport Co) with the seeded quotes on PLC-DEMO-001 and ENQ-DEMO-002. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Reports**, then **Scorecards and league**. Choose league view **Brokers**. | The broker scores list opens. | | |
| 2 | Type "DEMO-V1" or "Demo Transport" in **Search broker name or code**. | Demo Transport Co is listed. | | |
| 3 | Open its scorecard. | The measures **Quoted when asked**, **Response speed**, **Reliability** and **Competitive price** are shown, with **Quotes** and **Trips** counts. A broker with few trips is marked **Few tasks**. | | |
| 4 | Look for any client rate or margin on the page. | None is shown; only broker-side figures appear. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मैनेजिंग डायरेक्टर (md) या ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | ब्रोकर DEMO-V1 (Demo Transport Co), PLC-DEMO-001 और ENQ-DEMO-002 पर पहले से भरे कोटेशन के साथ। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रिपोर्ट**, फिर **स्कोरकार्ड और रैंकिंग** खोलें। रैंकिंग का प्रकार **ब्रोकर** चुनें। | ब्रोकर स्कोर की सूची खुलती है। | | |
| 2 | **ब्रोकर का नाम या कोड खोजें** में "DEMO-V1" या "Demo Transport" लिखें। | Demo Transport Co सूची में दिखता है। | | |
| 3 | उसका स्कोरकार्ड खोलें। | **माँगने पर कोटेशन दिया**, **जवाब की गति**, **भरोसेमंद** और **प्रतिस्पर्धी भाव** के माप **कोटेशन** और **फेरे** की गिनती के साथ दिखते हैं। कम फेरे वाला ब्रोकर **कम काम** से चिह्नित है। | | |
| 4 | पेज पर क्लाइंट रेट या मार्जिन खोजें। | कोई नहीं दिखता; सिर्फ़ ब्रोकर की तरफ़ के आँकड़े हैं। | | |

---

### UAT-M10-04 — Inactive-broker review list (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Regional Manager or Branch Manager (bm.mumbai) with access to the list, web portal |
| Test data | Coordinator to prepare: a broker with no quote or activity for longer than the limit shown on screen (the page says "Listed after N days with no quote or activity"), and DEMO-V1 who is active. |
| Status | Ready for the list. The review actions (keep, deactivate, contact) and the monthly automatic status change are not built yet; do not mark that part as failed. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Reports**, then **Scorecards and league**. Choose league view **Inactive brokers**. | The list opens with the rule text "Listed after N days with no quote or activity." | | |
| 2 | Find the prepared quiet broker. | It is listed with **Quiet for** (days), **Last activity** and **Reached by** (**App** or **Phone only**). | | |
| 3 | Look for DEMO-V1. | The active broker is not listed. | | |
| 4 | If every broker is active. | The page says "No inactive brokers. Everyone has been active recently." | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | रीजनल मैनेजर या ब्रांच मैनेजर (bm.mumbai) जिसे यह सूची दिखती हो, वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: ऐसा ब्रोकर जिसने स्क्रीन पर लिखी सीमा से ज़्यादा दिन कोई कोटेशन या गतिविधि नहीं की (पेज पर लिखा है "N दिन बिना कोटेशन या गतिविधि के"), और DEMO-V1 जो सक्रिय है। |
| स्थिति | सूची की जाँच के लिए तैयार। समीक्षा की कार्रवाइयाँ (रखें, निष्क्रिय करें, संपर्क करें) और हर महीने अपने-आप स्थिति बदलना अभी बना नहीं है; इस हिस्से को फेल न लिखें। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रिपोर्ट**, फिर **स्कोरकार्ड और रैंकिंग** खोलें। रैंकिंग का प्रकार **निष्क्रिय ब्रोकर** चुनें। | सूची नियम के वाक्य "N दिन बिना कोटेशन या गतिविधि के बाद सूची में।" के साथ खुलती है। | | |
| 2 | तैयार किया हुआ शांत ब्रोकर खोजें। | वह **निष्क्रिय** (दिन), **आख़िरी गतिविधि** और **संपर्क माध्यम** (**ऐप** या **सिर्फ़ फ़ोन**) के साथ दिखता है। | | |
| 3 | DEMO-V1 को खोजें। | सक्रिय ब्रोकर सूची में नहीं है। | | |
| 4 | अगर सभी ब्रोकर सक्रिय हैं। | पेज लिखता है "कोई निष्क्रिय ब्रोकर नहीं। सभी हाल में सक्रिय रहे हैं।" | | |

---

### UAT-M10-05 — Broker views own score in the Partner app (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Partner (DEMO-V1, mobile 98765 43210), Partner mobile app |
| Test data | DEMO-V1 with seeded quotes. A broker needs at least the minimum number of trips in the month to be ranked, otherwise the app says "Not ranked yet". |
| Status | Ready. Check carefully step 4: the app also has a **Top 10 brokers** board (see note). |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in to the Partner app with the OTP for 98765 43210. Open **My score**. | The score "out of 100" for **This month** and **Your rank** show. If there are too few trips: "Not ranked yet" with how many trips are needed. | | |
| 2 | Check that the screen shows no rates of other brokers and no client information. | None shown. | | |
| 3 | Tap **Top 10 brokers**. | The **Leaderboard** for the month opens; your own line is marked **You**. | | |
| 4 | Look at the other lines on the board. | Note whether other brokers' names appear. The catalogue expects no other broker names; the built board lists the top 10. Write what you see in Notes. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | पार्टनर (DEMO-V1, मोबाइल 98765 43210), पार्टनर मोबाइल ऐप |
| टेस्ट डेटा | DEMO-V1 पहले से भरे कोटेशन के साथ। रैंक के लिए महीने में कम से कम तय संख्या में फेरे चाहिए, वरना ऐप "अभी रैंक नहीं" दिखाता है। |
| स्थिति | तैयार। स्टेप 4 ध्यान से देखें: ऐप में **टॉप 10 ब्रोकर** बोर्ड भी है (नीचे नोट देखें)। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पार्टनर ऐप में 98765 43210 के OTP से लॉगिन करें। **मेरा स्कोर** खोलें। | **इस महीने** का "100 में से" स्कोर और **आपकी रैंक** दिखती है। फेरे कम हों तो "अभी रैंक नहीं" और कितने फेरे चाहिए, यह दिखता है। | | |
| 2 | देखें कि स्क्रीन पर दूसरे ब्रोकर के रेट या क्लाइंट की जानकारी नहीं है। | कुछ नहीं दिखता। | | |
| 3 | **टॉप 10 ब्रोकर** पर टैप करें। | उस महीने का **रैंकिंग** खुलता है; आपकी अपनी लाइन **आप** से चिह्नित है। | | |
| 4 | बोर्ड की बाकी लाइनें देखें। | नोट करें कि दूसरे ब्रोकरों के नाम दिखते हैं या नहीं। कैटलॉग के हिसाब से दूसरे ब्रोकर के नाम नहीं दिखने चाहिए; बनाए गए बोर्ड में टॉप 10 की सूची है। जो दिखे वह टिप्पणी में लिखें। | | |
