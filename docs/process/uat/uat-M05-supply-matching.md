# UAT M05 - Supply network and matching / UAT M05 - सप्लाई नेटवर्क और मैचिंग

This module covers who gets a requirement: own fleet first, then owners, brokers and broker-cum-owners mapped to the route, and who is left out (blacklisted, unavailable, no consent). Test logins are in the [UAT README](README.md). The "Matching preview" is on **Broker network** > **Own fleet** and sends nothing.

इस मॉड्यूल में यह आता है कि रिक्वायरमेंट किसे मिलेगी: पहले अपनी गाड़ी, फिर रूट से जुड़े मालिक, ब्रोकर और ब्रोकर-मालिक, और कौन बाहर रहेगा (ब्लैकलिस्ट, उपलब्ध नहीं, सहमति नहीं)। लॉगिन [UAT README](README.md) में हैं। "मैचिंग का पूर्वावलोकन" **ब्रोकर नेटवर्क** > **अपनी गाड़ियाँ** में है और कुछ भेजता नहीं।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M5-01 | Own fleet offered first / पहले अपनी गाड़ी | P1 | Ready |
| UAT-M5-02 | Vendors on both route ends and return route / रूट के दोनों सिरे और वापसी का रूट | P1 | Ready |
| UAT-M5-03 | Own vehicle unavailable for dates / अपनी गाड़ी तारीख़ों में उपलब्ध नहीं | P1 | Ready |
| UAT-M5-04 | Blacklisted driver and linked vehicle excluded / ब्लैकलिस्ट ड्राइवर और उसकी गाड़ी बाहर | P1 | Ready (may differ from catalogue) |
| UAT-M5-05 | One owner linked to two brokers / एक मालिक दो ब्रोकर से जुड़ा | P2 | Ready |
| UAT-M5-06 | Vendor without WhatsApp consent / बिना WhatsApp सहमति वाला वेंडर | P2 | Blocked until WhatsApp is live (partly checkable now) |

Demo data: own vehicles MH04AB1234 (CONTAINER 20ft), MH04CD5678 (CONTAINER 24ft), MH43EF9012 (OPEN 20ft), all in Mumbai, with drivers Santosh Kamble, Rajesh Mane and Dinesh More. Vendors include Jai Bhawani Roadlines (owner), Maa Durga Logistics (broker), Om Sai Transport Co (broker-cum-owner), Kaveri Lorry Service (Chennai-Bengaluru with return route).

डेमो डेटा: अपनी गाड़ियाँ MH04AB1234 (CONTAINER 20ft), MH04CD5678 (CONTAINER 24ft), MH43EF9012 (OPEN 20ft), सब Mumbai में, ड्राइवर Santosh Kamble, Rajesh Mane और Dinesh More। वेंडर में Jai Bhawani Roadlines (मालिक), Maa Durga Logistics (ब्रोकर), Om Sai Transport Co (ब्रोकर-मालिक), Kaveri Lorry Service (Chennai-Bengaluru, वापसी के रूट के साथ)।

---

### UAT-M5-01 — Own fleet offered first (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Route Mumbai to Pune, vehicle type CONTAINER 20ft, branch Mumbai. Own vehicle MH04AB1234 must be set "available" (UAT-M5-03 shows how). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Broker network** > **Own fleet**. Check MH04AB1234 shows "Status now" as "Available". | The vehicle is listed with its status and last update. | | |
| 2 | Open the matching preview (**Matching preview**). Set Loading city Mumbai, Unloading city Pune, Branch Mumbai, today's date, and click **Preview**. | A list "Vendor or vehicle" appears with a "Source" and "Why included" for each row. | | |
| 3 | Look at the top of the list. | Own vehicles come first, with source "Own fleet" and the reason "Own vehicle free". | | |
| 4 | Post a placement for Mumbai-Pune, CONTAINER 20ft (as in UAT-M4-01) and open "Who gets this placement". | The same own vehicle appears first, before brokers and owners. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | रूट Mumbai से Pune, गाड़ी का प्रकार CONTAINER 20ft, ब्रांच Mumbai। अपनी गाड़ी MH04AB1234 "उपलब्ध" होनी चाहिए (UAT-M5-03 में तरीका है)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **ब्रोकर नेटवर्क** > **अपनी गाड़ियाँ** खोलें। देखें कि MH04AB1234 की "अभी की स्थिति" "खाली" है। | गाड़ी अपनी स्थिति और आख़िरी अपडेट के साथ दिखती है। | | |
| 2 | **मैचिंग का पूर्वावलोकन** खोलें। लोडिंग का शहर Mumbai, उतारने का शहर Pune, ब्रांच Mumbai, आज की तारीख़ डालें और **पूर्वावलोकन देखें** दबाएँ। | "वेंडर या गाड़ी" की सूची आती है, हर पंक्ति में "किसकी" और "क्यों शामिल" दिखता है। | | |
| 3 | सूची में सबसे ऊपर देखें। | अपनी गाड़ियाँ सबसे पहले हैं, "किसकी" में "अपनी गाड़ी" और वजह "अपनी गाड़ी खाली है"। | | |
| 4 | Mumbai-Pune, CONTAINER 20ft का प्लेसमेंट डालें (जैसे UAT-M4-01 में) और "यह प्लेसमेंट किसे जाएगा" खोलें। | वही अपनी गाड़ी ब्रोकर और मालिकों से पहले दिखती है। | | |

---

### UAT-M5-02 — Vendors on both route ends and return route (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Route Mumbai-Pune (demo vendors mapped to it). For return route use Chennai to Bengaluru (Kaveri Lorry Service is mapped with a return route). Coordinator to prepare: one broker mapped to Pune only (not to Mumbai). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Own fleet** > **Matching preview**. Loading Mumbai, Unloading Pune, vehicle type CONTAINER 20ft. Click **Preview**. | Vendors mapped to the route appear with the reason "On the route". | | |
| 2 | Look for the broker mapped to Pune only. | The broker appears with a reason like "Unloading region" or "Loading region". | | |
| 3 | Change to Loading Bengaluru, Unloading Chennai. Click **Preview**. | Kaveri Lorry Service appears with the reason "Return route". | | |
| 4 | Check the count line, for example "{n} recipients" and "vendors not included". | The counts match the rows shown. If the limit is reached, a note says some vendors were left out. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | रूट Mumbai-Pune (डेमो वेंडर इससे जुड़े हैं)। वापसी के रूट के लिए Chennai से Bengaluru (Kaveri Lorry Service वापसी के रूट के साथ जुड़ा है)। कोऑर्डिनेटर तैयार करें: एक ब्रोकर जो सिर्फ़ Pune से जुड़ा हो (Mumbai से नहीं)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **अपनी गाड़ियाँ** > **मैचिंग का पूर्वावलोकन** खोलें। लोडिंग Mumbai, उतारना Pune, गाड़ी का प्रकार CONTAINER 20ft डालें। **पूर्वावलोकन देखें** दबाएँ। | रूट से जुड़े वेंडर "इसी रूट पर" वजह के साथ दिखते हैं। | | |
| 2 | सिर्फ़ Pune से जुड़े ब्रोकर को खोजें। | ब्रोकर "उतारने का इलाक़ा" या "लोडिंग का इलाक़ा" जैसी वजह के साथ दिखता है। | | |
| 3 | लोडिंग Bengaluru, उतारना Chennai करें। **पूर्वावलोकन देखें** दबाएँ। | Kaveri Lorry Service "वापसी का रूट" वजह के साथ दिखता है। | | |
| 4 | गिनती की लाइन देखें, जैसे "{n} को मिलेगा" और "वेंडर शामिल नहीं"। | गिनती दिखी पंक्तियों से मिलती है। सीमा पूरी हो तो नोट बताता है कि कुछ वेंडर छूट गए। | | |

---

### UAT-M5-03 — Own vehicle unavailable for a date range (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Own vehicle MH04AB1234 (CONTAINER 20ft, Mumbai). Pick a date range, for example 05-Dec-2026 to 07-Dec-2026. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Broker network** > **Own fleet**. On MH04AB1234 click **Set status**. | The box "Availability of MH04AB1234" opens. | | |
| 2 | Choose the status "Under maintenance", set Dates 05-Dec-2026 to 07-Dec-2026, add a reason, click **Save status**. | Message "MH04AB1234 updated." The "Next planned change" column shows the range. | | |
| 3 | Run **Matching preview** for Mumbai to Pune, CONTAINER 20ft, loading date 06-Dec-2026. | MH04AB1234 is not in the list. | | |
| 4 | Run the preview again with loading date 09-Dec-2026. | MH04AB1234 is offered again. | | |
| 5 | Click **History** on the vehicle. | The change is listed with who recorded it and when. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | अपनी गाड़ी MH04AB1234 (CONTAINER 20ft, Mumbai)। तारीख़ों की सीमा चुनें, जैसे 05-Dec-2026 से 07-Dec-2026। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **ब्रोकर नेटवर्क** > **अपनी गाड़ियाँ** खोलें। MH04AB1234 पर **स्थिति बदलें** दबाएँ। | "MH04AB1234 की उपलब्धता" का बॉक्स खुलता है। | | |
| 2 | स्थिति "मरम्मत में" चुनें, तारीख़ें 05-Dec-2026 से 07-Dec-2026 डालें, वजह लिखें, **स्थिति सेव करें** दबाएँ। | "MH04AB1234 अपडेट हो गई।" संदेश आता है। "अगला तय बदलाव" कॉलम में तारीख़ें दिखती हैं। | | |
| 3 | Mumbai से Pune, CONTAINER 20ft, लोडिंग की तारीख़ 06-Dec-2026 के लिए **मैचिंग का पूर्वावलोकन** चलाएँ। | MH04AB1234 सूची में नहीं है। | | |
| 4 | लोडिंग की तारीख़ 09-Dec-2026 करके फिर चलाएँ। | MH04AB1234 फिर से दिखती है। | | |
| 5 | गाड़ी पर **पुराना रिकॉर्ड** दबाएँ। | बदलाव सूची में दिखता है, किसने और कब दर्ज किया यह भी। | | |

---

### UAT-M5-04 — Blacklisted driver and linked vehicle excluded (P1)

Catalogue expects the driver and the vehicle linked to the driver both to be left out. In the built app a blacklisted driver is blocked when you try to put the driver on a placement line; the preview leaves out vehicles that are themselves blacklisted. Step 5 tells you which one you see. Report it if the vehicle is still offered.

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), Branch Manager (bm.mumbai), web portal |
| Test data | Driver Santosh Kamble (own vehicle MH04AB1234), route Mumbai-Pune, CONTAINER 20ft. |
| Status | Ready (may differ from catalogue) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the Operations Executive open **Broker network** > **Blacklist** and click **Request blacklist**. Applies to: Driver, type "Santosh Kamble", choose Blacklist, write a reason, click **Send request**. | Message "Request sent for approval." Status "Requested". Nothing is blocked yet. | | |
| 2 | Run the **Matching preview** for Mumbai-Pune. | MH04AB1234 is still offered (the request is not approved yet). | | |
| 3 | Sign out. As the Branch Manager open **Blacklist**, open the request and click **Approve**. | Message "Request approved." Status "Active". | | |
| 4 | As the Operations Executive run the **Matching preview** again. | Record what you see for MH04AB1234 (offered or not offered). Catalogue expects not offered. | | |
| 5 | Open a Mumbai-Pune placement, **Add vehicles** > own vehicle MH04AB1234 with driver Santosh Kamble, and try to save or confirm. | The driver is refused with a message that he is blacklisted and the reason. | | |

**हिन्दी**

कैटलॉग के अनुसार ड्राइवर और उससे जुड़ी गाड़ी दोनों बाहर होने चाहिए। बने हुए ऐप में ब्लैकलिस्ट ड्राइवर को प्लेसमेंट लाइन में लगाने पर रोका जाता है; पूर्वावलोकन में वही गाड़ियाँ छूटती हैं जो खुद ब्लैकलिस्ट हों। स्टेप 4 में जो दिखे वह लिखें। गाड़ी फिर भी दिखे तो कमी (defect) दर्ज करें।

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), Branch Manager (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | ड्राइवर Santosh Kamble (अपनी गाड़ी MH04AB1234), रूट Mumbai-Pune, CONTAINER 20ft। |
| स्थिति | तैयार (कैटलॉग से अलग हो सकता है) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Operations Executive से **ब्रोकर नेटवर्क** > **ब्लैकलिस्ट** खोलें और **ब्लैकलिस्ट का अनुरोध** दबाएँ। किस पर लागू: ड्राइवर, "Santosh Kamble" लिखें, प्रकार ब्लैकलिस्ट, कारण लिखें, **अनुरोध भेजें** दबाएँ। | "मंज़ूरी के लिए अनुरोध भेज दिया।" संदेश आता है। स्थिति "अनुरोध भेजा"। अभी कुछ रुका नहीं है। | | |
| 2 | Mumbai-Pune के लिए **मैचिंग का पूर्वावलोकन** चलाएँ। | MH04AB1234 अभी भी दिखती है (अनुरोध मंज़ूर नहीं हुआ)। | | |
| 3 | लॉग आउट करें। Branch Manager से **ब्लैकलिस्ट** खोलें, अनुरोध खोलकर **मंज़ूर करें** दबाएँ। | "अनुरोध मंज़ूर हुआ।" संदेश आता है। स्थिति "लागू"। | | |
| 4 | Operations Executive से फिर **मैचिंग का पूर्वावलोकन** चलाएँ। | MH04AB1234 के लिए जो दिखे वह लिखें (दिखती है या नहीं)। कैटलॉग के हिसाब से नहीं दिखनी चाहिए। | | |
| 5 | Mumbai-Pune का प्लेसमेंट खोलें, **गाड़ी जोड़ें** > अपनी गाड़ी MH04AB1234 और ड्राइवर Santosh Kamble चुनकर सेव या पक्का करने की कोशिश करें। | ड्राइवर को रोका जाता है और संदेश में ब्लैकलिस्ट होना और कारण बताया जाता है। | | |

---

### UAT-M5-05 — One owner linked to two brokers (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Owner Jai Bhawani Roadlines; brokers Maa Durga Logistics and Balaji Cargo Movers. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Broker network** > **Vendors** > Maa Durga Logistics > tab **Owners and brokers**. Add Jai Bhawani Roadlines under "Owners under this broker" and click **Save links**. | Message "1 owner linked." | | |
| 2 | Do the same for Balaji Cargo Movers. | Message "1 owner linked." | | |
| 3 | Open Jai Bhawani Roadlines > **Owners and brokers**. | "Brokers of this owner" lists both brokers with "Linked since" dates. | | |
| 4 | On a placement add vehicles through either broker and look at the line. | The line shows which broker the vehicle came through (Source). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | मालिक Jai Bhawani Roadlines; ब्रोकर Maa Durga Logistics और Balaji Cargo Movers। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **ब्रोकर नेटवर्क** > **वेंडर** > Maa Durga Logistics > टैब **मालिक और ब्रोकर** खोलें। "इस ब्रोकर के मालिक" में Jai Bhawani Roadlines जोड़ें और **लिंक सेव करें** दबाएँ। | "1 मालिक जुड़ा।" संदेश आता है। | | |
| 2 | Balaji Cargo Movers के लिए भी यही करें। | "1 मालिक जुड़ा।" संदेश आता है। | | |
| 3 | Jai Bhawani Roadlines > **मालिक और ब्रोकर** खोलें। | "इस मालिक के ब्रोकर" में दोनों ब्रोकर "से जुड़ा" तारीख़ के साथ दिखते हैं। | | |
| 4 | किसी प्लेसमेंट में किसी भी एक ब्रोकर के ज़रिये गाड़ी जोड़ें और लाइन देखें। | लाइन में दिखता है कि गाड़ी किस ब्रोकर के ज़रिये आई (स्रोत)। | | |

---

### UAT-M5-06 — Vendor without WhatsApp consent (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: a vendor mapped to Mumbai-Pune whose only contact has no WhatsApp consent and who does not use the partner app. |
| Status | Blocked until WhatsApp is live (steps 1 to 3 can be done now) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open **Broker network** > **Vendors** > the prepared vendor > **Contacts**. | The contact shows "No WhatsApp consent". | | |
| 2 | Run the **Matching preview** for Mumbai-Pune. | The vendor is not in the recipient list. A vendor who uses the partner app is still listed even without WhatsApp consent. | | |
| 3 | Edit the contact and tick the WhatsApp consent. Run the preview again. | The vendor now appears in the list. | | |
| 4 | After WhatsApp go-live: remove the consent again, post a placement and open **Communication** > **Message log and cost**. | No WhatsApp message to this vendor is logged. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: Mumbai-Pune से जुड़ा एक वेंडर जिसके अकेले संपर्क ने WhatsApp की सहमति नहीं दी और जो पार्टनर ऐप इस्तेमाल नहीं करता। |
| स्थिति | ब्लॉक — WhatsApp चालू होने तक (स्टेप 1 से 3 अभी हो सकते हैं) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | **ब्रोकर नेटवर्क** > **वेंडर** > तैयार वेंडर > **संपर्क** खोलें। | संपर्क पर "WhatsApp की सहमति नहीं" दिखता है। | | |
| 2 | Mumbai-Pune के लिए **मैचिंग का पूर्वावलोकन** चलाएँ। | वेंडर प्राप्त करने वालों की सूची में नहीं है। जो वेंडर पार्टनर ऐप इस्तेमाल करता है वह WhatsApp सहमति के बिना भी सूची में रहता है। | | |
| 3 | संपर्क बदलकर WhatsApp की सहमति लगाएँ। फिर पूर्वावलोकन चलाएँ। | अब वेंडर सूची में दिखता है। | | |
| 4 | WhatsApp चालू होने के बाद: सहमति फिर हटाएँ, प्लेसमेंट डालें और **संवाद (मैसेज)** > **संदेश लॉग और खर्च** खोलें। | इस वेंडर को कोई WhatsApp संदेश दर्ज नहीं है। | | |
