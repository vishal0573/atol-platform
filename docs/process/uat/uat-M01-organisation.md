# UAT M01 - Organisation, hierarchy and zones / संगठन, हाइरार्की और ज़ोन

This file covers the company structure: zones, regions, branches, employees, reporting lines, levels, holidays and leave delegates. For test logins and how to record results, see [README](README.md).

इस फ़ाइल में कंपनी का ढाँचा है: ज़ोन, रीजन, ब्रांच, कर्मचारी, रिपोर्टिंग लाइन, स्तर, छुट्टियाँ और छुट्टी के प्रतिनिधि। लॉगिन और रिज़ल्ट लिखने का तरीका [README](README.md) में है।

| ID | Title | Priority | Status |
|---|---|---|---|
| UAT-M1-01 | Create zone, region and branch | P1 | Ready |
| UAT-M1-02 | Add employee under a Branch Manager | P1 | Ready |
| UAT-M1-03 | Switched-off level is skipped in escalation | P1 | Ready (coordinator prepares a task) |
| UAT-M1-04 | Reporting loop is rejected | P1 | Ready |
| UAT-M1-05 | Leave delegate for a date range | P2 | Ready |
| UAT-M1-06 | Branch with employees cannot be closed | P2 | Ready |

Menu path for all steps: **Administration** (एडमिन) in the left menu. The sub-items are Org chart, Zones regions branches, Employees, Levels and designations, Holidays.

---

### UAT-M1-01 — Create zone, region and branch (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, web portal |
| Test data | Use new names: zone code UATZ, region code UATR, branch code UATB (name "UAT Branch"). Existing for comparison: West zone, Mumbai Region, Mumbai and Pune branches. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Sign in as the Administrator. Open Administration > Zones, regions, branches. Stay on the Zones tab. | The list of zones (East, North, South, West) is shown. | | |
| 2 | Click "Add zone". Enter name "UAT Zone", code UATZ. Save. | "Saved." appears. UAT Zone is in the list as Active. | | |
| 3 | Open the Regions tab. Click "Add region". Enter name "UAT Region", code UATR, choose zone UAT Zone. Save. | Region is saved under UAT Zone. | | |
| 4 | Open the Branches tab. Click "Add branch". Enter name "UAT Branch", code UATB, choose region UAT Region, city Pune, an address and one phone number. Save. | Branch is saved. The zone is filled in from the region ("The zone comes from the region"). | | |
| 5 | Open Administration > Org chart. Choose "By area". | UAT Zone > UAT Region > UAT Branch appears at the right place. A branch with no manager shows "Vacant". | | |
| 6 | Try to add another zone with the same code UATZ. | The save is refused with a "This already exists." type message. The code cannot be changed after saving. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल |
| टेस्ट डेटा | नए नाम इस्तेमाल करें: ज़ोन कोड UATZ, रीजन कोड UATR, ब्रांच कोड UATB (नाम "UAT Branch")। तुलना के लिए पहले से मौजूद: West ज़ोन, Mumbai Region, Mumbai और Pune ब्रांच। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से लॉगिन करें। एडमिन > ज़ोन, रीजन, ब्रांच खोलें। "ज़ोन" टैब पर रहें। | ज़ोन की सूची (East, North, South, West) दिखती है। | | |
| 2 | "ज़ोन जोड़ें" दबाएँ। नाम "UAT Zone", कोड UATZ लिखें। सेव करें। | "सेव हो गया।" दिखता है। UAT Zone सूची में "चालू" दिखता है। | | |
| 3 | "रीजन" टैब खोलें। "रीजन जोड़ें" दबाएँ। नाम "UAT Region", कोड UATR लिखें, ज़ोन UAT Zone चुनें। सेव करें। | रीजन UAT Zone के नीचे सेव हो जाता है। | | |
| 4 | "ब्रांच" टैब खोलें। "ब्रांच जोड़ें" दबाएँ। नाम "UAT Branch", कोड UATB लिखें, रीजन UAT Region चुनें, शहर Pune, पता और एक फ़ोन नंबर भरें। सेव करें। | ब्रांच सेव हो जाती है। ज़ोन रीजन से अपने-आप भर जाता है ("ज़ोन रीजन से अपने-आप तय होता है")। | | |
| 5 | एडमिन > ऑर्ग चार्ट खोलें। "क्षेत्र के अनुसार" चुनें। | UAT Zone > UAT Region > UAT Branch सही जगह दिखता है। जिस ब्रांच में मैनेजर नहीं है वहाँ "खाली पद" दिखता है। | | |
| 6 | वही कोड UATZ डालकर एक और ज़ोन जोड़कर देखें। | सेव नहीं होता, "यह पहले से मौजूद है।" जैसा संदेश आता है। सेव के बाद कोड बदला नहीं जा सकता। | | |

---

### UAT-M1-02 — Add employee under a Branch Manager (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, then Branch Manager (Mumbai), web portal |
| Test data | New employee "UAT Executive" with a new mobile number and an email of your choice. Branch Mumbai. Reporting manager: Mumbai Branch Manager (bm.mumbai@atol.local). |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As Administrator open Administration > Employees. Click "Add employee". | The employee form opens with tabs Details and Branches. | | |
| 2 | Fill name, mobile number, email. Choose vertical Operations, then a designation (for example Operations Executive). Leave the employee code empty. | After choosing the vertical, the designation list opens. The level is taken from the designation. | | |
| 3 | In "Branches" choose Mumbai and mark it as the main branch. In "Reporting manager" choose the Mumbai Branch Manager. Save. | "Saved." appears. A code is created automatically. | | |
| 4 | Search the new name in the Employees list. | The employee is listed as Active with the right branch and manager. | | |
| 5 | Sign out. Sign in as the Mumbai Branch Manager. Open Administration > Employees (or Org chart "By reporting line"). | The new employee is visible under this Branch Manager. | | |
| 6 | Sign in as the Delhi branch user (if available) or ask the coordinator to check with a Delhi login: search the same name. | The Mumbai employee is not visible outside the Mumbai scope. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, फिर ब्रांच मैनेजर (Mumbai), वेब पोर्टल |
| टेस्ट डेटा | नया कर्मचारी "UAT Executive", नया मोबाइल नंबर और अपनी पसंद का ईमेल। ब्रांच Mumbai। रिपोर्टिंग मैनेजर: Mumbai ब्रांच मैनेजर (bm.mumbai@atol.local)। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से एडमिन > कर्मचारी खोलें। "कर्मचारी जोड़ें" दबाएँ। | कर्मचारी का फ़ॉर्म खुलता है, "जानकारी" और "ब्रांच" टैब के साथ। | | |
| 2 | नाम, मोबाइल नंबर, ईमेल भरें। वर्टिकल "ऑपरेशंस" चुनें, फिर पद चुनें (जैसे Operations Executive)। कर्मचारी कोड खाली छोड़ें। | वर्टिकल चुनने के बाद ही पद की सूची खुलती है। स्तर पद से तय होता है। | | |
| 3 | "ब्रांच" में Mumbai चुनें और उसे मुख्य ब्रांच बनाएँ। "रिपोर्टिंग मैनेजर" में Mumbai ब्रांच मैनेजर चुनें। सेव करें। | "सेव हो गया।" दिखता है। कोड अपने-आप बन जाता है। | | |
| 4 | कर्मचारी की सूची में नया नाम खोजें। | कर्मचारी "चालू" दिखता है, सही ब्रांच और मैनेजर के साथ। | | |
| 5 | लॉग आउट करें। Mumbai ब्रांच मैनेजर से लॉगिन करें। एडमिन > कर्मचारी (या ऑर्ग चार्ट "रिपोर्टिंग के अनुसार") खोलें। | नया कर्मचारी इसी ब्रांच मैनेजर के नीचे दिखता है। | | |
| 6 | Delhi ब्रांच के यूज़र से (या कोऑर्डिनेटर के Delhi लॉगिन से) वही नाम खोजें। | Mumbai का कर्मचारी Mumbai के दायरे के बाहर नहीं दिखता। | | |

---

### UAT-M1-03 — Switched-off level is skipped in escalation (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, web portal; Branch Manager to check |
| Test data | Coordinator to prepare: a Zonal Operational Head user above the Mumbai Regional Manager (none is in the demo data), and a task for the Mumbai executive that is left unacknowledged (e.g. PLC-DEMO-001 task). If any employee holds the level to be switched off, they must first be moved to another level. Do this on a test copy of data, not on live data. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | As Administrator open Administration > Levels and designations. Find "Levels per vertical" for Operations. | A grid shows each level with an On / Off switch per vertical. Levels 1 and 2 cannot be switched off. | | |
| 2 | Switch Zonal Operational Head (level 6) to "Off" for Operations. Save. | If people still hold that level, the screen lists them and asks to re-point them first. Once none are left, the change saves ("Saved."). | | |
| 3 | Open Administration > Org chart > "By reporting line". | The switched-off level no longer appears as a step in the chain. | | |
| 4 | Let a task for the Mumbai executive go past its acknowledgement time (the coordinator starts it earlier and waits). | An escalation is raised. | | |
| 5 | Open Escalations > Escalation board and look at "Escalations that fired". | The escalation goes to the next active superior above the executive. It is never sent to the switched-off Zonal Head level. Each step shows who it was sent to. | | |
| 6 | Switch the level back On and save. | The level returns to the chain. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल; जाँच के लिए ब्रांच मैनेजर |
| टेस्ट डेटा | कोऑर्डिनेटर तैयार करें: Mumbai रीजनल मैनेजर के ऊपर एक ज़ोनल ऑपरेशनल हेड यूज़र (डेमो डेटा में नहीं है), और Mumbai executive के लिए एक टास्क जिसे देखा न जाए (जैसे PLC-DEMO-001 का टास्क)। जिस स्तर को बंद करना है उस पर कोई कर्मचारी हो तो पहले उसे दूसरे स्तर पर ले जाएँ। यह टेस्ट डेटा पर करें, असली डेटा पर नहीं। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन से एडमिन > स्तर और पद खोलें। ऑपरेशंस के लिए "हर वर्टिकल के स्तर" देखें। | हर स्तर के लिए हर वर्टिकल में "चालू / बंद" स्विच वाली सारणी दिखती है। स्तर 1 और 2 बंद नहीं हो सकते। | | |
| 2 | ऑपरेशंस के लिए ज़ोनल ऑपरेशनल हेड (स्तर 6) को "बंद" करें। सेव करें। | अगर उस स्तर पर लोग हैं तो स्क्रीन उनके नाम दिखाकर पहले उन्हें बदलने को कहती है। कोई न बचे तब बदलाव सेव होता है ("सेव हो गया।")। | | |
| 3 | एडमिन > ऑर्ग चार्ट > "रिपोर्टिंग के अनुसार" खोलें। | बंद किया हुआ स्तर चेन में अब नहीं दिखता। | | |
| 4 | Mumbai executive के टास्क को देखने के समय से आगे निकल जाने दें (कोऑर्डिनेटर पहले से शुरू करके इंतज़ार करें)। | एस्केलेशन हो जाता है। | | |
| 5 | एस्केलेशन > एस्केलेशन बोर्ड खोलें और "जो एस्केलेशन हुए" देखें। | एस्केलेशन executive के ऊपर के अगले चालू अधिकारी को जाता है। बंद किए हुए ज़ोनल हेड स्तर को कभी नहीं जाता। हर स्टेप में "किसे भेजा" दिखता है। | | |
| 6 | स्तर को फिर "चालू" करके सेव करें। | स्तर चेन में वापस आ जाता है। | | |

---

### UAT-M1-04 — Reporting loop is rejected (P1)

| | |
|---|---|
| Priority | P1 |
| Role and app | System Administrator, web portal |
| Test data | Two test employees A and B, where B reports to A. Create them first (see UAT-M1-02) or ask the coordinator. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Employees. Open employee A for editing. | A's details are shown. | | |
| 2 | In "Reporting manager" choose B (who reports to A). Save. | The save is refused. | | |
| 3 | Read the message. | A clear message says this reporting line would loop back to the same person and asks to choose another manager. | | |
| 4 | Switch the language to Hindi (top bar) and repeat steps 1 and 2. | The same message appears in Hindi. | | |
| 5 | Open A again. | A's manager has not changed. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P1 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल |
| टेस्ट डेटा | दो टेस्ट कर्मचारी A और B, जहाँ B की रिपोर्टिंग A को है। पहले बना लें (UAT-M1-02 देखें) या कोऑर्डिनेटर से कहें। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > कर्मचारी खोलें। कर्मचारी A को बदलने के लिए खोलें। | A की जानकारी दिखती है। | | |
| 2 | "रिपोर्टिंग मैनेजर" में B चुनें (जो A को रिपोर्ट करता है)। सेव करें। | सेव नहीं होता। | | |
| 3 | संदेश पढ़ें। | साफ़ संदेश आता है कि इस रिपोर्टिंग से बात घूमकर उसी व्यक्ति तक आ जाएगी, कोई और मैनेजर चुनें। | | |
| 4 | ऊपर की पट्टी में भाषा "English" से "हिन्दी" करें और स्टेप 1 और 2 दोहराएँ। | वही संदेश हिन्दी में आता है। | | |
| 5 | A को दोबारा खोलें। | A का मैनेजर वैसा ही है, बदला नहीं। | | |

---

### UAT-M1-05 — Leave delegate for a date range (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | System Administrator or Branch Manager (to set); the delegate user (to check), web portal |
| Test data | Mumbai Branch Manager as the person on leave; the Mumbai Operations Executive (exec.mumbai@atol.local) as the delegate. Pick a start date that is already today and an end date tomorrow; coordinator can also set a range that ended yesterday. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Employees, open the Branch Manager, tab "Leave delegates". Click "Add delegate". Choose the delegate, the dates and a reason. Save. | The delegate is listed with the dates. The delegate must work in one of this person's branches. | | |
| 2 | Open the same Branch Manager's page. | A note says a leave delegate is active now, and the status shows "On leave". | | |
| 3 | Sign in as the delegate. Open "My profile" from the account menu. | It says "You cover for <name> until <date>". | | |
| 4 | After the end date has passed (or with a range that has already ended), open the profile again. | The cover note is gone and "No delegate right now" is shown. Tasks go to the manager again. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर या ब्रांच मैनेजर (तय करने के लिए); प्रतिनिधि यूज़र (जाँच के लिए), वेब पोर्टल |
| टेस्ट डेटा | छुट्टी पर जाने वाले: Mumbai ब्रांच मैनेजर; प्रतिनिधि: Mumbai ऑपरेशंस executive (exec.mumbai@atol.local)। शुरू की तारीख़ आज और आख़िरी तारीख़ आने वाला दिन रखें; कोऑर्डिनेटर एक ऐसी रेंज भी बना सकता है जो बीते दिन खत्म हुई हो। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > कर्मचारी में ब्रांच मैनेजर खोलें, टैब "छुट्टी के प्रतिनिधि"। "प्रतिनिधि जोड़ें" दबाएँ। प्रतिनिधि, तारीखें और कारण भरें। सेव करें। | प्रतिनिधि तारीखों के साथ सूची में दिखता है। प्रतिनिधि उसी व्यक्ति की किसी ब्रांच में काम करता होना चाहिए। | | |
| 2 | उसी ब्रांच मैनेजर का पेज खोलें। | नोट दिखता है "अभी इनका छुट्टी का प्रतिनिधि चालू है" और स्थिति "छुट्टी पर" है। | | |
| 3 | प्रतिनिधि से लॉगिन करें। अकाउंट मेन्यू से "मेरी प्रोफ़ाइल" खोलें। | "<तारीख़> तक आप <नाम> की जगह काम देख रहे हैं" दिखता है। | | |
| 4 | आख़िरी तारीख़ निकल जाने के बाद (या पहले से खत्म रेंज के साथ) प्रोफ़ाइल दोबारा खोलें। | कवर का नोट हट जाता है और "अभी कोई प्रतिनिधि नहीं" दिखता है। काम फिर से मैनेजर को मिलता है। | | |

---

### UAT-M1-06 — Branch with employees cannot be closed (P2)

| | |
|---|---|
| Priority | P2 |
| Role and app | System Administrator, web portal |
| Test data | Pune branch (has employees) or Mumbai branch. Do not delete anything: ATOL never deletes a branch, it can only be deactivated. |
| Status | Ready |

| # | Step | Expected result | Pass / Fail | Notes |
|---|---|---|---|---|
| 1 | Open Administration > Zones, regions, branches > Branches tab. Find a branch that has active employees (Mumbai). | The branch is listed as Active. | | |
| 2 | Click "Deactivate" on that branch and confirm "Yes". | The branch is not deactivated. | | |
| 3 | Read the message. | "This branch still has active employees. Move them to another branch first." is shown. | | |
| 4 | Switch to Hindi and repeat steps 2 and 3. | The same reason appears in Hindi. The branch stays Active. | | |

**हिन्दी**

| | |
|---|---|
| प्राथमिकता | P2 |
| भूमिका और ऐप | सिस्टम एडमिनिस्ट्रेटर, वेब पोर्टल |
| टेस्ट डेटा | Pune ब्रांच (जिसमें कर्मचारी हैं) या Mumbai ब्रांच। कुछ भी डिलीट न करें: ATOL में ब्रांच डिलीट नहीं होती, सिर्फ़ बंद की जा सकती है। |
| स्थिति | तैयार |

| # | स्टेप | अपेक्षित नतीजा | पास / फ़ेल | टिप्पणी |
|---|---|---|---|---|
| 1 | एडमिन > ज़ोन, रीजन, ब्रांच > "ब्रांच" टैब खोलें। ऐसी ब्रांच खोजें जिसमें चालू कर्मचारी हैं (Mumbai)। | ब्रांच "चालू" दिखती है। | | |
| 2 | उस ब्रांच पर "बंद करें" दबाएँ और "हाँ" से पक्का करें। | ब्रांच बंद नहीं होती। | | |
| 3 | संदेश पढ़ें। | "इस ब्रांच में अभी कर्मचारी हैं। पहले उन्हें किसी दूसरी ब्रांच में ले जाएँ।" दिखता है। | | |
| 4 | हिन्दी में बदलकर स्टेप 2 और 3 दोहराएँ। | वही कारण हिन्दी में दिखता है। ब्रांच "चालू" ही रहती है। | | |
