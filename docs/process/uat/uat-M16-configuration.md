# UAT M16 - System configuration | सिस्टम सेटिंग

This file covers Administration > Settings (timers, matching, quotes, working hours, app versions), the AI usage and budget screen, and the minimum app version. Test logins and how to record results are in [README.md](README.md).

इस फ़ाइल में एडमिन > सेटिंग (टाइमर, मैचिंग, कोटेशन, काम के घंटे, ऐप संस्करण), AI उपयोग और बजट स्क्रीन और सबसे पुराना मान्य ऐप संस्करण के टेस्ट हैं। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M16-01 | Change a timer without a new release | P1 | Ready |
| UAT-M16-02 | Timer value outside the allowed range | P1 | Ready |
| UAT-M16-03 | Monthly budget for WhatsApp and AI | P1 | Blocked until WhatsApp go-live and AI access are provided (AI limit screen can be checked now) |
| UAT-M16-04 | Old app version sees an update screen | P1 | Ready for web; mobile Blocked until test app builds are installable |
| UAT-M16-05 | Switch a feature on and off | P2 | Ready |
| UAT-M16-11 | Feature flags page: switch, greyed later-phase features, audit | P2 | Ready |
| UAT-M16-12 | Raise, export and close a request for new scope | P2 | Ready |

---

### UAT-M16-01 — Change a timer without a new release (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin@atol.local), web portal; Operations Executive (exec.mumbai@atol.local) for the effect |
| Test data | Company-wide setting "Placement" timers. Note the current "Acknowledge within" value first. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Settings > "Timers". Under "Placement" note "Acknowledge within". Make sure "Applies to" is "Company-wide". | The current value is shown with its source ("Default" or "Changed"). | | |
| 2 | Change "Acknowledge within" to a new value inside the allowed range (shown as "Allowed: 1 to 60"), keeping it lower than "First quote within". Save. | "Setting saved." The source now reads "Changed". | | |
| 3 | Wait one minute, then post a new placement as the Operations Executive and open its task. | The acknowledge deadline on the task follows the new value. No new app version or restart was needed. | | |
| 4 | As the Administrator open Administration > Audit log and filter on today. | An entry for the settings change exists with user, time, old value and new value. | | |
| 5 | Back on "Timers" click "Reset" on that setting and confirm. | "Setting reset." The value returns to the default. | | |

Difference to note: the catalogue says "escalation timer". The Settings screen has the acknowledge, first-quote and quote-deadline timers (and email reply timers on the "Email" tab); the step-by-step escalation ladder has no screen of its own in this build.

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल; असर देखने के लिए ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local) |
| टेस्ट डेटा | पूरी कंपनी की "प्लेसमेंट" टाइमर सेटिंग। पहले "इतने में पावती" की मौजूदा वैल्यू नोट करें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > सेटिंग > "टाइमर" खोलें। "प्लेसमेंट" में "इतने में पावती" नोट करें। "किस पर लागू" में "पूरी कंपनी" रखें। | मौजूदा वैल्यू स्रोत ("डिफ़ॉल्ट" या "बदला हुआ") के साथ दिखती है। | | |
| 2 | "इतने में पावती" को मान्य सीमा ("मान्य: 1 से 60") के अंदर नई वैल्यू करें, पर "इतने में पहला कोटेशन" से कम रखें। सेव करें। | "सेटिंग सेव हो गई।" स्रोत अब "बदला हुआ" दिखता है। | | |
| 3 | एक मिनट रुकें, फिर ऑपरेशंस एक्ज़ीक्यूटिव से नया प्लेसमेंट डालें और उसका टास्क खोलें। | टास्क पर पावती की समय-सीमा नई वैल्यू के हिसाब से है। न नया ऐप वर्ज़न चाहिए, न रीस्टार्ट। | | |
| 4 | एडमिनिस्ट्रेटर से एडमिन > ऑडिट लॉग खोलकर आज की तारीख़ लगाएँ। | सेटिंग बदलने की एंट्री है: उपयोगकर्ता, समय, पुरानी और नई वैल्यू के साथ। | | |
| 5 | "टाइमर" पर वापस जाकर उसी सेटिंग पर "रीसेट करें" दबाएँ और पुष्टि करें। | "सेटिंग रीसेट हो गई।" वैल्यू डिफ़ॉल्ट पर लौट आती है। | | |

फ़र्क ध्यान दें: कैटलॉग में "एस्केलेशन टाइमर" लिखा है। सेटिंग स्क्रीन में पावती, पहला कोटेशन और कोटेशन की समय-सीमा के टाइमर हैं (और "ईमेल" टैब में ईमेल जवाब के टाइमर); एस्केलेशन की सीढ़ी की अलग स्क्रीन इस वर्ज़न में नहीं है।

---

### UAT-M16-02 — Timer value outside the allowed range (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin@atol.local), web portal |
| Test data | Settings > "Timers" > "Placement". Allowed ranges are shown under each box. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Settings > "Timers". In "Placement" type a value above the allowed top (for example 500 for "Acknowledge within") and try to save. | Saving is refused. A message about the allowed range ("Allowed: 1 to 60") is shown next to the box. | | |
| 2 | Type 0 or a negative or decimal number. | Refused with a clear message; nothing is saved. | | |
| 3 | Set "Acknowledge within" equal to or higher than "First quote within" and save. | Refused with "Acknowledge time must be less than the first quote time." | | |
| 4 | Set "First quote within" higher than "Quote deadline" and save. | Refused with "First quote time must be less than the quote deadline." | | |
| 5 | Switch the language to Hindi and repeat step 1. | The same refusal, with the message in Hindi. Reload the page: the old valid values are still there. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल |
| टेस्ट डेटा | सेटिंग > "टाइमर" > "प्लेसमेंट"। हर खाने के नीचे मान्य सीमा लिखी है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > सेटिंग > "टाइमर" खोलें। "प्लेसमेंट" में मान्य सीमा से ऊपर की वैल्यू (जैसे "इतने में पावती" में 500) डालकर सेव करने की कोशिश करें। | सेव नहीं होता। खाने के पास मान्य सीमा ("मान्य: 1 से 60") का संदेश दिखता है। | | |
| 2 | 0, ऋण संख्या या दशमलव वाली संख्या डालें। | साफ़ संदेश के साथ मना होता है; कुछ सेव नहीं होता। | | |
| 3 | "इतने में पावती" को "इतने में पहला कोटेशन" के बराबर या ज़्यादा करके सेव करें। | "पावती का समय पहले कोटेशन के समय से कम होना चाहिए।" के साथ मना होता है। | | |
| 4 | "इतने में पहला कोटेशन" को "कोटेशन की आख़िरी समय-सीमा" से ज़्यादा करके सेव करें। | "पहले कोटेशन का समय आख़िरी समय-सीमा से कम होना चाहिए।" के साथ मना होता है। | | |
| 5 | भाषा हिन्दी करके स्टेप 1 दोहराएँ। | वही मनाही, संदेश हिन्दी में। पेज दोबारा लोड करें: पुरानी सही वैल्यू वैसी ही हैं। | | |

---

### UAT-M16-03 — Monthly budget for WhatsApp and AI (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin@atol.local), web portal |
| Test data | Administration > AI usage and budget; the WhatsApp budget figure is shown on Broker network > Communication > "Message log and cost". Coordinator to arrange with the delivery team: a small test limit for each so it can be reached quickly. |
| Status | Blocked until WhatsApp go-live (Meta approval and number) and AI access are provided by ATOL. The AI limit screen can be looked at now; the WhatsApp budget has no setting screen in this build (the delivery team sets it). |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > AI usage and budget. Under "AI and provider" set a small "Monthly limit" and "Alert at" 80 (percent). Save. | Saved. "That is ... each month." shows the amount. The usage meter shows "Within the limit." | | |
| 2 | Use AI suggestions (for example an AI draft reply) until spending passes 80% of the limit. | The Administrator gets an alert "AI budget at 80 percent" and the screen says "Above 80% of the limit. Administrators are alerted." | | |
| 3 | Continue until the limit is reached. | Screen says "Limit reached. AI is paused and staff work by hand." Staff screens still work manually; the Administrator gets "Monthly AI limit reached". | | |
| 4 | Open Broker network > Communication > "Message log and cost" and look at "Monthly budget". | The budget and "used" line are shown. | | |
| 5 | Send test WhatsApp messages until 80% and then 100% of the WhatsApp budget is used. | Alerts "WhatsApp budget 80% used" and "WhatsApp budget fully used" reach the Administrator and the MD. Further sending is stopped at the limit as designed. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल |
| टेस्ट डेटा | एडमिन > AI उपयोग और बजट; WhatsApp बजट ब्रोकर नेटवर्क > संवाद (मैसेज) > "संदेश लॉग और खर्च" में दिखता है। कोऑर्डिनेटर डिलीवरी टीम से दोनों की छोटी टेस्ट सीमा रखवाएँ ताकि जल्दी पूरी हो। |
| स्थिति | ब्लॉक — ATOL की ओर से WhatsApp चालू होने (Meta मंज़ूरी और नंबर) और AI की सुविधा मिलने तक। AI सीमा वाली स्क्रीन अभी देखी जा सकती है; WhatsApp बजट की सेटिंग स्क्रीन इस वर्ज़न में नहीं है (डिलीवरी टीम रखती है)। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > AI उपयोग और बजट खोलें। "AI और प्रोवाइडर" में छोटी "महीने की सीमा" और "इस पर सूचना" 80 (प्रतिशत) रखकर सेव करें। | सेव हो जाता है। "यानी हर महीने ..." में रकम दिखती है। मीटर पर "सीमा के अंदर है।" दिखता है। | | |
| 2 | AI सुझाव (जैसे AI से जवाब का ड्राफ़्ट) तब तक इस्तेमाल करें जब तक खर्च सीमा के 80% से ऊपर न चला जाए। | एडमिनिस्ट्रेटर को "AI बजट 80 प्रतिशत" की सूचना मिलती है और स्क्रीन पर "सीमा के 80% से ऊपर। एडमिन को सूचना जाती है।" दिखता है। | | |
| 3 | सीमा पूरी होने तक चलाते रहें। | स्क्रीन पर "सीमा पूरी हो गई। AI रुका है और स्टाफ हाथ से काम करता है।" दिखता है। स्टाफ की स्क्रीन हाथ से चलती रहती हैं; एडमिनिस्ट्रेटर को "महीने की AI सीमा पूरी" की सूचना मिलती है। | | |
| 4 | ब्रोकर नेटवर्क > संवाद (मैसेज) > "संदेश लॉग और खर्च" खोलकर "मासिक बजट" देखें। | बजट और "में से इस्तेमाल" की लाइन दिखती है। | | |
| 5 | WhatsApp टेस्ट संदेश तब तक भेजें जब तक WhatsApp बजट का 80% और फिर 100% न हो जाए। | "WhatsApp बजट का 80% खर्च हुआ" और "WhatsApp बजट पूरा खर्च हुआ" की सूचनाएँ एडमिनिस्ट्रेटर और एमडी को मिलती हैं। सीमा पर आगे का भेजना डिज़ाइन के हिसाब से रुक जाता है। | | |

---

### UAT-M16-04 — Old app version sees an update screen (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin@atol.local) on the web portal to set the version; then the Partner app (demo vendor mobile 98765 43210) or Team app |
| Test data | Note the version number shown in the app under profile ("App version"). Coordinator to install a test build of the app. |
| Status | Ready for the web portal. Mobile steps are Blocked until the test app builds can be installed (app store accounts and signed builds from ATOL). |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Settings > "App versions". For "Partner app" type a "Lowest version allowed" higher than the installed version (format 1.2.0). Save. | "Setting saved." A wrongly formatted value (for example "abc") is refused with "Use the format 1.2.0." | | |
| 2 | Open the Partner app on the phone (or reopen it). | A screen "Please update the app" appears with "Needed version" and "Your version". The app cannot be used further. | | |
| 3 | Tap "I have updated - check again" without updating. | "Still the old version. Update the app, then try again." | | |
| 4 | Set the lowest version back to the installed version (or 0.0.0 for no minimum) and tap "I have updated - check again" in the app. | The app opens normally. | | |
| 5 | Repeat steps 1 and 4 for "Web portal" using a version higher than the portal's. | The web portal asks the user to update/refresh; set it back to 0.0.0 afterwards. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | वर्ज़न रखने के लिए वेब पोर्टल पर एडमिनिस्ट्रेटर (admin@atol.local); फिर पार्टनर ऐप (डेमो वेंडर का मोबाइल 98765 43210) या टीम ऐप |
| टेस्ट डेटा | ऐप की प्रोफ़ाइल में दिखा "ऐप वर्ज़न" नोट करें। कोऑर्डिनेटर ऐप की टेस्ट बिल्ड इंस्टॉल करवाएँ। |
| स्थिति | वेब पोर्टल के लिए तैयार। मोबाइल स्टेप ब्लॉक — टेस्ट ऐप बिल्ड इंस्टॉल हो सकने तक (ATOL के ऐप स्टोर खाते और साइन की हुई बिल्ड)। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > सेटिंग > "ऐप संस्करण" खोलें। "पार्टनर ऐप" के लिए इंस्टॉल हुए वर्ज़न से ऊँचा "सबसे पुराना मान्य संस्करण" डालें (रूप 1.2.0)। सेव करें। | "सेटिंग सेव हो गई।" गलत रूप (जैसे "abc") "1.2.0 जैसे रूप में डालें।" के साथ मना होता है। | | |
| 2 | फ़ोन पर पार्टनर ऐप खोलें (या दोबारा खोलें)। | "कृपया ऐप अपडेट करें" स्क्रीन आती है, "ज़रूरी वर्ज़न" और "आपका वर्ज़न" के साथ। ऐप आगे इस्तेमाल नहीं होता। | | |
| 3 | अपडेट किए बिना "मैंने अपडेट कर लिया - फिर जाँचें" दबाएँ। | "अभी भी पुराना वर्ज़न है। ऐप अपडेट करके फिर कोशिश करें।" | | |
| 4 | सबसे पुराना मान्य संस्करण वापस इंस्टॉल वाले वर्ज़न (या कोई न्यूनतम न हो तो 0.0.0) पर करें और ऐप में "मैंने अपडेट कर लिया - फिर जाँचें" दबाएँ। | ऐप सामान्य रूप से खुल जाता है। | | |
| 5 | "वेब पोर्टल" के लिए पोर्टल के वर्ज़न से ऊँचा वर्ज़न रखकर स्टेप 1 और 4 दोहराएँ। | वेब पोर्टल यूज़र से अपडेट / रीफ्रेश करने को कहता है; बाद में इसे 0.0.0 पर लौटा दें। | | |

---

### UAT-M16-05 — Switch a feature on and off (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Administrator (admin@atol.local), web portal; Operations Executive (exec.mumbai@atol.local) to see the effect |
| Test data | Settings > "Matching" on/off switches, for example "Own fleet first" (or "Include return-route vendors"). Note the starting position. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Settings > "Matching". Note the switch "Own fleet first" ("On" or "Off"). | Switch position is shown with a hint line. | | |
| 2 | Switch it to the opposite position. | "Setting saved." The switch shows its new state and the source reads "Changed". | | |
| 3 | As the Operations Executive post a placement on a route where an own-fleet vehicle is free (Mumbai-Pune) and open "Who gets this placement". | With the switch On own vehicles are checked first; with it Off the own vehicles are not given priority (the list differs). | | |
| 4 | Switch it back and open Administration > Audit log. | Both changes are listed with the user, time and old/new value ("On"/"Off"). | | |

Note: the catalogue says "feature flag". In this build the on/off switches the Administrator can see are the matching switches, the push-first switch and the email channel switch; they are the ones to test.

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल; असर देखने के लिए ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local) |
| टेस्ट डेटा | सेटिंग > "मैचिंग" के चालू/बंद स्विच, जैसे "पहले अपनी गाड़ियाँ" (या "वापसी रूट वाले वेंडर शामिल करें")। शुरुआती स्थिति नोट करें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > सेटिंग > "मैचिंग" खोलें। "पहले अपनी गाड़ियाँ" स्विच ("चालू" या "बंद") नोट करें। | स्विच की स्थिति एक सहायक लाइन के साथ दिखती है। | | |
| 2 | उसे उल्टी स्थिति में करें। | "सेटिंग सेव हो गई।" स्विच नई स्थिति दिखाता है और स्रोत "बदला हुआ" है। | | |
| 3 | ऑपरेशंस एक्ज़ीक्यूटिव से ऐसे रूट (मुंबई-पुणे) पर प्लेसमेंट डालें जहाँ अपनी गाड़ी खाली है और "यह प्लेसमेंट किसे जाएगा" खोलें। | स्विच "चालू" हो तो अपनी गाड़ियाँ पहले देखी जाती हैं; "बंद" हो तो उन्हें प्राथमिकता नहीं मिलती (सूची अलग दिखती है)। | | |
| 4 | स्विच वापस करें और एडमिन > ऑडिट लॉग खोलें। | दोनों बदलाव उपयोगकर्ता, समय और पुरानी/नई वैल्यू ("चालू"/"बंद") के साथ दिखते हैं। | | |

ध्यान दें: कैटलॉग में "फ़ीचर फ़्लैग" लिखा है। इस वर्ज़न में एडमिनिस्ट्रेटर को जो चालू/बंद स्विच दिखते हैं वे मैचिंग के स्विच, "ऐप वालों को पहले पुश" और ईमेल चैनल के स्विच हैं; टेस्ट इन्हीं पर करें।

---

### UAT-M16-11 — Feature flags page (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Administrator (admin@atol.local), web portal; Operations Executive (exec.mumbai@atol.local) |
| Test data | Administration > Feature flags |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Feature flags. | A list of switches with a phase label and On/Off for each. Features of Phase 2 show greyed with "Phase 2 · Not licensed yet" and their switch cannot be moved. | | |
| 2 | Switch "Own fleet first" to the other position. | "Own fleet first switched off." (or on). The tag "Changed from the built-in position" appears. | | |
| 3 | Within 5 seconds post a placement as the Operations Executive. | The new position is already in force. No release or restart was needed. | | |
| 4 | Open Administration > Audit log and filter for the feature switch. | The change is listed with user, time, old and new position. | | |
| 5 | Switch it back. | The tag disappears. The audit log has a second entry. | | |
| 6 | Sign in as the Operations Executive and open the address /admin/feature-flags. | "You do not have access" screen. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल; ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai@atol.local) |
| टेस्ट डेटा | एडमिन > सुविधा स्विच |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > सुविधा स्विच खोलें। | हर स्विच के साथ चरण और चालू/बंद दिखता है। चरण 2 की सुविधाएँ धूसर दिखती हैं, "चरण 2 · अभी लाइसेंस में नहीं" लिखा होता है और उनका स्विच हिलता नहीं। | | |
| 2 | "पहले अपनी गाड़ियाँ" का स्विच दूसरी स्थिति में करें। | "पहले अपनी गाड़ियाँ बंद हो गया।" (या चालू)। "शुरुआती स्थिति से बदला गया" टैग दिखता है। | | |
| 3 | 5 सेकंड के भीतर ऑपरेशंस एक्ज़ीक्यूटिव से प्लेसमेंट डालें। | नई स्थिति पहले से लागू है। न रिलीज़ चाहिए, न रीस्टार्ट। | | |
| 4 | एडमिन > ऑडिट लॉग खोलकर सुविधा स्विच का बदलाव खोजें। | बदलाव यूज़र, समय और पुरानी-नई स्थिति के साथ दिखता है। | | |
| 5 | स्विच वापस करें। | टैग हट जाता है। ऑडिट लॉग में दूसरी एंट्री है। | | |
| 6 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करके /admin/feature-flags खोलें। | "आपके पास इसकी अनुमति नहीं है" स्क्रीन। | | |

---

### UAT-M16-12 — Raise, export and close a request for new scope (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Administrator (admin@atol.local), web portal |
| Test data | Administration > Requests for new scope. Do not confuse with Approvals (administrator changes waiting for approval). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Requests for new scope. | An empty list with a hint, or earlier requests, newest first. | | |
| 2 | Tap "Raise a request for new scope". Give a title and a description of at least 10 characters. Tap Submit twice quickly. | "Request logged." One new row appears with your name and today's date, status Open. | | |
| 3 | Try a title of 1 letter. | A message under the field says the minimum length. Nothing is saved. | | |
| 4 | Tap Export. | An Excel file downloads with number, title, description, raised by, date and status. | | |
| 5 | Tap Close on the row and give a note. | "Request closed." The status is Closed and the row stays in the list. | | |
| 6 | Check Administration > Audit log. | Entries for raise, export and close. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | एडमिनिस्ट्रेटर (admin@atol.local), वेब पोर्टल |
| टेस्ट डेटा | एडमिन > नई ज़रूरत के अनुरोध। इसे मंज़ूरियों (मंज़ूरी का इंतज़ार करने वाले एडमिन बदलाव) से न मिलाएँ। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > नई ज़रूरत के अनुरोध खोलें। | खाली सूची और संकेत, या पहले के अनुरोध, नए ऊपर। | | |
| 2 | "नई ज़रूरत का अनुरोध करें" दबाएँ। शीर्षक और कम से कम 10 अक्षर का ब्यौरा दें। "जमा करें" दो बार जल्दी दबाएँ। | "अनुरोध दर्ज हो गया।" एक नई पंक्ति आपके नाम और आज की तारीख के साथ, स्थिति खुला। | | |
| 3 | 1 अक्षर का शीर्षक डालें। | फ़ील्ड के नीचे कम से कम लंबाई का संदेश। कुछ सेव नहीं होता। | | |
| 4 | एक्सपोर्ट दबाएँ। | Excel फ़ाइल उतरती है जिसमें क्रम, शीर्षक, ब्यौरा, किसने उठाया, तारीख और स्थिति है। | | |
| 5 | पंक्ति पर "बंद करें" दबाकर नोट दें। | "अनुरोध बंद हो गया।" स्थिति बंद है और पंक्ति सूची में रहती है। | | |
| 6 | एडमिन > ऑडिट लॉग देखें। | दर्ज करने, एक्सपोर्ट और बंद करने की एंट्री। | | |
