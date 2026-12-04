# UAT M23 - Announcements, help, feedback and documents / घोषणाएँ, मदद, फ़ीडबैक और दस्तावेज़

This file covers announcements, the guided tour and help videos, client feedback, documents and follow-up reminders. Test logins and how to record results are in [README.md](README.md).

इस फ़ाइल में घोषणाओं, गाइडेड टूर और मदद वीडियो, क्लाइंट फ़ीडबैक, दस्तावेज़ों और फॉलो-अप रिमाइंडर के टेस्ट हैं। लॉगिन और नतीजा लिखने का तरीका [README.md](README.md) में है।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M23-01 | MD posts an announcement in Hindi to all brokers / MD हिंदी में सभी ब्रोकर को घोषणा भेजें | P1 | Ready (WhatsApp copy not tested: blocked until WhatsApp go-live) |
| UAT-M23-02 | First login guided tour / पहले लॉगिन पर गाइडेड टूर | P1 | Ready |
| UAT-M23-03 | Open a help video from a screen / स्क्रीन से मदद वीडियो खोलें | P1 | Ready |
| UAT-M23-04 | Client feedback after a placement / प्लेसमेंट के बाद क्लाइंट फ़ीडबैक | P2 | Blocked until the staff screen to create the feedback link and the automatic WhatsApp request are built |
| UAT-M23-05 | Upload and share a document / दस्तावेज़ अपलोड करें और शेयर करें | P2 | Ready |
| UAT-M23-06 | Follow-up reminder / फॉलो-अप रिमाइंडर | P2 | Ready |
| UAT-M23-07 | Announcement in English only, and who can send (added) / सिर्फ़ अंग्रेज़ी में घोषणा, और कौन भेज सकता है (जोड़ा गया) | P2 | Ready |

---

### UAT-M23-01 — MD posts an announcement in Hindi to all brokers (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Managing Director, web portal (Broker network > Communication > Announcements); then Partner (broker) in the Partner app |
| Test data | md@atol.local (see README test logins). Demo vendor DEMO-V1 "Demo Transport Co" (mobile 98765 43210; it is an owner, so for the "Brokers" audience the coordinator must prepare one broker vendor in the same branch, or choose "All partners" for this test). |
| Status | Ready for the in-app announcement. Sending the same announcement on WhatsApp is blocked until ATOL's WhatsApp number is live, so leave the WhatsApp tick box empty. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as MD. Open Broker network > Communication > Announcements and click "New announcement". | The form "New announcement" opens. |  |  |
| 2 | Fill "Title (English)" and "Message (English)", then "Title (Hindi)" and "Message (Hindi)" with a short Hindi text. | All four fields accept the text. |  |  |
| 3 | In "Who should get it" choose "Partners (owners and brokers)". In "Partner type" choose "Brokers" (or "All partners"). Leave "Also send on WhatsApp" empty. Click "Send". | The message "Announcement sent." appears. The announcement is listed under "Sent by me" with the status "Published". |  |  |
| 4 | Log in to the Partner app as the broker (or Demo Transport Co) and open "Announcements". | The announcement is listed as "New" and opens in Hindi when the app language is Hindi. |  |  |
| 5 | Open the announcement in the app. | It is marked "Read" in the list. |  |  |
| 6 | Back on the web portal, open the announcement and click "Read receipts". | The report "Who has read it" shows the totals (Total, Read, Not read), the percent read and the names, and that partner shows as "Read". |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मैनेजिंग डायरेक्टर - वेब पोर्टल (ब्रोकर नेटवर्क > संवाद (मैसेज) > घोषणाएँ); फिर पार्टनर (ब्रोकर) - पार्टनर ऐप |
| टेस्ट डेटा | md@atol.local (README का टेस्ट लॉगिन देखें)। डेमो वेंडर DEMO-V1 "Demo Transport Co" (मोबाइल 98765 43210; यह मालिक है, इसलिए "ब्रोकर" ऑडियंस के लिए कोऑर्डिनेटर उसी ब्रांच का एक ब्रोकर वेंडर तैयार रखे, या इस टेस्ट में "सभी पार्टनर" चुनें)। |
| स्थिति | ऐप के अंदर की घोषणा के लिए तैयार। वही घोषणा WhatsApp पर भेजना ATOL का WhatsApp नंबर चालू होने तक ब्लॉक है, इसलिए WhatsApp वाला डिब्बा खाली रखें। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | MD से साइन इन करें। ब्रोकर नेटवर्क > संवाद (मैसेज) > घोषणाएँ खोलें और "नई घोषणा" दबाएँ। | "नई घोषणा" फ़ॉर्म खुलता है। |  |  |
| 2 | "शीर्षक (अंग्रेज़ी)" और "संदेश (अंग्रेज़ी)" भरें, फिर "शीर्षक (हिंदी)" और "संदेश (हिंदी)" में छोटा हिंदी टेक्स्ट लिखें। | चारों खाने टेक्स्ट ले लेते हैं। |  |  |
| 3 | "किसे भेजना है" में "पार्टनर (मालिक और ब्रोकर)" चुनें। "पार्टनर का प्रकार" में "ब्रोकर" (या "सभी पार्टनर") चुनें। "WhatsApp पर भी भेजें" खाली रखें। "भेजें" दबाएँ। | "घोषणा भेज दी गई।" दिखता है। घोषणा "मेरी भेजी हुई" में स्थिति "प्रकाशित" के साथ दिखती है। |  |  |
| 4 | पार्टनर ऐप में ब्रोकर (या Demo Transport Co) से लॉगिन करके "घोषणाएँ" खोलें। | घोषणा "नई" के निशान के साथ सूची में है और ऐप की भाषा हिन्दी हो तो हिंदी में खुलती है। |  |  |
| 5 | ऐप में घोषणा खोलें। | सूची में वह "पढ़ ली" हो जाती है। |  |  |
| 6 | वेब पोर्टल पर लौटकर घोषणा खोलें और "पढ़ने का रिकॉर्ड" दबाएँ। | "किसने पढ़ा" रिपोर्ट में कुल, पढ़ा, नहीं पढ़ा की गिनती, प्रतिशत और नाम दिखते हैं, और वह पार्टनर "पढ़ा" दिखता है। |  |  |

---

### UAT-M23-02 — First login guided tour (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Any new user; test on the web portal and on the Partner app |
| Test data | Coordinator to prepare a user who has never logged in before (a new staff user for the web portal, a new partner mobile number for the Partner app). The demo logins may already have seen the tour. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Log in for the first time on the web portal. | A short guided tour starts, with "Step 1 of n", and buttons "Next" and "Skip". |  |  |
| 2 | Click "Next" through two steps, then click "Skip". | The tour closes and the portal is usable. |  |  |
| 3 | Log out and log in again. | The tour does not start again. |  |  |
| 4 | Open "Help" and click "Show tour again". | The tour starts again from step 1 and ends with "Finish" at the last step. |  |  |
| 5 | Repeat steps 1 to 4 in the Partner app on a first login. (Here the buttons are "Next", "Skip" and "Done", and "Show the tour again" is in Help.) | Same behaviour: runs once, can be skipped, can be opened again. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | कोई भी नया यूज़र; वेब पोर्टल और पार्टनर ऐप दोनों पर टेस्ट करें |
| टेस्ट डेटा | कोऑर्डिनेटर ऐसा यूज़र तैयार करे जिसने पहले कभी लॉगिन नहीं किया (वेब पोर्टल के लिए नया स्टाफ़ यूज़र, पार्टनर ऐप के लिए नया पार्टनर मोबाइल नंबर)। डेमो लॉगिन टूर पहले देख चुके हो सकते हैं। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | वेब पोर्टल पर पहली बार लॉगिन करें। | छोटा गाइडेड टूर शुरू होता है, "चरण 1 / n" के साथ, और "आगे" और "छोड़ें" बटन दिखते हैं। |  |  |
| 2 | दो चरण "आगे" से पार करें, फिर "छोड़ें" दबाएँ। | टूर बंद हो जाता है और पोर्टल इस्तेमाल हो सकता है। |  |  |
| 3 | लॉग आउट करके फिर लॉगिन करें। | टूर दोबारा शुरू नहीं होता। |  |  |
| 4 | "मदद" खोलें और "टूर फिर से दिखाएँ" दबाएँ। | टूर चरण 1 से फिर शुरू होता है और आख़िरी चरण पर "पूरा करें" के साथ ख़त्म होता है। |  |  |
| 5 | पहले लॉगिन पर पार्टनर ऐप में स्टेप 1 से 4 दोहराएँ। (यहाँ बटन "आगे", "छोड़ें" और "पूरा हुआ" हैं, और "टूर फिर से देखें" मदद में है।) | वही बर्ताव: एक बार चलता है, छोड़ा जा सकता है, फिर से खोला जा सकता है। |  |  |

---

### UAT-M23-03 — Open a help video from a screen (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Any user, web portal; also the Partner app |
| Test data | Coordinator to add at least one help video in English and one in Hindi before the test (Help > Manage videos > Add video, with Language set, a video link or MP4 file, "Active"). Test with bm.mumbai@atol.local, once with the language set to English and once to Hindi. |
| Status | Ready (needs the coordinator's videos). Written guides are not built yet, so only videos and the tour are tested. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the "Help" page. | Help videos are listed in the tab "Videos", with a "Search videos" box. |  |  |
| 2 | Set the language to English, click "Play video" on a video. | The English video plays. |  |  |
| 3 | Set the language to Hindi (हिन्दी) and open "Help" again. | The Hindi video is listed and plays; the screen labels are in Hindi. |  |  |
| 4 | On any normal screen click the help button "Help for this screen". | The video for that screen opens, or the message "There is no video for this screen yet." is shown. |  |  |
| 5 | Switch the computer or phone to offline and try to play a video. | The message "Videos need an internet connection. The tour and written help still work." is shown. |  |  |
| 6 | Click "Call helpdesk" (on the phone app, the dialler opens). | The dialler opens with the helpdesk number, or "Helpdesk number is not available." is shown if no number has been set. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | कोई भी यूज़र - वेब पोर्टल; साथ में पार्टनर ऐप |
| टेस्ट डेटा | टेस्ट से पहले कोऑर्डिनेटर कम से कम एक English और एक हिंदी मदद वीडियो जोड़े (मदद > वीडियो प्रबंधन > वीडियो जोड़ें; भाषा चुनें, वीडियो लिंक या MP4 फ़ाइल दें, "चालू" रखें)। bm.mumbai@atol.local से टेस्ट करें, एक बार English में और एक बार हिंदी में। |
| स्थिति | तैयार (कोऑर्डिनेटर के वीडियो चाहिए)। लिखित गाइड अभी बनी नहीं हैं, इसलिए सिर्फ़ वीडियो और टूर टेस्ट होते हैं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | "मदद" पेज खोलें। | "वीडियो" टैब में मदद वीडियो की सूची और "वीडियो खोजें" का खाना दिखता है। |  |  |
| 2 | भाषा English रखें और किसी वीडियो पर "वीडियो चलाएँ" दबाएँ। | English वीडियो चलता है। |  |  |
| 3 | भाषा हिन्दी करें और "मदद" फिर खोलें। | हिंदी वीडियो सूची में आता है और चलता है; स्क्रीन के लेबल हिंदी में हैं। |  |  |
| 4 | किसी भी आम स्क्रीन पर "इस स्क्रीन की मदद" बटन दबाएँ। | उस स्क्रीन का वीडियो खुलता है, या "इस स्क्रीन का वीडियो अभी नहीं है।" दिखता है। |  |  |
| 5 | कंप्यूटर या फ़ोन को ऑफ़लाइन करके वीडियो चलाने की कोशिश करें। | "वीडियो के लिए इंटरनेट चाहिए। टूर और लिखी मदद फिर भी चलती हैं।" का संदेश आता है। |  |  |
| 6 | "हेल्पडेस्क को कॉल करें" दबाएँ (फ़ोन ऐप में डायलर खुलता है)। | हेल्पडेस्क नंबर के साथ डायलर खुलता है, या नंबर सेट न हो तो "हेल्पडेस्क का नंबर उपलब्ध नहीं है।" दिखता है। |  |  |

---

### UAT-M23-04 — Client feedback after a placement (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Marketing executive or branch manager, web portal (Reports > Client feedback); the client opens the feedback link on a phone |
| Test data | A completed placement of a demo client (for example DEMO-C1) in the Mumbai branch, prepared by the coordinator. Feedback link: supplied by the delivery team, because no screen exists yet for staff to create it. mkt.mumbai@atol.local or bm.mumbai@atol.local. |
| Status | Blocked until (a) the screen for staff to create the feedback link and (b) the automatic WhatsApp request 24 hours after completion are built; the WhatsApp request also needs ATOL's WhatsApp go-live. Until then, only steps 2 to 5 can be tested using a link given by the delivery team. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Complete the placement and wait 24 hours. | The client contact gets a WhatsApp message asking for a 1 to 5 star rating (not built yet: do not mark Fail for this step, mark "Blocked"). |  |  |
| 2 | Open the feedback link on a phone. | The page "How was our service?" shows five stars and "Tap a star to rate." |  |  |
| 3 | Tap 2 stars, type a comment and tap "Send feedback". | The rating is accepted. Opening the same link again does not allow a second rating. |  |  |
| 4 | As the placement owner or branch manager, check your notifications. | An alert "Low rating from ..." arrives for a rating of 2 or less. |  |  |
| 5 | Open Reports > Client feedback. | The rating, client, placement and comment are listed, with "Low rating" shown for 2 stars or less, and the average rating is updated. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव या ब्रांच मैनेजर - वेब पोर्टल (रिपोर्ट > क्लाइंट फ़ीडबैक); क्लाइंट फ़ीडबैक लिंक फ़ोन पर खोलता है |
| टेस्ट डेटा | मुंबई ब्रांच के किसी डेमो क्लाइंट (जैसे DEMO-C1) का पूरा हुआ प्लेसमेंट, जो कोऑर्डिनेटर तैयार करे। फ़ीडबैक लिंक: डिलीवरी टीम देगी, क्योंकि स्टाफ़ के लिए लिंक बनाने की स्क्रीन अभी नहीं है। mkt.mumbai@atol.local या bm.mumbai@atol.local। |
| स्थिति | ब्लॉक - (क) स्टाफ़ के लिए फ़ीडबैक लिंक बनाने की स्क्रीन और (ख) प्लेसमेंट पूरा होने के 24 घंटे बाद अपने-आप WhatsApp भेजने की सुविधा बनने तक; WhatsApp वाली सुविधा के लिए ATOL का WhatsApp चालू होना भी चाहिए। तब तक डिलीवरी टीम के दिए लिंक से सिर्फ़ स्टेप 2 से 5 टेस्ट हो सकते हैं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट पूरा करें और 24 घंटे रुकें। | क्लाइंट संपर्क को 1 से 5 स्टार की रेटिंग माँगने वाला WhatsApp संदेश मिलता है (अभी बना नहीं है: इस स्टेप को "फ़ेल" न लिखें, "ब्लॉक" लिखें)। |  |  |
| 2 | फ़ीडबैक लिंक फ़ोन पर खोलें। | "हमारी सेवा कैसी रही?" पेज पर पाँच तारे और "रेटिंग देने के लिए तारे को दबाएँ।" दिखता है। |  |  |
| 3 | 2 तारे दबाएँ, टिप्पणी लिखें और "फ़ीडबैक भेजें" दबाएँ। | रेटिंग मान ली जाती है। वही लिंक दोबारा खोलने पर दूसरी रेटिंग नहीं दी जा सकती। |  |  |
| 4 | प्लेसमेंट के मालिक या ब्रांच मैनेजर के रूप में सूचनाएँ देखें। | 2 या उससे कम रेटिंग पर "... की कम रेटिंग" का अलर्ट आता है। |  |  |
| 5 | रिपोर्ट > क्लाइंट फ़ीडबैक खोलें। | रेटिंग, क्लाइंट, प्लेसमेंट और टिप्पणी सूची में हैं, 2 स्टार या कम पर "कम रेटिंग" लिखा है और औसत रेटिंग अपडेट हो गई है। |  |  |

---

### UAT-M23-05 — Upload and share a document (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch manager, web portal (Broker network > Documents); then an operations executive to check access |
| Test data | bm.mumbai@atol.local and exec.mumbai@atol.local (see README test logins). Vendor DEMO-V1 "Demo Transport Co". A small PDF or JPG file under 10 MB, and one file of a not-allowed type (for example .exe or a .zip). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Mumbai branch manager. Open Broker network > Documents and click "Upload document". | The form "Upload a document" opens. |  |  |
| 2 | Choose the type "RC", "Belongs to" Vendor = Demo Transport Co, fill a title and an "Expiry date", choose the PDF and click "Upload". | "Document uploaded." appears and the document is listed with its expiry. |  |  |
| 3 | Try to upload the not-allowed file type. | The message "This file type is not allowed." is shown and the file is not saved. |  |  |
| 4 | Open the uploaded document and click "Share link". | A link is shown with a note that it works for a limited time; "Copy link" works. |  |  |
| 5 | Sign in as the Mumbai operations executive and look for Documents in the menu. | The Documents menu is not available to this role, and the shared link is not usable without access (the link cannot be created: "You may not have access to this document"). |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर - वेब पोर्टल (ब्रोकर नेटवर्क > दस्तावेज़); फिर पहुँच जाँचने के लिए ऑपरेशंस एक्ज़ीक्यूटिव |
| टेस्ट डेटा | bm.mumbai@atol.local और exec.mumbai@atol.local (README का टेस्ट लॉगिन देखें)। वेंडर DEMO-V1 "Demo Transport Co"। 10 MB से छोटी एक PDF या JPG फ़ाइल, और एक न-चलने वाले प्रकार की फ़ाइल (जैसे .exe या .zip)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मुंबई ब्रांच मैनेजर से साइन इन करें। ब्रोकर नेटवर्क > दस्तावेज़ खोलें और "दस्तावेज़ अपलोड करें" दबाएँ। | "दस्तावेज़ अपलोड करें" फ़ॉर्म खुलता है। |  |  |
| 2 | प्रकार "RC" चुनें, "किसका है" में वेंडर = Demo Transport Co, शीर्षक और "समाप्ति की तारीख" भरें, PDF चुनें और "अपलोड करें" दबाएँ। | "दस्तावेज़ अपलोड हो गया।" दिखता है और दस्तावेज़ अपनी समाप्ति के साथ सूची में आता है। |  |  |
| 3 | न-चलने वाले प्रकार की फ़ाइल अपलोड करने की कोशिश करें। | "इस प्रकार की फ़ाइल मान्य नहीं है।" का संदेश आता है और फ़ाइल सेव नहीं होती। |  |  |
| 4 | अपलोड किया दस्तावेज़ खोलकर "लिंक शेयर करें" दबाएँ। | एक लिंक दिखता है, साथ में लिखा होता है कि वह कुछ समय तक ही चलेगा; "लिंक कॉपी करें" काम करता है। |  |  |
| 5 | मुंबई ऑपरेशंस एक्ज़ीक्यूटिव से साइन इन करके मेनू में दस्तावेज़ ढूँढें। | इस भूमिका को "दस्तावेज़" मेनू नहीं मिलता, और बिना पहुँच के लिंक नहीं बन सकता ("शायद इस दस्तावेज़ तक आपकी पहुँच नहीं है")। |  |  |

---

### UAT-M23-06 — Follow-up reminder (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Marketing executive, web portal (Escalations > Follow-ups) |
| Test data | mkt.mumbai@atol.local (see README test logins). Client DEMO-C1. |
| Status | Ready (the reminder is checked in the portal bell; reminders by phone push or WhatsApp are not part of this test) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the marketing executive. Open Escalations > Follow-ups and click "Add follow-up". | The form for a new follow-up opens. |  |  |
| 2 | Choose "Kind" = "Call back", "Client" = DEMO-C1, set "Due date and time" about 5 minutes from now, and click "Save". | "Follow-up added. You will get a reminder at the due time." appears and the follow-up shows on today's date. |  |  |
| 3 | Wait until the due time and look at the notification bell. | A notification "Follow-up due" arrives at about the set time. |  |  |
| 4 | Open the follow-up and click "Mark done" and save. | "Follow-up done." appears and it leaves the active list. |  |  |
| 5 | Add another follow-up with a time in the past and click "Save". | The warning "This time has already passed" appears; "Change time" lets you fix it. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव - वेब पोर्टल (एस्केलेशन > फॉलो-अप) |
| टेस्ट डेटा | mkt.mumbai@atol.local (README का टेस्ट लॉगिन देखें)। क्लाइंट DEMO-C1। |
| स्थिति | तैयार (रिमाइंडर पोर्टल की घंटी में देखा जाता है; फ़ोन पुश या WhatsApp रिमाइंडर इस टेस्ट में शामिल नहीं हैं) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग एक्ज़ीक्यूटिव से साइन इन करें। एस्केलेशन > फॉलो-अप खोलें और "फॉलो-अप जोड़ें" दबाएँ। | नए फॉलो-अप का फ़ॉर्म खुलता है। |  |  |
| 2 | "प्रकार" = "वापस कॉल", "क्लाइंट" = DEMO-C1 चुनें, "तारीख और समय" अभी से करीब 5 मिनट बाद का रखें और "सेव करें" दबाएँ। | "फॉलो-अप जुड़ गया। तय समय पर याद दिलाया जाएगा।" दिखता है और फॉलो-अप आज की तारीख पर दिखता है। |  |  |
| 3 | तय समय तक रुकें और नोटिफिकेशन की घंटी देखें। | तय समय के आसपास "फॉलो-अप का समय" की सूचना आती है। |  |  |
| 4 | फॉलो-अप खोलकर "पूरा हुआ" दबाएँ और सेव करें। | "फॉलो-अप पूरा हुआ।" दिखता है और वह सक्रिय सूची से हट जाता है। |  |  |
| 5 | बीते हुए समय के साथ एक और फॉलो-अप जोड़ें और "सेव करें" दबाएँ। | चेतावनी "यह समय निकल चुका है" आती है; "समय बदलें" से ठीक किया जा सकता है। |  |  |

---

### UAT-M23-07 — Announcement in English only, and who can send (added) (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Marketing executive and branch manager, web portal (Broker network > Communication > Announcements) |
| Test data | mkt.mumbai@atol.local and bm.mumbai@atol.local (see README test logins). Added because the module specification has these rules and the catalogue does not test them. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the marketing executive and look in the menu for Announcements. | The marketing executive can read announcements but has no "New announcement" button. |  |  |
| 2 | Sign in as the Mumbai branch manager. Click "New announcement", fill only the English title and message, choose "Staff", "All branches I can reach" and click "Send". | The question "Send without Hindi?" appears with "Add Hindi" and "Send in English only". |  |  |
| 3 | Click "Send in English only". | The announcement is sent and listed with "No Hindi version"; it reaches Mumbai branch staff only. |  |  |
| 4 | Open that announcement and click "Withdraw", then confirm. | "Announcement withdrawn." appears and it disappears from everyone's list; the read receipts remain. |  |  |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव और ब्रांच मैनेजर - वेब पोर्टल (ब्रोकर नेटवर्क > संवाद (मैसेज) > घोषणाएँ) |
| टेस्ट डेटा | mkt.mumbai@atol.local और bm.mumbai@atol.local (README का टेस्ट लॉगिन देखें)। यह टेस्ट इसलिए जोड़ा गया है कि मॉड्यूल की स्पेसिफ़िकेशन में ये नियम हैं और कैटलॉग में इनका केस नहीं है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग एक्ज़ीक्यूटिव से साइन इन करें और मेनू में घोषणाएँ देखें। | मार्केटिंग एक्ज़ीक्यूटिव घोषणाएँ पढ़ सकता है, पर उसे "नई घोषणा" बटन नहीं दिखता। |  |  |
| 2 | मुंबई ब्रांच मैनेजर से साइन इन करें। "नई घोषणा" दबाएँ, सिर्फ़ अंग्रेज़ी शीर्षक और संदेश भरें, "स्टाफ़" और "मेरी पहुँच की सभी ब्रांच" चुनें और "भेजें" दबाएँ। | सवाल "बिना हिंदी के भेजें?" आता है, साथ में "हिंदी जोड़ें" और "सिर्फ़ अंग्रेज़ी में भेजें" बटन। |  |  |
| 3 | "सिर्फ़ अंग्रेज़ी में भेजें" दबाएँ। | घोषणा भेज दी जाती है और "हिंदी संस्करण नहीं" के साथ सूची में दिखती है; वह सिर्फ़ मुंबई ब्रांच के स्टाफ़ तक पहुँचती है। |  |  |
| 4 | उसी घोषणा को खोलकर "वापस लें" दबाएँ और पक्का करें। | "घोषणा वापस ले ली गई।" दिखता है और वह सबकी सूची से हट जाती है; पढ़ने का रिकॉर्ड बना रहता है। |  |  |
