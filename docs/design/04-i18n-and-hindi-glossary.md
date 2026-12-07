# 04 - i18n Conventions and Hindi Glossary

Status: Draft v1. English and Hindi are both mandatory in every app. Hindi here means **natural spoken Hindi as brokers, owners and traffic staff actually say it**, in Devanagari, keeping the English loanwords people use daily (quote, rate, OTP, driver, vehicle number). The Hinglish column shows what people say aloud or type in WhatsApp in Roman script; it is used for search aliases and voice recognition hints, and never shown as the primary UI text unless noted.

Review rule: every Hindi string must be reviewed by an ATOL branch person (a native speaker who is a daily user), not only by a translator. Treat this glossary as the single source; new terms are added here first.

---

## 1. i18n key naming conventions

### 1.1 Libraries and files
| App | Library | Files |
|---|---|---|
| Web and Desktop | i18next + react-i18next | `packages/shared/locales/{en,hi}/<namespace>.json` |
| Flutter (3 apps) | `flutter_localizations` + ARB, `flutter gen-l10n` | `apps/mobile/lib/l10n/app_en.arb`, `app_hi.arb` |
| API (messages, notifications, emails) | Same JSON locale files plus template store | `packages/shared/locales`, templates per 05 |

The same key names are used in all three runtimes. A build script converts the shared JSON to ARB (dots become underscores in ARB: `quote.submit.title` becomes `quote_submit_title`). CI fails on: missing Hindi key, key in code not in en, unused key, different placeholder names between en and hi, hard-coded string found by lint.

### 1.2 Key format
`<module>.<screen-or-area>.<element>[.<variant>]`, lowercase, dot-separated, snake_case inside a segment, max 4 segments.

| Segment | Values | Example |
|---|---|---|
| module | `common`, `auth`, `enquiry`, `placement`, `quote`, `broker`, `fleet`, `rate`, `task`, `escalation`, `approval`, `risk`, `comm`, `email`, `whatsapp`, `ai`, `analytics`, `report`, `admin`, `help`, `notification`, `status`, `error`, `unit` | |
| area | Screen ID slug or shared area | `quote.form`, `placement.detail` |
| element | `title`, `label`, `placeholder`, `hint`, `button`, `empty`, `confirm`, `toast`, `tooltip`, `aria` | `quote.form.rate.label` |

Examples:
```
common.button.save                    = Save / सेव करें
common.button.confirm_yes_send        = Yes, send / हाँ, भेजें
quote.form.title                      = Your quotation / आपका कोटेशन
quote.form.rate.label                 = Rate per vehicle (₹) / हर गाड़ी का रेट (₹)
quote.form.rate.words_echo            = {{amount_words}} rupees / {{amount_words}} रुपये
quote.confirm.body                    = ₹{{rate}} for {{qty}} vehicle(s), {{from}} to {{to}}. Send? 
status.enquiry.rate_not_updated       = Rate not updated / रेट अपडेट नहीं
status.placement.partially_placed     = Partially placed / कुछ गाड़ियाँ तय
error.quote.deadline_passed           = Quote time is over. / कोटेशन का समय खत्म हो गया।
notification.requirement_posted.title = New requirement / नई रिक्वायरमेंट
unit.vehicle_count                    = ICU plural
```

### 1.3 Rules
1. **Keys describe meaning and place, not the English text.** Never `click_here`. Never use the English sentence as the key.
2. **One key per sentence.** No concatenating fragments (`"You have" + n + "tasks"`), because Hindi word order differs. Use variables inside the sentence.
3. **Variables:** `{{snake_case}}` in i18next JSON. In ARB, use `{snake_case}` placeholders with declared types. Same names in both languages. Variables are pre-formatted values (amount, date) except counts, which are passed raw for plurals.
4. **Plurals:** use i18next `_one` / `_other` suffixes (`_zero` optional) or ARB ICU `{count, plural, =0{...} one{...} other{...}}`. In Hindi, 0 and 1 are `one`, so "0 गाड़ी" and "1 गाड़ी" agree; the other form covers 2 and above.
   ```
   unit.vehicle_one   = {{count}} vehicle        | {{count}} गाड़ी
   unit.vehicle_other = {{count}} vehicles       | {{count}} गाड़ियाँ
   ```
5. **Gender and honorifics:** use neutral phrasing with "आप" (formal you). Avoid gendered verbs addressed to the user where possible ("भेजें", "चुनें", imperative forms are gender-neutral). Notification text about the user uses the imperative or noun forms.
6. **Do not translate** these: ATOL, OTP, WhatsApp, UPI, GST, PAN, PIN, RFQ (use "RFQ" with Hindi explanation on first use in help), vehicle numbers, IDs (EN-2081, PL-1042), units `ft`, `kg`, `MT` (Hindi MT = टन).
7. **IDs on screen** are always Latin and monospace-free (use tabular figures), e.g. `PL-1042`.
8. **Context for translators:** every key in `en` has a sibling `_context` comment in the source file (max 120 chars: where shown, who sees it, character limit). Push buttons are limited to 18 Hindi characters in the Partner app.
9. **Length budget:** Hindi is typically 20 to 40 percent longer. Design for it; do not truncate.
10. **Server-side messages** (errors, notifications, emails) are returned as RFC 7807 `{ type, title, status, code, detail, requestId, errors[] }`; `detail`/`errors[].message` is localised by `Accept-Language` and the user's preferred language; `code` is the stable key `err.<module>.<reason>` (for example `err.quote.deadline_passed`) that clients map to local strings. Never display raw `detail` text of 5xx errors to Partner users (show the `requestId` only).
11. **Template language selection:** the user's `preferred_language` (hi or en) is stored on the user or vendor and drives WhatsApp, SMS, push and email. Default Hindi for vendors, English for staff unless set.
12. **Fallback:** missing Hindi falls back to English with a logged warning in dev and CI failure in release builds; missing English never ships.
13. **Search:** vendor, city and route search matches Latin, Devanagari and Hinglish aliases (Bengaluru = Bangalore = बेंगलुरु = बंगलौर; Mumbai = Bombay = मुंबई).
14. **Speech:** voice input locale `hi-IN` or `en-IN`; number words normalised per section 2.4.

### 1.4 Error and status code namespaces
| Pattern | Meaning |
|---|---|
| `err.<module>.<reason>` | Business and validation errors |
| `status.<entity>.<status>` | Status labels (enquiry, placement, quote, vendor, fleet, message, timer) |
| `reason.<type>.<code>` | Reason codes from masters (cancel, fail, lost, blacklist, late_quote), also stored in the DB with `label_en`, `label_hi` |
| `notif.<event>.<channel>.<part>` | Notification text (see 05): part is `title`, `body`, `button.<n>` |
| `ai.<feature>.<part>` | AI UI strings |

---

## 2. Number, currency, date and time formats

### 2.1 Numbers and currency
- Locale for formatting: `en-IN` for English and `hi-IN-u-nu-latn` for Hindi (Hindi language, **Latin digits**, Indian grouping). Never Devanagari digits.
- Grouping: lakh and crore system. `12,50,000` not `1,250,000`.
- Currency: symbol `₹` prefix, no space, no decimals for rates and amounts by default: `₹1,25,000`. Paise shown only where a field allows (`₹1,25,000.50`). Negative `-₹5,000`.
- Compact (charts and KPI only): English `₹1.25 L`, `₹3.4 Cr`; Hindi `₹1.25 लाख`, `₹3.4 करोड़`. Full value in tooltips.
- Percent: `62.5%` with one decimal max; variance with sign `+20%` / `-8%`.
- Weight: `18 MT` / `18 टन`; kg `500 kg`. Length: `32 ft` (Hindi also `32 फ़ुट`; keep `32 ft` in vehicle names as users say "battis foot").
- Distance: `1,420 km` / `1,420 किमी`.
- Phone: display `98765 43210` (+91 implied); store E.164 `+919876543210`. Input masks 10 digits.
- Quantities: `2 vehicles` / `2 गाड़ियाँ`.

Code:
```ts
const inr = new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', maximumFractionDigits:0 });
inr.format(125000) // "₹1,25,000"
const num = (lang) => new Intl.NumberFormat(lang === 'hi' ? 'hi-IN-u-nu-latn' : 'en-IN');
```
```dart
NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0).format(125000); // ₹1,25,000
```

### 2.2 Dates
- Format `DD-MMM-YYYY`: `03-Dec-2026`. Month abbreviations stay in **Latin in both languages** (consistent with WhatsApp and forms); this is the product rule. Short form without year within the current year: `03-Dec`.
- ISO 8601 in API (`2026-12-03T10:45:00+05:30`); always store UTC, display in **IST** (Asia/Kolkata). Show the "IST" suffix only where deadlines cross people in other time zones (concept M04 uses "10:45 IST"); default no suffix.
- Day names: Mon, Tue... English; Hindi `सोम, मंगल, बुध, गुरु, शुक्र, शनि, रवि`.
- Relative: under 24 hours "8 min ago" / "8 मिनट पहले"; "Today / आज", "Tomorrow / कल", "Yesterday / कल" (Hindi uses the same word "कल" for both, so add context: "कल (कल की तारीख)" is confusing, so show the date: `04-Dec`). Rule: **in Hindi, never use "कल" alone; show "आज", "04-Dec" or "बीता कल / आने वाला कल"** in tooltips. Chips use "Today / आज" and "Tomorrow / अगला दिन" ("परसों" for the day after tomorrow).
- Week starts Monday. Financial year April to March is shown as `FY 2026-27` where used in reports.

### 2.3 Time
- 12-hour clock. English `10:45 am`, `6:00 pm`. Hindi `सुबह 10:45`, `दोपहर 1:30`, `शाम 6:00`, `रात 9:15`.
  - Hindi periods: 4:00 am to 11:59 am सुबह; 12:00 pm to 3:59 pm दोपहर; 4:00 pm to 7:59 pm शाम; 8:00 pm to 3:59 am रात.
- Durations: `18 min left` / `18 मिनट बाकी`, `2 h 10 min` / `2 घंटे 10 मिनट`, `Overdue 8 min` / `8 मिनट देर`.
- Time zone: IST fixed for operations. Server timers and escalations use branch working hours.

### 2.4 Numbers in words (rate echo) and speech
- The rate echo line writes amounts in words using the Indian system for the active language: `23,500` becomes "Twenty-three thousand five hundred rupees" and "तेईस हज़ार पाँच सौ रुपये". Large: `1,25,000` becomes "One lakh twenty-five thousand rupees" and "एक लाख पच्चीस हज़ार रुपये".
- Hindi numerals 1 to 100 are irregular; use a lookup table (`hi_number_words.ts`) for 0-99, then हज़ार, लाख, करोड़. Provide unit tests for 11, 19, 21, 29, 39, 49, 59, 69, 79, 89, 99 and 1,00,000.
- Speech normaliser accepts: "तेईस हज़ार पाँच सौ", "साढ़े तेईस हज़ार" (23,500), "सवा लाख" (1,25,000), "डेढ़ लाख" (1,50,000), "पैंतालीस हज़ार", "twenty three thousand five hundred", "23.5 k", "ढाई हज़ार" (2,500). Always shown back for confirmation.

---

## 3. Glossary

Column notes: **Hindi** is the UI text. **Hinglish** is how it is commonly said/typed in Roman script (aliases for search and AI prompts). "-" means the Hindi term and the Hinglish are the same, or no separate Hinglish form is common. Terms marked (*) are kept in English script in Hindi UI where users say them in English.

### 3.1 Core business terms
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 1 | Enquiry | इन्क्वायरी | enquiry, poochtaach |
| 2 | Requirement | रिक्वायरमेंट | requirement, requirement aayi |
| 3 | Placement | प्लेसमेंट (गाड़ी लगवाना) | placement, gaadi lagwana |
| 4 | Vehicle | गाड़ी | gaadi, vehicle |
| 5 | Rate | रेट | rate, bhaav |
| 6 | Quote / Quotation | कोटेशन | quote, quotation, rate bhejna |
| 7 | Broker | ब्रोकर / दलाल (UI: ब्रोकर) | broker |
| 8 | Lorry owner / Vehicle owner | गाड़ी मालिक | gaadi malik, owner |
| 9 | Broker-cum-owner | ब्रोकर और मालिक दोनों | broker-cum-owner |
| 10 | Vendor | वेंडर / पार्टी | vendor, party |
| 11 | Partner (broker or owner) | पार्टनर | partner |
| 12 | Client / Customer | क्लाइंट / ग्राहक | client, party, customer |
| 13 | Own fleet | अपनी गाड़ियाँ | apni gaadi, own fleet |
| 14 | Route | रूट | route, line |
| 15 | Origin | कहाँ से (लोडिंग स्थान) | from, origin |
| 16 | Destination | कहाँ तक (उतारने का स्थान) | to, destination |
| 17 | Return load / Return vehicle | वापसी का माल / रिटर्न गाड़ी | return load, return gaadi |
| 18 | Loading | लोडिंग | loading |
| 19 | Unloading | अनलोडिंग | unloading |
| 20 | Reporting time | गाड़ी रिपोर्ट करने का समय | reporting time |
| 21 | Material / Goods | माल | maal |
| 22 | Weight | वज़न | wajan, weight |
| 23 | Quantity | संख्या (कितनी गाड़ी) | quantity, qty |
| 24 | Deadline | आख़िरी समय | deadline, last time |
| 25 | Quote by (time) | कोटेशन भेजने का समय | quote by |
| 26 | Contract enquiry | कॉन्ट्रैक्ट इन्क्वायरी | contract |
| 27 | RFQ (large enquiry) | बड़ी इन्क्वायरी (RFQ) | RFQ, tender |
| 28 | Single enquiry | एक गाड़ी की इन्क्वायरी | single |
| 29 | Multiple-vehicle enquiry | कई गाड़ियों की इन्क्वायरी | multiple |
| 30 | Immediate | तुरंत | immediate, urgent |
| 31 | Priority | प्राथमिकता | priority |
| 32 | Urgent | ज़रूरी | urgent, jaruri |
| 33 | Critical | बहुत ज़रूरी | critical |
| 34 | Customer target rate | क्लाइंट का टारगेट रेट | target rate |
| 35 | Allocation | गाड़ी का आवंटन | allocation |
| 36 | Branch | ब्रांच | branch |
| 37 | Zone | ज़ोन | zone |
| 38 | Region | रीजन / क्षेत्र | region |
| 39 | Head office | हेड ऑफिस | head office, HO |
| 40 | Benchmark | मानक रेट / तुलना रेट | benchmark |
| 41 | Last placed rate | पिछला तय रेट | last rate |
| 42 | Average rate | औसत रेट | average |
| 43 | Month to date | इस महीने अब तक | MTD |
| 44 | Margin | मार्जिन | margin |
| 45 | Outstanding | बकाया | outstanding, baki |
| 46 | Freight | भाड़ा | bhada, freight |
| 47 | Advance | एडवांस | advance |

### 3.2 People and roles
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 48 | Managing Director (MD) | मैनेजिंग डायरेक्टर | MD sahab |
| 49 | Director | डायरेक्टर | director |
| 50 | Zonal Head | ज़ोनल हेड | zonal head |
| 51 | Regional Manager | रीजनल मैनेजर | RM |
| 52 | Branch Manager | ब्रांच मैनेजर | BM |
| 53 | Operations / Traffic executive | ऑपरेशन्स / ट्रैफिक एक्ज़ीक्यूटिव | traffic wala, traffic executive |
| 54 | Marketing executive | मार्केटिंग एक्ज़ीक्यूटिव | marketing wala |
| 55 | Administrator | एडमिन | admin |
| 56 | Driver | ड्राइवर | driver |
| 57 | Account owner | अकाउंट ओनर / खाता प्रभारी | account owner |
| 58 | Backup / Delegate | बैकअप / प्रतिनिधि | backup |
| 59 | Helpdesk | हेल्पडेस्क | helpdesk |

### 3.3 Vehicle types and attributes
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 60 | Container | कंटेनर | container |
| 61 | 20 ft container | 20 फ़ुट कंटेनर | bees foot |
| 62 | 32 ft container | 32 फ़ुट कंटेनर | battis foot |
| 63 | Single-axle | सिंगल एक्सल | single axle |
| 64 | Multi-axle | मल्टी एक्सल | multi axle |
| 65 | Open body truck | खुला ट्रक (ओपन बॉडी) | open body |
| 66 | Trailer | ट्रेलर | trailer |
| 67 | Tanker | टैंकर | tanker |
| 68 | Truck / Lorry | ट्रक / लॉरी | truck, lorry |
| 69 | Mini truck | छोटा ट्रक / मिनी ट्रक | tata ace, chhota hathi |
| 70 | Vehicle number | गाड़ी नंबर | gaadi number |
| 71 | Capacity | क्षमता (टन) | capacity |
| 72 | Length (ft) | लंबाई (फ़ुट) | length |
| 73 | Body type | बॉडी का प्रकार | body |
| 74 | Axle | एक्सल | axle |
| 75 | Registration certificate (RC) | आरसी (गाड़ी के कागज़) | RC |
| 76 | Licence | लाइसेंस | licence |
| 77 | Special requirement | खास ज़रूरत | special need |

### 3.4 Statuses
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 78 | Draft | ड्राफ्ट | draft |
| 79 | Scheduled | तय समय पर | scheduled |
| 80 | Posted | भेजा गया | posted |
| 81 | Quoting | कोटेशन आ रहे हैं | quoting |
| 82 | Paused | रुका हुआ | paused |
| 83 | Under evaluation | जाँच में | evaluation |
| 84 | Rate sent to client | रेट क्लाइंट को भेजा | rate sent |
| 85 | Rate not updated | रेट अपडेट नहीं हुआ | rate not updated |
| 86 | Converted | प्लेसमेंट बन गया | converted |
| 87 | Closed - lost | बंद - बिज़नेस नहीं मिला | lost |
| 88 | Closed - no response | बंद - जवाब नहीं आया | no response |
| 89 | Expired | समय खत्म | expired |
| 90 | Cancelled | रद्द | cancel |
| 91 | Quotes received | कोटेशन आ गए | quotes received |
| 92 | Broker selected | ब्रोकर चुना गया | selected |
| 93 | Partially placed | कुछ गाड़ियाँ तय | partial |
| 94 | Fully placed | सभी गाड़ियाँ तय | fully placed |
| 95 | Completed | पूरा हुआ | completed |
| 96 | Failed | असफल | failed, fail ho gaya |
| 97 | Pending | बाकी | pending |
| 98 | Confirmed | पक्का | confirmed |
| 99 | Escalated | ऊपर भेजा गया | escalated |
| 100 | Overdue | देर हो गई | overdue, late |
| 101 | Active | चालू | active |
| 102 | Inactive | बंद / निष्क्रिय (UI: बंद) | inactive |
| 103 | Suspended | कुछ समय के लिए रोका | suspended |
| 104 | Blacklisted | ब्लैकलिस्ट | blacklist |
| 105 | Pending approval | मंज़ूरी बाकी | pending approval |
| 106 | Available | खाली है | available, khali |
| 107 | On trip | सफ़र में | on trip |
| 108 | Under maintenance | मरम्मत में | maintenance |
| 109 | Not reachable | फोन नहीं लगा | not reachable |
| 110 | Declined | मना किया | declined |
| 111 | Not selected | नहीं चुना गया | not selected |
| 112 | Selected | चुना गया | selected |

### 3.5 Buttons and actions
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 113 | Submit quotation | कोटेशन भेजें | submit quote |
| 114 | Send | भेजें | send |
| 115 | Save | सेव करें | save |
| 116 | Save draft | ड्राफ्ट सेव करें | save draft |
| 117 | Post now | अभी भेजें | post now |
| 118 | Schedule | समय तय करें | schedule |
| 119 | Edit | बदलें | edit |
| 120 | Withdraw quote | कोटेशन वापस लें | withdraw |
| 121 | Cancel (an action) | रद्द करें | cancel |
| 122 | Go back | वापस जाएँ | back |
| 123 | Yes | हाँ | yes |
| 124 | No | नहीं | no |
| 125 | Confirm | पक्का करें | confirm |
| 126 | Accept | मंज़ूर करें | accept |
| 127 | Reject | मना करें | reject |
| 128 | Approve | मंज़ूरी दें | approve |
| 129 | Select broker | ब्रोकर चुनें | select |
| 130 | Call | कॉल करें | call |
| 131 | WhatsApp | WhatsApp | whatsapp |
| 132 | Call ATOL traffic | ATOL ट्रैफिक को कॉल करें | call traffic |
| 133 | Acknowledge | देख लिया / स्वीकार | acknowledge, ack |
| 134 | Reassign | किसी और को दें | reassign |
| 135 | Extend deadline | समय बढ़ाएँ | extend |
| 136 | Pause | रोकें | pause |
| 137 | Resume | फिर शुरू करें | resume |
| 138 | Close | बंद करें | close |
| 139 | Reopen | दोबारा खोलें | reopen |
| 140 | Copy previous | पिछली वाली कॉपी करें | copy previous |
| 141 | Search | खोजें | search |
| 142 | Filter | छाँटें (फ़िल्टर) | filter |
| 143 | Export | एक्सपोर्ट करें | export |
| 144 | Import Excel | एक्सेल से लाएँ | import excel |
| 145 | Retry | फिर कोशिश करें | retry |
| 146 | Next | आगे | next |
| 147 | Done | हो गया | done |
| 148 | Skip | छोड़ें | skip |
| 149 | Sign in | लॉगिन करें | login |
| 150 | Sign out | लॉगआउट करें | logout |
| 151 | Send OTP | OTP भेजें | send OTP |
| 152 | Resend OTP | OTP दोबारा भेजें | resend OTP |
| 153 | Speak | बोलिए | bol ke |
| 154 | Help | मदद | help |
| 155 | Add vehicle | गाड़ी जोड़ें | add vehicle |
| 156 | Add driver | ड्राइवर जोड़ें | add driver |
| 157 | Mark rate sent | रेट भेजा, यह दर्ज करें | rate sent |
| 158 | Convert to placement | प्लेसमेंट बनाएँ | convert |

### 3.6 Fields and screens
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 159 | Rate per vehicle (₹) | हर गाड़ी का रेट (₹) | rate per gaadi |
| 160 | Quantity offered | कितनी गाड़ी दे सकते हैं | qty offered |
| 161 | Availability | गाड़ी कब मिलेगी | availability |
| 162 | Available today | आज खाली | today available |
| 163 | Another date | दूसरी तारीख | another date |
| 164 | Remarks (optional) | टिप्पणी (ज़रूरी नहीं) | remarks |
| 165 | Mobile number | मोबाइल नंबर | mobile number |
| 166 | OTP | OTP | OTP |
| 167 | PIN code | पिन कोड | pin code |
| 168 | City | शहर | city |
| 169 | State | राज्य | state |
| 170 | Driver name | ड्राइवर का नाम | driver name |
| 171 | Driver mobile | ड्राइवर का मोबाइल | driver mobile |
| 172 | Requirements (tab) | रिक्वायरमेंट | requirements |
| 173 | My quotes (tab) | मेरे कोटेशन | my quotes |
| 174 | Placements (tab) | प्लेसमेंट | placements |
| 175 | Profile (tab) | प्रोफ़ाइल | profile |
| 176 | Tasks | काम | tasks, kaam |
| 177 | Inbox | इनबॉक्स | inbox |
| 178 | Language | भाषा | language |
| 179 | Settings | सेटिंग | settings |
| 180 | Announcements | घोषणाएँ | announcements |
| 181 | Notifications | सूचनाएँ | notifications |
| 182 | Approvals | मंज़ूरियाँ | approvals |
| 183 | Escalations | एस्केलेशन / ऊपर भेजे गए मामले | escalation |
| 184 | Reports | रिपोर्ट | reports |
| 185 | Analytics | विश्लेषण (एनालिटिक्स) | analytics |
| 186 | Dashboard | डैशबोर्ड | dashboard |
| 187 | Vendor finder | वेंडर खोजें | vendor finder |
| 188 | Rate history | रेट का इतिहास | rate history |
| 189 | Score | स्कोर | score |
| 190 | Leaderboard | रैंकिंग | leaderboard |
| 191 | Daily briefing | आज की ब्रीफिंग | briefing |
| 192 | Reason | कारण | reason |
| 193 | Audit log | ऑडिट लॉग / बदलाव का रिकॉर्ड | audit log |
| 194 | Attachment | अटैचमेंट / फ़ाइल | attachment |
| 195 | Customer / Party name | पार्टी का नाम | party name |

### 3.7 Time, timers, communication, risk
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 196 | Minutes left | मिनट बाकी | min left |
| 197 | Hours left | घंटे बाकी | hours left |
| 198 | Today | आज | aaj |
| 199 | Tomorrow | अगला दिन (कल) | kal |
| 200 | Timer / Clock | टाइमर | timer |
| 201 | Working hours | काम के घंटे | working hours |
| 202 | Holiday | छुट्टी | holiday |
| 203 | Reminder | याद दिलाना / रिमाइंडर | reminder |
| 204 | Delivered | पहुँच गया | delivered |
| 205 | Seen / Read | देख लिया | read, seen |
| 206 | Sent | भेज दिया | sent |
| 207 | Not sent | भेजा नहीं गया | not sent |
| 208 | Message | संदेश (मैसेज) | message |
| 209 | Template | टेम्पलेट | template |
| 210 | Email | ईमेल | email |
| 211 | SMS | SMS | sms |
| 212 | Push notification | पुश नोटिफिकेशन / ऐप सूचना | push |
| 213 | Voice note | वॉइस नोट | voice note |
| 214 | Reply | जवाब दें | reply |
| 215 | Draft reply | जवाब का ड्राफ्ट | draft reply |
| 216 | Promise | वादा | promise |
| 217 | Blacklist | ब्लैकलिस्ट | blacklist |
| 218 | Reinstate | दोबारा चालू करें | reinstate |
| 219 | Evidence | सबूत | evidence |
| 220 | Warning | चेतावनी | warning |
| 221 | Backed out (vendor) | ऐन वक्त पर मना किया | backed out, mukar gaya |
| 222 | No-show | गाड़ी नहीं आई | no show |
| 223 | Reliability | भरोसेमंद होना | reliability |
| 224 | Funnel | फ़नल | funnel |
| 225 | Conversion | बिज़नेस में बदलना (कन्वर्शन) | conversion |
| 226 | Lost business | खोया हुआ बिज़नेस | lost business |
| 227 | Trend | रुझान | trend |
| 228 | League table | ब्रांच रैंकिंग | league table |
| 229 | Heatmap | हीटमैप | heatmap |
| 230 | Sample size | कितने सौदों पर आधारित | sample size, n |
| 231 | Lakh | लाख | lakh |
| 232 | Crore | करोड़ | crore |

### 3.8 Standard messages and error phrases (short forms)
| # | English | Hindi | Hinglish |
|---|---|---|---|
| 233 | Sent successfully | भेज दिया गया | sent |
| 234 | Saved | सेव हो गया | saved |
| 235 | No internet | इंटरनेट नहीं है | no internet |
| 236 | Will send when network returns | नेटवर्क आने पर अपने आप जाएगा | - |
| 237 | Something went wrong. Try again. | कुछ गड़बड़ हो गई। फिर कोशिश करें। | - |
| 238 | Please enter the rate in numbers | रेट अंकों में लिखें | - |
| 239 | This field is required | यह भरना ज़रूरी है | - |
| 240 | OTP is not correct | OTP सही नहीं है | - |
| 241 | OTP expired. Get a new OTP. | OTP की अवधि खत्म। नया OTP मँगाएँ। | - |
| 242 | Mobile number must be 10 digits | मोबाइल नंबर 10 अंकों का होना चाहिए | - |
| 243 | Quote time is over | कोटेशन का समय खत्म हो गया | - |
| 244 | This requirement is closed | यह रिक्वायरमेंट बंद हो चुकी है | - |
| 245 | This vehicle is blacklisted | यह गाड़ी ब्लैकलिस्ट है | - |
| 246 | Changed by another user. Refresh. | किसी और ने बदल दिया है। पेज रीफ्रेश करें। | - |
| 247 | You do not have permission | आपको इसकी अनुमति नहीं है | - |
| 248 | Are you sure? | क्या आप पक्का करना चाहते हैं? | - |
| 249 | Your session has ended | आपका लॉगिन खत्म हो गया | - |
| 250 | Call helpdesk | हेल्पडेस्क को कॉल करें | - |
| 251 | No results found | कुछ नहीं मिला | - |
| 252 | Rate looks very high/low. Is it correct? | रेट बहुत ज़्यादा/कम लग रहा है। क्या यह सही है? | - |
| 253 | Vehicle number and driver mobile are needed | गाड़ी नंबर और ड्राइवर का मोबाइल ज़रूरी है | - |
| 254 | You will not receive new requirements | आपको नई रिक्वायरमेंट नहीं मिलेंगी | - |

### 3.9 Added terms (D-86 alignment)
Terms the apps already needed that had no row. Everything in this table is for native-reviewer sign-off (see `04a-hindi-review-notes.md`).

| # | English | Hindi | Hinglish |
|---|---|---|---|
| 255 | User (system user) | यूज़र | user |
| 256 | Password | पासवर्ड | password |
| 257 | Forgot password | पासवर्ड भूल गए | forgot password |
| 258 | Reset (password, setting, device) | रीसेट करें | reset |
| 259 | Stay signed in | लॉगिन बनाए रखें | stay logged in |
| 260 | Are you still there? (idle warning) | क्या आप यहाँ हैं? | still there |
| 261 | Edit details | विवरण बदलें | edit details |
| 262 | Undo | पहले जैसा करें | undo |
| 263 | Revision (of a quotation) | रिविज़न | revision |
| 264 | Web portal | वेब पोर्टल | portal |
| 265 | Escalation board | एस्केलेशन बोर्ड | escalation board |
| 266 | Mark as exited (employee left) | नौकरी छोड़ दी, यह दर्ज करें | mark exited |
| 267 | Drill-down | गहराई से विश्लेषण | drill down |
| 268 | Alert | अलर्ट | alert |
| 269 | Trend alert | रुझान अलर्ट | trend alert |
| 270 | Integration monitor | इंटीग्रेशन मॉनिटर | integration monitor |
| 271 | Device | डिवाइस | device |
| 272 | Session | सेशन | session |
| 273 | Success rate (percent) | सफलता का प्रतिशत | success rate |

Banned variants (enforced by `scripts/check-hindi-glossary.mjs`, wired into `pnpm i18n:check`): साइन इन / साइन आउट / लॉग इन (use लॉगिन, लॉगआउट), शाखा (ब्रांच), पूछताछ / एन्क्वायरी (इन्क्वायरी), टास्क (काम), उपयोगकर्ता (यूज़र), वाहन (गाड़ी), दर (रेट), प्रबंधक (मैनेजर), बेड़ा (अपनी गाड़ियाँ), लीग तालिका (रैंकिंग), कार्यकारी (एक्ज़ीक्यूटिव).

Total: **273 terms and phrases.**

---

## 4. Style rules for Hindi copy
1. Use "आप" forms and imperative verbs ("भेजें", "चुनें"). No "तुम".
2. Prefer the word people say: कोटेशन, रेट, गाड़ी, ड्राइवर, ब्रोकर, मालिक, ऑफिस, फ़ोन. Avoid pure Sanskrit forms (प्रस्ताव, वाहन चालक, दर, प्रेषित).
3. Chandrabindu and nukta: write `ऑ`, `ज़`, `फ़` where it affects reading (ऑफिस, ज़रूरी). Do not over-use nukta in common words (फोन and फ़ोन both fine; pick फ़ोन in UI).
4. Punctuation: Devanagari danda `।` ends Hindi sentences; no full stop `.` in Hindi UI text; keep `?` for questions.
5. Numbers Latin; units in Hindi words where they exist (मिनट, घंटे, टन); keep `ft`, `kg`, `km` Latin in compact table cells.
6. No transliterated idioms from English that sound wrong (not "आपका कोटेशन सफलतापूर्वक सबमिट किया गया"; say "कोटेशन भेज दिया गया").
7. Place names: standard Devanagari spelling with aliases (मुंबई, बेंगलुरु, दिल्ली, पुणे, अहमदाबाद, नाशिक, चेन्नई, कोलकाता, जयपुर, लखनऊ, हैदराबाद, सूरत, नागपुर, इंदौर, भोपाल, लुधियाना). Store both names on the Location master (`name_en`, `name_hi`).
8. Honest tone for errors and warnings; no exclamation marks except in success messages sparingly.
9. Test every string at the real maximum length in a 360 dp wide screen.

## 5. Governance
- Glossary owner: Design lead plus one ATOL branch reviewer. Changes via PR to this file; locale JSON follows.
- New domain term process: add to this file with English, Hindi, Hinglish; get reviewer sign-off; then add the key.
- Voice and AI prompts (06) load Hinglish aliases from this glossary as hints, e.g. "bhaav", "battis foot", "gaadi".
