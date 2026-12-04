# UAT M12 - Access control and confidential data / UAT M12 - एक्सेस कंट्रोल और गोपनीय जानकारी

**English:** These scripts check that each person sees only what their role and area allow: no client rate or margin for operations staff, no data from other branches, one zone only for a Zonal Head, remote sign-out of devices, role changes, and account lock after wrong passwords. Test logins are in [../uat/README.md](README.md).

**हिन्दी:** ये स्क्रिप्ट जाँचती हैं कि हर व्यक्ति को सिर्फ़ वही दिखे जो उसके रोल और इलाके में आता है: ऑपरेशंस स्टाफ को क्लाइंट रेट या मार्जिन नहीं, दूसरी ब्रांच का डेटा नहीं, ज़ोनल हेड को सिर्फ़ अपना ज़ोन, डिवाइस को दूर से लॉगआउट करना, रोल बदलना, और गलत पासवर्ड के बाद अकाउंट लॉक होना। लॉगिन की जानकारी [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M12-01 | Operations user sees no client rate or margin | P1 | Ready |
| UAT-M12-02 | Branch user cannot open another branch's record | P1 | Ready (needs a record from another branch) |
| UAT-M12-03 | Zonal Head sees only own zone | P1 | Ready (needs a Zonal Head login) |
| UAT-M12-04 | Admin signs out a device remotely | P1 | Ready |
| UAT-M12-05 | Change a user's role | P1 | Ready |
| UAT-M12-06 | Five wrong passwords lock the account | P2 | Ready |

---

### UAT-M12-01 — Operations user sees no client rate or margin (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal; Managing Director (md) for comparison |
| Test data | Placement PLC-DEMO-001 and enquiry ENQ-DEMO-001 to 004 (client DEMO-C1), which have client rates. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the MD. Open ENQ-DEMO-001 and PLC-DEMO-001, and the **Quotes** tab of PLC-DEMO-001. Note where **Rate to client**, **Client rate** and **Margin** appear. | The MD sees the client rate and the margin. | | |
| 2 | Sign out; sign in as the Operations Executive. Open the same enquiry and placement. | The fields for client rate (**Rate to client**) and margin are not on the screen; there is no blank gap labelled with them. | | |
| 3 | Open the **Quotes** tab of PLC-DEMO-001. | Broker rates are visible, but there is no **Margin** column and no client rate. | | |
| 4 | Open **Reports**, then **Registers**, and the placements register. Check the column chooser too. | **Client rate** and **Margin** are not among the columns or the column choices. | | |
| 5 | Click **Export** and choose **Excel (.xlsx)**. Open the downloaded file. | The file has no client rate or margin column and no such values anywhere in it. | | |
| 6 | Use the search box and the notification bell for a client rate figure (for example the rate of ENQ-DEMO-001). | No client rate appears in search results or notifications. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल; तुलना के लिए मैनेजिंग डायरेक्टर (md) |
| टेस्ट डेटा | प्लेसमेंट PLC-DEMO-001 और इन्क्वायरी ENQ-DEMO-001 से 004 (क्लाइंट DEMO-C1), जिनमें क्लाइंट रेट भरा है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से लॉगिन करें। ENQ-DEMO-001, PLC-DEMO-001 और PLC-DEMO-001 का **कोटेशन** टैब खोलें। **क्लाइंट को रेट**, **क्लाइंट रेट** और **मार्जिन** कहाँ दिखते हैं, नोट करें। | MD को क्लाइंट रेट और मार्जिन दिखते हैं। | | |
| 2 | लॉगआउट करके ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। वही इन्क्वायरी और प्लेसमेंट खोलें। | क्लाइंट रेट (**क्लाइंट को रेट**) और मार्जिन के फ़ील्ड स्क्रीन पर नहीं हैं; उनके नाम की खाली जगह भी नहीं छूटी। | | |
| 3 | PLC-DEMO-001 का **कोटेशन** टैब खोलें। | ब्रोकर के रेट दिखते हैं, पर **मार्जिन** कॉलम और क्लाइंट रेट नहीं हैं। | | |
| 4 | **रिपोर्ट**, फिर **रजिस्टर** में प्लेसमेंट रजिस्टर खोलें। कॉलम चुनने वाला मेन्यू भी देखें। | **क्लाइंट रेट** और **मार्जिन** न कॉलम में हैं, न कॉलम चुनने के विकल्प में। | | |
| 5 | **एक्सपोर्ट करें** दबाकर **एक्सेल (.xlsx)** चुनें। डाउनलोड हुई फ़ाइल खोलें। | फ़ाइल में क्लाइंट रेट या मार्जिन का कोई कॉलम नहीं और ऐसी कोई रकम कहीं नहीं। | | |
| 6 | सर्च बॉक्स और सूचनाओं की घंटी में किसी क्लाइंट रेट की रकम (जैसे ENQ-DEMO-001 का रेट) खोजें। | सर्च नतीजों या सूचनाओं में क्लाइंट रेट नहीं दिखता। | | |

---

### UAT-M12-02 — Branch user cannot open another branch's record (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: one enquiry or placement of the Delhi branch, and its page address (copy the address from the browser while signed in as a user who can see it, for example the MD). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As the MD, open the Delhi record and copy the page address from the browser. | The record opens for the MD. | | |
| 2 | Sign in as the Operations Executive of Mumbai. Paste the address into the browser. | The page says "We could not find this." There is no client, route, rate or name from the Delhi record. | | |
| 3 | Check the **Enquiries** or **Placements** list. | The Delhi record is not in the list; only Mumbai records are. | | |
| 4 | Change a number in the address to guess another record and open it. | Same "We could not find this." message. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: Delhi ब्रांच की एक इन्क्वायरी या एक प्लेसमेंट और उसका पेज एड्रेस (ऐसे यूज़र से ब्राउज़र का एड्रेस कॉपी करें जिसे वह दिखता हो, जैसे MD)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से Delhi का रिकॉर्ड खोलें और ब्राउज़र से पेज एड्रेस कॉपी करें। | MD के लिए रिकॉर्ड खुलता है। | | |
| 2 | Mumbai के ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। एड्रेस ब्राउज़र में पेस्ट करें। | पेज लिखता है "यह नहीं मिला।" Delhi के रिकॉर्ड का कोई क्लाइंट, रूट, रेट या नाम नहीं दिखता। | | |
| 3 | **पूछताछ** या **प्लेसमेंट** की सूची देखें। | Delhi का रिकॉर्ड सूची में नहीं है; सिर्फ़ Mumbai के रिकॉर्ड हैं। | | |
| 4 | एड्रेस में कोई नंबर बदलकर दूसरा रिकॉर्ड अंदाज़े से खोलने की कोशिश करें। | वही "यह नहीं मिला।" संदेश। | | |

---

### UAT-M12-03 — Zonal Head sees only own zone (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Zonal Operational Head of the West zone (login from the coordinator), web portal |
| Test data | Coordinator to prepare: a Zonal Head user for the West zone (not in the standard demo set). West zone has Mumbai and Pune branches; Delhi (North), Chennai (South) and Kolkata (East) must have at least one record each. |
| Status | Ready, once the Zonal Head login is ready. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the West Zonal Head. Open **Enquiries** and **Placements**. | Records of Mumbai and Pune are listed. | | |
| 2 | Search for or filter by a Delhi, Chennai and Kolkata record. | None of them appears. | | |
| 3 | Open **Reports**, then **Registers**, and look at the branch filter. | Only Mumbai and Pune can be chosen. | | |
| 4 | Open **Reports**, then **Scorecards and league**, branch view. | Only branches of the own zone are shown, not other zones' performance. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | West ज़ोन का ज़ोनल ऑपरेशनल हेड (कोऑर्डिनेटर का दिया लॉगिन), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: West ज़ोन का एक ज़ोनल हेड यूज़र (स्टैंडर्ड डेमो में नहीं है)। West ज़ोन में Mumbai और Pune ब्रांच हैं; Delhi (North), Chennai (South) और Kolkata (East) में कम से कम एक-एक रिकॉर्ड हो। |
| स्थिति | तैयार, ज़ोनल हेड का लॉगिन मिलने के बाद। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | West के ज़ोनल हेड से लॉगिन करें। **पूछताछ** और **प्लेसमेंट** खोलें। | Mumbai और Pune के रिकॉर्ड दिखते हैं। | | |
| 2 | Delhi, Chennai और Kolkata का रिकॉर्ड खोजें या फ़िल्टर करें। | इनमें से कोई नहीं दिखता। | | |
| 3 | **रिपोर्ट**, फिर **रजिस्टर** खोलकर ब्रांच फ़िल्टर देखें। | सिर्फ़ Mumbai और Pune चुने जा सकते हैं। | | |
| 4 | **रिपोर्ट**, फिर **स्कोरकार्ड और रैंकिंग** में ब्रांच वाला प्रकार खोलें। | सिर्फ़ अपने ज़ोन की ब्रांच दिखती हैं, दूसरे ज़ोन की परफ़ॉर्मेंस नहीं। | | |

---

### UAT-M12-04 — Admin signs out a device remotely (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator (admin), web portal; Operations Executive (exec.mumbai) on a second browser or phone |
| Test data | The exec.mumbai login, signed in on a second device. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | On a second device, sign in as exec.mumbai and keep a page open. | Signed in and working. | | |
| 2 | As the administrator, open **Administration**, then **User access**. Search "exec.mumbai" by name, email or mobile and open the person. | **User access** opens with the tabs **Roles** and **Devices**. | | |
| 3 | Open the **Devices** tab. | The second device is listed (device name, app version, **Last used**). | | |
| 4 | Click **Sign out** on that device and confirm. | "Device signed out." | | |
| 5 | On the second device, click anything that loads data (for example open a placement). | The person is taken to the sign-in screen: "Your session has ended. Sign in again." | | |
| 6 | Check the audit log (**Administration**, then **Audit log**, filter **Done by** the administrator). | The remote sign-out is recorded. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर (admin), वेब पोर्टल; दूसरे ब्राउज़र या फ़ोन पर ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) |
| टेस्ट डेटा | exec.mumbai का लॉगिन, किसी दूसरे डिवाइस पर लॉगिन किया हुआ। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | दूसरे डिवाइस पर exec.mumbai से लॉगिन करें और कोई पेज खुला रखें। | लॉगिन है और काम कर रहा है। | | |
| 2 | एडमिन से **एडमिन**, फिर **यूज़र एक्सेस** खोलें। नाम, ईमेल या मोबाइल से "exec.mumbai" खोजें और व्यक्ति को खोलें। | **यूज़र एक्सेस** **रोल** और **डिवाइस** टैब के साथ खुलता है। | | |
| 3 | **डिवाइस** टैब खोलें। | दूसरा डिवाइस सूची में है (डिवाइस, ऐप वर्शन, **आखिरी इस्तेमाल**)। | | |
| 4 | उस डिवाइस पर **लॉगआउट करें** दबाएँ और पक्का करें। | "डिवाइस लॉगआउट हो गया।" | | |
| 5 | दूसरे डिवाइस पर कुछ ऐसा दबाएँ जो डेटा लाता हो (जैसे प्लेसमेंट खोलना)। | व्यक्ति लॉगिन स्क्रीन पर आ जाता है: "आपका लॉगिन खत्म हो गया। दोबारा लॉगिन करें।" | | |
| 6 | ऑडिट लॉग देखें (**एडमिन**, फिर **ऑडिट लॉग**, **किसने किया** में एडमिन)। | दूर से लॉगआउट की एंट्री दिखती है। | | |

---

### UAT-M12-05 — Change a user's role (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator (admin), web portal; the tester user, web portal |
| Test data | Coordinator to prepare: a test staff user (not exec.mumbai or admin), for example a copy of the Marketing Executive login, with the Marketing Executive role. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the test user. Note the menu items and whether **Administration** is visible. | Marketing Executive menu; no **Administration**. | | |
| 2 | As the administrator, open **Administration**, then **User access**, find the test user, and open the **Roles** tab. | The current role and area are listed. | | |
| 3 | Click **Choose role**, pick a different role (for example Operations Executive), choose the area, and save. | A message says saving signs the person out of every device. Confirm. "Saved." | | |
| 4 | On the test user's device, click anything or reload. | The user is signed out. | | |
| 5 | Sign in again as the test user. | The menu and screens follow the new role (for example client rate fields are now hidden). | | |
| 6 | As the administrator, open **Administration**, **Audit log**, and filter by the test user. | A row shows who changed the role, when, and the old and new roles. | | |
| 7 | As the administrator, try to change your own roles. | Not allowed: "You cannot change your own roles. Ask another administrator." | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर (admin), वेब पोर्टल; टेस्ट यूज़र, वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: एक टेस्ट स्टाफ़ यूज़र (exec.mumbai या admin नहीं), जैसे मार्केटिंग एक्ज़ीक्यूटिव लॉगिन की कॉपी, मार्केटिंग एक्ज़ीक्यूटिव रोल के साथ। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | टेस्ट यूज़र से लॉगिन करें। मेन्यू के आइटम और **एडमिन** दिखता है या नहीं, नोट करें। | मार्केटिंग एक्ज़ीक्यूटिव का मेन्यू; **एडमिन** नहीं दिखता। | | |
| 2 | एडमिन से **एडमिन**, फिर **यूज़र एक्सेस** खोलें, टेस्ट यूज़र खोजें और **रोल** टैब खोलें। | मौजूदा रोल और क्षेत्र दिखते हैं। | | |
| 3 | **रोल चुनें** दबाकर दूसरा रोल चुनें (जैसे ऑपरेशंस एक्ज़ीक्यूटिव), क्षेत्र चुनें और सेव करें। | संदेश आता है कि सेव करने पर व्यक्ति हर डिवाइस से लॉगआउट हो जाएगा। पक्का करें। "सेव हो गया।" | | |
| 4 | टेस्ट यूज़र के डिवाइस पर कुछ दबाएँ या पेज रीलोड करें। | यूज़र लॉगआउट हो जाता है। | | |
| 5 | टेस्ट यूज़र से दोबारा लॉगिन करें। | मेन्यू और स्क्रीन नए रोल के हिसाब से हैं (जैसे क्लाइंट रेट के फ़ील्ड अब छिपे हैं)। | | |
| 6 | एडमिन से **एडमिन**, **ऑडिट लॉग** खोलें और टेस्ट यूज़र से फ़िल्टर करें। | एक एंट्री दिखती है कि किसने, कब, पुराने से नया कौन-सा रोल किया। | | |
| 7 | एडमिन से अपने ही रोल बदलने की कोशिश करें। | नहीं हो सकता: "आप अपने रोल नहीं बदल सकते। किसी दूसरे एडमिन से कहें।" | | |

---

### UAT-M12-06 — Five wrong passwords lock the account (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Marketing Executive (mkt.mumbai) or another test login, web portal |
| Test data | A test login that is not admin. After the test, the coordinator may need to unlock the account (it also unlocks after 15 minutes). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the sign-in page. Enter the email and a wrong password. Repeat 4 times (5 wrong tries in all). | Each of the first tries says "User ID or password is not correct." | | |
| 2 | Enter the correct password. | Sign-in is refused: "Account locked for 15 minutes. Call helpdesk." | | |
| 3 | Note the time. Try again after about 5 minutes. | Still locked. | | |
| 4 | Try again after 15 minutes from the lock. | Sign-in works with the correct password. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai) या कोई दूसरा टेस्ट लॉगिन, वेब पोर्टल |
| टेस्ट डेटा | कोई टेस्ट लॉगिन जो admin न हो। टेस्ट के बाद कोऑर्डिनेटर को अकाउंट खोलना पड़ सकता है (15 मिनट बाद अपने-आप भी खुल जाता है)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | लॉगिन पेज खोलें। ईमेल और गलत पासवर्ड डालें। 4 बार और दोहराएँ (कुल 5 गलत कोशिशें)। | पहली कोशिशों पर हर बार "यूज़र ID या पासवर्ड सही नहीं है" दिखता है। | | |
| 2 | सही पासवर्ड डालें। | लॉगिन नहीं होता: "अकाउंट 15 मिनट के लिए लॉक है। हेल्पडेस्क को कॉल करें।" | | |
| 3 | समय नोट करें। करीब 5 मिनट बाद फिर कोशिश करें। | अब भी लॉक है। | | |
| 4 | लॉक होने के 15 मिनट बाद फिर कोशिश करें। | सही पासवर्ड से लॉगिन हो जाता है। | | |
