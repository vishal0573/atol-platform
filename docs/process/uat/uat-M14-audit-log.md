# UAT M14 - Audit log | ऑडिट लॉग

This file covers the Audit log screen: who changed what and when, filters, access, and export. Test logins and how to record results are in [README.md](README.md). Only the MD, Director, CFO and System Administrator can open the Audit log.

इस फ़ाइल में ऑडिट लॉग स्क्रीन के टेस्ट हैं: किसने क्या बदला और कब, फ़िल्टर, एक्सेस और एक्सपोर्ट। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है। ऑडिट लॉग सिर्फ़ एमडी, डायरेक्टर, सीएफओ और सिस्टम एडमिनिस्ट्रेटर खोल सकते हैं।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M14-01 | Editing a quote rate is recorded | P1 | Ready |
| UAT-M14-02 | Filter by record type and by user | P1 | Ready |
| UAT-M14-03 | A user without access cannot open the Audit log | P1 | Ready |
| UAT-M14-04 | Audit entries cannot be edited or deleted | P1 | Ready |
| UAT-M14-05 | Export to Excel masks confidential values | P2 | Ready |

---

### UAT-M14-01 — Editing a quote rate is recorded (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai@atol.local) to make the change; Administrator (admin@atol.local) to check. Web portal. |
| Test data | Placement PLC-DEMO-001 with the existing quote of DEMO-V1 (Demo Transport Co). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the Operations Executive open Placements > PLC-DEMO-001, go to the quotes and use "Enter a rate for a broker" for DEMO-V1 with a new rate. Note the old rate, the new rate and the time. | The rate is saved; the quote now shows the new rate and the change is listed under "Rate changes". | | |
| 2 | Sign out. Sign in as the Administrator and open Administration > Audit log. | The Audit log opens ("Every change, who made it and when. Entries cannot be edited."). | | |
| 3 | Set "Record type" to the quote record type (for example Quote) and "Dates" to today, then click "Search". | The latest entry is your change, with "When", "User" (the Operations Executive), "Action" ("Changed" or "Created") and "Record". | | |
| 4 | Click "Show changes". | A table "Changed fields" lists "Field", "Old value", "New value". The rate shows the old value changed to the new value you noted. | | |
| 5 | Check that the time shown is within a minute of your change. | Time matches (Indian time). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | बदलाव करने के लिए ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local); जाँच के लिए एडमिनिस्ट्रेटर (admin@atol.local)। वेब पोर्टल। |
| टेस्ट डेटा | प्लेसमेंट PLC-DEMO-001 और DEMO-V1 (Demo Transport Co) का मौजूदा कोटेशन। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से प्लेसमेंट > PLC-DEMO-001 खोलें, कोटेशन में जाकर "ब्रोकर का रेट भरें" से DEMO-V1 का नया रेट डालें। पुराना रेट, नया रेट और समय नोट करें। | रेट सेव होता है; कोटेशन में नया रेट दिखता है और बदलाव "रेट में बदलाव" में दर्ज दिखता है। | | |
| 2 | लॉग आउट करें। एडमिनिस्ट्रेटर से लॉगिन करके एडमिन > ऑडिट लॉग खोलें। | ऑडिट लॉग खुलता है ("हर बदलाव, किसने किया और कब। एंट्री बदली नहीं जा सकती।")। | | |
| 3 | "रिकॉर्ड का प्रकार" में कोटेशन वाला प्रकार (जैसे Quote) और "तारीख़ें" में आज की तारीख़ चुनकर "खोजें" दबाएँ। | सबसे ताज़ा एंट्री आपका बदलाव है: "कब", "उपयोगकर्ता" (ऑपरेशंस एक्ज़ीक्यूटिव), "कार्रवाई" ("बदला" या "बनाया") और "रिकॉर्ड"। | | |
| 4 | "बदलाव देखें" दबाएँ। | "बदली हुई जानकारी" टेबल में "जानकारी", "पुरानी वैल्यू", "नई वैल्यू" दिखती हैं। रेट में नोट की हुई पुरानी वैल्यू से नई वैल्यू में बदलाव दिखता है। | | |
| 5 | देखें कि दिखा समय आपके बदलाव के एक मिनट के अंदर का है। | समय मिलता है (भारतीय समय)। | | |

---

### UAT-M14-02 — Filter by record type and by user (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin@atol.local), web portal |
| Test data | Changes made earlier today by exec.mumbai@atol.local and mkt.mumbai@atol.local (for example in UAT-M14-01, or edit any enquiry as the marketing user). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Audit log. In "Done by" type at least 2 letters of the Operations Executive's name and choose them from the list. Click "Search". | Only entries by that user are listed. | | |
| 2 | Add "Record type" = the type used in UAT-M14-01. Click "Search". | Only that user's changes to that record type are listed; the count line ("n entries loaded") matches the list. | | |
| 3 | Change "Action" to "Created", then back to "Any". | The list narrows and then widens correctly. | | |
| 4 | Open "Show changes" on two entries. | Each shows old and new values in plain, readable form (yes/no shown as "Yes"/"No"). | | |
| 5 | Click "Reset". | All filters clear and the full list returns. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल |
| टेस्ट डेटा | आज exec.mumbai@atol.local और mkt.mumbai@atol.local के किए बदलाव (जैसे UAT-M14-01 में, या मार्केटिंग यूज़र से कोई पूछताछ बदलें)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > ऑडिट लॉग खोलें। "किसने किया" में ऑपरेशंस एक्ज़ीक्यूटिव के नाम के कम से कम 2 अक्षर लिखकर सूची से चुनें। "खोजें" दबाएँ। | सिर्फ़ उसी यूज़र की एंट्री दिखती हैं। | | |
| 2 | "रिकॉर्ड का प्रकार" में UAT-M14-01 वाला प्रकार जोड़ें। "खोजें" दबाएँ। | सिर्फ़ उस यूज़र के उस प्रकार के बदलाव दिखते हैं; "n एंट्री दिख रही हैं" की गिनती सूची से मिलती है। | | |
| 3 | "कार्रवाई" में "बनाया" चुनें, फिर वापस "कोई भी"। | सूची सही तरह से घटती और बढ़ती है। | | |
| 4 | दो एंट्री पर "बदलाव देखें" खोलें। | दोनों में पुरानी और नई वैल्यू साफ़, पढ़ने लायक रूप में दिखती हैं (हाँ/नहीं "हाँ"/"नहीं" की तरह)। | | |
| 5 | "फिर से शुरू करें" दबाएँ। | सारे फ़िल्टर साफ़ हो जाते हैं और पूरी सूची लौट आती है। | | |

---

### UAT-M14-03 — A user without access cannot open the Audit log (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Branch Manager (bm.mumbai@atol.local) and Operations Executive (exec.mumbai@atol.local), web portal |
| Test data | None. Note: the catalogue says "non-admin", but the MD, Director and CFO can also open the Audit log by design; test with branch roles. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Branch Manager. Look at Administration in the sidebar. | "Audit log" is not in the menu. | | |
| 2 | Copy the Audit log page address from the Administrator's browser (ends with /admin/audit) and paste it in the Branch Manager's browser. | A "no permission" screen appears. No audit entries are shown. | | |
| 3 | Sign in as the Operations Executive and repeat step 2. | Same: access denied, nothing shown. | | |
| 4 | Sign in as the MD and open Administration > Audit log. | The MD can open it (allowed by design). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai@atol.local) और ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local), वेब पोर्टल |
| टेस्ट डेटा | कोई नहीं। ध्यान दें: कैटलॉग में "नॉन-एडमिन" लिखा है, पर एमडी, डायरेक्टर और सीएफओ भी डिज़ाइन के हिसाब से ऑडिट लॉग खोल सकते हैं; इसलिए ब्रांच की भूमिकाओं से टेस्ट करें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से लॉगिन करें। साइडबार में "एडमिन" देखें। | मेन्यू में "ऑडिट लॉग" नहीं है। | | |
| 2 | एडमिनिस्ट्रेटर के ब्राउज़र से ऑडिट लॉग पेज का पता (अंत में /admin/audit) कॉपी करके ब्रांच मैनेजर के ब्राउज़र में खोलें। | "अनुमति नहीं" वाली स्क्रीन आती है। कोई ऑडिट एंट्री नहीं दिखती। | | |
| 3 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करके स्टेप 2 दोहराएँ। | वही: एक्सेस नहीं मिलता, कुछ नहीं दिखता। | | |
| 4 | एमडी से लॉगिन करके एडमिन > ऑडिट लॉग खोलें। | एमडी इसे खोल सकते हैं (डिज़ाइन के हिसाब से अनुमत)। | | |

---

### UAT-M14-04 — Audit entries cannot be edited or deleted (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin@atol.local), web portal |
| Test data | Any audit entries from the earlier scripts. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Audit log and look at the screen and at one entry (click "Show changes"). | There is no Edit, Delete or Save button on the list or inside an entry. The page says entries cannot be edited. | | |
| 2 | Click on the entry's cells and try to type in them. | Nothing can be typed or changed. | | |
| 3 | Open any record (for example a vendor), change something, save, then return to the Audit log. | The change appears as a NEW entry; the earlier entries are unchanged. | | |
| 4 | Try to find any way to remove an entry (right-click, menu, keyboard Delete). | None exists. (The technical check that the server also refuses edits is done by the delivery team; note it here as "done by delivery team".) | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल |
| टेस्ट डेटा | पिछली स्क्रिप्ट की कोई भी ऑडिट एंट्री। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > ऑडिट लॉग खोलें और स्क्रीन तथा एक एंट्री ("बदलाव देखें") को देखें। | सूची या एंट्री में कहीं बदलें, मिटाएँ या सेव का बटन नहीं है। पेज पर लिखा है कि एंट्री बदली नहीं जा सकती। | | |
| 2 | एंट्री के खानों पर क्लिक करके कुछ लिखने की कोशिश करें। | कुछ लिखा या बदला नहीं जा सकता। | | |
| 3 | कोई रिकॉर्ड (जैसे वेंडर) खोलकर कुछ बदलें, सेव करें और ऑडिट लॉग पर लौटें। | बदलाव एक नई एंट्री के रूप में दिखता है; पुरानी एंट्री जैसी थीं वैसी ही हैं। | | |
| 4 | एंट्री हटाने का कोई तरीका ढूँढें (राइट-क्लिक, मेन्यू, कीबोर्ड Delete)। | कोई तरीका नहीं है। (सर्वर भी बदलाव मना करता है, यह तकनीकी जाँच डिलीवरी टीम करती है; यहाँ "डिलीवरी टीम करेगी" लिखें।) | | |

---

### UAT-M14-05 — Export to Excel masks confidential values (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Administrator (admin@atol.local); compare with MD (md@atol.local). Web portal. |
| Test data | A change to a client rate: as the Marketing Executive (mkt.mumbai@atol.local) edit the client rate of an enquiry such as ENQ-DEMO-001 and save. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the Marketing Executive change the client rate on ENQ-DEMO-001 and save. | Saved. | | |
| 2 | As the Administrator open Administration > Audit log, filter on today and find that change, click "Show changes". | The rate field shows "Restricted" instead of the old and new values (the Administrator does not hold the client rate group). | | |
| 3 | Click "Export to Excel". | Message "Exported n entries." and a file downloads. | | |
| 4 | Open the file and find the same change. | The client rate values are masked in the file as well; no real amounts. | | |
| 5 | As the MD repeat steps 2 to 4. | The MD sees the real old and new values on screen and in the file. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local); तुलना के लिए एमडी (md@atol.local)। वेब पोर्टल। |
| टेस्ट डेटा | क्लाइंट रेट का एक बदलाव: मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai@atol.local) से ENQ-DEMO-001 जैसी पूछताछ का क्लाइंट रेट बदलकर सेव करें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग एक्ज़ीक्यूटिव से ENQ-DEMO-001 का क्लाइंट रेट बदलकर सेव करें। | सेव हो जाता है। | | |
| 2 | एडमिनिस्ट्रेटर से एडमिन > ऑडिट लॉग खोलें, आज की तारीख़ लगाकर वह बदलाव खोजें और "बदलाव देखें" दबाएँ। | रेट वाली जानकारी में पुरानी/नई वैल्यू की जगह "सीमित" दिखता है (एडमिनिस्ट्रेटर के पास क्लाइंट रेट का अधिकार नहीं है)। | | |
| 3 | "Excel में निकालें" दबाएँ। | "n एंट्री निकाली गईं।" और फ़ाइल डाउनलोड होती है। | | |
| 4 | फ़ाइल खोलकर वही बदलाव ढूँढें। | फ़ाइल में भी क्लाइंट रेट की वैल्यू छिपी हैं; असली रकम नहीं दिखती। | | |
| 5 | एमडी से स्टेप 2 से 4 दोहराएँ। | एमडी को स्क्रीन और फ़ाइल दोनों में असली पुरानी और नई वैल्यू दिखती हैं। | | |
