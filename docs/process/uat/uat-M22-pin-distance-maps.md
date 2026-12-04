# UAT M22 - PIN codes, distance and maps / पिन कोड, दूरी और नक्शा

This file covers PIN code auto-fill, route distance and the map view. Test logins and how to record results are in [README.md](README.md).

इस फ़ाइल में पिन कोड से अपने-आप जानकारी भरना, रूट की दूरी और नक्शे के टेस्ट हैं। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M22-01 | Type a valid PIN in a location form / लोकेशन फ़ॉर्म में सही PIN डालें | P1 | Ready |
| UAT-M22-02 | Invalid PIN / ग़लत PIN | P1 | Ready |
| UAT-M22-03 | Route distance shown and kept / रूट की दूरी दिखे और बनी रहे | P1 | Blocked until the maps service is switched on (viewing saved distances works now) |
| UAT-M22-04 | PIN lookup without internet on the Team app / टीम ऐप में बिना इंटरनेट PIN खोज | P1 | Ready |
| UAT-M22-05 | Map view with filters / फ़िल्टर के साथ नक्शा | P2 | Blocked until the maps service is switched on (list view works now) |
| UAT-M22-06 | Correct a route distance by hand (added) / रूट की दूरी हाथ से ठीक करें (जोड़ा गया) | P2 | Ready |

---

### UAT-M22-01 — Type a valid PIN in a location form (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System administrator, web portal (Administration > Masters > Locations) |
| Test data | Admin login (see README test logins). PINs already in the system: 400001 (Mumbai), 411001 (Pune), 110001 (Delhi), 560001 (Bengaluru). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as admin. Open Administration > Masters, then the tab "Locations". Click "Add location". | The form "Add location" opens with the fields "City or place", "State", "District" and "PIN code". |  |  |
| 2 | In "PIN code" type 400001 and click outside the field (or press Tab). | "Looking up PIN..." appears briefly. |  |  |
| 3 | Check the fields below the PIN. | City, district and state are filled in automatically (Mumbai, Mumbai, Maharashtra). |  |  |
| 4 | Change the PIN to 411001. | City, district and state change to Pune and Maharashtra. |  |  |
| 5 | Close the form without saving ("Cancel"). | The form closes and no new location is added. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर - वेब पोर्टल (एडमिन > Masters > लोकेशन) |
| टेस्ट डेटा | एडमिन लॉगिन (README का टेस्ट लॉगिन देखें)। सिस्टम में पहले से मौजूद PIN: 400001 (मुंबई), 411001 (पुणे), 110001 (दिल्ली), 560001 (बेंगलुरु)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से साइन इन करें। एडमिन > Masters खोलें, फिर "लोकेशन" टैब। "लोकेशन जोड़ें" दबाएँ। | "लोकेशन जोड़ें" फ़ॉर्म खुलता है, जिसमें "शहर या जगह", "राज्य", "ज़िला" और "PIN कोड" के खाने हैं। |  |  |
| 2 | "PIN कोड" में 400001 लिखें और खाने के बाहर क्लिक करें (या Tab दबाएँ)। | थोड़ी देर "PIN खोजा जा रहा है..." दिखता है। |  |  |
| 3 | PIN के नीचे के खाने देखें। | शहर, ज़िला और राज्य अपने-आप भर जाते हैं (मुंबई, मुंबई, महाराष्ट्र)। |  |  |
| 4 | PIN बदलकर 411001 करें। | शहर, ज़िला और राज्य बदलकर पुणे और महाराष्ट्र हो जाते हैं। |  |  |
| 5 | फ़ॉर्म बिना सेव किए बंद करें ("रद्द करें")। | फ़ॉर्म बंद हो जाता है और कोई नई लोकेशन नहीं जुड़ती। |  |  |

---

### UAT-M22-02 — Invalid PIN (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System administrator, web portal (Administration > Masters > Locations) |
| Test data | Admin login. A 6-digit PIN that is not in the PIN table, for example 999999 (coordinator to confirm it is not in the table). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Masters > Locations and click "Add location". | The form opens. |  |  |
| 2 | In "PIN code" type 4000 (only 4 digits) and click outside the field. | No city is filled. The form does not accept the PIN as complete (a message asks for a 6-digit PIN when you try to save). |  |  |
| 3 | Fill the other required fields and click "Save" with the 4-digit PIN. | The form is not saved and a clear message about the PIN is shown in English or Hindi as per the language selected. |  |  |
| 4 | Change the PIN to 999999 and click outside the field. | The message "PIN not found. Enter the details by hand." appears. |  |  |
| 5 | Type the city, district and state by hand. | The fields accept typing, so the work is not blocked. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर - वेब पोर्टल (एडमिन > Masters > लोकेशन) |
| टेस्ट डेटा | एडमिन लॉगिन। 6 अंकों का ऐसा PIN जो PIN टेबल में नहीं है, जैसे 999999 (कोऑर्डिनेटर पक्का कर ले कि वह टेबल में नहीं है)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > Masters > लोकेशन खोलें और "लोकेशन जोड़ें" दबाएँ। | फ़ॉर्म खुलता है। |  |  |
| 2 | "PIN कोड" में सिर्फ़ 4 अंक 4000 लिखें और खाने के बाहर क्लिक करें। | कोई शहर नहीं भरता। फ़ॉर्म इसे पूरा PIN नहीं मानता (सेव करते समय 6 अंकों के PIN का संदेश आता है)। |  |  |
| 3 | बाकी ज़रूरी खाने भरकर 4 अंकों के PIN के साथ "सेव करें" दबाएँ। | फ़ॉर्म सेव नहीं होता और चुनी हुई भाषा (English या हिंदी) में PIN के बारे में साफ़ संदेश दिखता है। |  |  |
| 4 | PIN बदलकर 999999 करें और खाने के बाहर क्लिक करें। | संदेश "PIN नहीं मिला। जानकारी खुद भरें।" आता है। |  |  |
| 5 | शहर, ज़िला और राज्य हाथ से लिखें। | खाने लिखने देते हैं, यानी काम रुकता नहीं। |  |  |

---

### UAT-M22-03 — Route distance shown and kept (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System administrator, web portal (Administration > Masters > Routes) |
| Test data | Admin login. Saved route Mumbai-Pune (150 km). For steps 4 to 6 the coordinator needs a new route that is not yet in the system, for example Pune to Nashik. |
| Status | Blocked until ATOL switches on the maps service for distance calculation. Until then, steps 1 to 3 (viewing saved distances) can be done. Technical check for step 6: delivery team confirms that opening a saved route makes no new distance lookup; the tester only confirms the value is shown instantly and does not change. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Masters, tab "Routes". Search for Mumbai. | The route Mumbai to Pune is listed with a distance of 150 km and a source. |  |  |
| 2 | Open the route (Edit route). | "Current distance: 150 km" and "Distance source: ..." are shown. |  |  |
| 3 | Close without changes and open it again. | The same distance is shown instantly each time. |  |  |
| 4 | Click "Add route". Choose From = Pune and To = Nashik. Click "Save". | The route is saved. The distance appears (calculated by the maps service) with the source "Maps" or "Calculated". |  |  |
| 5 | Edit the route and change only the name or stops information that does not change From or To. Save. | The distance stays the same as before. |  |  |
| 6 | Open the route again 2 or 3 times. | The same distance appears instantly each time; the delivery team confirms no new lookup was made. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर - वेब पोर्टल (एडमिन > Masters > रूट) |
| टेस्ट डेटा | एडमिन लॉगिन। सेव किया हुआ रूट Mumbai-Pune (150 किमी)। स्टेप 4 से 6 के लिए कोऑर्डिनेटर एक नया रूट तैयार रखे जो अभी सिस्टम में नहीं है, जैसे पुणे से नासिक। |
| स्थिति | ब्लॉक - ATOL द्वारा दूरी निकालने वाली नक्शा सेवा चालू करने तक। तब तक स्टेप 1 से 3 (सेव की हुई दूरी देखना) किए जा सकते हैं। स्टेप 6 की तकनीकी जाँच: डिलीवरी टीम पक्का करे कि सेव किया रूट खोलने पर नई दूरी नहीं निकाली जाती; टेस्टर सिर्फ़ यह देखे कि दूरी तुरंत दिखे और बदले नहीं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > Masters खोलें, "रूट" टैब। मुंबई खोजें। | मुंबई से पुणे का रूट 150 किमी की दूरी और स्रोत के साथ सूची में दिखता है। |  |  |
| 2 | रूट खोलें ("रूट बदलें")। | "अभी की दूरी: 150 किमी" और "दूरी का स्रोत: ..." दिखता है। |  |  |
| 3 | बिना बदलाव किए बंद करें और फिर खोलें। | हर बार वही दूरी तुरंत दिखती है। |  |  |
| 4 | "रूट जोड़ें" दबाएँ। "कहाँ से" = पुणे और "कहाँ तक" = नासिक चुनें। "सेव करें" दबाएँ। | रूट सेव हो जाता है। नक्शा सेवा से निकली दूरी स्रोत "मैप्स" या "गणना से" के साथ दिखती है। |  |  |
| 5 | रूट खोलकर "कहाँ से" या "कहाँ तक" बदले बिना सिर्फ़ स्टॉप की जानकारी जैसी कोई छोटी चीज़ बदलें और सेव करें। | दूरी पहले जैसी ही रहती है। |  |  |
| 6 | रूट को 2-3 बार फिर खोलें। | हर बार वही दूरी तुरंत दिखती है; डिलीवरी टीम पक्का करती है कि नई खोज नहीं हुई। |  |  |

---

### UAT-M22-04 — PIN lookup without internet on the Team app (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing executive or operations executive, Team app |
| Test data | exec.mumbai@atol.local or mkt.mumbai@atol.local (see README test logins). PIN 400001 and PIN 411001 (known to the system). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in to the Team app with internet on. Tap "New enquiry" ("Post an enquiry"). | The screen "Post an enquiry" opens with the field "PIN code". |  |  |
| 2 | Type 400001 in "PIN code" once while online. | City, district and state appear (Mumbai, Mumbai, Maharashtra). |  |  |
| 3 | Switch the phone to airplane mode. Open "New enquiry" again and type 400001. | The same city, district and state appear without internet. |  |  |
| 4 | Still offline, type a PIN you have never used on this phone, for example 440001. | The message "No internet and this PIN is not saved on the phone yet." appears. Typing the details by hand is still possible. |  |  |
| 5 | Switch airplane mode off and type 440001 again. | City, district and state are now filled in. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव या ऑपरेशंस एक्ज़ीक्यूटिव - टीम ऐप |
| टेस्ट डेटा | exec.mumbai@atol.local या mkt.mumbai@atol.local (README का टेस्ट लॉगिन देखें)। PIN 400001 और 411001 (सिस्टम में मौजूद)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | इंटरनेट चालू रखकर टीम ऐप में साइन इन करें। "नई पूछताछ" ("पूछताछ भेजें") दबाएँ। | "पूछताछ भेजें" स्क्रीन खुलती है, जिसमें "पिन कोड" का खाना है। |  |  |
| 2 | इंटरनेट चालू रहते एक बार "पिन कोड" में 400001 लिखें। | शहर, ज़िला और राज्य भर जाते हैं (मुंबई, मुंबई, महाराष्ट्र)। |  |  |
| 3 | फ़ोन को एयरप्लेन मोड में डालें। "नई पूछताछ" फिर खोलें और 400001 लिखें। | बिना इंटरनेट के भी वही शहर, ज़िला और राज्य भर जाते हैं। |  |  |
| 4 | अभी भी ऑफ़लाइन रहते ऐसा PIN लिखें जो इस फ़ोन पर पहले कभी नहीं डाला, जैसे 440001। | "इंटरनेट नहीं है और यह पिन फ़ोन में अभी सेव नहीं है।" का संदेश आता है। जानकारी हाथ से लिखना फिर भी हो सकता है। |  |  |
| 5 | एयरप्लेन मोड बंद करें और 440001 फिर लिखें। | अब शहर, ज़िला और राज्य भर जाते हैं। |  |  |

---

### UAT-M22-05 — Map view with filters (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch manager, web portal (Broker network > Map) |
| Test data | bm.mumbai@atol.local (see README test logins). Demo vendors and open enquiries and placements of the Mumbai branch (for example ENQ-DEMO-001 and PLC-DEMO-001). |
| Status | Blocked until ATOL switches on the maps service and the map key. Until then the screen shows "Maps are not configured" and a list of vendors and open requirements; steps 1 and 4 can be checked now, steps 2 and 3 need the map. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Broker network > Map. | The screen "Map of vendors and requirements" opens. When the map is on, pins are shown. When it is not on, the message "Maps are not configured" is shown with the lists below. |  |  |
| 2 | In "Show" choose "Vendors", then "Requirements", then "All". | The markers on the map change to match each choice. |  |  |
| 3 | Use "Vendor type" (Owner, Broker, Broker-cum-owner) and "Branch". | Only the matching vendors remain on the map and in the list "Vendors (n)". |  |  |
| 4 | Look at the notes below the map. | Items without a location are counted ("n items have no location and are not on the map"), not hidden silently. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर - वेब पोर्टल (ब्रोकर नेटवर्क > नक्शा) |
| टेस्ट डेटा | bm.mumbai@atol.local (README का टेस्ट लॉगिन देखें)। मुंबई ब्रांच के डेमो वेंडर और खुली एन्क्वायरी और प्लेसमेंट (जैसे ENQ-DEMO-001 और PLC-DEMO-001)। |
| स्थिति | ब्लॉक - ATOL द्वारा नक्शा सेवा और नक्शे की चाबी चालू करने तक। तब तक स्क्रीन पर "नक्शा अभी चालू नहीं है" और वेंडर व खुली ज़रूरतों की सूची दिखती है; स्टेप 1 और 4 अभी जाँचे जा सकते हैं, स्टेप 2 और 3 के लिए नक्शा चाहिए। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रोकर नेटवर्क > नक्शा खोलें। | "वेंडर और ज़रूरतों का नक्शा" स्क्रीन खुलती है। नक्शा चालू हो तो पिन दिखते हैं। चालू न हो तो "नक्शा अभी चालू नहीं है" संदेश और नीचे सूचियाँ दिखती हैं। |  |  |
| 2 | "दिखाएँ" में "वेंडर", फिर "ज़रूरतें", फिर "सभी" चुनें। | हर चुनाव के साथ नक्शे के निशान बदलते हैं। |  |  |
| 3 | "वेंडर का प्रकार" (मालिक, ब्रोकर, ब्रोकर-मालिक) और "ब्रांच" इस्तेमाल करें। | नक्शे और "वेंडर (n)" सूची में सिर्फ़ मेल खाते वेंडर रहते हैं। |  |  |
| 4 | नक्शे के नीचे के नोट देखें। | जिनकी लोकेशन नहीं है उनकी गिनती दिखती है ("n आइटम की लोकेशन नहीं है, इसलिए नक्शे पर नहीं हैं"), चुपचाप छिपाए नहीं जाते। |  |  |

---

### UAT-M22-06 — Correct a route distance by hand (added) (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | System administrator, web portal (Administration > Masters > Routes) |
| Test data | Admin login. Saved route Mumbai-Pune (150 km). Added because the module specification has a story for this and the catalogue has no case for it. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Masters > Routes, edit the route Mumbai to Pune. | The form shows "Distance" with 150 and "Distance source". |  |  |
| 2 | Change the distance to 155 and click "Save". | The route is saved. The list shows 155 and the source "Manual". |  |  |
| 3 | Edit again, type -5, then 7000 in "Distance" and save each time. | Both values are rejected with a clear message (allowed range is 0 to 6,000 km). |  |  |
| 4 | Set the distance back to 150 and save. | The route shows 150 km again. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर - वेब पोर्टल (एडमिन > Masters > रूट) |
| टेस्ट डेटा | एडमिन लॉगिन। सेव किया हुआ रूट Mumbai-Pune (150 किमी)। यह टेस्ट इसलिए जोड़ा गया है कि मॉड्यूल की स्पेसिफ़िकेशन में इसकी कहानी है और कैटलॉग में इसका कोई केस नहीं है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > Masters > रूट खोलें और मुंबई से पुणे का रूट बदलने के लिए खोलें। | फ़ॉर्म में "दूरी" में 150 और "दूरी का स्रोत" दिखता है। |  |  |
| 2 | दूरी बदलकर 155 करें और "सेव करें" दबाएँ। | रूट सेव हो जाता है। सूची में 155 और स्रोत "हाथ से" दिखता है। |  |  |
| 3 | फिर खोलकर "दूरी" में -5 और फिर 7000 लिखकर हर बार सेव करें। | दोनों मान साफ़ संदेश के साथ नामंज़ूर होते हैं (मान्य सीमा 0 से 6,000 किमी है)। |  |  |
| 4 | दूरी वापस 150 करके सेव करें। | रूट फिर से 150 किमी दिखाता है। |  |  |
