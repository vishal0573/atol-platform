# UAT M13 - Dashboards and reports | डैशबोर्ड और रिपोर्ट

This file covers the dashboards (Overview), funnels, registers, Excel export and scheduled reports. Test logins and how to record results are in [README.md](README.md).

इस फ़ाइल में डैशबोर्ड (ओवरव्यू), फ़नल, रजिस्टर, एक्सेल एक्सपोर्ट और तय समय की रिपोर्ट के टेस्ट हैं। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M13-01 | Enquiry funnel by branch reconciles | P1 | Ready |
| UAT-M13-02 | Drill from funnel to register | P1 | Ready |
| UAT-M13-03 | Excel export hides confidential columns | P1 | Ready |
| UAT-M13-04 | Vehicle share by source | P1 | Ready |
| UAT-M13-05 | Scheduled weekly report | P2 | Blocked until the ATOL sales mailbox / email sending is connected |
| UAT-M13-06 | Dashboard loads in under 2 seconds | P1 | Ready |

---

### UAT-M13-01 — Enquiry funnel by branch reconciles with the register (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | CMO (or MD), web portal |
| Test data | Branch Mumbai demo enquiries ENQ-DEMO-001 to ENQ-DEMO-004 (client DEMO-C1). Coordinator to prepare: a CMO login if ATOL wants to test as CMO (the MD login can be used instead); a target percentage set for enquiry conversion (there is no screen for setting targets, the delivery team sets it); optionally the 24-month demo history loaded for richer figures. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in and open Reports > Funnels. | The Funnels page opens with "Enquiry funnel" and "Placement funnel". The line "Data as of ..." is shown. | | |
| 2 | In "Period" choose "Last 30 days" (or "Custom range" covering the demo enquiries). | Figures change to the chosen period. | | |
| 3 | In "Group by" choose "Branch". | One block per branch appears ("By Branch"), each with stages such as Received, Rate sent in time, Converted. | | |
| 4 | Note "Received" and "Converted" for Mumbai. Open Reports > Registers > "Enquiries", filter Branch = Mumbai and the same dates, and count the rows. | The count of rows equals "Received" for Mumbai. | | |
| 5 | Back on Funnels, look at the conversion tile/line. | The conversion percentage is shown, and the target line ("Target ...%") with "target ... met" or "below target" appears. If no target is set it says "no target set". | | |
| 6 | Switch "Chart or table" to "Table". | The same numbers are shown as a table. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सीएमओ (या एमडी), वेब पोर्टल |
| टेस्ट डेटा | मुंबई ब्रांच की डेमो पूछताछ ENQ-DEMO-001 से ENQ-DEMO-004 (क्लाइंट DEMO-C1)। कोऑर्डिनेटर तैयार करें: सीएमओ लॉगिन (चाहें तो एमडी लॉगिन से भी चलेगा); पूछताछ से काम बनने की दर का टारगेट (टारगेट तय करने की स्क्रीन नहीं है, यह डिलीवरी टीम सेट करती है); चाहें तो 24 महीने का डेमो इतिहास। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | लॉगिन करें और रिपोर्ट > फ़नल खोलें। | फ़नल पेज खुलता है, "पूछताछ फ़नल" और "प्लेसमेंट फ़नल" दिखते हैं। "डेटा ... तक का" लाइन दिखती है। | | |
| 2 | "अवधि" में "पिछले 30 दिन" चुनें (या "अपनी तारीखें" में डेमो पूछताछ वाली तारीखें)। | आँकड़े चुनी अवधि के हिसाब से बदलते हैं। | | |
| 3 | "इसके हिसाब से बाँटें" में "ब्रांच" चुनें। | हर ब्रांच का अलग हिस्सा दिखता है, जिसमें आई, रेट समय पर भेजा, काम बना जैसे चरण हैं। | | |
| 4 | मुंबई की "आई" और "काम बना" संख्या नोट करें। फिर रिपोर्ट > रजिस्टर > "पूछताछ" खोलें, ब्रांच = मुंबई और वही तारीखें चुनकर पंक्तियाँ गिनें। | पंक्तियों की गिनती मुंबई की "आई" संख्या के बराबर है। | | |
| 5 | फ़नल पर लौटकर काम बनने की दर वाली लाइन देखें। | प्रतिशत दिखता है, साथ में "टारगेट ...%" और "टारगेट ...% पूरा" या "टारगेट ...% से कम"। टारगेट सेट न हो तो "टारगेट तय नहीं" दिखता है। | | |
| 6 | "चार्ट या टेबल" में "टेबल" चुनें। | वही आँकड़े टेबल में दिखते हैं। | | |

---

### UAT-M13-02 — Drill from funnel to register (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | CMO (or MD), web portal |
| Test data | Same as UAT-M13-01 (Mumbai demo enquiries). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Reports > Funnels, period "Last 30 days", group by "Branch". | Funnel per branch is shown. | | |
| 2 | For Mumbai, note the number against "Received". | A number is shown. | | |
| 3 | Click "View list" next to that stage. | The Enquiries register opens, already filtered (filter chips show the branch and dates). | | |
| 4 | Count the rows / read the total at the register. | The total equals the number noted in step 2. | | |
| 5 | Remove one filter chip (for example the Branch chip). | The list widens to more branches; the chip disappears. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सीएमओ (या एमडी), वेब पोर्टल |
| टेस्ट डेटा | UAT-M13-01 जैसा (मुंबई की डेमो पूछताछ)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | रिपोर्ट > फ़नल खोलें, अवधि "पिछले 30 दिन", "ब्रांच" के हिसाब से बाँटें। | हर ब्रांच का फ़नल दिखता है। | | |
| 2 | मुंबई के लिए "आई" के आगे की संख्या नोट करें। | एक संख्या दिखती है। | | |
| 3 | उस चरण के पास "सूची देखें" पर क्लिक करें। | पूछताछ रजिस्टर खुलता है, पहले से फ़िल्टर लगे हुए (ब्रांच और तारीखों के चिप दिखते हैं)। | | |
| 4 | रजिस्टर में पंक्तियाँ गिनें / कुल पढ़ें। | कुल वही है जो स्टेप 2 में नोट किया था। | | |
| 5 | कोई एक फ़िल्टर चिप (जैसे ब्रांच वाला) हटाएँ। | सूची में और ब्रांच की पंक्तियाँ आ जाती हैं; चिप गायब हो जाता है। | | |

---

### UAT-M13-03 — Excel export hides confidential columns (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai@atol.local), web portal. Compare with Marketing Executive (mkt.mumbai@atol.local). |
| Test data | Placements PLC-DEMO-001 and PLC-DEMO-002, enquiries ENQ-DEMO-001 to 004 (Mumbai). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open Reports > Registers > "Placements". | The register opens. Columns such as "Client rate" and "Margin" are NOT shown. | | |
| 2 | Click "Export" and choose "Excel (.xlsx)". | A message "Preparing your file..." then "Downloaded ... (n rows)". The file is saved. | | |
| 3 | Open the downloaded Excel file. | No "Client rate" or "Margin" column and no such values anywhere in the sheet. The row count matches the screen. | | |
| 4 | Repeat steps 1 to 3 for "Enquiries" and "Quotes" registers. | Same result: confidential columns are absent on screen and in the file. | | |
| 5 | Sign out, sign in as the Marketing Executive and open Reports > Registers > "Enquiries". | "Client rate" is visible for this role (it is allowed for marketing). | | |
| 6 | Export "CSV (.csv)" as the Operations Executive from any register. | Same: no confidential column in the CSV. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local), वेब पोर्टल। तुलना के लिए मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai@atol.local)। |
| टेस्ट डेटा | प्लेसमेंट PLC-DEMO-001 और PLC-DEMO-002, पूछताछ ENQ-DEMO-001 से 004 (मुंबई)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। रिपोर्ट > रजिस्टर > "प्लेसमेंट" खोलें। | रजिस्टर खुलता है। "क्लाइंट रेट" और "मार्जिन" जैसे कॉलम नहीं दिखते। | | |
| 2 | "एक्सपोर्ट करें" दबाकर "एक्सेल (.xlsx)" चुनें। | पहले "आपकी फ़ाइल बन रही है...", फिर "... डाउनलोड हो गई (n पंक्तियाँ)"। फ़ाइल सेव होती है। | | |
| 3 | डाउनलोड हुई एक्सेल फ़ाइल खोलें। | शीट में कहीं भी "क्लाइंट रेट" या "मार्जिन" कॉलम या उनकी वैल्यू नहीं है। पंक्तियों की गिनती स्क्रीन से मिलती है। | | |
| 4 | "पूछताछ" और "कोटेशन" रजिस्टर के लिए स्टेप 1 से 3 दोहराएँ। | वही नतीजा: गोपनीय कॉलम स्क्रीन और फ़ाइल दोनों में नहीं हैं। | | |
| 5 | लॉग आउट करके मार्केटिंग एक्ज़ीक्यूटिव से लॉगिन करें, रिपोर्ट > रजिस्टर > "पूछताछ" खोलें। | इस भूमिका को "क्लाइंट रेट" दिखता है (मार्केटिंग के लिए अनुमत है)। | | |
| 6 | ऑपरेशंस एक्ज़ीक्यूटिव से किसी रजिस्टर से "सीएसवी (.csv)" एक्सपोर्ट करें। | CSV में भी कोई गोपनीय कॉलम नहीं है। | | |

---

### UAT-M13-04 — Vehicle share by source (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | MD (md@atol.local), web portal |
| Test data | Confirmed vehicles on PLC-DEMO-001, PLC-DEMO-002 and completed placements PLC-DEMO-H01 to H08 (Mumbai-Pune) from own fleet, owner and broker sources. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Reports > Funnels and find the card "Vehicles by source". | The card shows shares for "Own fleet", "Lorry owner", "Broker", "Broker-cum-owner" and, if any, "Source not recorded". | | |
| 2 | Add up all the percentages shown. | They add up to 100 (small rounding of 0.1 is acceptable). | | |
| 3 | Open Reports > Registers > "Placements" for the same dates and count vehicles by source from the allocation details. | The counts match the card (each source number divided by the total). | | |
| 4 | Change "Period" to another range. | The card updates; if no vehicles are confirmed it says "No confirmed vehicles in this period." | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एमडी (md@atol.local), वेब पोर्टल |
| टेस्ट डेटा | PLC-DEMO-001, PLC-DEMO-002 की कन्फर्म गाड़ियाँ और पूरे हुए प्लेसमेंट PLC-DEMO-H01 से H08 (मुंबई-पुणे), अपनी गाड़ी, मालिक और ब्रोकर स्रोत से। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | रिपोर्ट > फ़नल खोलें और "स्रोत के हिसाब से गाड़ियाँ" कार्ड देखें। | कार्ड में "अपनी गाड़ी", "गाड़ी मालिक", "ब्रोकर", "ब्रोकर और मालिक" और (हो तो) "स्रोत दर्ज नहीं" का हिस्सा दिखता है। | | |
| 2 | दिखे सारे प्रतिशत जोड़ें। | जोड़ 100 आता है (0.1 का छोटा फ़र्क चलेगा)। | | |
| 3 | रिपोर्ट > रजिस्टर > "प्लेसमेंट" में वही तारीखें लगाकर आवंटन की जानकारी से स्रोत के हिसाब से गाड़ियाँ गिनें। | गिनती कार्ड से मिलती है। | | |
| 4 | "अवधि" बदलकर दूसरी रेंज चुनें। | कार्ड बदलता है; कोई कन्फर्म गाड़ी न हो तो "इस अवधि में कोई कन्फर्म गाड़ी नहीं।" दिखता है। | | |

---

### UAT-M13-05 — Scheduled weekly report (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | MD (md@atol.local), web portal |
| Test data | Coordinator to prepare: two test users with the chosen role and a working email address each. |
| Status | Blocked until the ATOL mailbox / email sending is connected (the report is sent by email) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Reports > Scheduled reports and click "New schedule". Fill Name, Report ("Enquiry funnel"), How often "Every week", Day, Time, Period covered "Last 7 days", and "Send to roles". Save. | "Schedule saved." The schedule is listed with its time ("Every Monday at 07:30" style) and switched On. | | |
| 2 | Click "Send now" and confirm. | A result line such as "Sent 2, skipped 0, failed 0." appears. | | |
| 3 | Open "Run log" for the schedule. | One entry with status "Done" and counts sent, skipped, failed. | | |
| 4 | Check the inbox of a user holding the chosen role. | The report email arrived (with Excel if chosen). A person without access to the report is listed as skipped with the reason. | | |

Can be checked now: steps 1 and 3 (schedule can be created and appears; run log shows skipped with reason "email sending is not set up"). Delivery itself waits for the mailbox.

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | एमडी (md@atol.local), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: चुनी भूमिका वाले दो टेस्ट यूज़र, हर एक का चालू ईमेल पता। |
| स्थिति | ब्लॉक — ATOL का मेलबॉक्स / ईमेल भेजना जुड़ने तक (रिपोर्ट ईमेल से जाती है) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | रिपोर्ट > तय समय की रिपोर्ट खोलें और "नया शेड्यूल" दबाएँ। नाम, रिपोर्ट ("पूछताछ फ़नल"), कितनी बार "हर सप्ताह", दिन, समय, कवर की अवधि "पिछले 7 दिन" और "भूमिकाओं को भेजें" भरकर सेव करें। | "शेड्यूल सहेजा गया।" शेड्यूल सूची में समय के साथ दिखता है और "चालू" है। | | |
| 2 | "अभी भेजें" दबाकर पुष्टि करें। | "भेजे 2, छोड़े 0, विफल 0।" जैसी लाइन दिखती है। | | |
| 3 | उस शेड्यूल का "रन लॉग" खोलें। | एक एंट्री, स्थिति "पूरा", और भेजे / छोड़े / विफल की गिनती। | | |
| 4 | चुनी भूमिका वाले यूज़र का इनबॉक्स देखें। | रिपोर्ट का ईमेल आया है (एक्सेल चुना हो तो साथ में)। जिसे रिपोर्ट की अनुमति नहीं है, वह कारण के साथ "छोड़े" में दिखता है। | | |

अभी जो जाँचा जा सकता है: स्टेप 1 और 3 (शेड्यूल बनता और दिखता है; रन लॉग में कारण "ईमेल भेजना सेट नहीं है")। असली डिलीवरी मेलबॉक्स जुड़ने के बाद।

---

### UAT-M13-06 — Dashboard loads in under 2 seconds (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | MD, Branch Manager (bm.mumbai@atol.local), web portal on office internet |
| Test data | Demo data is enough. For a realistic check, coordinator to load the 24-month demo history first. A phone stopwatch is needed. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | On office internet, sign in as the MD and note the time. | Login works. | | |
| 2 | Click "Overview" in the sidebar and start the stopwatch at the click. Stop when all tiles show numbers (no loading skeletons). | The dashboard is ready in under 2 seconds. Write the time in Notes. | | |
| 3 | Open Reports > Funnels and time it the same way. | Ready in under 2 seconds. | | |
| 4 | Open Reports > Registers > "Enquiries" and time it. | First page of rows appears in under 2 seconds. | | |
| 5 | Sign in as the Branch Manager and time "Overview". | Under 2 seconds. Repeat each screen 3 times and note the slowest. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एमडी, ब्रांच मैनेजर (bm.mumbai@atol.local), ऑफ़िस इंटरनेट पर वेब पोर्टल |
| टेस्ट डेटा | डेमो डेटा काफ़ी है। असली जैसी जाँच के लिए कोऑर्डिनेटर पहले 24 महीने का डेमो इतिहास लोड करें। फ़ोन का स्टॉपवॉच चाहिए। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑफ़िस इंटरनेट पर एमडी से लॉगिन करें। | लॉगिन हो जाता है। | | |
| 2 | साइडबार में "ओवरव्यू" पर क्लिक करते ही स्टॉपवॉच चालू करें। सारे टाइल में संख्या आ जाए (लोडिंग वाली पट्टियाँ हट जाएँ) तब रोकें। | डैशबोर्ड 2 सेकंड से कम में तैयार। समय टिप्पणी में लिखें। | | |
| 3 | रिपोर्ट > फ़नल खोलकर वैसे ही समय नापें। | 2 सेकंड से कम। | | |
| 4 | रिपोर्ट > रजिस्टर > "पूछताछ" खोलकर समय नापें। | पंक्तियों का पहला पन्ना 2 सेकंड से कम में दिखता है। | | |
| 5 | ब्रांच मैनेजर से लॉगिन करके "ओवरव्यू" का समय नापें। | 2 सेकंड से कम। हर स्क्रीन 3 बार देखें और सबसे धीमा समय लिखें। | | |
