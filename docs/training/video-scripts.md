# ATOL help videos: scripts for 15 short videos (ATOL-709)

Status: Draft v2 (updated to match the app after the permission reconciliation and the new features). Hindi narration is marked "Draft — pending native Hindi review" and must be checked by an ATOL branch person before recording.

These scripts extend the help content plan (`docs/design/07-help-content-plan.md`) and follow the end-to-end flow: enquiry, requirement post, vendor notification, quote, placement, escalation, reports. Each video is 1 to 3 minutes. All screens show **sample data** only (Mumbai to Bengaluru, 32 ft container, EN-2081, PL-1042, ₹23,500). These are not real clients, brokers or rates.

Hindi terms follow the ATOL Hindi glossary. Button names in the broker and field-staff scripts are the words shown in the apps.

## Video list

| #   | ID     | Title (EN)                                     | Title (HI)                             | Role               | Length |
| --- | ------ | ---------------------------------------------- | -------------------------------------- | ------------------ | ------ |
| 1   | V-P-01 | How to sign in                                 | ऐप में लॉगिन कैसे करें                 | Broker, owner      | 1:15   |
| 2   | V-P-02 | Send a quote in one minute                     | 1 मिनट में कोटेशन भेजें                | Broker, owner      | 1:30   |
| 3   | V-P-04 | What if there is no internet                   | इंटरनेट न हो तो क्या होगा              | Broker, owner      | 1:15   |
| 4   | V-P-05 | Add vehicle and driver when selected           | चुने जाने पर गाड़ी और ड्राइवर जोड़ें   | Broker, owner      | 1:30   |
| 5   | V-P-06 | Change or withdraw a quote                     | कोटेशन बदलें या वापस लें               | Broker, owner      | 1:15   |
| 6   | V-P-07 | Enter a rate by voice                          | बोलकर रेट डालें                        | Broker, owner      | 1:00   |
| 7   | V-P-09 | My score and ranking                           | मेरा स्कोर और रैंकिंग                  | Broker, owner      | 1:00   |
| 8   | V-T-01 | See your tasks and acknowledge                 | अपना काम देखें और "देख लिया" दबाएँ     | Operations, marketing | 1:30 |
| 9   | V-T-02 | Enter a rate for a broker after a call         | ब्रोकर के कॉल पर उसका रेट लिखें        | Operations, marketing, managers | 1:45   |
| 10  | V-T-06 | Confirm the vehicle (web)                      | गाड़ी पक्की करें (वेब)                 | Operations, managers | 2:00   |
| 11  | V-T-03 | Post a new enquiry                             | नई इन्क्वायरी भेजें                        | Marketing, CMO     | 2:00   |
| 12  | V-T-07 | Mark the rate as sent to the client (web)      | रेट क्लाइंट को भेजा, यह दर्ज करें (वेब) | Marketing, CMO     | 1:30   |
| 13  | V-M-01 | Tasks, escalations and approvals               | काम, एस्केलेशन और मंज़ूरियाँ            | Managers, management | 2:30 |
| 14  | V-M-03 | Your dashboard and funnels                     | आपका डैशबोर्ड और फ़नल                  | Managers, management | 2:00 |
| 15  | V-W-03 | Create users, give roles, sign out a device (web) | यूज़र बनाएँ, रोल दें, फ़ोन लॉगआउट करें | Administrator      | 3:00   |

Common rules for every video:

- Hindi first, then English. Burned-in captions in the same language as the voice. Maximum 2 lines per caption.
- A finger circle (lime ring with dark outline) shows each tap.
- Recording is done on the staging environment with sample data.
- Phone videos are 9:16. Web videos are 16:9.

---

## 1. V-P-01 How to sign in / ऐप में लॉगिन कैसे करें

- **Role:** Broker, owner, broker-cum-owner. **Length:** about 1:15.
- **Screens:** Partner app sign-in (P-AUTH-01), OTP entry (P-AUTH-02), Requirements home (P-DSH-01).
- **Linked in app:** `V-P-01`.

**Shot list**

1. Splash screen with the ATOL logo and the two language buttons. Finger taps the Hindi button.
2. Title "अपने मोबाइल नंबर से लॉगिन करें". Finger taps the number box. Type the sample number on the large keypad.
3. Finger taps "OTP भेजें".
4. A WhatsApp message arrives with a 6-digit code. Show the code.
5. OTP screen "OTP डालें". The 6 boxes fill. If not, type the 6 digits. Finger taps "जाँचें".
6. The requirements list opens, "आपके लिए रिक्वायरमेंट".
7. If the code does not come: wait for the timer, finger taps "OTP फिर से भेजें". Show "नंबर बदलें" for a wrong number.
8. End card: Help, then "हेल्पडेस्क को कॉल करें".

**Narration EN**
Hello. Signing in to the ATOL Partner app is easy. Choose your language. Type the mobile number that is registered with ATOL. Tap Send OTP. The code comes on WhatsApp. If it does not fill in by itself, type the 6 digits and tap Verify. You are in. New ATOL requirements will show here. The code did not come? Wait a few seconds and tap Resend OTP. Typed the wrong number? Tap Change number. Still stuck? Open Help and tap Call helpdesk.

**Narration HI** (Draft — pending native Hindi review)
नमस्ते। ATOL Partner ऐप में लॉगिन करना आसान है।
सबसे पहले अपनी भाषा चुनें। हिन्दी दबाएँ।
अब अपना मोबाइल नंबर डालें। वही नंबर, जो ATOL में दर्ज है।
"OTP भेजें" दबाएँ।
OTP आपके WhatsApp पर आएगा। अपने आप न भरे, तो 6 अंक खुद डालें और "जाँचें" दबाएँ।
बस, आप अंदर हैं। यहाँ ATOL की नई रिक्वायरमेंट दिखेंगी।
OTP नहीं आया? कुछ सेकंड रुकें, फिर "OTP फिर से भेजें" दबाएँ।
गलत नंबर डाल दिया? "नंबर बदलें" दबाएँ।
फिर भी दिक्कत हो, तो मदद में जाएँ और "हेल्पडेस्क को कॉल करें" दबाएँ।

---

## 2. V-P-02 Send a quote in one minute / 1 मिनट में कोटेशन भेजें

- **Role:** Broker, owner. **Length:** about 1:30.
- **Screens:** Requirements list (P-DSH-01), Requirement detail (P-REQ), Quote form (P-QUO-02), My quotes (P-QUO-04).
- **Linked in app:** `V-P-02`.

**Shot list**

1. Phone lock screen with an ATOL phone notification. Finger taps it. Say: if you do not open it, a WhatsApp message with the same requirement follows after 5 minutes. For an urgent requirement, you get both at once.
2. Requirement detail: route "Mumbai से Bengaluru", "2 गाड़ियाँ, 32 फ़ुट कंटेनर", "कोटेशन का समय". Highlight the quote-by time.
3. Finger taps "कोटेशन भेजें".
4. Quote form "आपका कोटेशन". Finger taps the rate box. Type 23500 (sample). Highlight the line that repeats the amount in words.
5. Quantity: finger taps "एक ज़्यादा" to set 2. Availability: tap "आज खाली".
6. Finger taps "कोटेशन भेजें". The check box "यह कोटेशन भेजें?" shows rate, quantity and route. Finger taps "हाँ, भेजें".
7. Green message "कोटेशन भेज दिया गया". Open "मेरे कोटेशन": the quote shows, with the line "तक बदल सकते हैं".

**Narration EN**
ATOL has sent you a new requirement. Tap the notification on your phone. If you do not open it, the same requirement comes to you on WhatsApp after 5 minutes. For an urgent one, you get both at once. Check the route, the vehicle and how many vehicles are needed. See the quote-by time. Tap Send quotation. Type your rate in numbers, for example 23500. It also shows in words, so you will not add a wrong zero. Set how many vehicles you can give, and when they are free. Tap Send quotation. Check the rate and the route, then tap Yes, send. Done. Your quote is now in My quotes, and you can change it until the time ends.

**Narration HI** (Draft — pending native Hindi review)
ATOL से नई रिक्वायरमेंट आई है। फ़ोन की सूचना दबाएँ। न खोलें, तो 5 मिनट बाद वही रिक्वायरमेंट WhatsApp पर आती है। ज़रूरी रिक्वायरमेंट में दोनों साथ आते हैं।
रूट देखें, गाड़ी का टाइप देखें, और कितनी गाड़ी चाहिए, यह देखें। "कोटेशन का समय" भी देखें।
"कोटेशन भेजें" दबाएँ।
रेट अंकों में डालें, जैसे 23500। नीचे शब्दों में भी दिखेगा, तो ज़ीरो की गलती नहीं होगी।
कितनी गाड़ी दे सकते हैं, यह चुनें। गाड़ी आज खाली है या दूसरी तारीख को, यह चुनें।
"कोटेशन भेजें" दबाएँ। रेट और रूट देखकर "हाँ, भेजें" दबाएँ।
हो गया। आपका कोटेशन "मेरे कोटेशन" में दिखेगा। समय खत्म होने से पहले आप इसे बदल सकते हैं।

---

## 3. V-P-04 What if there is no internet / इंटरनेट न हो तो क्या होगा

- **Role:** Broker, owner. **Length:** about 1:15.
- **Screens:** Quote form (P-QUO-02), unsent items (P-SET-02), My quotes (P-QUO-04).
- **Linked in app:** `V-P-04`.

**Shot list**

1. Phone with signal bars off. Finger taps a requirement and "कोटेशन भेजें".
2. Fill the sample quote and tap "कोटेशन भेजें", then "हाँ, भेजें".
3. Message "सेव हो गया। इंटरनेट आने पर भेज दिया जाएगा।"
4. On the home screen, show the line "1 काम भेजना बाकी है". Highlight it.
5. Open the quote: the amber label with the cloud-off icon says "भेजा नहीं गया - नेट आने पर भेजा जाएगा".
6. Signal returns. The label changes to "कोटेशन भेज दिया गया". Highlight it. Explain: it goes only once.
7. Show "न भेजे गए काम": buttons "अभी भेजें" and "हटाएँ".
8. If the time is short: show Help, "हेल्पडेस्क को कॉल करें".

**Narration EN**
On the road the network can go away. Do not worry. You can still fill in your quote and send it. The phone saves it, and it says "Not sent". This means ATOL has not got it yet. When the network comes back, the quote goes by itself, only once, and the label changes to sent. Do not trust it until you see that. To see all waiting items, open Unsent items. You can tap Send now, or Discard. If the quote time is nearly over, tap Call helpdesk and tell ATOL your rate on the phone.

**Narration HI** (Draft — pending native Hindi review)
रास्ते में नेटवर्क चला जाता है, तो घबराएँ नहीं।
आप फिर भी कोटेशन भर सकते हैं और "भेजें" दबा सकते हैं।
फ़ोन उसे सेव कर लेगा। उस पर लिखा दिखेगा "भेजा नहीं गया", यानी अभी ATOL तक नहीं पहुँचा।
नेटवर्क आते ही वह अपने आप, सिर्फ़ एक बार चला जाएगा। तब लिखा आएगा "कोटेशन भेज दिया गया"।
जब तक यह न दिखे, भरोसा न करें।
सारे बाकी काम देखने हैं? "न भेजे गए काम" खोलें। वहाँ "अभी भेजें" और "हटाएँ" के बटन हैं।
समय बहुत कम हो, तो "हेल्पडेस्क को कॉल करें" दबाएँ और ATOL को अपना रेट फ़ोन पर बता दें।

---

## 4. V-P-05 Add vehicle and driver when selected / चुने जाने पर गाड़ी और ड्राइवर जोड़ें

- **Role:** Broker, owner. **Length:** about 1:30.
- **Screens:** Requirement detail with "आपकी गाड़ियाँ" (P-PLC-02), Add vehicle and driver (P-PLC-03).
- **Linked in app:** `V-P-05`.

**Shot list**

1. Notification: ATOL has chosen your quote. Finger taps it.
2. Requirement detail. The section "आपकी गाड़ियाँ" shows "आपका तय रेट" ₹23,500 (sample) and the line "गाड़ी नंबर और ड्राइवर की जानकारी भेजें।"
3. Finger taps "गाड़ी और ड्राइवर जोड़ें".
4. Type the vehicle number, sample "MH04AB1234". Highlight the example text under the box.
5. Type "ड्राइवर का नाम" and "ड्राइवर का मोबाइल नंबर" (sample).
6. Finger taps "जानकारी भेजें". Message "गाड़ी की जानकारी भेज दी गई".
7. A second case: you cannot give the vehicle. Finger taps "यह गाड़ी नहीं दे सकते", then "हाँ, मना करें". Message "मना कर दिया".
8. Tip: a blacklisted vehicle or driver is not accepted. Call the helpdesk if this looks wrong.

**Narration EN**
ATOL has chosen your quote. Open the requirement. Under "Your vehicles" you see the rate you agreed. Tap Add vehicle and driver. Type the vehicle number, like MH04AB1234. Type the driver name and the driver mobile number. Tap Send details. ATOL gets the details and can confirm the vehicle. If you cannot give this vehicle, tap "We cannot give this vehicle" and then Yes, decline. ATOL will ask someone else. Please do this early, so the load is not late.

**Narration HI** (Draft — pending native Hindi review)
ATOL ने आपका कोटेशन चुन लिया है। रिक्वायरमेंट खोलें।
"आपकी गाड़ियाँ" में आपका तय रेट दिखेगा।
"गाड़ी और ड्राइवर जोड़ें" दबाएँ।
गाड़ी नंबर डालें, जैसे MH04AB1234।
ड्राइवर का नाम और ड्राइवर का मोबाइल नंबर डालें।
"जानकारी भेजें" दबाएँ। ATOL को जानकारी मिल जाएगी और वह गाड़ी पक्की कर देगा।
गाड़ी नहीं दे सकते? "यह गाड़ी नहीं दे सकते" दबाएँ, फिर "हाँ, मना करें"। ATOL किसी और से गाड़ी मँगवा लेगा।
यह जल्दी करें, ताकि माल लगने में देर न हो।

---

## 5. V-P-06 Change or withdraw a quote / कोटेशन बदलें या वापस लें

- **Role:** Broker, owner. **Length:** about 1:15.
- **Screens:** My quotes (P-QUO-04), Change quotation (P-QUO-05), Withdraw (P-QUO-06).
- **Linked in app:** `V-P-06`.

**Shot list**

1. Open "मेरे कोटेशन". Highlight the line "तक बदल सकते हैं" with the time.
2. Filters on top: "सभी", "जवाब बाकी", "चुना गया", "नहीं चुना गया". Finger taps "जवाब बाकी".
3. Open a quote. Finger taps the change button. Title "कोटेशन बदलें".
4. Change the rate from 23500 to 23000 (sample). Finger taps "बदलाव सेव करें". Message "कोटेशन बदल दिया गया".
5. Show the line "1 बार बदला गया".
6. Second case: finger taps "कोटेशन वापस लें". Box "यह कोटेशन वापस लें?" shows "वापस लें" and "रहने दें". Tap "वापस लें". Message "कोटेशन वापस ले लिया गया".
7. Show a closed requirement: changing is not possible after the quote time. Message "कोटेशन का समय खत्म हो गया".

**Narration EN**
You can change your rate before the quote time ends. Open My quotes. Under each quote you see until when you can change it. Open the quote and tap change. Type the new rate and tap Save changes. ATOL sees the new rate, and the old one is kept in history. Want to take your quote back? Tap Withdraw quote. A box asks you to be sure. Tap Withdraw. You can send a new quote until the time ends. After the quote time is over, nothing can be changed. Call ATOL traffic.

**Narration HI** (Draft — pending native Hindi review)
कोटेशन का समय खत्म होने से पहले आप अपना रेट बदल सकते हैं।
"मेरे कोटेशन" खोलें। हर कोटेशन पर लिखा है कि कब तक बदल सकते हैं।
कोटेशन खोलें और बदलने का बटन दबाएँ। नया रेट डालें और "बदलाव सेव करें" दबाएँ।
ATOL को नया रेट दिखेगा। पुराना रेट रिकॉर्ड में रहता है।
कोटेशन वापस लेना है? "कोटेशन वापस लें" दबाएँ। पूछने वाले बॉक्स में "वापस लें" दबाएँ।
समय खत्म होने से पहले आप नया कोटेशन फिर भेज सकते हैं।
समय खत्म हो गया हो, तो ऐप में बदलाव नहीं होगा। ATOL ट्रैफिक को कॉल करें।

---

## 6. V-P-07 Enter a rate by voice / बोलकर रेट डालें

- **Role:** Broker, owner. **Length:** about 1:00.
- **Screens:** Quote form (P-QUO-02), microphone button on the rate box.
- **Linked in app:** `V-P-07`.

**Shot list**

1. Quote form open. Highlight the microphone icon beside the rate box.
2. Finger taps the microphone. Phone asks for the microphone permission the first time. Finger taps allow.
3. A voice wave shows. The speaker says "तेईस हज़ार पाँच सौ".
4. The rate box shows 23500 and the words line shows "तेईस हज़ार पाँच सौ रुपये". Highlight both. Show that the number is shown back to check.
5. A second try: say "साढ़े तेईस हज़ार". Show the same 23500.
6. Wrong reading: finger taps the box and fixes the number by hand.
7. Finger taps "कोटेशन भेजें" and "हाँ, भेजें".

**Narration EN**
No time to type? Speak your rate. On the quote screen, tap the microphone next to the rate. The first time, allow the microphone. Now say your rate, for example "twenty-three thousand five hundred". The number comes in the box, and also in words. Always check it. If it is wrong, tap the box and fix it by hand. You can also say "saade teis hazaar". Then tap Send quotation and Yes, send.

**Narration HI** (Draft — pending native Hindi review)
टाइप करने का समय नहीं? बोलकर रेट डालें।
कोटेशन की स्क्रीन पर रेट के पास माइक दबाएँ। पहली बार माइक की अनुमति दें।
अब अपना रेट बोलें, जैसे "तेईस हज़ार पाँच सौ"। आप "साढ़े तेईस हज़ार" भी बोल सकते हैं।
रेट डिब्बे में अंकों में आ जाएगा, और नीचे शब्दों में भी दिखेगा।
उसे ज़रूर देख लें। गलत हो, तो डिब्बा दबाकर हाथ से ठीक करें।
फिर "कोटेशन भेजें" और "हाँ, भेजें" दबाएँ।

---

## 7. V-P-09 My score and ranking / मेरा स्कोर और रैंकिंग

- **Role:** Broker, owner. **Length:** about 1:00.
- **Screens:** My score (P-PRF-02), Top 10 brokers (leaderboard).
- **Linked in app:** `V-P-09`.

**Shot list**

1. Home screen. Finger taps "मेरा स्कोर".
2. The score page: "इस महीने", the number "100 में से".
3. Highlight "कोटेशन की गति": "आप आमतौर पर … में जवाब देते हैं".
4. Highlight "वादे के अनुसार पूरी हुई ट्रिप" and "इस महीने की ट्रिप".
5. Highlight the rank: "रैंक", or "अभी रैंक नहीं" with the hint that the rank comes after enough trips.
6. Tip line: "जल्दी कोटेशन भेजें और समय पर गाड़ी पहुँचाएँ"। Finger taps "टॉप 10 ब्रोकर". Show names and ranks only. No rates are shown.

**Narration EN**
Want to know how ATOL sees your work? Open My score. It shows your score this month out of 100. You also see how fast you usually quote, and how many trips you delivered as promised. Your rank comes after enough trips in the month. Until then you see "Not ranked yet". To climb, quote quickly and send the vehicle on time. Tap Top 10 brokers to see the ranking. You see names and ranks only. Nobody's rates are shown.

**Narration HI** (Draft — pending native Hindi review)
जानना चाहते हैं कि ATOL आपके काम को कैसे देखता है? "मेरा स्कोर" खोलें।
यहाँ इस महीने का स्कोर 100 में से दिखता है।
आप कितनी जल्दी कोटेशन भेजते हैं, और कितनी ट्रिप वादे के अनुसार पूरी हुईं, यह भी दिखता है।
रैंक तब आती है जब इस महीने ज़रूरी ट्रिप पूरी हो जाएँ। तब तक "अभी रैंक नहीं" लिखा दिखेगा।
रैंक बढ़ानी है? जल्दी कोटेशन भेजें और समय पर गाड़ी पहुँचाएँ।
"टॉप 10 ब्रोकर" दबाकर रैंकिंग देखें। इसमें सिर्फ़ नाम और रैंक दिखते हैं। किसी का रेट नहीं दिखता।

---

## 8. V-T-01 See your tasks and acknowledge / अपना काम देखें और "देख लिया" दबाएँ

- **Role:** Operations executive, marketing executive. **Length:** about 1:30.
- **Screens:** Team app home (T-HOME), Tasks (T-ESC-01), Task detail (T-ESC-02). Web: Tasks page.
- **Linked in app:** `V-T-01`.

**Shot list**

1. Team app home. Finger taps the "काम" tile.
2. Task list, tabs "मेरे काम" and "मेरी टीम". Highlight the count "… में देर हो गई".
3. Show the timer labels: "… बाकी" and "… की देर". Explain colours: green is fine, amber is time running out, red is late. Every label also has words and an icon.
4. Open a task, for example "नई रिक्वायरमेंट देखें" for PL-1042 (sample).
5. Highlight "आख़िरी समय" and the escalation list "ऊपर भेजे गए कदम".
6. Finger taps "देख लिया". Message "काम स्वीकार किया". The escalation list says "अभी ऊपर नहीं भेजा गया".
7. Case: you are stuck. Finger taps "मदद चाहिए", writes the reason, taps "भेजें". Message "आपके मैनेजर को बता दिया गया".
8. Web: the same list under "Escalations", then "Tasks". Show the buttons Acknowledge, Pause, Need help.

**Narration EN**
All your work is in one place. Open Tasks. You see My tasks, and My team if you manage people. Each task has a timer: time left, or how late it is. Green is fine, amber means time is running out, red means late. Open a task and tap "Seen, I will do it". This tells ATOL you have started, and it stops the task going up to your manager. If you are stuck, tap Need help, write why, and tap Send. Your manager is told straight away. On the web portal the same tasks are under Escalations.

**Narration HI** (Draft — pending native Hindi review)
आपके सारे काम एक जगह हैं। "काम" खोलें।
यहाँ "मेरे काम" हैं, और अगर आपकी टीम है तो "मेरी टीम" भी।
हर काम पर टाइमर है: कितना समय बाकी है, या कितनी देर हो गई। हरा मतलब ठीक, पीला मतलब समय कम, लाल मतलब देर।
काम खोलें और "देख लिया" दबाएँ। इससे ATOL को पता चलता है कि आपने काम पकड़ लिया, और बात आपके मैनेजर तक नहीं जाती।
कहीं अटक गए? "मदद चाहिए" दबाएँ, कारण लिखें और "भेजें" दबाएँ। आपके मैनेजर को तुरंत बता दिया जाएगा।
वेब पोर्टल में यही काम "एस्केलेशन" के नीचे मिलते हैं।

---

## 9. V-T-02 Enter a rate for a broker after a call / ब्रोकर के कॉल पर उसका रेट लिखें

- **Role:** Operations executive, marketing executive, Branch Manager, Regional Manager, Zonal Head (all can enter a vendor's rate). **Length:** about 1:45.
- **Screens:** Quote grid (W-QUO-01), assisted entry (W-QUO-02); Team app: Enter vendor rate (T-QUO-02).
- **Linked in app:** `V-T-02`.

**Shot list**

1. A broker phones with a rate. Show the phone call icon, sample broker name.
2. Team app: open the requirement from "रिक्वायरमेंट". Finger taps the button to enter the vendor rate. Title "वेंडर का रेट दर्ज करें".
3. Finger taps "वेंडर चुनें" and picks the broker (sample).
4. "रेट कैसे मिला": choose "फ़ोन कॉल". Type the rate or use the microphone. Set the number of vehicles.
5. Add the "कॉल का नोट".
6. Finger taps "रेट सेव करें". Box "यह रेट सेव करें?" shows vendor, rate and quantity. Finger taps "हाँ, सेव करें". Message "रेट सेव हो गया".
7. Web: open the quote grid for the requirement. The row shows source "Phone call" and "Entered by" your name. Highlight the benchmark colour (green: within benchmark; amber: slightly high; red: high).
8. Note: if offline, the rate waits as "भेजा नहीं गया" and goes later.

**Narration EN**
A broker has phoned you with a rate. Do not write it on paper. Enter it in the app. Open the requirement and tap Enter vendor rate. Choose the broker. For "How did you get the rate", choose Phone call. Type the rate, or speak it. Set the number of vehicles. Add a short call note. Tap Save rate, check the box, and tap Yes, save. On the web quote grid the row shows Phone call and your name, so everyone knows who entered it. The colour beside the rate compares it with past rates: green is fine, amber is slightly high, red is high. The lowest quote is never chosen for you.

**Narration HI** (Draft — pending native Hindi review)
किसी ब्रोकर का फ़ोन आया और उसने रेट बताया। इसे कागज़ पर न लिखें, ऐप में डालें।
रिक्वायरमेंट खोलें और वेंडर का रेट दर्ज करने का बटन दबाएँ।
"वेंडर चुनें" में ब्रोकर चुनें।
"रेट कैसे मिला" में "फ़ोन कॉल" चुनें।
रेट अंकों में लिखें, या बोलकर डालें। गाड़ी की संख्या डालें। कॉल का छोटा नोट लिखें।
"रेट सेव करें" दबाएँ। बॉक्स देखकर "हाँ, सेव करें" दबाएँ।
वेब पर कोटेशन की सूची में इस रेट के आगे "फ़ोन कॉल" और आपका नाम दिखेगा।
रेट के पास का रंग पुराने रेट से तुलना बताता है: हरा ठीक, पीला थोड़ा ज़्यादा, लाल ज़्यादा।
सबसे कम रेट अपने आप नहीं चुना जाता। चुनाव आप करते हैं।

---

## 10. V-T-06 Confirm the vehicle (web) / गाड़ी पक्की करें (वेब)

- **Role:** Operations executive, Branch Manager, Regional Manager, Zonal Head. A marketing executive can do the same for their own placements. **Length:** about 2:00.
- **Screens:** Web placement list (W-PLC-01), placement detail (W-PLC-03), vehicle line editor (W-PLC-04).
- **Linked in app:** `V-T-06`.

**Shot list**

1. Web portal, menu "Placements". Open PL-1042 (sample).
2. Highlight the progress bar: "… of … confirmed", and the counts: required, confirmed, selected awaiting details, still needed.
3. Finger taps "Add vehicles". Choose the source: own fleet, or broker or owner. Search the broker (sample). Enter how many and the agreed rate.
4. The line shows the amber label "चुना गया, गाड़ी की जानकारी बाकी" (Details awaited).
5. Open the line. Enter the vehicle number and driver name and mobile. If the broker already sent them from the app, they are filled.
6. Finger taps "Confirm". The label turns green "पक्का". Highlight the progress change.
7. Case: a vehicle number is blacklisted. The system refuses with the reason. Show the message.
8. Case: the broker backs out. Finger taps "Vendor backed out" and shows the line returning to "still needed".
9. When all are confirmed, status turns "सभी गाड़ियाँ तय" (green).
10. Say: the placement is created and posted by marketing or the Branch Manager. Operations allocates and confirms the vehicles. Operations executives do not create or fail a placement.

**Narration EN**
Open Placements and the placement, for example PL-1042. The bar shows how many vehicles are confirmed. Tap Add vehicles. Choose where the vehicle comes from: your own fleet, or a broker or owner. Enter how many and the agreed rate. The line stays amber until the vehicle number and the driver mobile are in. Enter them, or use what the broker sent from the app. Then tap Confirm. The line turns green and the bar moves. If a vehicle is blacklisted, the system will not accept it and tells you why. If a broker backs out, tap Vendor backed out. The vehicle goes back to still needed. When all lines are green, the placement is fully placed. Marketing or the Branch Manager creates the placement. Operations adds and confirms the vehicles.

**Narration HI** (Draft — pending native Hindi review)
"Placements" खोलें और अपना प्लेसमेंट खोलें, जैसे PL-1042।
ऊपर की पट्टी बताती है कि कितनी गाड़ियाँ पक्की हो गईं।
"Add vehicles" दबाएँ। चुनें कि गाड़ी कहाँ से आ रही है: अपनी गाड़ियाँ, या ब्रोकर और मालिक।
संख्या और तय रेट डालें।
जब तक गाड़ी नंबर और ड्राइवर का मोबाइल नहीं डालते, लाइन पीली रहती है। इन्हें डालें, या वही लें जो ब्रोकर ने ऐप से भेजा है।
फिर "Confirm" दबाएँ। लाइन हरी हो जाती है, और पट्टी आगे बढ़ती है।
गाड़ी ब्लैकलिस्ट हो, तो सिस्टम उसे नहीं लेता और कारण बता देता है।
ब्रोकर ऐन वक्त पर मना कर दे, तो "Vendor backed out" दबाएँ। वह गाड़ी फिर से "बाकी" में आ जाती है।
सारी लाइनें हरी हो जाएँ, तो प्लेसमेंट में "सभी गाड़ियाँ तय" दिखता है।
प्लेसमेंट मार्केटिंग या ब्रांच मैनेजर बनाते हैं। ऑपरेशन्स गाड़ी जोड़ता और पक्की करता है।

---

## 11. V-T-03 Post a new enquiry / नई इन्क्वायरी भेजें

- **Role:** Marketing executive and CMO (they create and post enquiries). Operations executives and Branch Managers do not create enquiries. **Length:** about 2:30.
- **Screens:** Team app New enquiry (T-ENQ-02); web New enquiry (W-ENQ-02), recipients (W-ENQ-05).
- **Linked in app:** `V-T-03`.

**Shot list**

1. Team app home. Finger taps "नई इन्क्वायरी".
2. Title "इन्क्वायरी भेजें". Choose "क्लाइंट" (sample client). Choose "कहाँ से" and "कहाँ तक". Highlight the hint: city name, old name or PIN.
3. Type a PIN. The "कहाँ से" city fills in.
4. Choose "गाड़ी का टाइप". Use "एक ज़्यादा" for the number of vehicles. Choose "लोडिंग की तारीख और समय".
5. Finger taps "इन्क्वायरी भेजें". If a similar enquiry exists, the box "मिलती-जुलती इन्क्वायरी है" shows its number and "मालिक: ..." (the owner). To go on, write the reason in "दोबारा क्यों भेज रहे हैं?" (at least 3 letters). Or stop. Say: the owner of the existing enquiry is told.
6. If no broker matches: the line "इस रूट पर कोई वेंडर नहीं मिला। यह सिर्फ़ ब्रांच को जाएगी।"
7. Box "कृपया पक्का करें". Finger taps "हाँ, भेजें". Screen "इन्क्वायरी भेज दी गई" with the number (sample EN-2081).
8. Web: same flow with the form "New enquiry". Show "What kind of enquiry?": single, multiple, large (RFQ), contract. Highlight the note "This type is sent to branches only. It is not sent to brokers" for RFQ and contract.
9. Web: "Save and choose who gets it". Show the lists "Branches and managers" and "Brokers and lorry owners", with the Remove button. Tap "Post now".
10. Copy previous, Team app: on the new enquiry screen tap "पिछली वाली कॉपी करें". Title "पिछली इन्क्वायरी चुनें". Pick an enquiry. The form fills in. Highlight the note "तारीख़ कॉपी नहीं होती। क्लाइंट की फ़ाइल भी कॉपी नहीं होती।" and the line "... से कॉपी हुई। लोडिंग की तारीख़ और समय चुनें।" Choose the date and time and post.
11. Copy previous, web: on the Enquiries list tap "Copy" on a row. A draft opens with the message "Copied as draft ... Fill in the dates and check it."
12. Large (RFQ) or contract enquiry: the section "Customer email or RFQ" with "Choose file" (PDF, Excel, Word, mail, JPG or PNG). Show that posting is blocked until the file is attached: "Attach the customer email or RFQ". Same on the Team app with "फ़ाइल जोड़ें".
13. Web, similar enquiry: the box "A similar enquiry already exists" lists them with "Owner: ...". Show "Post anyway" and the box "Why post it again?".

**Narration EN**
Start with a new enquiry. Pick the client. Choose where from and where to. You can type a city name, an old name, or a PIN code. Pick the vehicle type, how many vehicles, and the loading date and time. Tap Post enquiry. If a similar enquiry was posted a short while ago, the app tells you, so you do not post twice. Write why you are posting it again, then tap Yes, post. The owner of the earlier enquiry is told. Posted before something similar? Tap Copy previous, pick the enquiry, and only choose a new date and time. The date and the customer file are not copied. A large enquiry and a contract enquiry need the customer email or RFQ file attached before you can post. The enquiry gets a number, like EN-2081. ATOL sends it to the matching brokers and owners and to the branches. On the web you choose the kind of enquiry. A large enquiry and a contract enquiry go to branches only, never to brokers. Before posting you see who will get it. You can remove people from the list.

**Narration HI** (Draft — pending native Hindi review)
नई इन्क्वायरी से शुरू करें। क्लाइंट चुनें।
"कहाँ से" और "कहाँ तक" चुनें। शहर का नाम, पुराना नाम या पिन कोड डाल सकते हैं।
गाड़ी का टाइप, गाड़ियों की संख्या, और लोडिंग की तारीख और समय चुनें।
"इन्क्वायरी भेजें" दबाएँ।
अगर ऐसी ही इन्क्वायरी अभी भेजी जा चुकी है, तो ऐप बता देगा, ताकि दो बार न जाए। "दोबारा क्यों भेज रहे हैं?" में कारण लिखें और "हाँ, भेजें" दबाएँ। पहले वाली इन्क्वायरी के मालिक को बता दिया जाता है।
पहले जैसी इन्क्वायरी दोबारा भेजनी है? "पिछली वाली कॉपी करें" दबाएँ, इन्क्वायरी चुनें, और सिर्फ़ नई तारीख़ और समय चुनें। तारीख़ और क्लाइंट की फ़ाइल कॉपी नहीं होती।
बड़ी (RFQ) और कॉन्ट्रैक्ट इन्क्वायरी में क्लाइंट का ईमेल या RFQ फ़ाइल जोड़े बिना इन्क्वायरी नहीं जाती।
इन्क्वायरी को नंबर मिल जाता है, जैसे EN-2081। ATOL उसे सही ब्रोकर, मालिक और ब्रांच को भेज देता है।
वेब पर आप इन्क्वायरी का प्रकार चुनते हैं। बड़ी इन्क्वायरी (RFQ) और कॉन्ट्रैक्ट इन्क्वायरी सिर्फ़ ब्रांच को जाती हैं, ब्रोकर को कभी नहीं।
भेजने से पहले आप देखते हैं कि किसे जाएगी। ज़रूरत हो तो सूची से नाम हटा दें।

---

## 12. V-T-07 Mark the rate as sent to the client (web) / रेट क्लाइंट को भेजा, यह दर्ज करें (वेब)

- **Role:** Marketing executive (own and team enquiries) and CMO. **Length:** about 1:30.
- **Screens:** Enquiry detail (W-ENQ-06), mark rate sent (W-ENQ-09), quote grid (W-QUO-01).
- **Linked in app:** `V-T-07`.

**Shot list**

1. Web portal, menu "Enquiries". Open EN-2081 (sample).
2. Show the status "कोटेशन आ रहे हैं" and the "Quotes" tab with the quote grid. Highlight the benchmark colours and "Lowest quote".
3. Choose a quote and tap "Select". (If the company has switched on the costlier-quote check, choosing a costlier quote needs remarks of at least 5 letters, and a senior person approves.)
4. Say: you send the rate to the client by your usual way (phone or email).
5. Finger taps "Rate sent to client". Fill the rate to client (sample ₹26,500), time and note. Save.
6. The status turns green "रेट क्लाइंट को भेजा".
7. Contrast: an enquiry in red "रेट अपडेट नहीं हुआ" with the message "Rate not updated: the rate has not been sent to the client in time." Show the filter "Rate not updated only".
8. Finger taps "Convert to placement" when the client says yes.

**Narration EN**
When quotes come in, open the enquiry and look at the quote grid. Each rate shows a colour against past rates. Choose the vendor you want. Then send your rate to the client in your usual way. Now come back and tap "Rate sent to client". Fill the rate and a short note, and save. The status turns green. This matters. If you do not record it in time, the enquiry turns red, "Rate not updated", and your manager is told. When the client agrees, tap Convert to placement.

**Narration HI** (Draft — pending native Hindi review)
कोटेशन आने लगें, तो इन्क्वायरी खोलकर कोटेशन की सूची देखें।
हर रेट के साथ पुराने रेट से तुलना का रंग दिखता है।
जो वेंडर चुनना है, चुनें।
फिर क्लाइंट को रेट अपनी आम तरह से भेजें: फ़ोन या ईमेल से।
उसके बाद वापस आएँ और "Rate sent to client" दबाएँ। रेट और छोटा नोट डालकर सेव करें।
स्थिति हरी हो जाती है: "रेट क्लाइंट को भेजा"।
यह ज़रूरी है। समय पर दर्ज न करें, तो इन्क्वायरी लाल हो जाती है, "रेट अपडेट नहीं हुआ", और आपके मैनेजर को बता दिया जाता है।
क्लाइंट हाँ कहे, तो "प्लेसमेंट बनाएँ" दबाएँ।

---

## 13. V-M-01 Tasks, escalations and approvals / काम, एस्केलेशन और मंज़ूरियाँ

- **Role:** Branch Manager, Regional Manager, Zonal Head, GM, VP, MD, Directors, CMO. Who can decide which request depends on the role (see the shot list). **Length:** about 2:30.
- **Screens:** Management app home (M-DSH-01), Tasks (M-ESC-01) and Approvals; web Escalation board (W-ESC-02), task detail (W-ESC-03) and Approvals.
- **Linked in app:** `V-M-01`.

**Shot list**

1. Management app home. Highlight the red items section (things that need attention).
2. Finger taps "काम". Tabs "मेरे काम" and "मेरी टीम". Highlight the count of late items.
3. Escalation colours on the level chips: yellow is level 1, orange level 2, red level 3, dark red level 4. Each chip also has a number.
4. Open an escalated task. Show "ऊपर भेजे गए कदम": who it was sent to and when, and "देखा जाना बाकी".
5. Finger taps "मैंने देख लिया" ("Escalation acknowledged").
6. Back on home, tap the tile "मंज़ूरी" (Approvals). It shows a badge with the number waiting, and appears only for people who can decide approvals. The list shows what waits for you: "नया वेंडर", "ब्लैकलिस्ट", "समय बढ़ाना", "महँगा कोटेशन". Each row says who asked and when.
7. Open one. Show "किसने माँगा", "कब माँगा", the note, and for a deadline extension the new deadline, and for a costlier quote how far above the cheapest quote it is.
8. Finger taps "मंज़ूरी दें", then confirms. Or "मना करें" and writes the reason (at least 5 letters). Message "मंज़ूरी दे दी गई" or "मना कर दिया गया".
9. Say: you see only the requests you are allowed to decide. A new vendor is decided by the Branch Manager, Regional Manager or Zonal Head. A blacklist or suspension is decided by the Regional Manager, Zonal Head, GM, VP, CMO, Directors or MD. A costlier quote is decided by the GM, VP, CMO or a Director. A deadline extension is decided by a Branch Manager or above, always above the person who asked. The person who asked is told the result.
10. Say: with no internet, nothing is sent. Try again when you are online.
10a. Profile: switch on "फिंगरप्रिंट या चेहरे से खोलें". Next time the screen "App locked" asks for fingerprint or face. "पासवर्ड से खोलें" is the other way in. After 3 failed tries, or when the phone's fingerprints change, sign in with the password once.
11. Web: menu "Escalations", then "Escalation board". Filter "Level 2 and above". Open one. Show Reassign with a reason, and Pause.
12. Show the task history: owner changes are kept.
13. Web: menu "Approvals" shows the same requests, with the filter "Filter by type", and the buttons Approve and Reject.

**Narration EN**
Your first screen shows what is red today. Tap Tasks. Late items are counted at the top. Each task shows a level: yellow is level 1, orange is 2, red is 3, and dark red is 4. Open one. You see who it went to before you, and when. Tap "I have seen this" so that ATOL knows you have it. Now open Approvals. Here are the requests that wait for your decision: a new vendor, a blacklist, a deadline extension, or a costlier quote. Open one, read who asked and why, and tap Approve. To say no, tap Reject and write the reason. The person who asked is told. You see only the requests that you are allowed to decide. You need internet to decide. In your Profile you can switch on unlock with fingerprint or face, so you do not type the password each time. To move a task to someone else, use the web portal. Open Escalations, then the Escalation board. Filter for the higher levels. Open an item, tap Reassign, and write why. The full history is kept. The web portal also has an Approvals page with the same list.

**Narration HI** (Draft — pending native Hindi review)
पहली स्क्रीन पर वही दिखता है जो आज लाल है।
"काम" दबाएँ। ऊपर बताया गया है कि कितने काम में देर हो गई।
हर काम का एक स्तर है: पीला स्तर 1, नारंगी स्तर 2, लाल स्तर 3, और गहरा लाल स्तर 4।
एक काम खोलें। देखें कि आपसे पहले यह किसके पास गया और कब।
"मैंने देख लिया" दबाएँ, ताकि ATOL को पता चले कि आपने इसे पकड़ लिया।
अब "मंज़ूरी" खोलें। यहाँ वे माँगें हैं जिन पर आपका फ़ैसला बाकी है: नया वेंडर, ब्लैकलिस्ट, समय बढ़ाना, या महँगा कोटेशन।
एक खोलें, देखें किसने और क्यों माँगा, और "मंज़ूरी दें" दबाएँ।
मना करना हो, तो "मना करें" दबाएँ और कारण लिखें। माँगने वाले को बता दिया जाता है।
आपको सिर्फ़ वही माँगें दिखती हैं जिन पर फ़ैसला देने की आपको अनुमति है। फ़ैसले के लिए इंटरनेट चाहिए। प्रोफ़ाइल में "फिंगरप्रिंट या चेहरे से खोलें" चालू कर सकते हैं, तब हर बार पासवर्ड नहीं डालना पड़ेगा।
काम किसी और को देना हो, तो वेब पोर्टल में "Escalations" खोलें, फिर "Escalation board"।
ऊँचे स्तर वाले काम छाँटें। एक खोलें, "Reassign" दबाएँ और कारण लिखें। पूरा रिकॉर्ड रहता है।
वेब पोर्टल में भी "मंज़ूरियाँ" का पेज है, उसमें यही सूची मिलती है।

---

## 14. V-M-03 Your dashboard and funnels / आपका डैशबोर्ड और फ़नल

- **Role:** Managers and management (BM and above, MD, Directors, CMO). **Length:** about 2:00.
- **Screens:** Management app home (M-DSH-01) with KPIs and funnels; web Overview (W-DSH-01..08), Funnels (W-ANA-02), Registers.
- **Linked in app:** `V-M-03`.

**Shot list**

1. Management app home. Highlight "Red items", then the KPI tiles: open enquiries, open placements, enquiries received, enquiry conversion, placement success.
2. Highlight the period line and the labels "on target" and "below target" (each has words and an icon, not only colour).
3. Scroll to the enquiry funnel: received, good rate, rate in time, rate not updated, converted.
4. Scroll to the placement funnel: requested, placed, partial.
5. Web: menu "Overview". Tap any number: the list behind it opens. Show the "data as of" time.
6. Web: "Reports", then "Funnels". Change the period.
7. Web: "Reports", then "Registers". Filter, then Export. Say the export respects your permission.
8. Say: some figures (client rate, margin) are shown only to roles allowed to see them. If a tile is missing for you, it is not an error.

**Narration EN**
Open the app and look at the red items first. Below are your key numbers: open enquiries, open placements, how many enquiries came in, and how many turned into business. Each number says whether it is on or below target, in words and with an icon. Scroll down to the funnels. The enquiry funnel shows how many got a good rate, how many were sent to the client in time, and how many were converted. The placement funnel shows requested, placed and partial. On the web portal, click any number to open the list behind it. Use Funnels to change the period. Use Registers to filter and export. Some figures, like margin, are shown only to people allowed to see them. If you do not see a tile, that is normal for your role.

**Narration HI** (Draft — pending native Hindi review)
ऐप खोलें और सबसे पहले लाल मामले देखें।
उनके नीचे आपकी मुख्य संख्याएँ हैं: खुली इन्क्वायरी, खुले प्लेसमेंट, कितनी इन्क्वायरी आईं, और कितनी बिज़नेस में बदलीं।
हर संख्या बताती है कि वह लक्ष्य पर है या उससे नीचे, शब्दों और निशान, दोनों से।
नीचे फ़नल हैं। इन्क्वायरी फ़नल में दिखता है कि कितनों में अच्छा रेट मिला, कितनों का रेट समय पर क्लाइंट को गया, और कितनी बदलीं।
प्लेसमेंट फ़नल में माँगी गई, तय हुई और कुछ तय गाड़ियाँ दिखती हैं।
वेब पोर्टल पर किसी भी संख्या को दबाएँ, तो पीछे की सूची खुल जाती है।
"Funnels" में समय बदलें। "Registers" में छाँटें और एक्सपोर्ट करें।
कुछ आँकड़े, जैसे मार्जिन, सिर्फ़ उन्हें दिखते हैं जिन्हें अनुमति है। आपको कोई टाइल न दिखे, तो यह आपकी भूमिका के हिसाब से सामान्य है।

---

## 15. V-W-03 Create users, give roles, sign out a device (web) / यूज़र बनाएँ, रोल दें, फ़ोन लॉगआउट करें

- **Role:** Administrator (the Management app Users screen is also for administrators). Staff use Forgot password themselves. **Length:** about 3:00.
- **Screens:** Web Users and access (W-USR-01..03), My devices (W-SET-02), sign-in page (forgot password); Management app Users.
- **Linked in app:** `V-W-03`.

**Shot list**

1. Web portal, menu "Administration". Open "User access".
2. Find a user (sample name). Open the user. Show the role, the area (branch, region, zone, company) and the reporting manager.
3. Change the role from the list. Say: the role decides what the person can do; the area decides which records they see.
4. Open "Roles" and show the permission list of a role. Open "Field groups" and show who can see client rate and margin. Say: this is for the administrator, with approval of the MD or a Director.
5. Show the user's devices. Sample case: a phone is lost. Finger taps "Sign out" for that device.
6. Show the confirm box "Sign out … ? It is signed out on its next request." and the message "Device signed out."
7. Show "Sign out everywhere" for all of a user's devices.
8. Staff forgot the password. Show the sign-in page link "Forgot password?". Steps: enter email or mobile number, tap "Send OTP", enter the 6-digit OTP and the new password (10 or more characters with a capital letter, a small letter and a number), tap "Change password". Say: the person is signed out on all devices. The same link is on the Team and Management apps.
8a. Say: this link does not work for the MD, Directors, CMO, CFO, administrators, or anyone who uses two-step login. They ask an administrator. Open the user and tap "Reset password". Confirm. A "Temporary password" shows once. Tap "Copy" and give it to the person. They must change it at the next sign-in. You cannot reset your own password this way.
8b. Say: when you deactivate a user, their open tasks are flagged for reassignment, and the manager and Branch Manager are told. The tasks are not moved by themselves. Show the Management app too: the Users screen has "बंद करें" (Deactivate) and "चालू करें" with a reason, "इस फोन को लॉगआउट करें" for each phone, and "पासवर्ड रीसेट करें".
9. Broker changed phone: the broker signs in with an OTP on the new phone, and the old phone is signed out.
10. Web, "Settings", tab "Escalation ladder". Show the steps Reminder, Level 1, Level 2, Level 3 and Critical, each with its offset in minutes and who is told (Push, WhatsApp). Change one offset. Show the rule: each step must be later than the one before. Choose "Ladder for" a vertical or priority with "Add ladder". Tap "Save ladder". Say: a change applies to new tasks only. Tasks already running keep the ladder they started with. Every save is a new version in the audit log. This needs the permission to manage settings.
11. Show the audit log entry for these actions under "Audit".

**Narration EN**
This video is for administrators. Open Administration, then User access. Open a user. You see the role, the area and the reporting manager. The role decides what the person can do. The area decides which records they can see. To change a role, choose the new one and save. Roles and field groups are under their own menu items. Changes there need approval of the MD or a Director. A phone is lost? Open the user's devices and tap Sign out on that phone. A box asks you to confirm. The phone is signed out on its next request. Use Sign out everywhere to end all devices. A staff member forgot the password? On the sign-in page they tap Forgot password, get an OTP on their registered mobile number, and set a new password. This does not work for the MD, Directors, CMO, CFO, administrators, or anyone with two-step login. For them, open the user and tap Reset password. A temporary password shows once. Give it to the person. They must change it at the next sign-in. When you deactivate a user, their open tasks are flagged so that a manager can give them to someone else. You can also do this from the Management app, on the Users screen. A broker with a new phone signs in with an OTP, and the old phone is signed out. On Settings, the Escalation ladder tab sets when each step of an escalation fires and who is told, by phone notification or WhatsApp. A change applies to new tasks only. Tasks already running keep their old ladder. Every change is written in the audit log.

**Narration HI** (Draft — pending native Hindi review)
यह वीडियो एडमिन के लिए है। "Administration" खोलें, फिर "User access"।
एक यूज़र खोलें। यहाँ उसका रोल, उसका एरिया और उसके रिपोर्टिंग मैनेजर दिखते हैं।
रोल तय करता है कि वह क्या कर सकता है। एरिया तय करता है कि वह कौन से रिकॉर्ड देख सकता है।
रोल बदलना हो, तो नया रोल चुनें और सेव करें।
रोल और गोपनीय फ़ील्ड अलग मेनू में हैं। वहाँ के बदलाव के लिए MD या डायरेक्टर की मंज़ूरी चाहिए।
फ़ोन खो गया? यूज़र के फ़ोन की सूची खोलें और उस फ़ोन पर "Sign out" दबाएँ। पूछने वाले बॉक्स में पक्का करें। उस फ़ोन का लॉगिन अगली बार खत्म हो जाएगा।
सारे फ़ोन बंद करने के लिए "Sign out everywhere" दबाएँ।
कर्मचारी पासवर्ड भूल गया? लॉगिन पेज पर "पासवर्ड भूल गए?" दबाएँ। दर्ज मोबाइल नंबर पर OTP आएगा। OTP और नया पासवर्ड डालें। MD, डायरेक्टर, CMO, CFO, एडमिन और दो-स्तरीय लॉगिन वाले यूज़र के लिए यह नहीं चलता। उनके लिए यूज़र खोलकर "पासवर्ड रीसेट करें" दबाएँ। "अस्थायी पासवर्ड" एक बार दिखता है। उसे व्यक्ति को दें। अगले लॉगिन पर उसे बदलना होगा।
किसी यूज़र को बंद करें, तो उसके खुले काम बदलाव के लिए चिह्नित हो जाते हैं। मैनेजर उन्हें किसी और को दे सकता है। यही सब मैनेजमेंट ऐप की "यूज़र" स्क्रीन पर भी हो सकता है।
ब्रोकर का नया फ़ोन हो, तो वह नए फ़ोन पर OTP से लॉगिन करता है, और पुराना फ़ोन अपने आप बंद हो जाता है।
"Settings" में "एस्केलेशन सीढ़ी" टैब है। वहाँ तय होता है कि एस्केलेशन का हर कदम कितने मिनट बाद चले और किसे बताया जाए, सूचना से या WhatsApp से। बदलाव सिर्फ़ नए कामों पर लागू होता है। चल रहे काम अपनी पुरानी सीढ़ी पर ही रहते हैं।
हर बदलाव ऑडिट लॉग में लिखा जाता है।

---

## Where each video is linked

### How the link works

- A help video is a row with a **screen key**, a language (Hindi or English), a title and a video file. The key is the video ID, for example `V-P-02`. There is one row per language. The app shows the video in the user's language and falls back to the other language.
- Rows can be listed for any user, and filtered by key. Only people with the "send announcements" permission (`announce.send`) can create, change, switch off or upload a video. They do this on the web portal, page **Help** (`/help`). A row that is switched off is not shown to users.
- The seed creates a placeholder row (switched off, no file) for every one of the 15 videos in this document, and for `V-P-03` and `V-M-02`. The content admin links the recording and switches the row on. The seed never changes a row that already has a recording.
- **Web:** the "?" button at the top opens the video that matches the page. The match is made from the page address (see the mapping below). If no address matches, it opens `V-T-01`.
- **Mobile apps (Partner, Team, Management):** the Help screen (Profile, or the Help tile on home) lists all the videos in the user's language, with "Call helpdesk" and "Show the tour again". Videos need internet; without it the app says so. The mobile apps do not open a video from a screen button.
- **Guided tours** are separate. Each tour has a code. The app asks for the tour for its own app and the user's role, shows it at first sign-in, and the user can skip it or play it again from Help.

### Video to key table

| Video ID | App                         | Where the user finds it                                   | Help key / screenKey | Placeholder row |
| -------- | --------------------------- | --------------------------------------------------------- | -------------------- | ----------- |
| V-P-01   | Partner                     | Help, Help videos                                         | `V-P-01`             | Yes         |
| V-P-02   | Partner                     | Help, Help videos                                         | `V-P-02`             | Yes         |
| V-P-04   | Partner                     | Help, Help videos                                         | `V-P-04`             | Yes         |
| V-P-05   | Partner                     | Help, Help videos                                         | `V-P-05`             | Yes         |
| V-P-06   | Partner                     | Help, Help videos                                         | `V-P-06`             | Yes         |
| V-P-07   | Partner                     | Help, Help videos                                         | `V-P-07`             | Yes         |
| V-P-09   | Partner                     | Help, Help videos                                         | `V-P-09`             | Yes         |
| V-T-01   | Team                        | Help, Help videos                                         | `V-T-01`             | Yes         |
| V-T-02   | Team                        | Help, Help videos                                         | `V-T-02`             | Yes         |
| V-T-03   | Team                        | Help, Help videos                                         | `V-T-03`             | Yes         |
| V-T-06   | Team, Web                   | Help, Help videos; web "?" on placement pages (see below) | `V-T-06`             | Yes         |
| V-T-07   | Team, Web                   | Help, Help videos                                         | `V-T-07`             | Yes         |
| V-M-01   | Management                  | Help, Help videos                                         | `V-M-01`             | Yes         |
| V-M-03   | Management                  | Help, Help videos                                         | `V-M-03`             | Yes         |
| V-W-03   | Web                         | "?" button on any admin page; page Help             | `V-W-03`             | Yes         |

Also seeded but not in this list of 15 (recorded later): `V-P-03` (quote from WhatsApp in one tap) and `V-M-02` (morning briefing and asking questions).

### Web "?" button mapping (as built)

The web portal picks the longest matching address start. If none matches, it uses `V-T-01`. The home page uses `V-M-03`.

| Page address starts with | Key      |
| ------------------------ | -------- |
| `/enquiries`             | `V-T-03` |
| `/placements`            | `V-T-06` |
| `/work`, `/tasks`, `/follow-ups` | `V-T-01` |
| `/escalations`           | `V-M-01` |
| `/brokers`, `/whatsapp`, `/email`, `/quotes` | `V-T-02` |
| `/rates`                 | `V-T-07` |
| `/dashboards`, `/reports`, home page | `V-M-03` |
| `/briefing`              | `V-M-02` |
| `/admin` (all admin pages) | `V-W-03` |
| anything else (fallback) | `V-T-01` |

### Guided tour codes

| Tour code          | App        | For                      |
| ------------------ | ---------- | ------------------------ |
| `tour.partner.v1`  | Partner    | Brokers and owners       |
| `tour.team.ops.v1` | Team       | Operations executives    |
| `tour.team.mkt.v1` | Team       | Marketing executives     |
| `tour.web.v1`      | Web portal | All staff                |
| `tour.mgmt.v1`     | Management | Management and managers  |

### Notes for the content admin

1. All rows are placeholders until the video is recorded. Until then the Help screen shows the title and "This video cannot be played in the app yet." on mobile, and "There is no video for this screen yet." on the web.
2. The web "?" button uses the V-T, V-M and V-W-03 keys listed above. There are no other web video IDs, so `/approvals` has no video of its own and opens the fallback `V-T-01`; V-M-01 covers approvals and is reached from the Help page and the mobile Help screen.
3. V-T-06 and V-T-07 are web tasks. The Team app has no screen to confirm a vehicle or to mark the rate as sent.
4. Hindi words in the scripts follow the Hindi glossary (for example "मंज़ूरियाँ" for Approvals). The app words are being aligned to the same glossary. Check every button name on the real screen before recording.
5. Voice input exists on the quote and enquiry screens. Check the spoken phrases on a real phone before recording V-P-07.

---

## Production notes

1. **Record on the staging environment**, with sample data only. No real client, broker, driver or rate on screen.
2. **Record Hindi first**, then English, from the same screen recording.
3. **Burned-in captions** in the same language as the voice, plus a separate caption file. Two lines at most per caption.
4. **Size:** each video under 3 MB, 720p, 24 frames per second. 9:16 for phone, 16:9 for web.
5. **Sound:** one calm voice per language, no music on the broker videos.
6. **Finger circle:** lime ring with a dark outline, on every tap.
7. **Review:** a broker and a traffic executive watch each video once and then do the task. If they cannot, the video is fixed.
8. **Hindi review:** an ATOL branch person (native speaker, daily user) checks every Hindi narration and caption before recording.
9. **Re-record** a video when its screen changes. Record the app version and the screen IDs against each video.
10. **Link:** after recording, the content admin creates or updates the row on the Help page, uploads the file, and switches the row on.
