# UAT M04 - Vehicle placement / UAT M04 - गाड़ी का प्लेसमेंट

This module covers posting a placement (a vehicle needed now), filling it from brokers, owners and own fleet, confirming vehicles, and failing or cancelling. Test logins are in the [UAT README](README.md).

इस मॉड्यूल में प्लेसमेंट डालना (अभी चाहिए वाली गाड़ी), ब्रोकर, मालिक और अपनी गाड़ियों से भरना, गाड़ी पक्की करना और फ़ेल या रद्द करना आता है। लॉगिन की जानकारी [UAT README](README.md) में है।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M4-01 | Post a placement for 5 vehicles / 5 गाड़ियों का प्लेसमेंट डालें | P1 | Ready |
| UAT-M4-02 | Partly filled placement / कुछ गाड़ियाँ तय | P1 | Ready |
| UAT-M4-03 | Confirm needs vehicle number and driver mobile / गाड़ी नंबर और ड्राइवर मोबाइल ज़रूरी | P1 | Ready |
| UAT-M4-04 | Mark failed needs a reason / फ़ेल करने पर कारण ज़रूरी | P1 | Ready |
| UAT-M4-05 | Ops cannot see client rate or margin / Ops को क्लाइंट रेट और मार्जिन नहीं दिखता | P1 | Ready |
| UAT-M4-06 | Failed placement appears in the registers / फ़ेल प्लेसमेंट रजिस्टर में दिखता है | P2 | Ready (differs from catalogue) |
| UAT-M4-07 | Vendor backs out of a vehicle (added) / वेंडर गाड़ी से पीछे हटा (नया) | P2 | Ready |

Note for the coordinator: the demo placements PLC-DEMO-001 and PLC-DEMO-002 have times set when the demo data was loaded, so their deadlines may already be over. Use a fresh placement for time-based checks. Messages to brokers go out only once WhatsApp is live; until then check the recipient list and the "sent" message on screen only.

कोऑर्डिनेटर के लिए: डेमो प्लेसमेंट PLC-DEMO-001 और PLC-DEMO-002 के समय डेमो डेटा लोड होने के वक़्त के हैं, इसलिए उनका आख़िरी समय निकल चुका हो सकता है। समय वाली जाँच के लिए नया प्लेसमेंट इस्तेमाल करें। ब्रोकर को संदेश तभी जाएँगे जब WhatsApp चालू होगा; तब तक सिर्फ़ किसे जाएगा वाली सूची और स्क्रीन का "भेज दिया गया" संदेश जाँचें।

---

### UAT-M4-01 — Post a placement for 5 vehicles (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Client DEMO-C1 (Shree Ganesh Industries), route Mumbai-Pune, vehicle type "CONTAINER 20ft". Brokers and owners already in the demo network (for example Jai Bhawani Roadlines, Maa Durga Logistics). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Placements** in the left menu and click **Post placement**. | The "Post placement" form opens with sections "Load" and "Times and notes". | | |
| 2 | Choose Client DEMO-C1, route Mumbai-Pune, vehicle type "CONTAINER 20ft", number of vehicles 5. Set a Reporting time at least 1 hour from now. Leave the other times empty. | The form accepts the values. The hint "At least 1 hour from now" is shown. | | |
| 3 | Click **Next: choose who gets it**. | The screen "Who gets this placement" shows the list of brokers, owners and own vehicles who will receive it, before anything is sent. | | |
| 4 | Check the list. Confirm it contains vendors mapped to Mumbai-Pune. | Names look right for the route. Nothing has been sent yet. | | |
| 5 | Click **Send to these people**. | Message "Placement {number} sent." appears. The placement opens with status "Posted" and "0 of 5 confirmed". | | |
| 6 | Go to **Placements** list and search the new number. | The placement is listed with its status, and your name as owner. | | |

If WhatsApp is not live yet, the brokers will not receive the message. Check delivery again after go-live.

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | क्लाइंट DEMO-C1 (Shree Ganesh Industries), रूट Mumbai-Pune, गाड़ी का प्रकार "CONTAINER 20ft"। डेमो नेटवर्क के ब्रोकर और मालिक (जैसे Jai Bhawani Roadlines, Maa Durga Logistics)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Operations Executive से लॉगिन करें। बाएँ मेन्यू में **प्लेसमेंट** खोलें और **प्लेसमेंट डालें** दबाएँ। | "प्लेसमेंट डालें" फ़ॉर्म खुलता है, जिसमें "माल और गाड़ी" और "समय और टिप्पणी" हिस्से हैं। | | |
| 2 | क्लाइंट DEMO-C1, रूट Mumbai-Pune, गाड़ी का प्रकार "CONTAINER 20ft", गाड़ियाँ 5 चुनें। रिपोर्ट करने का समय अभी से कम से कम 1 घंटा बाद का डालें। बाकी समय खाली छोड़ें। | फ़ॉर्म वैल्यू मान लेता है। "अभी से कम से कम 1 घंटा बाद।" वाली हिंट दिखती है। | | |
| 3 | **आगे: किसे जाएगी चुनें** दबाएँ। | "यह प्लेसमेंट किसे जाएगा" स्क्रीन पर उन ब्रोकर, मालिक और अपनी गाड़ियों की सूची दिखती है जिन्हें यह मिलेगा। अभी कुछ भेजा नहीं गया है। | | |
| 4 | सूची देखें। जाँचें कि Mumbai-Pune रूट वाले वेंडर उसमें हैं। | रूट के हिसाब से सही नाम दिखते हैं। | | |
| 5 | **इन्हें भेजें** दबाएँ। | "प्लेसमेंट {number} भेज दिया गया।" संदेश आता है। प्लेसमेंट खुलता है, स्थिति "भेजा गया" और "5 में से 0 पक्की" दिखती है। | | |
| 6 | **प्लेसमेंट** सूची में जाकर नया नंबर खोजें। | प्लेसमेंट अपनी स्थिति और आपके नाम के साथ सूची में दिखता है। | | |

अगर WhatsApp अभी चालू नहीं है तो ब्रोकर को संदेश नहीं पहुँचेगा। चालू होने के बाद डिलीवरी दोबारा जाँचें।

---

### UAT-M4-02 — Partly filled placement (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | The placement from UAT-M4-01 (5 vehicles), or demo placement PLC-DEMO-002 (5 needed, 3 already confirmed) to compare. Brokers: Jai Bhawani Roadlines and Maa Durga Logistics. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the placement. In the **Vehicles** section click **Add vehicles**. Choose source "Broker or owner", search "Jai Bhawani", set How many = 2 and click **Add**. | Message "Vehicle added." Two lines appear for Jai Bhawani Roadlines. | | |
| 2 | Click **Add vehicles** again. Choose "Maa Durga Logistics", How many = 1 and click **Add**. | One more line appears for Maa Durga Logistics. | | |
| 3 | For each of the 3 lines click **Confirm**, fill vehicle number (like MH04AB1234) and driver name and mobile, and confirm. | Message "Vehicle confirmed." for each line. | | |
| 4 | Look at the top of the placement. | Progress shows "3 of 5 confirmed" and status "Partially placed". | | |
| 5 | Look at the line text near the list. | Text like "2 vehicles still needed." shows. The two open vehicles are not in any line. | | |
| 6 | Check the Source column of each line. | Each line shows its source: broker or owner name (Jai Bhawani Roadlines, Maa Durga Logistics). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | UAT-M4-01 वाला प्लेसमेंट (5 गाड़ियाँ), या तुलना के लिए डेमो प्लेसमेंट PLC-DEMO-002 (5 चाहिए, 3 पक्की)। ब्रोकर: Jai Bhawani Roadlines और Maa Durga Logistics। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट खोलें। **गाड़ियाँ** हिस्से में **गाड़ी जोड़ें** दबाएँ। स्रोत "ब्रोकर या मालिक" चुनें, "Jai Bhawani" खोजें, कितनी = 2 डालें और **जोड़ें** दबाएँ। | "गाड़ी जोड़ी गई।" संदेश आता है। Jai Bhawani Roadlines की दो लाइनें दिखती हैं। | | |
| 2 | फिर **गाड़ी जोड़ें** दबाएँ। "Maa Durga Logistics" चुनें, कितनी = 1 डालें और **जोड़ें** दबाएँ। | Maa Durga Logistics की एक और लाइन जुड़ती है। | | |
| 3 | तीनों लाइनों में **पक्का करें** दबाएँ, गाड़ी नंबर (जैसे MH04AB1234), ड्राइवर का नाम और मोबाइल भरकर पक्का करें। | हर लाइन पर "गाड़ी पक्की हुई।" संदेश आता है। | | |
| 4 | प्लेसमेंट के ऊपर देखें। | "5 में से 3 पक्की" और स्थिति "कुछ गाड़ियाँ तय" दिखती है। | | |
| 5 | लाइनों की सूची के पास का लिखा देखें। | "अभी 2 गाड़ियाँ बाकी हैं।" जैसा लिखा दिखता है। बाकी दो गाड़ियाँ किसी लाइन में नहीं हैं। | | |
| 6 | हर लाइन का "स्रोत" देखें। | हर लाइन में स्रोत दिखता है: ब्रोकर या मालिक का नाम (Jai Bhawani Roadlines, Maa Durga Logistics)। | | |

---

### UAT-M4-03 — Confirm needs vehicle number and driver mobile (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | A placement with at least one open vehicle (from UAT-M4-01). Broker Jai Bhawani Roadlines. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the placement. Click **Add vehicles**, choose "Jai Bhawani Roadlines", How many = 1, **Add**. Leave vehicle number and driver empty. | A line is added with the tag "Details awaited". | | |
| 2 | Click **Confirm** on that line. | A box "Confirm vehicle 1" opens with the note "Vehicle number and driver mobile are needed before a vehicle can be confirmed." | | |
| 3 | Leave vehicle number and driver mobile empty and save. | The save is blocked. Messages ask for the vehicle number and the driver mobile. The line stays unconfirmed. | | |
| 4 | Type a wrong vehicle number such as "ABC" and a driver mobile, then save. | Message "Enter a vehicle number like MH04AB1234." The line stays unconfirmed. | | |
| 5 | Enter MH04AB1234, driver name and a 10-digit driver mobile, and save. | Message "Vehicle confirmed." The line status becomes "Confirmed". | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कम से कम एक खाली गाड़ी वाला प्लेसमेंट (UAT-M4-01 से)। ब्रोकर Jai Bhawani Roadlines। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट खोलें। **गाड़ी जोड़ें** दबाएँ, "Jai Bhawani Roadlines" चुनें, कितनी = 1, **जोड़ें**। गाड़ी नंबर और ड्राइवर खाली रखें। | "जानकारी का इंतज़ार" के निशान के साथ एक लाइन जुड़ती है। | | |
| 2 | उस लाइन पर **पक्का करें** दबाएँ। | "गाड़ी 1 पक्की करें" का बॉक्स खुलता है, जिसमें लिखा है "गाड़ी पक्की करने से पहले गाड़ी नंबर और ड्राइवर का मोबाइल चाहिए।" | | |
| 3 | गाड़ी नंबर और ड्राइवर का मोबाइल खाली रखकर सेव करें। | सेव नहीं होता। गाड़ी नंबर और ड्राइवर के मोबाइल के लिए संदेश आते हैं। लाइन पक्की नहीं होती। | | |
| 4 | गाड़ी नंबर में गलत "ABC" और ड्राइवर का मोबाइल डालकर सेव करें। | संदेश आता है "गाड़ी नंबर ऐसे लिखें: MH04AB1234।" लाइन पक्की नहीं होती। | | |
| 5 | MH04AB1234, ड्राइवर का नाम और 10 अंकों का ड्राइवर मोबाइल डालकर सेव करें। | "गाड़ी पक्की हुई।" संदेश आता है। लाइन की स्थिति "पक्का" हो जाती है। | | |

---

### UAT-M4-04 — Mark failed needs a reason (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | A placement that still needs vehicles (from UAT-M4-01). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the placement and click **Mark failed**. | A box opens with a Reason list and the note "Selected vehicles are released. Confirmed vehicles stay on record." | | |
| 2 | Leave the reason empty and click to save. | Not saved. Message "Please choose one." appears at the Reason field. | | |
| 3 | Choose a reason (for example "No vehicle available") and save. | Message "Placement marked failed." Status becomes "Failed". | | |
| 4 | Look at the placement history on the same page. | The failure is recorded with your name, time and the reason. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | ऐसा प्लेसमेंट जिसमें गाड़ियाँ अभी बाकी हैं (UAT-M4-01 से)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट खोलें और **फ़ेल करें** दबाएँ। | कारण की सूची वाला बॉक्स खुलता है, जिसमें लिखा है "चुनी हुई गाड़ियाँ हटेंगी। पक्की गाड़ियाँ रिकॉर्ड में रहेंगी।" | | |
| 2 | कारण खाली रखकर सेव करें। | सेव नहीं होता। कारण के पास "कृपया एक चुनें।" संदेश आता है। | | |
| 3 | कोई कारण चुनें (जैसे "गाड़ी उपलब्ध नहीं") और सेव करें। | "प्लेसमेंट फ़ेल दर्ज हुआ।" संदेश आता है। स्थिति "असफल" हो जाती है। | | |
| 4 | उसी पेज पर प्लेसमेंट का इतिहास देखें। | फ़ेल होना आपके नाम, समय और कारण के साथ दर्ज दिखता है। | | |

---

### UAT-M4-05 — Ops cannot see client rate or margin (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai) and Managing Director (md), web portal |
| Test data | Demo placement PLC-DEMO-001 (client rate is stored for it) and its enquiry ENQ-DEMO-002. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Placements** > PLC-DEMO-001. | The placement opens. Vehicle lines, vendor and agreed rate are visible. | | |
| 2 | Look for any client rate, "Rate to client" or margin on the placement screen. | None is shown. | | |
| 3 | Open the **Quotes** tab. Check columns and the summary. | There is no "Client rate" figure and no "Margin" column. | | |
| 4 | Go to **Reports** > **Registers** > Placements. Click **Export** and open the Excel file. | The file has no client rate or margin column. | | |
| 5 | Sign out. Sign in as the Managing Director. Open the same placement and its Quotes tab. | The MD can see the client rate and the margin. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai) और Managing Director (md), वेब पोर्टल |
| टेस्ट डेटा | डेमो प्लेसमेंट PLC-DEMO-001 (इसका क्लाइंट रेट सेव है) और उसकी पूछताछ ENQ-DEMO-002। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Operations Executive से लॉगिन करें। **प्लेसमेंट** > PLC-DEMO-001 खोलें। | प्लेसमेंट खुलता है। गाड़ी की लाइनें, वेंडर और तय रेट दिखते हैं। | | |
| 2 | प्लेसमेंट स्क्रीन पर क्लाइंट रेट, "क्लाइंट को रेट" या मार्जिन खोजें। | कुछ भी नहीं दिखता। | | |
| 3 | **कोटेशन** टैब खोलें। कॉलम और सारांश देखें। | "ग्राहक का रेट" की कोई रकम और "मार्जिन" कॉलम नहीं है। | | |
| 4 | **रिपोर्ट** > **रजिस्टर** > "प्लेसमेंट" खोलें। **एक्सपोर्ट करें** दबाकर Excel फ़ाइल खोलें। | फ़ाइल में क्लाइंट रेट या मार्जिन का कोई कॉलम नहीं है। | | |
| 5 | लॉग आउट करें। Managing Director से लॉगिन करें। वही प्लेसमेंट और उसका कोटेशन टैब खोलें। | MD को क्लाइंट रेट और मार्जिन दिखता है। | | |

---

### UAT-M4-06 — Failed placement appears in the registers (P2)

Catalogue text says "Mark placement lost with a reason code; appears in the lost-business register". In the built app a placement is marked **Failed** (with a reason) and listed in the **Failed placements** register. The **Lost business** register lists enquiries closed as lost. This script follows the built app.

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | The placement failed in UAT-M4-04. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Go to **Reports** > **Registers** and choose "Failed placements". | The register opens. | | |
| 2 | Search for the placement number failed in UAT-M4-04. | The placement is listed with its reason. | | |
| 3 | Choose the register "Lost business". | It lists enquiries closed as lost, not placements. Note this and tell the coordinator if you expected the placement here. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | UAT-M4-04 में फ़ेल किया गया प्लेसमेंट। |
| स्थिति | तैयार (कैटलॉग से अलग, ऊपर देखें) |

कैटलॉग में लिखा है "प्लेसमेंट को कारण के साथ lost करें; वह lost-business रजिस्टर में दिखे"। बने हुए ऐप में प्लेसमेंट **असफल** (कारण के साथ) होता है और **नाकाम प्लेसमेंट** रजिस्टर में आता है। **गँवाया काम** रजिस्टर में वे पूछताछ आती हैं जो "बंद - बिज़नेस नहीं मिला" हुईं। यह स्क्रिप्ट बने हुए ऐप के हिसाब से है।

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **रिपोर्ट** > **रजिस्टर** खोलें और "नाकाम प्लेसमेंट" चुनें। | रजिस्टर खुलता है। | | |
| 2 | UAT-M4-04 में फ़ेल किया प्लेसमेंट नंबर खोजें। | प्लेसमेंट कारण के साथ सूची में दिखता है। | | |
| 3 | "गँवाया काम" रजिस्टर चुनें। | इसमें पूछताछ दिखती हैं, प्लेसमेंट नहीं। अगर आप प्लेसमेंट यहाँ देखने की उम्मीद कर रहे थे तो कोऑर्डिनेटर को बताएँ। | | |

---

### UAT-M4-07 — Vendor backs out of a vehicle (P2, added)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | A placement with one confirmed vehicle (from UAT-M4-02). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the placement and, on a confirmed line, click **Vendor backed out**. | A box asks for a reason and says the vehicle will be released and needed again. | | |
| 2 | Choose a reason and save. | Message "Marked as backed out." The line shows "Vendor backed out". | | |
| 3 | Check the progress at the top. | The confirmed count goes down by one and the vehicle shows as still needed. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | एक पक्की गाड़ी वाला प्लेसमेंट (UAT-M4-02 से)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट खोलें और पक्की लाइन पर **वेंडर पीछे हटा** दबाएँ। | कारण पूछने वाला बॉक्स खुलता है, जिसमें लिखा है कि गाड़ी हटेगी और दोबारा चाहिए होगी। | | |
| 2 | कारण चुनकर सेव करें। | "पीछे हटना दर्ज हुआ।" संदेश आता है। लाइन में "ऐन वक्त पर मना किया" दिखता है। | | |
| 3 | ऊपर की प्रगति देखें। | पक्की गाड़ियों की गिनती एक कम हो जाती है और वह गाड़ी बाकी दिखती है। | | |
