# UAT M18 - Email management / UAT M18 - ईमेल मैनेजमेंट

**English:** These scripts check the shared email inbox for ATOL's sales mailbox: new client emails appearing, giving an email an owner, reply timers and escalation, creating an enquiry from an email, replying from the company mailbox, and the morning summary. Real mail needs ATOL's mailbox to be connected; the demo data has three sample email threads for the rest. Test logins are in [README](README.md).

**हिन्दी:** ये स्क्रिप्ट ATOL के सेल्स मेलबॉक्स के साझा ईमेल इनबॉक्स को जाँचती हैं: क्लाइंट के नए ईमेल का दिखना, ईमेल को ज़िम्मेदार देना, जवाब का टाइमर और एस्केलेशन, ईमेल से इन्क्वायरी बनाना, कंपनी के मेलबॉक्स से जवाब देना, और सुबह की समरी। असली मेल के लिए ATOL का मेलबॉक्स जुड़ा होना चाहिए; बाकी के लिए डेमो डेटा में तीन नमूना ईमेल बातचीत हैं। लॉगिन की जानकारी [README](README.md) में है।

Demo email threads (Mumbai branch, "ATOL Sales (demo)" mailbox) / डेमो ईमेल बातचीत: **Need 2 trucks Mumbai to Pune tomorrow** (Demo Buyer, enquiry, about 35 minutes old, no owner), **Rate for Delhi to Jaipur FTL** (Demo Logistics, rate request, answered), **Delay in last delivery** (Demo Customer, complaint, about 15 hours old, urgent).

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M18-01 | Client email appears in the shared inbox within 2 minutes | P1 | Blocked until ATOL's sales mailbox is connected |
| UAT-M18-02 | Assign an email to an executive and a task is created | P1 | Ready |
| UAT-M18-03 | Unanswered email passes its reply time and escalates | P1 | Ready (escalation timing may need the delivery team) |
| UAT-M18-04 | Create an enquiry from an email | P1 | Blocked until AI keys are provided (manual path can be checked now) |
| UAT-M18-05 | Reply from the ATOL mailbox through the composer | P1 | Blocked until ATOL's sales mailbox is connected |
| UAT-M18-06 | Daily email summary | P2 | Ready (morning run may need the delivery team) |

---

### UAT-M18-01 — Client email appears in the shared inbox within 2 minutes (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: ATOL's real sales mailbox connected under **Broker network > Communication > Mailboxes** (by the administrator), and a test person who can send an email to it from an outside address. |
| Status | Blocked until ATOL provides the sales mailbox and the administrator connects it. Steps 1-2 (screens and demo threads) can be checked now. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Broker network > Communication > Email inbox**. | The inbox opens. If no mailbox is connected it says **No mailbox is connected yet**; otherwise the demo threads are listed. | | |
| 2 | Open the thread **Need 2 trucks Mumbai to Pune tomorrow**. | The messages, sender, category **Enquiry**, and the reply time are shown. | | |
| 3 | From an outside address, send a new email to the sales mailbox with a subject such as "UAT test enquiry Pune to Delhi". Note the time. | The email is sent. | | |
| 4 | Watch the Email inbox (refresh if needed). | The new thread appears within 2 minutes with the right subject and sender. | | |
| 5 | Open the thread and check an attached file, if you attached one. | The attachment can be downloaded. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: ATOL का असली सेल्स मेलबॉक्स, जो एडमिन ने **ब्रोकर नेटवर्क > संवाद (मैसेज) > मेलबॉक्स** में जोड़ा हो, और कोई टेस्टर जो बाहरी पते से उसे ईमेल भेज सके। |
| स्थिति | ब्लॉक — ATOL से सेल्स मेलबॉक्स मिलने और एडमिन के उसे जोड़ने तक। स्टेप 1-2 (स्क्रीन और डेमो बातचीत) अभी जाँचे जा सकते हैं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **ब्रोकर नेटवर्क > संवाद (मैसेज) > ईमेल इनबॉक्स** खोलें। | इनबॉक्स खुलता है। कोई मेलबॉक्स जुड़ा न हो तो **अभी कोई मेलबॉक्स जुड़ा नहीं है** लिखा आता है; नहीं तो डेमो बातचीत दिखती है। | | |
| 2 | बातचीत **Need 2 trucks Mumbai to Pune tomorrow** खोलें। | संदेश, भेजने वाला, श्रेणी **इन्क्वायरी** और जवाब का समय दिखते हैं। | | |
| 3 | किसी बाहरी पते से सेल्स मेलबॉक्स पर नया ईमेल भेजें, विषय जैसे "UAT test enquiry Pune to Delhi"। समय नोट करें। | ईमेल चला जाता है। | | |
| 4 | ईमेल इनबॉक्स देखें (ज़रूरत हो तो रीफ्रेश करें)। | नई बातचीत 2 मिनट के अंदर सही विषय और भेजने वाले के साथ दिखती है। | | |
| 5 | अगर फ़ाइल जोड़ी थी तो बातचीत खोलकर उसे डाउनलोड करें। | फ़ाइल डाउनलोड हो जाती है। | | |

---

### UAT-M18-02 — Assign an email to an executive and a task is created (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Branch Manager (bm.mumbai), web portal; Operations Executive (exec.mumbai) |
| Test data | Demo thread **Need 2 trucks Mumbai to Pune tomorrow** (no owner). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Branch Manager. Open **Email inbox**, filter **No owner** and open **Need 2 trucks Mumbai to Pune tomorrow**. | The thread opens and shows **No owner**. | | |
| 2 | Click **Assign owner**, choose the Operations Executive, add a reason if you like, and confirm. | **Owner changed. The reply timer restarted.** shows. **Owner** now shows the executive. | | |
| 3 | Look at **History** on the thread. | An entry **Owner changed** with the name and time is there. | | |
| 4 | Sign in as the Operations Executive. Open **Escalations > Tasks**. | A new task for this email is in the list, with a due time. A notification **New email assigned** is in the bell. | | |
| 5 | Open the **Email inbox** filter **Mine**. | The thread is listed with the reply due time. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai), वेब पोर्टल; ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) |
| टेस्ट डेटा | डेमो बातचीत **Need 2 trucks Mumbai to Pune tomorrow** (कोई ज़िम्मेदार नहीं)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से लॉगिन करें। **ईमेल इनबॉक्स** खोलें, फ़िल्टर **किसी को नहीं दिया** लगाएँ और **Need 2 trucks Mumbai to Pune tomorrow** खोलें। | बातचीत खुलती है और **किसी को नहीं दिया** दिखता है। | | |
| 2 | **ज़िम्मेदार चुनें** दबाएँ, ऑपरेशंस एक्ज़ीक्यूटिव चुनें, चाहें तो कारण लिखें और पक्का करें। | **ज़िम्मेदार बदला गया। जवाब का टाइमर फिर शुरू हो गया।** दिखता है। **ज़िम्मेदार** में एक्ज़ीक्यूटिव का नाम आता है। | | |
| 3 | बातचीत में **इतिहास** देखें। | **ज़िम्मेदार बदला** की प्रविष्टि नाम और समय के साथ है। | | |
| 4 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **एस्केलेशन > टास्क** खोलें। | इस ईमेल का नया टास्क सूची में है, आख़िरी समय के साथ। घंटी में **नया ईमेल आपको सौंपा गया** सूचना है। | | |
| 5 | **ईमेल इनबॉक्स** में फ़िल्टर **मेरे** चुनें। | बातचीत जवाब के समय के साथ सूची में है। | | |

---

### UAT-M18-03 — Unanswered email passes its reply time and escalates (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Branch Manager (bm.mumbai) and MD (md), web portal |
| Test data | Demo thread **Delay in last delivery** (complaint, about 15 hours old, urgent). Coordinator to prepare: the thread should have an owner (assign it to exec.mumbai) and the reply time for complaints should be shorter than its age. Escalation goes up the reporting line one step at a time and skips levels that are switched off or vacant. |
| Status | Ready. The escalation steps are sent by timed jobs; if nothing has fired after the expected time, ask the delivery team to run the check. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Branch Manager. Open **Email inbox**, filter **Reply overdue**. | **Delay in last delivery** is listed with **Reply overdue** and "late by" time. | | |
| 2 | Open the thread and look at **History**. | An entry **Reply overdue** is there. | | |
| 3 | Open the bell notifications. | A notification **Email reply overdue** is there for the manager of the owner. | | |
| 4 | Open **Escalations > Escalation board** and look for this email. | The escalation is listed with its level. As more time passes, the next higher person on the reporting line is alerted (Regional Manager, Zonal Head, then General Manager), each step with its time. | | |
| 5 | Open **Broker network > Communication > Email reply times**. | The owner shows under **Reply overdue** and in **Waiting longest**. This page is the place to see overdue emails. | | |
| 6 | Reply to the email (or ask the owner to), then open the thread again. | The reply timer stops and no further escalation happens. History of earlier alerts is kept. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai) और MD (md), वेब पोर्टल |
| टेस्ट डेटा | डेमो बातचीत **Delay in last delivery** (शिकायत, करीब 15 घंटे पुरानी, ज़रूरी)। कोऑर्डिनेटर तैयार करें: बातचीत का कोई ज़िम्मेदार हो (exec.mumbai को सौंप दें) और शिकायत के जवाब का समय बातचीत की उम्र से कम हो। एस्केलेशन रिपोर्टिंग लाइन में एक-एक कदम ऊपर जाता है और बंद या खाली लेवल छोड़ देता है। |
| स्थिति | तैयार। एस्केलेशन के कदम समय पर चलने वाले जॉब से जाते हैं; तय समय के बाद भी कुछ न हो तो डिलीवरी टीम से जाँच चलवाएँ। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ब्रांच मैनेजर से लॉगिन करें। **ईमेल इनबॉक्स** खोलें, फ़िल्टर **जवाब में देर** लगाएँ। | **Delay in last delivery** **जवाब में देर** और "देर" के समय के साथ दिखती है। | | |
| 2 | बातचीत खोलकर **इतिहास** देखें। | **जवाब में देर** की प्रविष्टि है। | | |
| 3 | घंटी की सूचनाएँ खोलें। | ज़िम्मेदार के मैनेजर के लिए **ईमेल के जवाब में देर** सूचना है। | | |
| 4 | **एस्केलेशन > एस्केलेशन बोर्ड** खोलकर इस ईमेल को देखें। | एस्केलेशन अपने लेवल के साथ दिखता है। समय बीतने पर रिपोर्टिंग लाइन में अगले ऊपर वाले को (रीजनल मैनेजर, ज़ोनल हेड, फिर जनरल मैनेजर) अलर्ट जाता है, हर कदम समय के साथ। | | |
| 5 | **ब्रोकर नेटवर्क > संवाद (मैसेज) > ईमेल जवाब का समय** खोलें। | ज़िम्मेदार **जवाब में देर** और **सबसे ज़्यादा इंतज़ार वाले** में दिखता है। देर वाले ईमेल देखने की यही जगह है। | | |
| 6 | ईमेल का जवाब दें (या ज़िम्मेदार से दिलवाएँ), फिर बातचीत दोबारा खोलें। | जवाब का टाइमर रुक जाता है और आगे एस्केलेशन नहीं होता। पहले के अलर्ट का इतिहास बना रहता है। | | |

---

### UAT-M18-04 — Create an enquiry from an email (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai), web portal |
| Test data | Demo thread **Need 2 trucks Mumbai to Pune tomorrow**; client DEMO-C1 for the final form. |
| Status | Blocked until ATOL provides the AI keys and AI is switched on (**Administration > AI usage and budget**). Without AI, steps 1 and 4-5 (the manual route) can be checked now. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Marketing Executive. Open **Email inbox** and the thread **Need 2 trucks Mumbai to Pune tomorrow**. | The thread opens. | | |
| 2 | Click **Find enquiry details**. | The panel **Enquiry details found in this email** shows route, vehicle, quantity and date it could read. Anything not found says **Missing**. | | |
| 3 | Click **Open the enquiry form**. | The **New enquiry** form opens already filled with those details. Nothing is saved yet. | | |
| 4 | Choose client DEMO-C1, fix anything wrong or missing, and save. | The enquiry is created. Its history on the thread shows **Enquiry created** and the thread is linked. | | |
| 5 | If AI is off or cannot read the email. | The message **Could not read the email. Create the enquiry by hand.** or **AI is switched off. Do this by hand.** shows and the normal **New enquiry** form still works. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | डेमो बातचीत **Need 2 trucks Mumbai to Pune tomorrow**; आख़िरी फ़ॉर्म के लिए क्लाइंट DEMO-C1। |
| स्थिति | ब्लॉक — ATOL से AI की चाबियाँ मिलने और AI चालू होने (**एडमिन > AI उपयोग और बजट**) तक। AI के बिना स्टेप 1 और 4-5 (हाथ से वाला रास्ता) अभी जाँचे जा सकते हैं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | मार्केटिंग एक्ज़ीक्यूटिव से लॉगिन करें। **ईमेल इनबॉक्स** और बातचीत **Need 2 trucks Mumbai to Pune tomorrow** खोलें। | बातचीत खुलती है। | | |
| 2 | **इन्क्वायरी की जानकारी निकालें** दबाएँ। | **इस ईमेल में मिली इन्क्वायरी की जानकारी** में रूट, गाड़ी, संख्या और तारीख़ दिखती है जो पढ़ी जा सकी। जो न मिली उसके आगे **नहीं मिला** लिखा है। | | |
| 3 | **इन्क्वायरी फ़ॉर्म खोलें** दबाएँ। | **नई इन्क्वायरी** का फ़ॉर्म उन्हीं जानकारियों से भरा खुलता है। अभी कुछ सेव नहीं हुआ है। | | |
| 4 | क्लाइंट DEMO-C1 चुनें, जो गलत या कम हो उसे ठीक करें और सेव करें। | इन्क्वायरी बन जाती है। बातचीत के इतिहास में **इन्क्वायरी बनी** दिखता है और बातचीत उससे जुड़ जाती है। | | |
| 5 | अगर AI बंद हो या ईमेल न पढ़ पाए। | **ईमेल पढ़ नहीं पाए। इन्क्वायरी हाथ से बनाएँ।** या **AI बंद है। यह काम हाथ से करें।** लिखा आता है और सामान्य **नई इन्क्वायरी** फ़ॉर्म चलता रहता है। | | |

---

### UAT-M18-05 — Reply from the ATOL mailbox through the composer (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: ATOL's real sales mailbox connected, and a thread from a test outside address (see UAT-M18-01). The demo mailbox is not a real mailbox, so a send from it will fail. |
| Status | Blocked until ATOL's sales mailbox is connected. Steps 1-3 (writing, checks, saving a draft) can be checked on the demo thread. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open the thread in **Email inbox** and go to **Reply**. | The reply box opens with the recipient, subject and your language and tone options. | | |
| 2 | Click **Review and send** with the message box empty. | It refuses: **Write the message.** | | |
| 3 | Write a short reply and click **Save draft**. | **Draft saved. Not sent.** shows. | | |
| 4 | Click **Review and send**. Tick the approval box (**I have read this reply and approve sending it from the company mailbox.**) and click **Send email**. | **Email sent.** shows. | | |
| 5 | Check the thread. | The reply appears in the thread as sent by the executive, and the reply timer stops. | | |
| 6 | Check the test outside inbox. | The reply arrives from ATOL's sales address and is in the same conversation there. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: ATOL का असली सेल्स मेलबॉक्स जुड़ा हो और किसी टेस्ट बाहरी पते से आई बातचीत हो (UAT-M18-01 देखें)। डेमो मेलबॉक्स असली नहीं है, इसलिए उससे भेजना नहीं चलेगा। |
| स्थिति | ब्लॉक — ATOL का सेल्स मेलबॉक्स जुड़ने तक। स्टेप 1-3 (लिखना, जाँच, ड्राफ्ट सेव) डेमो बातचीत पर जाँचे जा सकते हैं। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **ईमेल इनबॉक्स** में बातचीत खोलकर **जवाब** पर जाएँ। | जवाब का बॉक्स प्रति, विषय और भाषा-लहजे के विकल्पों के साथ खुलता है। | | |
| 2 | संदेश खाली रखकर **देखें और भेजें** दबाएँ। | मना करता है: **संदेश लिखें।** | | |
| 3 | छोटा जवाब लिखें और **ड्राफ्ट सेव करें** दबाएँ। | **ड्राफ्ट सेव हुआ। भेजा नहीं गया।** दिखता है। | | |
| 4 | **देखें और भेजें** दबाएँ। मंज़ूरी का डिब्बा टिक करें (**मैंने यह जवाब पढ़ लिया है और कंपनी के मेलबॉक्स से भेजने की मंज़ूरी देता/देती हूँ।**) और **ईमेल भेजें** दबाएँ। | **ईमेल भेज दिया गया।** दिखता है। | | |
| 5 | बातचीत देखें। | जवाब एक्ज़ीक्यूटिव के भेजे हुए के रूप में बातचीत में दिखता है और जवाब का टाइमर रुक जाता है। | | |
| 6 | टेस्ट बाहरी इनबॉक्स देखें। | जवाब ATOL के सेल्स पते से आता है और वहाँ भी उसी बातचीत में है। | | |

---

### UAT-M18-06 — Daily email summary (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch Manager (bm.mumbai) and MD (md), web portal |
| Test data | The three demo email threads (one unanswered enquiry, one answered request, one overdue complaint). |
| Status | Ready. The summary is made once each morning; ask the delivery team to run it if you cannot wait. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | After the morning run, sign in as the Branch Manager and open the bell notifications. | A notification **Daily email summary** is there. | | |
| 2 | Open it. | It lists the number of emails waiting for a reply and the overdue ones for the branch. The overdue complaint is counted. | | |
| 3 | Sign in as the MD and open the same notification. | The summary covers all branches the MD can see and also names the owners with the most overdue emails. | | |
| 4 | If ATOL's outgoing mail is set up, check the manager's real inbox. | The same summary arrives by email. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ब्रांच मैनेजर (bm.mumbai) और MD (md), वेब पोर्टल |
| टेस्ट डेटा | तीन डेमो ईमेल बातचीत (एक बिना जवाब की इन्क्वायरी, एक जवाब दी हुई माँग, एक देर वाली शिकायत)। |
| स्थिति | तैयार। समरी हर सुबह एक बार बनती है; इंतज़ार न कर सकें तो डिलीवरी टीम से चलवाएँ। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | सुबह की रन के बाद ब्रांच मैनेजर से लॉगिन करके घंटी की सूचनाएँ खोलें। | **रोज़ का ईमेल सार** वाली सूचना है। | | |
| 2 | उसे खोलें। | ब्रांच के जवाब के इंतज़ार वाले और देर वाले ईमेल की गिनती है। देर वाली शिकायत गिनी गई है। | | |
| 3 | MD से लॉगिन करके वही सूचना खोलें। | समरी में MD को दिखने वाली सारी ब्रांच आती हैं और सबसे ज़्यादा देर वाले ज़िम्मेदारों के नाम भी हैं। | | |
| 4 | अगर ATOL का आउटगोइंग मेल सेट है तो मैनेजर का असली इनबॉक्स देखें। | वही समरी ईमेल से भी आती है। | | |
