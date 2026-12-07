# 04a - Hindi review notes for the native reviewer

Companion to `04-i18n-and-hindi-glossary.md` (source of truth, D-86 item 8). App Hindi was aligned to the glossary; `scripts/check-hindi-glossary.mjs` (run by `pnpm i18n:check`) now fails CI on banned variants and untranslated values. Please check the items below with a branch person.

## 1. Glossary decisions to confirm

- **Enquiry = इन्क्वायरी.** The glossary row 1 said "पूछताछ (इन्क्वायरी)" while rows 26-29 said इन्क्वायरी and the apps mixed पूछताछ, इन्क्वायरी and एन्क्वायरी. Row 1 is now इन्क्वायरी only; पूछताछ is banned. If branch staff prefer पूछताछ, flip row 1 and rows 26-29 and the `BANNED` rule together.
- **Sign in / out = लॉगिन / लॉगआउट** (rows 149-150). साइन इन, साइन आउट, "लॉग इन" and "लॉग आउट" are banned.
- **Branch = ब्रांच** (not शाखा), including ब्रांच मैनेजर, होम ब्रांच (was मुख्य शाखा) and ब्रांच रैंकिंग (was शाखा लीग तालिका).
- **Tasks = काम** (not टास्क). "काम" also means "work" and "business" in other strings (e.g. "काम बनने का प्रतिशत"); please check the dashboards and task screens do not read ambiguously.
- **Vehicle = गाड़ी** (not वाहन); "वाहन प्रकार" became "गाड़ी का प्रकार".
- **Rate = रेट** (not दर). Ratios now say "प्रतिशत" ("काम बनने का प्रतिशत", "सफलता का प्रतिशत"). The idiom "महीने-दर-महीने" is left alone.
- Also banned: उपयोगकर्ता (use यूज़र), प्रबंधक (मैनेजर), दलाल (ब्रोकर; "दलाल-सह-मालिक" became "ब्रोकर और मालिक दोनों", row 9), कार्यकारी (एक्ज़ीक्यूटिव), बेड़ा (own fleet, row 13), bare पोर्टल (use वेब पोर्टल).

## 2. Coined terms added as glossary rows 255-273 (section 3.9)

यूज़र, पासवर्ड, पासवर्ड भूल गए, रीसेट करें, लॉगिन बनाए रखें, क्या आप यहाँ हैं?, विवरण बदलें, पहले जैसा करें (undo), रिविज़न, वेब पोर्टल, एस्केलेशन बोर्ड, नौकरी छोड़ दी, यह दर्ज करें (mark as exited), गहराई से विश्लेषण (drill-down), अलर्ट, रुझान अलर्ट, इंटीग्रेशन मॉनिटर, डिवाइस, सेशन, सफलता का प्रतिशत.

Changed in the apps to match: "साइन इन रहें" became "लॉगिन बनाए रखें"; "छोड़ चुके के रूप में दर्ज करें" became "नौकरी छोड़ दी, यह दर्ज करें" (title: "{{name}} ने नौकरी छोड़ दी, यह दर्ज करें"); "ड्रिल-डाउन विश्लेषण" became "गहराई से विश्लेषण"; "सेटिंग पोर्टल की घंटी" became "सेटिंग वेब पोर्टल की घंटी".

Terms from the original list that are not in the Hindi files today, so no row was added: असिस्टेड कोटेशन, बायोमेट्रिक अनलॉक, लाल मामले, मैसेज लॉग, "वापस करें" as undo. Add rows before they are introduced. "बहुत ज़रूरी" (critical) already is glossary row 33.

## 3. Places where I was unsure

- "पहले जैसा करें" for Undo: chosen because "वापस करें" could be read as "return" and clashes with "कोटेशन वापस लें" (withdraw) and "वापस जाएँ" (back).
- "क्या आप यहाँ हैं?" (kept the existing यहाँ, not यहीं).
- "नौकरी छोड़ दी, यह दर्ज करें" is long for a button (about 25 characters); a shorter form such as "छोड़ गए" may fit better.
- API error "यह गाड़ी अपनी गाड़ियों में नहीं है" (own fleet) and "या इसे अपनी गाड़ी चिह्नित करें": "बेड़ा" is replaced, but the wording is awkward; suggest a native rewrite.
- ग्राहक and क्लाइंट are both allowed by row 12 and both are used. I did not force one.
- Sanskrit-leaning words still in the app and not in the glossary: आयात, पंक्ति, तालिका, कर्मचारी, सक्रिय / निष्क्रिय, अपवाद, वरिष्ठ, अनुरोध, संस्करण, अधिकार. Style rule 2 suggests plainer words; please say which to adopt and I will add rows and rules.
- संदेश and मैसेज are both used (row 208 allows both).
- `apps/api/src/i18n/hi/errors.json` "ROLE_IN_USE" now reads "यह रोल कुछ यूज़र को दिया गया है। पहले उनसे हटाएँ" (e2e test updated to match).

## 4. Approved or registered texts NOT changed (deviations from the glossary)

- **WhatsApp template bodies** (`apps/api/prisma/seed-data/wa-templates.ts`, generated from `docs/design/05-notification-catalog.md`, WA-01 to WA-33; wording is the Meta-approved text). The banned-variant rules find no hit in them. Words that differ from the glossary style, for the reviewer to weigh before the next template submission:
  - the authentication template says "वेरिफ़िकेशन कोड"; the glossary keeps "OTP" (rule 6);
  - "अनुरोध" in the approval-decision template;
  - "खुशखबरी" (selected notice), "लाल निशान वाले मामले" (daily report), "रिपोर्ट" spellings.
  - "क्लाइंट" is used (fine, row 12).
- **DLT SMS templates** in `apps/api/prisma/seed-s6.ts` (`const SMS`) are registered with DLT. They already use लॉगिन and रिक्वायरमेंट; no change.
- WhatsApp **flow and quick-reply texts** in `apps/api/src/i18n/hi/wa.json` and `seed-whatsapp.ts` were aligned (they are in-app text, not Meta-approved bodies); no banned term was present.

## 5. How the check works

`node scripts/check-hindi-glossary.mjs` parses the glossary tables (`--table` prints them as JSON), scans web `locales/hi`, API `i18n/hi`, mobile `app_hi.arb` and Hindi literals in `apps/api/prisma/seed-*.ts`, and fails on banned variants and on Hindi values equal to English or Latin-only (outside the brand, unit and code allow-list at the top of the script). Lines between `// glossary-check: off` and `// glossary-check: on` in seed files, and `wa-templates.ts`, are report-only.
