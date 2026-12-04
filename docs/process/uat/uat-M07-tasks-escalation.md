# UAT M07 - Tasks, timers and escalation / UAT M07 - टास्क, टाइमर और एस्केलेशन

This module covers the task every requirement creates, the clock on it, and how it moves up to managers when nobody acts. Test logins are in the [UAT README](README.md). Tasks are in **Escalations** > **Tasks**; the manager view is **Escalations** > **Escalation board**.

इस मॉड्यूल में वह टास्क आता है जो हर रिक्वायरमेंट पर बनता है, उसका टाइमर, और जब कोई कार्रवाई न करे तो मैनेजरों तक ऊपर जाना। लॉगिन [UAT README](README.md) में हैं। टास्क **एस्केलेशन** > **टास्क** में हैं; मैनेजर का व्यू **एस्केलेशन** > **एस्केलेशन बोर्ड** है।

| ID | Title / शीर्षक | Priority | Status |
|---|---|---|---|
| UAT-M7-01 | Acknowledge within the timer / समय के अंदर टास्क देख लेना | P1 | Ready |
| UAT-M7-02 | No acknowledgement: escalation chain / देखा नहीं: एस्केलेशन की कड़ी | P1 | Ready (phone alerts need push) |
| UAT-M7-03 | Timer and working hours / टाइमर और काम के घंटे | P1 | Ready (differs from catalogue default) |
| UAT-M7-04 | Vacant level is skipped / खाली स्तर छोड़ा जाता है | P1 | Ready |
| UAT-M7-05 | Branch Manager reassigns a task / BM टास्क दूसरे को देता है | P2 | Ready |
| UAT-M7-06 | Pause and resume a task / टास्क रोकना और फिर शुरू करना | P2 | Ready |

Coordinator set-up for timing checks: the normal timers are 10, 20, 30 and 40 minutes. For UAT lower them under **Administration** > **Settings** > tab **Timers** ("Acknowledge within" and the quote times) for the Mumbai branch, and put them back afterwards. The demo data has Mumbai Branch Manager and Executives only; there is no Regional Manager or Zonal Head user, so "level vacant" cases are natural there. To see higher levels working, the coordinator creates them first.

कोऑर्डिनेटर की तैयारी: सामान्य टाइमर 10, 20, 30 और 40 मिनट के हैं। UAT के लिए Mumbai ब्रांच के लिए **एडमिन** > **सेटिंग** > टैब **टाइमर** ("इतने में पावती" और कोटेशन के समय) घटाएँ, और बाद में वापस रखें। डेमो डेटा में सिर्फ़ Mumbai के Branch Manager और Executive हैं; Regional Manager या Zonal Head यूज़र नहीं हैं, इसलिए "स्तर खाली" वाले केस वहाँ अपने-आप बनते हैं। ऊपर के स्तर चलते देखने हों तो कोऑर्डिनेटर पहले उन्हें बनाए।

---

### UAT-M7-01 — Acknowledge within the timer (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Marketing Executive (mkt.mumbai) posts; Operations Executive (exec.mumbai) acknowledges; web portal (or team app) |
| Test data | A fresh Mumbai-Pune placement for DEMO-C1 posted by the Marketing Executive. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Marketing Executive posts a new placement (as in UAT-M4-01). | Placement is "Posted". | | |
| 2 | Operations Executive: open **Escalations** > **Tasks** (scope "My tasks"). | A new task "Acknowledge requirement" is listed with "Time left" counting down. | | |
| 3 | Open the task and click **Acknowledge** before the time is over. In the team app the button reads "Seen, I will do it". | Message "Task acknowledged." The "Acknowledged" time is filled. | | |
| 4 | Open the tab **History**. | "Task created" and "Acknowledged" are listed with times. | | |
| 5 | Wait past the original acknowledge time. Then open the tab **Escalations** of the task and the **Escalation board** (as Branch Manager). | "This task has not been escalated." No new escalation for this task. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Marketing Executive (mkt.mumbai) प्लेसमेंट डालता है; Operations Executive (exec.mumbai) टास्क देखता है; वेब पोर्टल (या टीम ऐप) |
| टेस्ट डेटा | Marketing Executive द्वारा डाला गया DEMO-C1 का नया Mumbai-Pune प्लेसमेंट। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Marketing Executive नया प्लेसमेंट डालता है (जैसे UAT-M4-01 में)। | प्लेसमेंट "भेजा गया" है। | | |
| 2 | Operations Executive: **एस्केलेशन** > **टास्क** खोलें ("मेरे टास्क")। | "ज़रूरत को देख लिया बताएँ" वाला नया टास्क दिखता है, "बाकी समय" घटता हुआ। | | |
| 3 | समय खत्म होने से पहले टास्क खोलकर **देख लिया** दबाएँ। टीम ऐप में बटन "देख लिया" है। | "टास्क देख लिया गया।" संदेश आता है। "देख लिया" का समय भर जाता है। | | |
| 4 | टैब **इतिहास** खोलें। | "टास्क बना" और "देख लिया" समय के साथ दिखते हैं। | | |
| 5 | पहले वाले पावती समय के बाद तक रुकें। फिर टास्क का टैब **एस्केलेशन** और (Branch Manager से) **एस्केलेशन बोर्ड** खोलें। | "यह टास्क ऊपर नहीं भेजा गया।" इस टास्क पर कोई नया एस्केलेशन नहीं है। | | |

---

### UAT-M7-02 — No acknowledgement: escalation chain (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai) and Branch Manager (bm.mumbai), web portal |
| Test data | A fresh placement posted for Mumbai. Coordinator has shortened the timers (see top of this file). A backup executive is set for the task if available. |
| Status | Ready (alerts on phones need the push set-up; the Notifications list on the portal works now) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Post the placement. Do not open or acknowledge the task. | The task is created for the Operations Executive with a countdown. | | |
| 2 | After the first timer (default 10 minutes), check the executive's notifications. | A reminder "Task not acknowledged" arrives. | | |
| 3 | After the next timer, as Branch Manager open **Escalations** > **Escalation board**. | The Mumbai row shows the task under "Escalated" and "Highest level" 1. | | |
| 4 | Open the task, tab **Escalations**. | "Sent to {Branch Manager name}" with reason "Not acknowledged in time" and the time. | | |
| 5 | Wait for the next levels (Regional Manager, Zonal Head). On the board see "Escalations that fired". | Each level that fired is listed with "Sent to", "Reason" and "Fired" time. Levels with nobody in them are skipped (see UAT-M7-04). | | |
| 6 | As Branch Manager click **Acknowledge escalation** on the task. | Message "Escalation acknowledged." The board shows "Acknowledged" for that row. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai) और Branch Manager (bm.mumbai), वेब पोर्टल |
| टेस्ट डेटा | Mumbai के लिए डाला गया नया प्लेसमेंट। कोऑर्डिनेटर ने टाइमर घटा दिए हैं (इस फ़ाइल का ऊपरी हिस्सा देखें)। टास्क पर बैकअप एक्ज़ीक्यूटिव हो तो लगाएँ। |
| स्थिति | तैयार (फ़ोन पर अलर्ट के लिए पुश सेट-अप चाहिए; पोर्टल की सूचनाएँ अभी चलती हैं) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | प्लेसमेंट डालें। टास्क न खोलें, न "देख लिया" दबाएँ। | टास्क Operations Executive के नाम बनता है, काउंटडाउन के साथ। | | |
| 2 | पहले टाइमर (डिफ़ॉल्ट 10 मिनट) के बाद एक्ज़ीक्यूटिव की सूचनाएँ देखें। | "टास्क देखा नहीं गया" का रिमाइंडर आता है। | | |
| 3 | अगले टाइमर के बाद Branch Manager से **एस्केलेशन** > **एस्केलेशन बोर्ड** खोलें। | Mumbai की पंक्ति में यह टास्क "ऊपर भेजे गए" में और "सबसे ऊँचा स्तर" 1 दिखता है। | | |
| 4 | टास्क खोलें, टैब **एस्केलेशन**। | "{Branch Manager का नाम} को भेजा गया", वजह "समय पर देखा नहीं गया" और समय। | | |
| 5 | अगले स्तरों (Regional Manager, Zonal Head) का इंतज़ार करें। बोर्ड पर "जो एस्केलेशन हुए" देखें। | जो स्तर चला वह "किसे भेजा", "वजह" और "कब हुआ" के साथ दिखता है। जिस स्तर पर कोई नहीं है उसे छोड़ दिया जाता है (UAT-M7-04 देखें)। | | |
| 6 | Branch Manager टास्क पर **एस्केलेशन देख लिया** दबाए। | "एस्केलेशन देख लिया गया।" संदेश आता है। बोर्ड पर उस पंक्ति में "देख लिया" दिखता है। | | |

---

### UAT-M7-03 — Timer and working hours (P1)

Catalogue expects a placement timer to stop overnight. By default placement timers run in real time (round the clock). Here the coordinator turns on "Count working hours only" for Placement first. If a placement timer already stops overnight with the default, that is a difference to report.

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator (admin) for settings; Marketing Executive (mkt.mumbai) posts; Operations Executive (exec.mumbai) views; web portal |
| Test data | Mumbai branch working hours set to close at 18:00 (**Administration** > **Settings** > tab **Working hours**, branch Mumbai). Run this at about 17:50 on a working day. |
| Status | Ready (differs from catalogue default) |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Administrator: open **Administration** > **Settings** > tab **Timers**, choose branch Mumbai, kind "Placement", turn on "Count working hours only" and save. | Message "Setting saved." | | |
| 2 | Administrator: in tab **Working hours** check Mumbai closes at 18:00 and tomorrow is a working day (see also **Administration** > **Holidays**). | Working time shows "to 18:00". | | |
| 3 | At 17:50 Marketing Executive posts a placement. Executive opens the task. | The task shows "Acknowledge by" and "Due" times. | | |
| 4 | Look at the "Due" time. | Only the 10 minutes before closing are counted; the rest is on the next working morning (about 09:20 if the timer is 30 minutes and the branch opens at 09:00). It is not 18:20 the same evening. | | |
| 5 | After 18:00 check the task and the Escalation board. | The clock is not running at night. No escalation fires overnight. | | |
| 6 | Next morning after opening time check the task. | The clock resumes and the remaining time counts down. | | |

**हिन्दी**

कैटलॉग के हिसाब से प्लेसमेंट का टाइमर रात में रुकना चाहिए। डिफ़ॉल्ट में प्लेसमेंट के टाइमर चौबीसों घंटे चलते हैं। यहाँ कोऑर्डिनेटर पहले प्लेसमेंट के लिए "सिर्फ़ काम के घंटे गिनें" चालू करता है। अगर डिफ़ॉल्ट पर ही प्लेसमेंट का टाइमर रात में रुक जाए तो उसे फ़र्क के तौर पर दर्ज करें।

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सेटिंग के लिए System Administrator (admin); Marketing Executive (mkt.mumbai) प्लेसमेंट डालता है; Operations Executive (exec.mumbai) देखता है; वेब पोर्टल |
| टेस्ट डेटा | Mumbai ब्रांच के काम के घंटे 18:00 बजे बंद होने पर सेट हों (**एडमिन** > **सेटिंग** > टैब **काम के घंटे**, ब्रांच Mumbai)। यह किसी काम के दिन करीब 17:50 पर चलाएँ। |
| स्थिति | तैयार (डिफ़ॉल्ट कैटलॉग से अलग) |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Administrator: **एडमिन** > **सेटिंग** > टैब **टाइमर** खोलें, ब्रांच Mumbai, "प्लेसमेंट" चुनें, "सिर्फ़ काम के घंटे गिनें" चालू करके सेव करें। | "सेटिंग सेव हो गई।" संदेश आता है। | | |
| 2 | Administrator: टैब **काम के घंटे** में देखें कि Mumbai 18:00 बजे बंद होता है और अगला दिन काम का दिन है (**एडमिन** > **छुट्टियाँ** भी देखें)। | काम का समय "से 18:00" तक दिखता है। | | |
| 3 | 17:50 पर Marketing Executive प्लेसमेंट डाले। Executive टास्क खोले। | टास्क में "इससे पहले देख लें" और "आख़िरी समय" दिखते हैं। | | |
| 4 | "आख़िरी समय" देखें। | सिर्फ़ बंद होने से पहले के 10 मिनट गिने जाते हैं; बाकी अगली सुबह (30 मिनट के टाइमर और 09:00 के खुलने पर करीब 09:20)। यह उसी शाम 18:20 नहीं है। | | |
| 5 | 18:00 के बाद टास्क और एस्केलेशन बोर्ड देखें। | रात में टाइमर नहीं चलता। रात में कोई एस्केलेशन नहीं होता। | | |
| 6 | अगली सुबह खुलने के समय के बाद टास्क देखें। | टाइमर फिर चलता है और बाकी समय घटता है। | | |

---

### UAT-M7-04 — Vacant level is skipped (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | Operations Executive (exec.mumbai), Branch Manager (bm.mumbai), System Administrator (admin), web portal |
| Test data | Mumbai branch in the demo data has no Regional Manager or Zonal Head, so those levels are vacant. Timers shortened by the coordinator. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Administrator: open **Administration** > **Org chart** and check that Mumbai has no Regional Manager and no Zonal Head. | Those positions are empty. | | |
| 2 | Post a placement for Mumbai and do not acknowledge the task. | Task created. | | |
| 3 | Wait until the Branch Manager level fires, then the next timers. Open the task, tab **History**. | After the Branch Manager level, the history shows "Escalated" to the next person who exists. If nobody exists above, it shows "No manager found to escalate to". No error screen, the task does not get stuck. | | |
| 4 | Open the **Escalation board**, "Escalations that fired". | Only levels with a real person are listed. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), Branch Manager (bm.mumbai), System Administrator (admin), वेब पोर्टल |
| टेस्ट डेटा | डेमो डेटा में Mumbai ब्रांच के पास Regional Manager या Zonal Head नहीं है, इसलिए वे स्तर खाली हैं। टाइमर कोऑर्डिनेटर ने घटा दिए हैं। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Administrator: **एडमिन** > **ऑर्ग चार्ट** खोलें और देखें कि Mumbai में Regional Manager और Zonal Head नहीं हैं। | वे पद खाली हैं। | | |
| 2 | Mumbai के लिए प्लेसमेंट डालें और टास्क "देख लिया" न करें। | टास्क बनता है। | | |
| 3 | Branch Manager स्तर चलने तक और उसके अगले टाइमर तक रुकें। टास्क खोलें, टैब **इतिहास**। | Branch Manager स्तर के बाद इतिहास में अगले मौजूद व्यक्ति को "ऊपर भेजा गया" दिखता है। ऊपर कोई न हो तो "ऊपर भेजने के लिए कोई मैनेजर नहीं मिला" दिखता है। कोई एरर स्क्रीन नहीं, टास्क अटकता नहीं। | | |
| 4 | **एस्केलेशन बोर्ड** में "जो एस्केलेशन हुए" देखें। | सिर्फ़ वही स्तर दिखते हैं जिनमें असली व्यक्ति है। | | |

---

### UAT-M7-05 — Branch Manager reassigns a task (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Branch Manager (bm.mumbai), Marketing Executive (mkt.mumbai) as new owner, web portal |
| Test data | An open task currently with the Operations Executive. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Branch Manager: open **Escalations** > **Tasks**, choose "Team tasks", open the task and click **Reassign**. | The box "Reassign task" opens with a name search. | | |
| 2 | Search the Marketing Executive, add a reason and click **Give task**. | Message "Task reassigned." The Owner changes. | | |
| 3 | Open tab **History**. | "Reassigned" is listed with the old and new owner. The earlier history is still there. | | |
| 4 | Marketing Executive: open the notifications. | "Task reassigned to you" is there, and the task is in "My tasks" with the remaining time (the clock did not restart). | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Branch Manager (bm.mumbai), नए मालिक के तौर पर Marketing Executive (mkt.mumbai), वेब पोर्टल |
| टेस्ट डेटा | खुला टास्क जो अभी Operations Executive के पास है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | Branch Manager: **एस्केलेशन** > **टास्क** खोलें, "टीम के टास्क" चुनें, टास्क खोलकर **किसी और को दें** दबाएँ। | नाम खोजने वाला "टास्क किसी और को दें" बॉक्स खुलता है। | | |
| 2 | Marketing Executive को खोजें, वजह लिखें और **टास्क दें** दबाएँ। | "टास्क दूसरे को दे दिया गया।" संदेश आता है। "ज़िम्मेदार" बदल जाता है। | | |
| 3 | टैब **इतिहास** खोलें। | "दूसरे को दिया गया" पुराने और नए मालिक के साथ दिखता है। पहले का इतिहास बना रहता है। | | |
| 4 | Marketing Executive: सूचनाएँ खोलें। | "टास्क अब आपके पास है" है, और टास्क "मेरे टास्क" में बचे हुए समय के साथ है (टाइमर नए सिरे से शुरू नहीं हुआ)। | | |

---

### UAT-M7-06 — Pause and resume a task (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | Operations Executive (exec.mumbai), web portal |
| Test data | An open task with enough time left (more than 10 minutes). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open the task and click **Pause**. Leave the reason empty and confirm. | Not accepted; a reason is needed. | | |
| 2 | Choose a reason ("Why are you pausing?") and confirm. Note the "Time left". | Message "Clock paused." Status shows paused. The time left stops going down. | | |
| 3 | Wait 2 minutes, then click **Resume**. | Message "Clock resumed." The time left continues from where it stopped (not 2 minutes less). | | |
| 4 | Open tab **History**. | "Clock paused" and "Clock resumed" are listed with times. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | Operations Executive (exec.mumbai), वेब पोर्टल |
| टेस्ट डेटा | खुला टास्क जिसमें 10 मिनट से ज़्यादा समय बाकी हो। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | टास्क खोलकर **रोकें** दबाएँ। वजह खाली छोड़कर पक्का करें। | मंज़ूर नहीं होता; वजह ज़रूरी है। | | |
| 2 | "क्यों रोक रहे हैं?" में वजह चुनकर पक्का करें। "बाकी समय" नोट करें। | "टाइमर रुक गया।" संदेश आता है। स्थिति रुका हुआ दिखती है। बाकी समय घटना बंद हो जाता है। | | |
| 3 | 2 मिनट रुककर **फिर शुरू करें** दबाएँ। | "टाइमर फिर शुरू हुआ।" संदेश आता है। बाकी समय वहीं से आगे चलता है जहाँ रुका था (2 मिनट कम नहीं होता)। | | |
| 4 | टैब **इतिहास** खोलें। | "टाइमर रुका" और "टाइमर फिर शुरू" समय के साथ दिखते हैं। | | |
