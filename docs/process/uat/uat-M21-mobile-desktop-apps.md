# UAT M21 - Mobile apps and desktop app / मोबाइल ऐप और डेस्कटॉप ऐप

This file covers the Partner, Team and Management mobile apps, the Windows desktop app and the web portal as a whole. Test logins and how to record results are in [README.md](README.md).

इस फ़ाइल में पार्टनर, टीम और मैनेजमेंट मोबाइल ऐप, विंडोज़ डेस्कटॉप ऐप और वेब पोर्टल के टेस्ट हैं। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M21-01 | Install the three apps and log in with OTP / तीनों ऐप इंस्टॉल करें और OTP से लॉगिन करें | P1 | Blocked until SMS or WhatsApp OTP sending and the app store accounts are ready |
| UAT-M21-02 | Quote with weak network or airplane mode / कमज़ोर नेट या एयरप्लेन मोड में कोटेशन | P1 | Ready |
| UAT-M21-03 | Say the rate in Hindi / रेट हिंदी में बोलकर भरें | P1 | Ready |
| UAT-M21-04 | Receive a push alert and tap it / पुश अलर्ट आए और उस पर टैप करें | P1 | Blocked until push notifications are set up |
| UAT-M21-05 | Install the signed desktop app and receive an update / साइन किया हुआ डेस्कटॉप ऐप इंस्टॉल करें और अपडेट लें | P1 | Blocked until the signing certificate and update address are ready |
| UAT-M21-06 | Large text size on a low-end Android phone / कम क्षमता वाले Android फ़ोन पर बड़ा टेक्स्ट | P1 | Ready |

---

### UAT-M21-01 — Install the three apps and log in with OTP (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Partner (broker or owner) in the Partner app; ATOL staff in the Team app and the Management app |
| Test data | Partner login: demo vendor DEMO-V1 "Demo Transport Co", mobile 98765 43210. Staff logins: see README test logins (Team app: exec.mumbai@atol.local; Management app: bm.mumbai@atol.local). Install link or install file for each app from the coordinator. |
| Status | Blocked until OTP sending by SMS or WhatsApp is approved, and the app store accounts for Android and iPhone are ready. Until then, install from the install file given by the coordinator and check names, icons and the login screens only. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Install the Partner, Team and Management apps on one phone using the link or file from the coordinator. | Three separate apps appear, each with its own name and icon. |  |  |
| 2 | Open the Partner app. Choose the language (English or हिन्दी). | The screen "Sign in with your mobile number" opens in the chosen language. |  |  |
| 3 | Enter 98765 43210 and tap "Send OTP". | The screen "Enter OTP" shows "We sent a 6-digit OTP to +91 ...". The OTP reaches the phone. |  |  |
| 4 | Enter a wrong OTP and tap "Verify". Then enter the correct OTP and tap "Verify". | The wrong OTP shows "Wrong OTP. Check and try again." The correct OTP opens the home screen "My requirements". |  |  |
| 5 | Open the Team app. Sign in with the Mumbai executive email and the password from the coordinator. | The Team app opens on the home screen. The Partner app login is not used here. |  |  |
| 6 | Open the Management app. Sign in with the Mumbai branch manager email and the password from the coordinator. | The Management app opens on its home screen. |  |  |
| 7 | In the Partner app, change the language from the language option, then reopen the app. | Labels switch between English and Hindi, and the choice is remembered. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | पार्टनर (ब्रोकर या मालिक) - पार्टनर ऐप; ATOL स्टाफ़ - टीम ऐप और मैनेजमेंट ऐप |
| टेस्ट डेटा | पार्टनर लॉगिन: डेमो वेंडर DEMO-V1 "Demo Transport Co", मोबाइल 98765 43210। स्टाफ़ लॉगिन: README का टेस्ट लॉगिन देखें (टीम ऐप: exec.mumbai@atol.local; मैनेजमेंट ऐप: bm.mumbai@atol.local)। हर ऐप का इंस्टॉल लिंक या फ़ाइल कोऑर्डिनेटर से लें। |
| स्थिति | ब्लॉक - SMS या WhatsApp से OTP भेजने की मंज़ूरी और Android/iPhone के ऐप स्टोर खाते तैयार होने तक। तब तक कोऑर्डिनेटर की दी इंस्टॉल फ़ाइल से इंस्टॉल करें और सिर्फ़ नाम, आइकन और लॉगिन स्क्रीन देखें। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | कोऑर्डिनेटर के दिए लिंक या फ़ाइल से एक फ़ोन में पार्टनर, टीम और मैनेजमेंट ऐप इंस्टॉल करें। | तीन अलग ऐप दिखते हैं, हर एक का अपना नाम और आइकन है। |  |  |
| 2 | पार्टनर ऐप खोलें। भाषा चुनें (English या हिन्दी)। | "अपने मोबाइल नंबर से साइन इन करें" स्क्रीन चुनी हुई भाषा में खुलती है। |  |  |
| 3 | 98765 43210 डालें और "OTP भेजें" दबाएँ। | "OTP डालें" स्क्रीन पर "हमने +91 ... पर 6 अंकों का OTP भेजा है" दिखता है। OTP फ़ोन पर आता है। |  |  |
| 4 | पहले ग़लत OTP डालकर "जाँचें" दबाएँ। फिर सही OTP डालकर "जाँचें" दबाएँ। | ग़लत OTP पर "OTP ग़लत है। देखकर फिर से डालें।" दिखता है। सही OTP पर होम स्क्रीन "मेरी रिक्वायरमेंट" खुलती है। |  |  |
| 5 | टीम ऐप खोलें। मुंबई एक्ज़ीक्यूटिव के ईमेल और कोऑर्डिनेटर से मिले पासवर्ड से साइन इन करें। | टीम ऐप होम स्क्रीन पर खुलता है। यहाँ पार्टनर वाला OTP लॉगिन नहीं चलता। |  |  |
| 6 | मैनेजमेंट ऐप खोलें। मुंबई ब्रांच मैनेजर के ईमेल और कोऑर्डिनेटर से मिले पासवर्ड से साइन इन करें। | मैनेजमेंट ऐप अपनी होम स्क्रीन पर खुलता है। |  |  |
| 7 | पार्टनर ऐप में भाषा का विकल्प खोलकर भाषा बदलें, फिर ऐप दोबारा खोलें। | सारे लेबल English और हिंदी के बीच बदलते हैं और चुनी हुई भाषा याद रहती है। |  |  |

---

### UAT-M21-02 — Quote with weak network or airplane mode (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Partner (broker), Partner app |
| Test data | Demo vendor DEMO-V1 (mobile 98765 43210). Coordinator to post a new placement to "Demo Transport Co" with a quote deadline at least 1 hour away, before the test. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Log in to the Partner app and open the new requirement from "My requirements". | The requirement shows route, vehicle, quantity and the deadline. |  |  |
| 2 | Switch the phone to airplane mode. | The app shows "You are offline. Showing saved data." |  |  |
| 3 | Enter a rate in "Rate per vehicle (₹)" and tap "Submit quotation". Confirm with "Yes, send". | The app shows "Saved. It will be sent when you are online." The quote is marked "Not sent - will send when online". |  |  |
| 4 | Open "Unsent items" (the list of unsent work). | The quote is listed as "Quote" with the "not sent" state. Nothing is lost if you close and reopen the app. |  |  |
| 5 | Switch airplane mode off and wait about a minute. | The quote is sent by itself. "Unsent items" shows "Everything is sent". |  |  |
| 6 | Ask the marketing or operations user to open the quote grid of that requirement on the web portal. | The quote of Demo Transport Co appears once only (not twice). |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | पार्टनर (ब्रोकर) - पार्टनर ऐप |
| टेस्ट डेटा | डेमो वेंडर DEMO-V1 (मोबाइल 98765 43210)। टेस्ट से पहले कोऑर्डिनेटर "Demo Transport Co" को एक नया प्लेसमेंट भेजे, जिसका कोटेशन का आख़िरी समय कम से कम 1 घंटे बाद का हो। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पार्टनर ऐप में लॉगिन करें और "मेरी रिक्वायरमेंट" से नई रिक्वायरमेंट खोलें। | रिक्वायरमेंट में रूट, गाड़ी, गिनती और आख़िरी समय दिखता है। |  |  |
| 2 | फ़ोन को एयरप्लेन मोड में डालें। | ऐप में "इंटरनेट नहीं है। सेव किया हुआ डेटा दिख रहा है।" दिखता है। |  |  |
| 3 | "हर गाड़ी का रेट (₹)" में रेट डालें और "कोटेशन भेजें" दबाएँ। "हाँ, भेजें" से पक्का करें। | ऐप में "सेव हो गया। इंटरनेट आने पर भेज दिया जाएगा।" दिखता है। कोटेशन पर "भेजा नहीं गया - नेट आने पर भेजा जाएगा" लिखा आता है। |  |  |
| 4 | "न भेजे गए काम" की सूची खोलें। | कोटेशन "कोटेशन" नाम से सूची में है और "भेजा नहीं गया" स्थिति में है। ऐप बंद करके खोलने पर भी वह बना रहता है। |  |  |
| 5 | एयरप्लेन मोड बंद करें और करीब एक मिनट रुकें। | कोटेशन अपने आप भेज दिया जाता है। "न भेजे गए काम" में "सब कुछ भेजा जा चुका है" दिखता है। |  |  |
| 6 | मार्केटिंग या ऑपरेशंस यूज़र से उस रिक्वायरमेंट का कोटेशन ग्रिड वेब पोर्टल पर खुलवाएँ। | Demo Transport Co का कोटेशन सिर्फ़ एक बार दिखता है (दो बार नहीं)। |  |  |

---

### UAT-M21-03 — Say the rate in Hindi (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Partner (broker), Partner app (the phone must have a working microphone and voice typing in Hindi) |
| Test data | Demo vendor DEMO-V1 (mobile 98765 43210). Coordinator to post a new placement to "Demo Transport Co" before the test. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Set the app language to Hindi. Open the new requirement and go to the quotation screen "आपका कोटेशन". | The rate field "हर गाड़ी का रेट (₹)" is shown with a microphone button. |  |  |
| 2 | Tap the microphone button ("Say the rate"). | The app listens and shows "Listening. Say the rate, for example "fifteen thousand"" in Hindi. |  |  |
| 3 | Say "पंद्रह हज़ार" clearly. | The rate field fills with 15,000 and the line "In words" shows the rate in words. The app shows "Heard this. Please check the rate." |  |  |
| 4 | Edit the number by typing, for example change it to 15,500. | The field accepts the change and the words line updates. |  |  |
| 5 | Tap the microphone again and stay silent or speak something unclear. | The app shows "Could not understand. Say the rate again or type it." and nothing wrong is saved. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | पार्टनर (ब्रोकर) - पार्टनर ऐप (फ़ोन में माइक और हिंदी बोलकर लिखना चालू होना चाहिए) |
| टेस्ट डेटा | डेमो वेंडर DEMO-V1 (मोबाइल 98765 43210)। टेस्ट से पहले कोऑर्डिनेटर "Demo Transport Co" को एक नया प्लेसमेंट भेजे। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऐप की भाषा हिन्दी करें। नई रिक्वायरमेंट खोलें और "आपका कोटेशन" स्क्रीन पर जाएँ। | "हर गाड़ी का रेट (₹)" वाले खाने के साथ माइक का बटन दिखता है। |  |  |
| 2 | माइक का बटन ("रेट बोलकर बताएँ") दबाएँ। | ऐप सुनने लगता है और "सुन रहे हैं। रेट बोलिए, जैसे "पंद्रह हज़ार"।" दिखाता है। |  |  |
| 3 | साफ़ आवाज़ में "पंद्रह हज़ार" बोलें। | रेट के खाने में 15,000 भर जाता है और "शब्दों में" वाली लाइन में रेट शब्दों में दिखता है। ऐप "यह सुना। रेट एक बार देख लें।" दिखाता है। |  |  |
| 4 | अंक को हाथ से बदलें, जैसे 15,500 लिखें। | खाना बदलाव मान लेता है और शब्दों वाली लाइन भी बदल जाती है। |  |  |
| 5 | माइक फिर दबाएँ और चुप रहें या कुछ अस्पष्ट बोलें। | ऐप "समझ नहीं आया। रेट फिर से बोलें या लिखें।" दिखाता है और कोई ग़लत रेट सेव नहीं होता। |  |  |

---

### UAT-M21-04 — Receive a push alert and tap it (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Partner (broker), Partner app; marketing or operations user on the web portal posts the requirement |
| Test data | Demo vendor DEMO-V1 (mobile 98765 43210), Mumbai branch. Coordinator to post a new placement to "Demo Transport Co". |
| Status | Blocked until push notifications are set up for the apps (ATOL account for the push service). Until then, check the in-app list "Notifications" (सूचनाएँ) in steps 4 and 5 only. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | In the Partner app, allow notifications when asked ("Allow notifications"). Then close the app fully. | The app accepts the permission and is closed. |  |  |
| 2 | On the web portal, post a new placement to Demo Transport Co (Placements > Post placement). | The placement is posted and shown in the recipient list. |  |  |
| 3 | Look at the phone notification area. | A notification "New requirement" arrives within about 10 seconds. |  |  |
| 4 | Tap the notification. | The Partner app opens directly on that requirement, with route, vehicle, quantity, deadline and the rate box. |  |  |
| 5 | Go back and open "Notifications". | The same alert is listed as "New requirement". Tap "Mark all as read" and the "New" marks disappear. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | पार्टनर (ब्रोकर) - पार्टनर ऐप; रिक्वायरमेंट वेब पोर्टल पर मार्केटिंग या ऑपरेशंस यूज़र भेजता है |
| टेस्ट डेटा | डेमो वेंडर DEMO-V1 (मोबाइल 98765 43210), मुंबई ब्रांच। कोऑर्डिनेटर "Demo Transport Co" को एक नया प्लेसमेंट भेजे। |
| स्थिति | ब्लॉक - ऐप के लिए पुश नोटिफिकेशन सेवा (ATOL का खाता) चालू होने तक। तब तक सिर्फ़ स्टेप 4 और 5 में ऐप के अंदर की "सूचनाएँ" सूची जाँचें। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | पार्टनर ऐप में पूछने पर "नोटिफिकेशन चालू करें" दबाएँ। फिर ऐप पूरी तरह बंद कर दें। | ऐप अनुमति मान लेता है और बंद हो जाता है। |  |  |
| 2 | वेब पोर्टल पर Demo Transport Co को नया प्लेसमेंट भेजें (प्लेसमेंट > नया प्लेसमेंट)। | प्लेसमेंट भेज दिया जाता है और पाने वालों की सूची में दिखता है। |  |  |
| 3 | फ़ोन का नोटिफिकेशन एरिया देखें। | करीब 10 सेकंड के अंदर "नई रिक्वायरमेंट" का नोटिफिकेशन आता है। |  |  |
| 4 | नोटिफिकेशन पर टैप करें। | पार्टनर ऐप सीधे उसी रिक्वायरमेंट पर खुलता है, जिसमें रूट, गाड़ी, गिनती, आख़िरी समय और रेट का खाना दिखता है। |  |  |
| 5 | वापस जाकर "सूचनाएँ" खोलें। | वही अलर्ट "नई रिक्वायरमेंट" के नाम से सूची में है। "सब देख लिया" दबाने पर "नया" के निशान हट जाते हैं। |  |  |

---

### UAT-M21-05 — Install the signed desktop app and receive an update (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations executive, Windows desktop app (installed by the user, not by an IT administrator) |
| Test data | exec.mumbai@atol.local (see README test logins). Installer for the current version and a newer test version from the coordinator, on a Windows 10 or 11 computer where the tester is not an administrator. |
| Status | Blocked until ATOL provides the company signing certificate for the installer and the address where updates are published. Until then, an unsigned test installer can be used to check steps 2 to 4; Windows may show an "unknown publisher" warning, which is expected only for the unsigned test version. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Right-click the installer file, open "Properties" and look for the digital signature tab. | The signature shows the company name (no "unknown publisher" warning). |  |  |
| 2 | Run the installer as a normal user (no administrator password). | The app installs for the current user only and no administrator password is asked. A shortcut is created. |  |  |
| 3 | Open the app and sign in. Check the language switch. | The ATOL portal opens in the app window. English and Hindi both work. |  |  |
| 4 | Right-click the ATOL icon in the taskbar tray and choose "Check for updates". | The message shows "ATOL is up to date." when no newer version exists. |  |  |
| 5 | The coordinator releases the newer test version. Choose "Check for updates" again. | The app shows "Downloading update ..." and then "Update ... ready - restart ATOL to install". |  |  |
| 6 | Choose "Restart to install update". | The app restarts without asking for administrator rights, and the new version number is shown. The tester is still able to sign in. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव - विंडोज़ डेस्कटॉप ऐप (यूज़र खुद इंस्टॉल करे, IT एडमिन नहीं) |
| टेस्ट डेटा | exec.mumbai@atol.local (README का टेस्ट लॉगिन देखें)। मौजूदा वर्ज़न का इंस्टॉलर और एक नया टेस्ट वर्ज़न कोऑर्डिनेटर से लें; कंप्यूटर Windows 10 या 11 हो और टेस्टर एडमिन न हो। |
| स्थिति | ब्लॉक - ATOL से इंस्टॉलर का कंपनी साइनिंग सर्टिफ़िकेट और अपडेट का पता मिलने तक। तब तक बिना साइन वाले टेस्ट इंस्टॉलर से स्टेप 2 से 4 जाँचे जा सकते हैं; Windows "अज्ञात पब्लिशर" की चेतावनी दे सकता है, जो सिर्फ़ बिना साइन वाले टेस्ट वर्ज़न पर सामान्य है। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | इंस्टॉलर फ़ाइल पर राइट-क्लिक करके "Properties" खोलें और डिजिटल सिग्नेचर वाला टैब देखें। | सिग्नेचर में कंपनी का नाम दिखता है ("अज्ञात पब्लिशर" की चेतावनी नहीं)। |  |  |
| 2 | इंस्टॉलर को आम यूज़र की तरह चलाएँ (एडमिन पासवर्ड के बिना)। | ऐप सिर्फ़ इसी यूज़र के लिए इंस्टॉल होता है और एडमिन पासवर्ड नहीं माँगा जाता। शॉर्टकट बन जाता है। |  |  |
| 3 | ऐप खोलकर साइन इन करें। भाषा बदलकर देखें। | ATOL पोर्टल ऐप की विंडो में खुलता है। English और हिंदी दोनों चलती हैं। |  |  |
| 4 | टास्कबार ट्रे में ATOL आइकन पर राइट-क्लिक करके "अपडेट जाँचें" चुनें। | नया वर्ज़न न होने पर "ATOL अद्यतन है।" दिखता है। |  |  |
| 5 | कोऑर्डिनेटर नया टेस्ट वर्ज़न जारी करे। "अपडेट जाँचें" फिर चुनें। | ऐप "अपडेट ... डाउनलोड हो रहा है" और फिर "अपडेट ... तैयार है - इंस्टॉल के लिए ATOL फिर शुरू करें" दिखाता है। |  |  |
| 6 | "अपडेट इंस्टॉल करने के लिए फिर शुरू करें" चुनें। | ऐप एडमिन अधिकार माँगे बिना दोबारा शुरू होता है और नया वर्ज़न नंबर दिखता है। टेस्टर फिर से साइन इन कर पाता है। |  |  |

---

### UAT-M21-06 — Large text size on a low-end Android phone (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Partner (broker), Partner app; repeat on the Team app screens if time allows |
| Test data | A low-end Android phone (small screen, 2 GB memory is typical). Demo vendor DEMO-V1 (mobile 98765 43210). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | On the phone open Settings > Display and set the font size to the largest steps (about 130%). | The phone text becomes larger. |  |  |
| 2 | Open the Partner app and view the login screen and the home screen "My requirements". | All text is fully visible. No text is cut off, overlaps or runs outside the screen. |  |  |
| 3 | Open a requirement and then the quotation screen. | Route, rate box, "Submit quotation" and the other buttons are fully visible. The screen can be scrolled to see everything. |  |  |
| 4 | Tap each button and field with one finger (thumb). | Every button and field is easy to tap and does not trigger the neighbouring one. |  |  |
| 5 | Repeat steps 2 and 3 with the app language set to Hindi. | Hindi text also fits without overlap. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | पार्टनर (ब्रोकर) - पार्टनर ऐप; समय हो तो टीम ऐप की स्क्रीन पर भी दोहराएँ |
| टेस्ट डेटा | कम क्षमता वाला Android फ़ोन (छोटी स्क्रीन, आम तौर पर 2 GB मेमोरी)। डेमो वेंडर DEMO-V1 (मोबाइल 98765 43210)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | फ़ोन की Settings > Display में फ़ॉन्ट साइज़ सबसे बड़े स्तर पर (करीब 130%) कर दें। | फ़ोन का टेक्स्ट बड़ा हो जाता है। |  |  |
| 2 | पार्टनर ऐप खोलें और लॉगिन स्क्रीन और होम स्क्रीन "मेरी रिक्वायरमेंट" देखें। | सारा टेक्स्ट पूरा दिखता है। कुछ कटता नहीं, एक-दूसरे पर चढ़ता नहीं और स्क्रीन से बाहर नहीं जाता। |  |  |
| 3 | एक रिक्वायरमेंट और फिर कोटेशन स्क्रीन खोलें। | रूट, रेट का खाना, "कोटेशन भेजें" और बाकी बटन पूरे दिखते हैं। सब कुछ देखने के लिए स्क्रीन स्क्रोल हो जाती है। |  |  |
| 4 | हर बटन और खाने को एक उँगली (अँगूठे) से दबाएँ। | हर बटन और खाना आसानी से दबता है और पास वाला बटन गलती से नहीं दबता। |  |  |
| 5 | ऐप की भाषा हिन्दी करके स्टेप 2 और 3 दोहराएँ। | हिंदी टेक्स्ट भी बिना टकराए पूरा आ जाता है। |  |  |
