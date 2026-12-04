# UAT M11 - Blacklist and risk / UAT M11 - ब्लैकलिस्ट और जोखिम

**English:** These scripts check how a driver, vehicle, broker or owner is blacklisted or suspended with approval, how they are blocked from work, and how they are reinstated. Menu: **Broker network**, then **Blacklist**. Test logins are in [../uat/README.md](README.md).

**हिन्दी:** ये स्क्रिप्ट जाँचती हैं कि ड्राइवर, गाड़ी, ब्रोकर या मालिक को मंज़ूरी के साथ कैसे ब्लैकलिस्ट या रोका जाता है, उन्हें काम से कैसे रोका जाता है, और दोबारा कैसे चालू किया जाता है। मेन्यू: **ब्रोकर नेटवर्क**, फिर **ब्लैकलिस्ट**। लॉगिन की जानकारी [README](README.md) में है।

Test people for this module / इस मॉड्यूल के लिए ज़रूरी लोग: the coordinator prepares (1) an approver, a Regional Manager or a Zonal Head of the West zone, who is senior to the Mumbai Branch Manager (no such login is in the standard demo set), and (2) test drivers, vehicle numbers and a test broker that are not used for real work. / कोऑर्डिनेटर तैयार करे: (1) एक मंज़ूर करने वाला, यानी West ज़ोन का रीजनल मैनेजर या ज़ोनल हेड, जो Mumbai ब्रांच मैनेजर से ऊपर हो (स्टैंडर्ड डेमो लॉगिन में नहीं है), और (2) टेस्ट ड्राइवर, गाड़ी नंबर और टेस्ट ब्रोकर जो असली काम में न हों।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M11-01 | Branch Manager requests blacklist of a driver | P1 | Ready |
| UAT-M11-02 | Approver approves; driver is blocked | P1 | Ready (needs the approver login) |
| UAT-M11-03 | Request reinstatement | P1 | Ready (needs the approver login) |
| UAT-M11-04 | Blacklisted vehicle or broker cannot be used | P1 | Ready |
| UAT-M11-05 | Blacklist an owner | P2 | Ready (needs the approver login) |

---

### UAT-M11-01 — Branch Manager requests blacklist of a driver (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Branch Manager (bm.mumbai), web portal |
| Test data | Coordinator to prepare: a test driver (name and mobile) on the broker DEMO-V1 vehicle list. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Branch Manager. Open **Broker network**, then **Blacklist**. | **Blacklist and suspensions** opens with the current list. | | |
| 2 | Click **Request blacklist**. Under **Applies to** choose **Driver** and type the test driver's name or mobile. | The driver is found and can be chosen. | | |
| 3 | Choose type **Blacklist**, write a **Reason** with dates and placement numbers, and try to send without the reason. | The form asks for the reason and does not send. | | |
| 4 | Fill the reason and click **Send request**. | "Request sent for approval." The form says nothing is blocked until a manager approves. | | |
| 5 | Open the new entry. | Status is **Requested**; **Requested by** shows the Branch Manager. | | |
| 6 | Try to approve it yourself (open the entry and look for **Approve**). | You cannot approve your own request (message "You cannot approve your own request.", or the button is not offered). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: एक टेस्ट ड्राइवर (नाम और मोबाइल), ब्रोकर DEMO-V1 की गाड़ियों की सूची में। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से लॉगिन करें। **ब्रोकर नेटवर्क**, फिर **ब्लैकलिस्ट** खोलें। | **ब्लैकलिस्ट और रोक** मौजूदा सूची के साथ खुलता है। | | |
| 2 | **ब्लैकलिस्ट का अनुरोध** दबाएँ। **किस पर लागू** में **ड्राइवर** चुनें और टेस्ट ड्राइवर का नाम या मोबाइल लिखें। | ड्राइवर मिल जाता है और चुना जा सकता है। | | |
| 3 | प्रकार **ब्लैकलिस्ट** चुनें, **कारण** में तारीख और प्लेसमेंट नंबर के साथ लिखें। पहले बिना कारण भेजने की कोशिश करें। | फ़ॉर्म कारण माँगता है और भेजता नहीं। | | |
| 4 | कारण भरकर **अनुरोध भेजें** दबाएँ। | "मंज़ूरी के लिए अनुरोध भेज दिया।" फ़ॉर्म में लिखा है कि मैनेजर के मंज़ूर करने तक कुछ रोका नहीं जाएगा। | | |
| 5 | नई एंट्री खोलें। | स्थिति **अनुरोध भेजा** है; **किसने माँगा** में ब्रांच मैनेजर का नाम है। | | |
| 6 | खुद मंज़ूर करने की कोशिश करें (एंट्री खोलकर **मंज़ूर करें** देखें)। | आप अपना अनुरोध खुद मंज़ूर नहीं कर सकते ("आप अपना अनुरोध खुद मंज़ूर नहीं कर सकते।" या बटन ही नहीं दिखता)। | | |

---

### UAT-M11-02 — Approver approves; driver is blocked (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Regional Manager or Zonal Head (login from the coordinator), web portal; then Operations Executive (exec.mumbai) |
| Test data | The pending request from UAT-M11-01. A placement with a vehicle line where the test driver can be entered (PLC-DEMO-002 is partly filled and can be used, or one prepared by the coordinator). |
| Status | Ready, once the approver login is ready. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the approver. Open **Broker network**, then **Blacklist**, and use the filter **Waiting for me**. | The request from the Branch Manager is listed. A notification **Approval needed** also arrived. | | |
| 2 | Open it, read the reason, and click **Approve** (a note is optional). | "Request approved." Status becomes **Active** (or **Approved, starts later** if a later start date was set). | | |
| 3 | Open **Approvals and decisions** on the entry. | It shows "Approved by <name>" with time. | | |
| 4 | Sign in as the Operations Executive. On an open placement, enter the test driver's name or mobile in the vehicle details of one vehicle line and save. | The driver is refused: "This driver is blacklisted. Choose another driver." | | |
| 5 | Enter a different driver. | Accepted. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | रीजनल मैनेजर या ज़ोनल हेड (कोऑर्डिनेटर का दिया लॉगिन), वेब पोर्टल; फिर ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) |
| टेस्ट डेटा | UAT-M11-01 का लंबित अनुरोध। एक प्लेसमेंट जिसकी गाड़ी लाइन में टेस्ट ड्राइवर भरा जा सके (PLC-DEMO-002 आधा भरा है, चल सकता है, या कोऑर्डिनेटर का तैयार किया हुआ)। |
| स्थिति | तैयार, मंज़ूर करने वाले का लॉगिन मिलने के बाद। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मंज़ूर करने वाले से लॉगिन करें। **ब्रोकर नेटवर्क**, फिर **ब्लैकलिस्ट** खोलें और फ़िल्टर **मेरी मंज़ूरी बाकी** लगाएँ। | ब्रांच मैनेजर का अनुरोध सूची में है। **मंज़ूरी चाहिए** की सूचना भी आई है। | | |
| 2 | उसे खोलें, कारण पढ़ें और **मंज़ूर करें** दबाएँ (नोट चाहें तो)। | "अनुरोध मंज़ूर हुआ।" स्थिति **लागू** हो जाती है (या बाद की तारीख रखी हो तो **मंज़ूर, बाद में लागू**)। | | |
| 3 | एंट्री में **मंज़ूरी और फ़ैसले** खोलें। | "<नाम> ने मंज़ूर किया" समय के साथ दिखता है। | | |
| 4 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। किसी खुले प्लेसमेंट की एक गाड़ी लाइन के विवरण में टेस्ट ड्राइवर का नाम या मोबाइल भरकर सेव करें। | ड्राइवर नामंज़ूर होता है: "यह ड्राइवर ब्लैकलिस्ट है। दूसरा ड्राइवर चुनें।" | | |
| 5 | दूसरा ड्राइवर भरें। | स्वीकार हो जाता है। | | |

---

### UAT-M11-03 — Request reinstatement (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Branch Manager (bm.mumbai), then the approver, web portal |
| Test data | The active blacklist entry from UAT-M11-02. |
| Status | Ready, once the approver login is ready. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the Branch Manager, open the active entry and click **Ask to reinstate**. Write a note (required) and send. | "Reinstatement request sent." Status becomes **Reinstatement requested**. | | |
| 2 | Check the driver is still blocked: repeat step 4 of UAT-M11-02. | Still refused. The entry says the request is waiting and it is still blocked. | | |
| 3 | As the approver, open the entry and click **Approve reinstatement**. | "Reinstated." Status becomes **Reinstated**. | | |
| 4 | Open **Approvals and decisions**. | The original blacklist approval and the reinstatement decision are both listed; nothing was deleted. | | |
| 5 | As the Operations Executive, enter the same driver again. | Now accepted. | | |
| 6 | Optional: repeat the request and use **Keep blocked** as the approver. | "Still blocked. The request was declined." Driver stays refused. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai), फिर मंज़ूर करने वाला, वेब पोर्टल |
| टेस्ट डेटा | UAT-M11-02 की लागू ब्लैकलिस्ट एंट्री। |
| स्थिति | तैयार, मंज़ूर करने वाले का लॉगिन मिलने के बाद। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से लागू एंट्री खोलें और **दोबारा चालू करने को कहें** दबाएँ। नोट (ज़रूरी) लिखकर भेजें। | "दोबारा चालू करने का अनुरोध भेजा।" स्थिति **दोबारा चालू करने का अनुरोध** हो जाती है। | | |
| 2 | जाँचें कि ड्राइवर अब भी रुका है: UAT-M11-02 का स्टेप 4 दोहराएँ। | अब भी नामंज़ूर। एंट्री में लिखा है कि अनुरोध मंज़ूरी के इंतज़ार में है और तब तक रोक जारी है। | | |
| 3 | मंज़ूर करने वाले से एंट्री खोलें और **दोबारा चालू करना मंज़ूर करें** दबाएँ। | "दोबारा चालू कर दिया।" स्थिति **दोबारा चालू** हो जाती है। | | |
| 4 | **मंज़ूरी और फ़ैसले** खोलें। | पहली ब्लैकलिस्ट मंज़ूरी और दोबारा चालू करने का फ़ैसला, दोनों दिखते हैं; कुछ मिटाया नहीं गया। | | |
| 5 | ऑपरेशंस एक्ज़ीक्यूटिव से वही ड्राइवर फिर से भरें। | अब स्वीकार हो जाता है। | | |
| 6 | चाहें तो अनुरोध फिर भेजें और मंज़ूर करने वाले से **रोक जारी रखें** दबाएँ। | "रोक जारी है। अनुरोध नामंज़ूर हुआ।" ड्राइवर नामंज़ूर ही रहता है। | | |

---

### UAT-M11-04 — Blacklisted vehicle or broker cannot be used (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal; approver to activate the entries |
| Test data | Coordinator to prepare: a test vehicle number and a test broker with a quote on PLC-DEMO-001 or a new placement, both with an approved (active) blacklist entry. Use only test vehicles and brokers. |
| Status | Ready, once the approver login is ready. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Request and approve a blacklist for the test vehicle (**Applies to**: **Vehicle**, type the vehicle number), as in UAT-M11-01 and 02. | The entry is **Active**. | | |
| 2 | As the Operations Executive, open a placement and enter the blacklisted vehicle number on a vehicle line, then confirm the vehicle. | It is refused: "This vehicle is blacklisted. Choose another vehicle." | | |
| 3 | Request and approve a blacklist for the test broker (**Broker or owner**). | The entry is **Active**. | | |
| 4 | Open the **Quotes** tab of the placement that holds a quote from this broker and click **Select this quote**. | It is refused: "This vendor is blacklisted." | | |
| 5 | Open the quote grid of a new requirement. | The blacklisted broker is not among the brokers who get the requirement. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल; एंट्री लागू करने के लिए मंज़ूर करने वाला |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: एक टेस्ट गाड़ी नंबर और एक टेस्ट ब्रोकर जिसका PLC-DEMO-001 या नए प्लेसमेंट पर कोटेशन हो; दोनों पर मंज़ूर (लागू) ब्लैकलिस्ट एंट्री। सिर्फ़ टेस्ट गाड़ी और ब्रोकर इस्तेमाल करें। |
| स्थिति | तैयार, मंज़ूर करने वाले का लॉगिन मिलने के बाद। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | UAT-M11-01 और 02 की तरह टेस्ट गाड़ी (**किस पर लागू**: **गाड़ी**, गाड़ी का नंबर लिखें) के लिए ब्लैकलिस्ट का अनुरोध भेजें और मंज़ूर करें। | एंट्री **लागू** है। | | |
| 2 | ऑपरेशंस एक्ज़ीक्यूटिव से कोई प्लेसमेंट खोलें, गाड़ी लाइन में यही ब्लैकलिस्ट गाड़ी नंबर भरें और गाड़ी पक्की करें। | नामंज़ूर: "यह गाड़ी ब्लैकलिस्ट है। दूसरी गाड़ी चुनें।" | | |
| 3 | टेस्ट ब्रोकर (**ब्रोकर या मालिक**) के लिए ब्लैकलिस्ट का अनुरोध भेजें और मंज़ूर करें। | एंट्री **लागू** है। | | |
| 4 | जिस प्लेसमेंट में इस ब्रोकर का कोटेशन है उसका **कोटेशन** टैब खोलकर **यह कोटेशन चुनें** दबाएँ। | नामंज़ूर: "यह वेंडर ब्लैकलिस्ट है।" | | |
| 5 | नई रिक्वायरमेंट का कोटेशन ग्रिड खोलें। | ब्लैकलिस्ट ब्रोकर उन ब्रोकरों में नहीं है जिन्हें रिक्वायरमेंट जाती है। | | |

---

### UAT-M11-05 — Blacklist an owner (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch Manager (bm.mumbai) and the approver, web portal; then Operations Executive (exec.mumbai) |
| Test data | Coordinator to prepare: a test owner with at least two test vehicles. |
| Status | Ready, once the approver login is ready. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the Branch Manager, request a blacklist with **Applies to**: **Owner**, choosing the test owner. The approver approves it. | Entry is **Active**. | | |
| 2 | As the Operations Executive, use the first vehicle of this owner on a vehicle line. | Refused as blacklisted. | | |
| 3 | Use the second vehicle of the same owner. | Also refused. A vehicle of another owner is accepted. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai) और मंज़ूर करने वाला, वेब पोर्टल; फिर ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: एक टेस्ट मालिक जिसकी कम से कम दो टेस्ट गाड़ियाँ हों। |
| स्थिति | तैयार, मंज़ूर करने वाले का लॉगिन मिलने के बाद। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से **किस पर लागू**: **मालिक** चुनकर टेस्ट मालिक के लिए ब्लैकलिस्ट का अनुरोध भेजें। मंज़ूर करने वाला मंज़ूर करे। | एंट्री **लागू** है। | | |
| 2 | ऑपरेशंस एक्ज़ीक्यूटिव से इस मालिक की पहली गाड़ी गाड़ी लाइन में भरें। | ब्लैकलिस्ट बताकर नामंज़ूर। | | |
| 3 | इसी मालिक की दूसरी गाड़ी भरें। | यह भी नामंज़ूर। दूसरे मालिक की गाड़ी स्वीकार होती है। | | |
