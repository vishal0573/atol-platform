# UAT M19 - AI assistance / UAT M19 - AI सहायता

**English:** These scripts check that AI only suggests and never acts alone: email reply drafts, protection of personal details, the monthly limit, the provider setting, working with AI fully off, and reading a rate from a broker's WhatsApp reply. AI features need the AI keys from ATOL; the "switch AI off" check and the screens can be done without them. Test logins are in [README](README.md).

**हिन्दी:** ये स्क्रिप्ट जाँचती हैं कि AI सिर्फ़ सुझाव देता है, अपने-आप कुछ नहीं करता: ईमेल जवाब का ड्राफ्ट, निजी जानकारी की सुरक्षा, महीने की सीमा, प्रोवाइडर की सेटिंग, AI पूरा बंद होने पर भी काम, और ब्रोकर के WhatsApp जवाब से रेट पढ़ना। AI की सुविधाओं के लिए ATOL से AI की चाबियाँ चाहिए; "AI बंद करने" की जाँच और स्क्रीन बिना चाबी के भी देखी जा सकती हैं। लॉगिन की जानकारी [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M19-01 | AI drafts an email reply; nothing is sent without a person approving | P1 | Blocked until AI keys are provided |
| UAT-M19-02 | Personal details are masked in what AI is sent | P1 | Blocked until AI keys are provided (technical check by delivery team) |
| UAT-M19-03 | Monthly AI limit reached: staff work by hand and admin is alerted | P1 | Blocked until AI keys are provided |
| UAT-M19-04 | Switch the AI provider in settings | P1 | Blocked until AI keys for at least two providers are provided |
| UAT-M19-05 | Switch AI off completely: all screens still work by hand | P1 | Ready |
| UAT-M19-06 | Rate read from a WhatsApp reply becomes a draft that needs confirming | P2 | Ready for rules-based reading; AI reading blocked until AI keys |

---

### UAT-M19-01 — AI drafts an email reply; nothing is sent without a person approving (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Demo thread **Rate for Delhi to Jaipur FTL** (or any thread from the connected sales mailbox). The demo mailbox already allows AI to read it. Coordinator to prepare: AI switched on with keys (**Administration > AI usage and budget**, by the administrator). |
| Status | Blocked until ATOL provides the AI keys and the administrator switches AI on. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **Broker network > Communication > Email inbox** and the thread **Rate for Delhi to Jaipur FTL**. Go to **Reply**. | The reply box opens. | | |
| 2 | Choose **Reply language** Hindi and **Tone** Formal. Click **Draft with AI**. | A draft appears, marked **AI draft** / **AI suggestion**, with the note to check it before use. Points the AI assumed and questions to confirm are listed. | | |
| 3 | Check **Subject**, **Message** and the status line. | It says **Not edited yet**. Nothing has been sent; the thread shows no new sent message. | | |
| 4 | If the draft has brackets to fill, click **Review and send**. | It refuses until the brackets are filled (**Fill the brackets first**). | | |
| 5 | Edit the draft. Click **Review and send**. | A check screen shows exactly the text that will be sent, with the note that it started as an AI draft. | | |
| 6 | Do not tick the approval box. Try to click **Send email**. | Sending is not possible until the box is ticked. | | |
| 7 | Click **Back to editing**, then **Discard draft** and confirm. | The draft is removed and nothing is sent. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | डेमो बातचीत **Rate for Delhi to Jaipur FTL** (या जुड़े सेल्स मेलबॉक्स की कोई भी बातचीत)। डेमो मेलबॉक्स में AI को पढ़ने की अनुमति पहले से है। कोऑर्डिनेटर तैयार करें: AI चाबियों के साथ चालू हो (**एडमिन > AI उपयोग और बजट**, एडमिन करे)। |
| स्थिति | ब्लॉक — ATOL से AI की चाबियाँ मिलने और एडमिन के AI चालू करने तक। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **ब्रोकर नेटवर्क > संवाद (मैसेज) > ईमेल इनबॉक्स** में बातचीत **Rate for Delhi to Jaipur FTL** खोलें। **जवाब** पर जाएँ। | जवाब का बॉक्स खुलता है। | | |
| 2 | **जवाब की भाषा** हिन्दी और **लहजा** औपचारिक चुनें। **AI से ड्राफ्ट बनवाएँ** दबाएँ। | **AI का ड्राफ्ट** / **AI का सुझाव** के निशान के साथ ड्राफ्ट आता है, और लिखा होता है कि इस्तेमाल से पहले जाँच लें। AI ने जो माना और जो बातें पक्की करनी हैं, वे सूची में हैं। | | |
| 3 | **विषय**, **संदेश** और स्थिति की पंक्ति देखें। | **अभी बदला नहीं** लिखा है। कुछ भेजा नहीं गया है; बातचीत में कोई नया भेजा हुआ संदेश नहीं है। | | |
| 4 | अगर ड्राफ्ट में कोष्ठक वाली खाली जगह है तो **देखें और भेजें** दबाएँ। | जब तक जगह भरी न जाए, मना करता है (**पहले कोष्ठक वाली जगह भरें**)। | | |
| 5 | ड्राफ्ट में बदलाव करें। **देखें और भेजें** दबाएँ। | जाँच वाली स्क्रीन ठीक वही टेक्स्ट दिखाती है जो जाएगा, और बताती है कि यह AI के ड्राफ्ट से शुरू हुआ था। | | |
| 6 | मंज़ूरी का डिब्बा टिक न करें। **ईमेल भेजें** दबाने की कोशिश करें। | डिब्बा टिक किए बिना भेजना नहीं हो पाता। | | |
| 7 | **वापस बदलने जाएँ** दबाएँ, फिर **ड्राफ्ट हटाएँ** दबाकर पक्का करें। | ड्राफ्ट हट जाता है और कुछ नहीं भेजा जाता। | | |

---

### UAT-M19-02 — Personal details are masked in what AI is sent (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Delivery team (technical check); Administrator (admin), web portal, to confirm the use is recorded |
| Test data | A test email that contains a person's name and a 10-digit mobile number, in a thread of the connected sales mailbox. Coordinator to prepare it. |
| Status | Blocked until ATOL provides the AI keys. This is a technical check; the business user can see that the call was recorded, and the delivery team shows the recorded text. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the test email thread. Click **Summarise this email** (or **Draft with AI**). | A summary or draft is shown. It makes sense even though names and numbers were hidden from AI. | | |
| 2 | Sign in as the Administrator. Open **Administration > AI usage and budget** and look at **By feature**. | The count of calls for the feature you used went up by 1. | | |
| 3 | Ask the delivery team to open the recorded text of that AI call. | The text shows no real phone number and no real person name; they appear as masked placeholders. | | |
| 4 | Ask the delivery team to confirm the same for the other kinds of AI use (translate, enquiry from a message). | Same result: personal details are masked. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | डिलीवरी टीम (तकनीकी जाँच); एडमिन (admin), वेब पोर्टल, यह देखने के लिए कि उपयोग दर्ज हुआ |
| टेस्ट डेटा | जुड़े सेल्स मेलबॉक्स की बातचीत में एक टेस्ट ईमेल, जिसमें किसी का नाम और 10 अंकों का मोबाइल नंबर हो। कोऑर्डिनेटर तैयार करें। |
| स्थिति | ब्लॉक — ATOL से AI की चाबियाँ मिलने तक। यह तकनीकी जाँच है; बिज़नेस यूज़र देख सकता है कि कॉल दर्ज हुई, और दर्ज टेक्स्ट डिलीवरी टीम दिखाती है। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | टेस्ट ईमेल की बातचीत खोलें। **इस ईमेल का सारांश बनाएँ** (या **AI से ड्राफ्ट बनवाएँ**) दबाएँ। | सारांश या ड्राफ्ट दिखता है। नाम-नंबर AI से छिपे होने पर भी वह समझ में आता है। | | |
| 2 | एडमिन से लॉगिन करें। **एडमिन > AI उपयोग और बजट** खोलें और **सुविधा के हिसाब से** देखें। | जो सुविधा आपने इस्तेमाल की उसके कॉल की गिनती 1 बढ़ी है। | | |
| 3 | डिलीवरी टीम से उस AI कॉल का दर्ज टेक्स्ट खुलवाएँ। | टेक्स्ट में कोई असली फ़ोन नंबर या असली नाम नहीं है; उनकी जगह छिपे हुए निशान हैं। | | |
| 4 | डिलीवरी टीम से बाकी तरह के AI उपयोग (अनुवाद, संदेश से इन्क्वायरी) के लिए भी यही पुष्टि करवाएँ। | वही नतीजा: निजी जानकारी छिपी हुई है। | | |

---

### UAT-M19-03 — Monthly AI limit reached: staff work by hand and admin is alerted (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin) and Operations Executive (exec.mumbai), web portal |
| Test data | Coordinator to prepare: AI on with keys. The administrator sets the monthly limit very low for this test (note the old value and restore it afterwards) so that a few AI uses reach it. |
| Status | Blocked until ATOL provides the AI keys. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Administrator. Open **Administration > AI usage and budget**. Note **Spent so far**, **Monthly limit** and **Left this month**. | The figures show and the bar says **Within the limit.** | | |
| 2 | In the settings below, set a very low **Monthly limit** and a low **Alert at** percentage, add a **Reason for the change**, and save. | The change is saved. | | |
| 3 | As the Operations Executive, use AI a few times (for example **Summarise this email** on different threads) until it stops working. | At some point AI stops answering. The screen says AI is not available and to do the task by hand. The mailbox, reply box and enquiry form still work manually. | | |
| 4 | As the Administrator, open the bell notifications. | A notification **AI budget at ... percent** came first and then **Monthly AI limit reached**. | | |
| 5 | Refresh **AI usage and budget**. | The page shows **Limit reached. AI is paused and staff work by hand.** | | |
| 6 | Restore the original monthly limit and save. | AI works again. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिन (admin) और ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: AI चाबियों के साथ चालू हो। इस टेस्ट के लिए एडमिन महीने की सीमा बहुत कम रखे (पुरानी कीमत लिख लें और बाद में लौटा दें) ताकि कुछ ही बार AI चलाने पर सीमा पूरी हो जाए। |
| स्थिति | ब्लॉक — ATOL से AI की चाबियाँ मिलने तक। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से लॉगिन करें। **एडमिन > AI उपयोग और बजट** खोलें। **अब तक खर्च**, **महीने की सीमा** और **इस महीने बचा** नोट करें। | आँकड़े दिखते हैं और पट्टी पर **सीमा के अंदर है।** लिखा है। | | |
| 2 | नीचे की सेटिंग में **महीने की सीमा** बहुत कम रखें, **इस पर सूचना** का प्रतिशत भी कम रखें, **बदलाव का कारण** लिखें और सेव करें। | बदलाव सेव हो जाता है। | | |
| 3 | ऑपरेशंस एक्ज़ीक्यूटिव से कई बार AI चलाएँ (जैसे अलग-अलग बातचीत पर **इस ईमेल का सारांश बनाएँ**) जब तक वह रुक न जाए। | कुछ देर बाद AI जवाब देना बंद कर देता है। स्क्रीन पर लिखा आता है कि AI उपलब्ध नहीं है और काम हाथ से करें। मेलबॉक्स, जवाब का बॉक्स और इन्क्वायरी फ़ॉर्म हाथ से चलते रहते हैं। | | |
| 4 | एडमिन से घंटी की सूचनाएँ खोलें। | पहले **AI बजट ... प्रतिशत** और फिर **AI की मासिक सीमा पूरी** सूचना आई है। | | |
| 5 | **AI उपयोग और बजट** रीफ्रेश करें। | पेज पर **सीमा पूरी हो गई। AI रुका है और स्टाफ हाथ से काम करता है।** लिखा है। | | |
| 6 | महीने की पुरानी सीमा वापस डालकर सेव करें। | AI फिर चलने लगता है। | | |

---

### UAT-M19-04 — Switch the AI provider in settings (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin), web portal; Operations Executive (exec.mumbai) |
| Test data | Coordinator to prepare: keys for at least two different AI providers loaded by the delivery team. The Provider list marks a provider **no key set** until its key is loaded. Use thread **Rate for Delhi to Jaipur FTL**. |
| Status | Blocked until ATOL provides AI keys for at least two providers. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Administrator. Open **Administration > AI usage and budget**, section **AI and provider**. Note the current **Provider**. | The current provider is shown. Providers without a key say **no key set**. | | |
| 2 | As the Operations Executive, click **Summarise this email** on **Rate for Delhi to Jaipur FTL**. | A summary comes back. | | |
| 3 | As the Administrator, choose a different provider that has a key, add a **Reason for the change**, and save. | The change is saved. | | |
| 4 | As the Operations Executive, click **Summarise again** on the same thread. | A summary comes back again, with no error and no need to log in again. | | |
| 5 | As the Administrator, look at the usage page and ask the delivery team which provider handled the last call. | The last call was handled by the newly chosen provider. | | |
| 6 | Optional: choose a **Backup provider** and switch back to the first provider. | Settings save and AI keeps working. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिन (admin), वेब पोर्टल; ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai) |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: कम से कम दो अलग AI प्रोवाइडर की चाबियाँ डिलीवरी टीम ने लगाई हों। चाबी लगने तक प्रोवाइडर की सूची में **चाबी नहीं लगी** लिखा रहता है। बातचीत **Rate for Delhi to Jaipur FTL** लें। |
| स्थिति | ब्लॉक — ATOL से कम से कम दो प्रोवाइडर की AI चाबियाँ मिलने तक। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से लॉगिन करें। **एडमिन > AI उपयोग और बजट** में हिस्सा **AI और प्रोवाइडर** खोलें। मौजूदा **प्रोवाइडर** नोट करें। | मौजूदा प्रोवाइडर दिखता है। जिनकी चाबी नहीं लगी उनके आगे **चाबी नहीं लगी** है। | | |
| 2 | ऑपरेशंस एक्ज़ीक्यूटिव से **Rate for Delhi to Jaipur FTL** पर **इस ईमेल का सारांश बनाएँ** दबाएँ। | सारांश आ जाता है। | | |
| 3 | एडमिन से चाबी वाला कोई दूसरा प्रोवाइडर चुनें, **बदलाव का कारण** लिखें और सेव करें। | बदलाव सेव हो जाता है। | | |
| 4 | ऑपरेशंस एक्ज़ीक्यूटिव से उसी बातचीत पर **फिर से सारांश बनाएँ** दबाएँ। | सारांश फिर आ जाता है, बिना किसी गड़बड़ी के और बिना दोबारा लॉगिन के। | | |
| 5 | एडमिन उपयोग वाला पेज देखे और डिलीवरी टीम से पूछे कि आख़िरी कॉल किस प्रोवाइडर ने सँभाली। | आख़िरी कॉल नए चुने प्रोवाइडर ने सँभाली। | | |
| 6 | चाहें तो **बैकअप प्रोवाइडर** चुनें और पहले प्रोवाइडर पर लौट आएँ। | सेटिंग सेव होती हैं और AI चलता रहता है। | | |

---

### UAT-M19-05 — Switch AI off completely: all screens still work by hand (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Administrator (admin), Operations Executive (exec.mumbai), Marketing Executive (mkt.mumbai), web portal |
| Test data | Demo email threads, enquiry form, demo WhatsApp chats. Works with or without AI keys. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Administrator. Open **Administration > AI usage and budget**. Switch **AI is on** to off, write a **Reason for the change**, and save. | The page now says **AI is switched off**. The change is saved and recorded in the audit log. | | |
| 2 | As the Operations Executive, open an email thread and click **Draft with AI** / **Summarise this email** (if shown). | The message **AI is switched off. Do this by hand.** shows. The reply box still lets you write and send a reply yourself. | | |
| 3 | As the Marketing Executive, open **Enquiries** and create a **New enquiry** by hand. | The form works fully and saves. | | |
| 4 | Open **Broker network > Communication > WhatsApp inbox** and a chat. | Chats, quick replies and **Send template** work. The **Read rate** button, if shown, says AI is off or reads by rules only. | | |
| 5 | Open **Overview** and any list or report. | Every screen loads. No error or empty page appears because of AI. | | |
| 6 | As the Administrator, switch **AI is on** back on and save. | The page returns to its normal state (or says AI cannot answer if keys are missing). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | एडमिन (admin), ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), मार्केटिंग एक्ज़ीक्यूटिव (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | डेमो ईमेल बातचीत, इन्क्वायरी फ़ॉर्म, डेमो WhatsApp चैट। AI चाबियों के साथ या बिना, दोनों में चलता है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से लॉगिन करें। **एडमिन > AI उपयोग और बजट** खोलें। **AI चालू है** को बंद करें, **बदलाव का कारण** लिखें और सेव करें। | पेज पर **AI बंद है** लिखा आता है। बदलाव सेव होता है और ऑडिट लॉग में दर्ज होता है। | | |
| 2 | ऑपरेशंस एक्ज़ीक्यूटिव से ईमेल बातचीत खोलें और **AI से ड्राफ्ट बनवाएँ** / **इस ईमेल का सारांश बनाएँ** (अगर दिखे) दबाएँ। | **AI बंद है। यह काम हाथ से करें।** लिखा आता है। जवाब का बॉक्स फिर भी चलता है; आप खुद जवाब लिखकर भेज सकते हैं। | | |
| 3 | मार्केटिंग एक्ज़ीक्यूटिव से **पूछताछ** खोलकर हाथ से **नई इन्क्वायरी** बनाएँ। | फ़ॉर्म पूरी तरह चलता है और सेव होता है। | | |
| 4 | **ब्रोकर नेटवर्क > संवाद (मैसेज) > WhatsApp इनबॉक्स** और कोई चैट खोलें। | चैट, तैयार जवाब और **टेम्पलेट भेजें** चलते हैं। **रेट पढ़ें** बटन (अगर दिखे) बताता है कि AI बंद है, या सिर्फ़ नियमों से पढ़ता है। | | |
| 5 | **ओवरव्यू** और कोई भी सूची या रिपोर्ट खोलें। | हर स्क्रीन खुलती है। AI की वजह से कोई गड़बड़ी या खाली पेज नहीं आता। | | |
| 6 | एडमिन से **AI चालू है** फिर चालू करके सेव करें। | पेज सामान्य हालत में लौटता है (चाबी न हो तो लिखता है कि AI जवाब नहीं दे पा रहा)। | | |

---

### UAT-M19-06 — Rate read from a WhatsApp reply becomes a draft that needs confirming (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | Demo broker chat with the message "Bhai Mumbai Delhi 32 ft ka rate 45000 lagega" (about 2 hours old, assigned to the executive). Coordinator to prepare: that broker needs an open requirement (link it in the chat, or use PLC-DEMO-001). For a test of a wrong-looking rate, ask the delivery team to add a reply such as "rate 42000" on a route with history, for example Mumbai-Pune (usual rate about 15,000-19,000). |
| Status | Ready for reading by rules (steps 1-5). Reading by AI (step 6) is Blocked until AI keys are provided and **WhatsApp messages** is allowed under **What AI may read** in **AI usage and budget**. |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Operations Executive. Open **WhatsApp inbox** and the demo broker chat with the 45000 message. Click **Read rate** on that message. | **A rate draft was created. Please check it.** shows. No quote exists yet. | | |
| 2 | Click **Rate drafts** (button in the inbox). | The draft is listed as **Waiting** with **Rate read 45,000**, how it was read (**Read by rules** or **Read by AI**) and how sure it is. | | |
| 3 | Check the benchmark line on the draft. | It compares with the 3-month average, or says **No benchmark yet** / **Too few trips to compare**. A rate far from usual shows a warning and is marked as flagged. | | |
| 4 | Choose the requirement, correct the rate if needed and click **Confirm as quote**. If a far-from-normal warning appears, read it, then choose **Confirm anyway** or **Check again**. | **Quote created from the draft.** shows only after your confirmation. The quote appears on the placement's **Quotes** tab with source **WhatsApp reply**. | | |
| 5 | On another draft, click **Dismiss** and confirm. | **Draft dismissed.** No quote is created. | | |
| 6 | With AI on and allowed to read WhatsApp, repeat with a Hindi or mixed message such as "rate 42000". | The draft shows **Read by AI**, the number is right, and it still needs a person to confirm. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | ऑपरेशंस एक्ज़ीक्यूटिव (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | डेमो ब्रोकर चैट, जिसमें संदेश "Bhai Mumbai Delhi 32 ft ka rate 45000 lagega" है (करीब 2 घंटे पुराना, एक्ज़ीक्यूटिव को सौंपा हुआ)। कोऑर्डिनेटर तैयार करें: उस ब्रोकर की एक खुली ज़रूरत हो (चैट में जोड़ दें, या PLC-DEMO-001 लें)। गलत लगने वाले रेट के टेस्ट के लिए डिलीवरी टीम से ऐसे रूट पर "rate 42000" जैसा जवाब डलवाएँ जिसका इतिहास है, जैसे Mumbai-Pune (सामान्य रेट करीब 15,000-19,000)। |
| स्थिति | नियमों से पढ़ने (स्टेप 1-5) के लिए तैयार। AI से पढ़ना (स्टेप 6) ब्लॉक — AI की चाबियाँ मिलने और **AI उपयोग और बजट** में **AI क्या पढ़ सकता है** के नीचे **WhatsApp संदेश** की अनुमति मिलने तक। |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | ऑपरेशंस एक्ज़ीक्यूटिव से लॉगिन करें। **WhatsApp इनबॉक्स** में 45000 वाली डेमो ब्रोकर चैट खोलें। उस संदेश पर **रेट पढ़ें** दबाएँ। | **रेट ड्राफ्ट बन गया। कृपया जाँचें।** दिखता है। अभी कोई कोटेशन नहीं बना है। | | |
| 2 | इनबॉक्स का **रेट ड्राफ्ट** बटन दबाएँ। | ड्राफ्ट **इंतज़ार में** दिखता है, **पढ़ा गया रेट 45,000**, कैसे पढ़ा (**नियमों से पढ़ा** या **AI ने पढ़ा**) और कितना भरोसा है, यह भी दिखता है। | | |
| 3 | ड्राफ्ट की बेंचमार्क पंक्ति देखें। | 3 महीने के औसत से तुलना दिखती है, या **अभी कोई बेंचमार्क नहीं** / **तुलना के लिए ट्रिप कम हैं** लिखा होता है। सामान्य से बहुत दूर रेट पर चेतावनी आती है और वह चिह्नित होता है। | | |
| 4 | ज़रूरत चुनें, ज़रूरत हो तो रेट सुधारें और **कोटेशन के रूप में पुष्टि करें** दबाएँ। सामान्य से दूर की चेतावनी आए तो पढ़ें, फिर **फिर भी पुष्टि करें** या **फिर से जाँचें** चुनें। | **ड्राफ्ट से कोटेशन बन गया।** आपके पुष्टि करने के बाद ही दिखता है। कोटेशन प्लेसमेंट के **कोटेशन** टैब में स्रोत **WhatsApp जवाब** के साथ आता है। | | |
| 5 | किसी दूसरे ड्राफ्ट पर **खारिज करें** दबाकर पक्का करें। | **ड्राफ्ट खारिज हो गया।** कोई कोटेशन नहीं बनता। | | |
| 6 | AI चालू और WhatsApp पढ़ने की अनुमति के साथ "rate 42000" जैसे हिन्दी या मिले-जुले संदेश पर यही दोहराएँ। | ड्राफ्ट में **AI ने पढ़ा** दिखता है, संख्या सही है, और फिर भी पुष्टि के लिए किसी व्यक्ति की ज़रूरत है। | | |
