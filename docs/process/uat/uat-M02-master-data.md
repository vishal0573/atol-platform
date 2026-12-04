# UAT M02 - Master data and Excel import / मास्टर डेटा और Excel इम्पोर्ट

This file covers locations, routes, vehicle types, clients, reason codes, holidays and loading lists from Excel. For test logins and how to record results, see [README](README.md).

इस फ़ाइल में लोकेशन, रूट, गाड़ी के प्रकार, क्लाइंट, कारण कोड, छुट्टियाँ और Excel से सूची लोड करना है। लॉगिन और रिज़ल्ट लिखने का तरीका [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M2-01 | Excel with invalid rows shows errors | P1 | Ready |
| UAT-M2-02 | Corrected file approved and loaded | P1 | Ready |
| UAT-M2-03 | Bengaluru and Bangalore find the same place | P1 | Ready |
| UAT-M2-04 | Route to a place that does not exist | P1 | Ready (behaves differently, see note) |
| UAT-M2-05 | Duplicate vehicle type is flagged | P2 | Ready |
| UAT-M2-06 | Holiday is skipped by timers | P2 | Ready (coordinator prepares a task) |

Menu path: **Administration** > **Masters** (मास्टर) with tabs Locations, Routes, Vehicle types, Clients, Reason codes; **Administration** > **Excel import**; **Administration** > **Holidays**.

---

### UAT-M2-01 — Excel with invalid rows shows errors (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, web portal |
| Test data | Coordinator to prepare: an Excel file "locations-uat.xlsx" made from the downloaded template, with 100 city rows of which exactly 3 are wrong (for example a PIN with 5 digits, a missing state, and a city repeated twice in the file). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Excel import. Under Locations click "Start import". | The steps are shown: Template, Upload, Check and approve, Done. | | |
| 2 | Click "Download template" and check the columns. | The template downloads with Required columns marked and an example row. | | |
| 3 | Click "Continue to upload". Choose "locations-uat.xlsx" and click "Upload and check". | "Checking the file..." appears, then the review page. | | |
| 4 | Read the counts at the top. | Rows 100, with errors 3, and the rest Ready. "3 rows have errors" is shown. | | |
| 5 | Look at the error list. | Each error shows Row, Column, Problem and How to fix (for example "PIN must be a 6-digit PIN"). | | |
| 6 | Click "Download error file". Open it in Excel. | The file lists the 3 rows with row numbers and reasons. | | |
| 7 | Try to approve. | Approval is not allowed while the file has errors (or only the clean rows are offered, as the screen says). Nothing is saved yet. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: डाउनलोड किए टेम्पलेट से बनी Excel फ़ाइल "locations-uat.xlsx", जिसमें 100 शहर हों और ठीक 3 पंक्तियाँ गलत हों (जैसे 5 अंक का PIN, राज्य खाली, और फ़ाइल में एक शहर दो बार)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > Excel इम्पोर्ट खोलें। "लोकेशन" के नीचे "इम्पोर्ट शुरू करें" दबाएँ। | चरण दिखते हैं: टेम्पलेट, अपलोड, जाँचें और मंज़ूर करें, पूरा। | | |
| 2 | "टेम्पलेट डाउनलोड करें" दबाकर कॉलम देखें। | टेम्पलेट डाउनलोड होता है, "ज़रूरी" कॉलम और उदाहरण की पंक्ति के साथ। | | |
| 3 | "अपलोड पर आगे बढ़ें" दबाएँ। "locations-uat.xlsx" चुनें और "अपलोड करें और जाँचें" दबाएँ। | "फ़ाइल जाँची जा रही है..." दिखता है, फिर जाँच का पेज खुलता है। | | |
| 4 | ऊपर की गिनती पढ़ें। | पंक्तियाँ 100, गलती वाली 3, बाकी "तैयार"। "3 पंक्तियों में गलती है" दिखता है। | | |
| 5 | गलतियों की सूची देखें। | हर गलती में पंक्ति, कॉलम, समस्या और "कैसे ठीक करें" दिखता है (जैसे "PIN 6 अंकों का PIN होना चाहिए")। | | |
| 6 | "गलती वाली फ़ाइल डाउनलोड करें" दबाएँ और Excel में खोलें। | फ़ाइल में वे 3 पंक्तियाँ पंक्ति नंबर और कारण के साथ हैं। | | |
| 7 | मंज़ूर करने की कोशिश करें। | गलतियाँ रहते मंज़ूरी नहीं होती (या स्क्रीन के अनुसार सिर्फ़ सही पंक्तियाँ मंज़ूर होती हैं)। अभी कुछ सेव नहीं हुआ। | | |

---

### UAT-M2-02 — Corrected file approved and loaded (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, web portal |
| Test data | The corrected file "locations-uat-fixed.xlsx" (100 correct rows) from the previous script. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | In the import centre click "Upload a corrected file" (or start Locations import again) and upload "locations-uat-fixed.xlsx". | "No errors found. You can approve this import." is shown with 100 rows Ready. | | |
| 2 | If some rows "Already exist", choose what happens to them: "Skip them" or "Update the existing records". | The choice is accepted. | | |
| 3 | Click "Approve import" and confirm. | "Import complete" shows how many were added, updated and skipped. The toast says "Import saved." | | |
| 4 | Open Administration > Masters > Locations and search a few of the new cities. | The cities are in the list. | | |
| 5 | Open the Import history on the Excel import page. | The import is listed with rows and errors count (0). | | |
| 6 | Open Administration > Audit log and filter the latest entries. | An entry for this import is written, with who approved it and when. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल |
| टेस्ट डेटा | पिछली स्क्रिप्ट की ठीक की हुई फ़ाइल "locations-uat-fixed.xlsx" (100 सही पंक्तियाँ)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | इम्पोर्ट सेंटर में "ठीक की हुई फ़ाइल अपलोड करें" दबाएँ (या लोकेशन इम्पोर्ट दोबारा शुरू करें) और "locations-uat-fixed.xlsx" अपलोड करें। | "कोई गलती नहीं मिली। आप इस इम्पोर्ट को मंज़ूर कर सकते हैं।" दिखता है, 100 पंक्तियाँ "तैयार"। | | |
| 2 | अगर कुछ पंक्तियाँ "पहले से मौजूद" हैं तो चुनें: "छोड़ दें" या "पुराने रिकॉर्ड अपडेट करें"। | चुनाव मान लिया जाता है। | | |
| 3 | "इम्पोर्ट मंज़ूर करें" दबाएँ और पक्का करें। | "इम्पोर्ट पूरा हुआ" में जुड़े, अपडेट हुए और छोड़े गए की गिनती दिखती है। संदेश "इम्पोर्ट सेव हो गया।" आता है। | | |
| 4 | एडमिन > मास्टर > लोकेशन खोलकर कुछ नए शहर खोजें। | शहर सूची में हैं। | | |
| 5 | Excel इम्पोर्ट पेज पर "इम्पोर्ट का इतिहास" खोलें। | यह इम्पोर्ट पंक्तियों और गलतियों की गिनती (0) के साथ सूची में है। | | |
| 6 | एडमिन > ऑडिट लॉग खोलकर ताज़ा एंट्री देखें। | इस इम्पोर्ट की एंट्री दर्ज है, किसने मंज़ूर किया और कब, यह दिखता है। | | |

---

### UAT-M2-03 — Bengaluru and Bangalore find the same place (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai@atol.local), web portal; Administrator for the Masters check |
| Test data | Location "Bengaluru" (also known as Bangalore, Blr, बेंगलुरु, बैंगलोर) from the seeded masters. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Enquiries > New enquiry and choose a client (DEMO-C1). In the route area, type "Bengaluru" in "From". | Bengaluru is offered. | | |
| 2 | Clear it and type "Bangalore". | The same place, Bengaluru, is offered. | | |
| 3 | Type "बेंगलुरु" (Hindi spelling). | The same place is offered again. | | |
| 4 | As Administrator open Administration > Masters > Locations and type "Bangalore" in the search box. | Bengaluru is listed with the note "Matched on: Bangalore". Only one record exists. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एग्ज़ीक्यूटिव (mkt.mumbai@atol.local), वेब पोर्टल; मास्टर जाँच के लिए एडमिन |
| टेस्ट डेटा | मास्टर में मौजूद लोकेशन "Bengaluru" (दूसरे नाम: Bangalore, Blr, बेंगलुरु, बैंगलोर)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पूछताछ > नई इन्क्वायरी खोलें और क्लाइंट (DEMO-C1) चुनें। रूट वाले हिस्से में "कहाँ से" में "Bengaluru" लिखें। | Bengaluru सुझाव में आता है। | | |
| 2 | इसे मिटाकर "Bangalore" लिखें। | वही जगह, Bengaluru, सुझाव में आती है। | | |
| 3 | "बेंगलुरु" (हिन्दी स्पेलिंग) लिखें। | वही जगह फिर आती है। | | |
| 4 | एडमिन से एडमिन > मास्टर > लोकेशन खोलें और खोज में "Bangalore" लिखें। | Bengaluru सूची में "इस नाम से मिला: Bangalore" के साथ दिखता है। रिकॉर्ड सिर्फ़ एक है। | | |

---

### UAT-M2-04 — Route to a place that does not exist (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, web portal; Marketing Executive for step 5 |
| Test data | Coordinator to prepare: a routes Excel file with one row whose "To" city is a made-up name, "Testpur". Existing route for comparison: Mumbai-Pune. |
| Status | Ready |

Note for the coordinator: the catalogue says "rejected on save". In the built screens a route is made by choosing places from the list, so a missing place cannot be picked at all. In the Excel import it is rejected and the missing place is named. Both are tested below.

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Masters > Routes > "Add route". In "To" search "Testpur". | No match is offered, so the route cannot be saved with that place. | | |
| 2 | Open Administration > Excel import > Routes and upload the routes file with the "Testpur" row. | The review shows 1 error row. | | |
| 3 | Read the error. | It says: City "Testpur" was not found, with the hint to add the city in Locations first or correct the spelling. | | |
| 4 | Try to approve the import. | The bad row is not loaded. | | |
| 5 | As Marketing, open New enquiry and choose From Mumbai and To a place with no route between. | The screen says there is no route between the two places and offers "Add this route". | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल; स्टेप 5 के लिए मार्केटिंग एग्ज़ीक्यूटिव |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: रूट की Excel फ़ाइल जिसमें एक पंक्ति का "कहाँ तक" शहर बनावटी नाम "Testpur" हो। तुलना के लिए मौजूद रूट: Mumbai-Pune। |
| स्थिति | तैयार |

कोऑर्डिनेटर के लिए नोट: कैटलॉग में "सेव पर रिजेक्ट" लिखा है। बने हुए स्क्रीन में रूट सूची से जगह चुनकर बनता है, इसलिए मौजूद न हो तो जगह चुनी ही नहीं जा सकती। Excel इम्पोर्ट में पंक्ति रिजेक्ट होती है और गायब जगह का नाम बताया जाता है। दोनों नीचे जाँचें।

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > मास्टर > रूट > "रूट जोड़ें" खोलें। "कहाँ तक" में "Testpur" खोजें। | कोई नतीजा नहीं मिलता, इसलिए इस जगह के साथ रूट सेव नहीं हो सकता। | | |
| 2 | एडमिन > Excel इम्पोर्ट > रूट में "Testpur" वाली फ़ाइल अपलोड करें। | जाँच में 1 पंक्ति में गलती दिखती है। | | |
| 3 | गलती पढ़ें। | लिखा है: शहर "Testpur" नहीं मिला, और सुझाव कि पहले लोकेशन में शहर जोड़ें या स्पेलिंग ठीक करें। | | |
| 4 | इम्पोर्ट मंज़ूर करने की कोशिश करें। | गलत पंक्ति लोड नहीं होती। | | |
| 5 | मार्केटिंग से नई इन्क्वायरी खोलें, "कहाँ से" Mumbai और "कहाँ तक" ऐसी जगह चुनें जिसके बीच रूट नहीं है। | स्क्रीन बताती है कि दोनों जगहों के बीच रूट नहीं है और "यह रूट जोड़ें" का बटन देती है। | | |

---

### UAT-M2-05 — Duplicate vehicle type is flagged (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | System Administrator, web portal |
| Test data | Coordinator to confirm that a vehicle type named "32ft" (or similar) exists in Masters. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Masters > Vehicle types and click "Add vehicle type". | The form opens. The hint says near-duplicates like "32 ft" and "32ft" are flagged. | | |
| 2 | Choose a category, enter the name "32 ft" (with a space) and the other details of the existing type. Save. | A box "A similar entry exists" shows the existing name. | | |
| 3 | Click "Go back and check". | You return to the form; nothing is created. | | |
| 4 | Save again and choose "Create anyway" only if the coordinator says so. Then deactivate the test entry. | It is created only after this extra confirmation. Deactivate asks "Deactivate <name>?" and the entry then shows Inactive. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर पक्का करें कि मास्टर में "32ft" (या मिलता-जुलता) नाम का गाड़ी का प्रकार मौजूद है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > मास्टर > गाड़ी के प्रकार खोलें और "गाड़ी का प्रकार जोड़ें" दबाएँ। | फ़ॉर्म खुलता है। संकेत में लिखा है कि "32 ft" और "32ft" जैसे मिलते-जुलते नाम पकड़े जाते हैं। | | |
| 2 | श्रेणी चुनें, नाम "32 ft" (बीच में स्पेस) लिखें और बाकी जानकारी मौजूद प्रकार जैसी भरें। सेव करें। | "मिलती-जुलती एंट्री मौजूद है" का बॉक्स मौजूदा नाम के साथ दिखता है। | | |
| 3 | "वापस जाकर देखें" दबाएँ। | फ़ॉर्म पर लौट आते हैं; कुछ नहीं बनता। | | |
| 4 | फिर सेव करें और कोऑर्डिनेटर कहे तभी "फिर भी बनाएँ" चुनें। फिर टेस्ट एंट्री को बंद करें। | यह सिर्फ़ इस अतिरिक्त पुष्टि के बाद बनता है। "बंद करें" पर "<नाम> बंद करें?" पूछता है और एंट्री "बंद" दिखती है। | | |

---

### UAT-M2-06 — Holiday is skipped by timers (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | System Administrator (holiday), Operations Executive (task), web portal |
| Test data | Branch Mumbai. Coordinator to prepare: a task for exec.mumbai@atol.local whose timer will run across a holiday date. Use a holiday date the coordinator chooses (for example the next working day). Remove the test holiday afterwards. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Holidays. Click "Add holiday", enter a name, the date, and "Applies to" Branch: Mumbai. Save. | The holiday is listed for that year and branch. | | |
| 2 | Open Administration > Zones, regions, branches > Mumbai > "Working hours". | The hint reads: timers and escalations count only inside these hours and outside holidays. | | |
| 3 | Start the prepared task so that its deadline would fall on the holiday. Open Escalations > Tasks and the task. | The due time is shown after the holiday, not on it. | | |
| 4 | Remove the test holiday ("Remove" and confirm). | "Removed." appears. The holiday disappears, history is kept. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर (छुट्टी), ऑपरेशंस एग्ज़ीक्यूटिव (टास्क), वेब पोर्टल |
| टेस्ट डेटा | ब्रांच Mumbai। कोऑर्डिनेटर तैयार करें: exec.mumbai@atol.local का एक टास्क जिसका टाइमर छुट्टी की तारीख़ से होकर गुज़रे। छुट्टी की तारीख़ कोऑर्डिनेटर तय करे (जैसे अगला कामकाजी दिन)। बाद में टेस्ट छुट्टी हटा दें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > छुट्टियाँ खोलें। "छुट्टी जोड़ें" दबाएँ, नाम, तारीख़ भरें और "किस पर लागू" में ब्रांच: Mumbai चुनें। सेव करें। | छुट्टी उस साल और ब्रांच के लिए सूची में दिखती है। | | |
| 2 | एडमिन > ज़ोन, रीजन, ब्रांच > Mumbai > "काम के घंटे" खोलें। | संकेत लिखा है: टाइमर और एस्केलेशन सिर्फ़ इन घंटों में और छुट्टियों को छोड़कर गिने जाते हैं। | | |
| 3 | तैयार टास्क शुरू करें ताकि उसका आख़िरी समय छुट्टी पर पड़े। एस्केलेशन > टास्क और वह टास्क खोलें। | देय समय छुट्टी के बाद का दिखता है, छुट्टी वाले दिन नहीं। | | |
| 4 | टेस्ट छुट्टी "हटाएँ" और पक्का करें। | "हटा दिया।" दिखता है। छुट्टी सूची से चली जाती है, पुराना रिकॉर्ड बना रहता है। | | |
