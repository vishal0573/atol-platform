# 10 - Forms and Validation

Status: Draft v1. Field-level validation rules for every major form (enquiry, placement, quote, vendor, employee, route, login and OTP, email reply), Indian formats (mobile, GSTIN, PAN, vehicle registration, PIN, rupee amounts), inline versus on-submit behaviour, English and Hindi messages, server-error mapping, double-submit prevention and draft autosave.

Rules in one place, three runtimes: the **same rule definitions** run on web (`zod` schemas in `packages/shared/validation`), the API (the same schemas wrapped by `class-validator` DTOs or a zod pipe; **the server is the authority**) and Flutter (`form_builder_validators` with rule ids generated from the same JSON). Messages come from i18n keys `val.*` (04), never hard-coded.

Proven packages (no hand-rolled parsers; see `docs/architecture/08-package-catalog.md`): `zod`, `libphonenumber-js` / `phone_numbers_parser` (mobile), a maintained GSTIN validator package for the checksum, `dayjs` / `intl` (dates), `ProForm` + `StepsForm` (web), `flutter_form_builder` + `form_builder_validators` (mobile), `pinput` (OTP), `@ant-design/pro-components` field components.

---

## 1. Interaction rules

### 1.1 When validation runs
| Event | Behaviour |
|---|---|
| Typing | **No errors while typing** the first time (no red flash); only formatting aids (grouping, auto-spacing, uppercase). Exception: hard limits (length, digits only) are enforced by the input mask, not by an error |
| Blur (leaving the field) | Validate that field; show the error if invalid ("touched") |
| After touched | Re-validate on every change so the error disappears as soon as it is fixed |
| Dependent fields | Re-validate when the other field changes (for example loading time when the date changes; destination when origin changes) |
| Submit | Validate the whole form; show all errors; **focus and scroll to the first error**; show an error summary on long forms (web `Alert` listing fields as links; mobile a snackbar "3 fields need a fix" plus focus) |
| Async checks (duplicates, blacklist, mobile already exists) | On blur with 500 ms debounce; spinner in the field suffix; result as inline hint or error; never blocks typing; **always rechecked on the server** at submit |
| Server response | Map errors to fields (section 6); preserve all input |
| Step forms | Validate the current step on "Next" (errors on that step only); the review step shows a full summary; final submit revalidates everything |

### 1.2 Display
- Error text under the field, red `#C62F2F` with an alert icon and red border (icon, colour and text, per 01 1.3); helper text in grey when valid.
- Messages are short, say what to do, and give an example where useful (01 section 1.9). Same message in English or Hindi per the user's language (section 7).
- Required fields: labelled by the **word** "(required)" / "(ज़रूरी)" next to optional ones marked "(optional)" / "(ज़रूरी नहीं)" rather than asterisks alone, because asterisks are not reliable for low-literacy users. Mark the minority: if most fields are required, mark the optional ones.
- Disabled submit buttons are **avoided** (users do not know why); instead the button stays enabled and submit shows the errors. Exception: during submitting and when offline on web.
- Success states on fields (green tick) only for async-checked fields (for example "Mobile available").
- Never clear the form on error. Never lose typed text on navigation (see drafts, section 9).
- Numeric keypad types on mobile: `TextInputType.number` (rate, qty, weight, PIN), `phone` (mobile), `emailAddress`; web `inputMode` equivalents and `autocomplete` hints (`tel`, `email`, `one-time-code`).

### 1.3 Formatting aids (input masks)
| Field | Aid |
|---|---|
| Rate and amounts | Live Indian grouping (`23500` shows `23,500`), `₹` prefix fixed, words echo line under the field (04 section 2.4), numbers only |
| Mobile | Digits only, max 10, display `98765 43210`; paste strips `+91`, `0`, spaces and dashes |
| Vehicle number | Uppercase, strip spaces and dashes on paste, auto-space for display (`MH 04 AB 1234`) |
| GSTIN and PAN | Uppercase, no spaces |
| PIN | Digits only, max 6; on 6 digits, auto-fill city, district and state (editable) |
| Dates | Pickers (no free typing on mobile); web allows typing `DD-MMM-YYYY` with parsing |
| IDs (EN-2081, PL-1042) | Uppercase, read-only |

---

## 2. Indian format rules (shared validators)

All validators live in `packages/shared/validation/in-formats.ts`, with unit tests (valid and invalid fixtures).

| Format | Normalise before checking | Rule | Examples valid | Examples invalid |
|---|---|---|---|---|
| **Mobile (India)** | Remove spaces, dashes, brackets; strip leading `+91`, `91` (if 12 digits) or `0` (if 11 digits) | Exactly 10 digits, first digit 6, 7, 8 or 9. Validated and parsed with `libphonenumber-js` (`IN`); store E.164 `+919876543210`. Landline fields (branch phones) allow STD code + number (`022 2345 6789`) | `9876543210`, `+91 98765 43210`, `098765-43210` | `1234567890`, `98765`, `5876543210`, `98765 4321x` |
| **GSTIN** | Uppercase, trim | 15 characters: 2-digit state code (01 to 38 valid) + 10-character PAN + 1 entity number (1-9 or A-Z) + `Z` + 1 checksum character. Regex `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$`, then **checksum via the GSTIN package** (not hand-written). The PAN inside must match the PAN field if both are given | `27AAAAA0000A1Z5` (shape) | `27AAAAA0000A1Z` (14 chars), `99AAAAA0000A1Z5` (bad state), wrong checksum |
| **PAN** | Uppercase, trim | `^[A-Z]{5}[0-9]{4}[A-Z]$`; 4th letter one of `P C H F A B L J G T` (entity type); warn if type does not match vendor type | `ABCPK1234F` | `ABCDE12345`, `abcpk1234f` (normalised), `ABCXK1234F` (bad 4th letter) |
| **Vehicle registration** | Uppercase, remove spaces and dashes | Standard: `^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$` with a **valid state/UT code** (MH, DL, KA, TN, GJ, RJ, UP, ...); BH series: `^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$`; temporary and trade plates not accepted in v1. Warn (not block) if the state is unusual for the vendor's base | `MH04AB1234`, `DL1CAB1234`, `22BH1234AA` | `MH04AB12`, `XX01AB1234`, `MH 04 AB 12345` |
| **PIN code** | Digits only | `^[1-9][0-9]{5}$`; looked up in the PIN master (city, district, state auto-fill). Unknown but well-formed PIN: accepted with "PIN not found, please choose city" (so new PINs do not block work) | `400001`, `560001` | `000001`, `40001`, `4000011` |
| **Rupee amount (rate, advance, target)** | Remove `₹`, commas, spaces; accept Indian or western grouping on paste | Whole rupees by default (no decimals; `.` ignored unless the field allows paise); integer; `> 0`. **Rate per vehicle: 1,000 to 10,00,000** (configurable per vehicle type and route; outside range is an error); per tonne: 100 to 20,000 per tonne. Warn (not block) when more than 40 percent away from the route benchmark | `23500`, `₹23,500`, `1,25,000` | `0`, `-500`, `23.5` (decimal not allowed), `2350000` (over max), `abc` |
| **Quantity (vehicles)** | Digits | Integer 1 to 99 (enquiry line up to 500 for contracts as monthly volume) | `2` | `0`, `2.5` |
| **Weight (MT)** | Digits, one `.` | 0.1 to 60, one decimal | `18`, `18.5` | `0`, `100`, `18,5` |
| **Email** | Trim, lowercase domain | RFC-style syntax check (`zod.email()`), max 254; ATOL staff email domain rule if configured | `ops@atol.in` | `ops@`, `ops atol.in` |
| **Dates** | | `DD-MMM-YYYY` display, ISO in API; IST; see section 3 per form | | |
| **Time** | | 12-hour display, 24-hour in API; minutes in steps of 5 | | |
| **Name** | Trim, collapse spaces | 2 to 80 characters; letters (Latin or Devanagari), space, dot, apostrophe, hyphen; no emoji | `Rakesh Shah`, `राकेश शाह` | `R`, `Rakesh123` |
| **IFSC / bank** | Not collected in v1 | | | |

---

## 3. Common validation messages (English and Hindi)

i18n keys `val.<rule>`; variables in `{{...}}`. Plain words, with an example where useful (see 01 1.9).

| Key | English | Hindi |
|---|---|---|
| `val.required` | This field is required. | यह भरना ज़रूरी है। |
| `val.select_required` | Please choose one. | कृपया एक चुनें। |
| `val.mobile` | Enter a 10-digit mobile number, like 98765 43210. | 10 अंकों का मोबाइल नंबर डालें, जैसे 98765 43210। |
| `val.mobile_exists` | This mobile number is already used by {{name}}. | यह मोबाइल नंबर पहले से {{name}} के पास है। |
| `val.email` | Enter a valid email, like name@company.com. | सही ईमेल डालें, जैसे name@company.com। |
| `val.gstin` | GSTIN must be 15 letters and numbers, like 27AAAAA0000A1Z5. | GSTIN 15 अक्षर और अंकों का होना चाहिए, जैसे 27AAAAA0000A1Z5। |
| `val.gstin_checksum` | This GSTIN is not correct. Please check it. | यह GSTIN सही नहीं है। कृपया जाँच लें। |
| `val.pan` | PAN must be 10 characters, like ABCPK1234F. | PAN 10 अक्षर का होना चाहिए, जैसे ABCPK1234F। |
| `val.vehicle_no` | Enter the vehicle number, like MH 04 AB 1234. | गाड़ी का नंबर डालें, जैसे MH 04 AB 1234। |
| `val.vehicle_blacklisted` | This vehicle is blacklisted. Choose another vehicle. | यह गाड़ी ब्लैकलिस्ट है। दूसरी गाड़ी चुनें। |
| `val.pin` | Enter a 6-digit PIN code. | 6 अंकों का पिन कोड डालें। |
| `val.pin_not_found` | PIN not found. Please choose the city. | पिन नहीं मिला। कृपया शहर चुनें। |
| `val.amount_number` | Enter the rate in numbers, like 23500. | रेट अंकों में लिखें, जैसे 23500। |
| `val.amount_min` | Rate must be at least ₹{{min}}. | रेट कम से कम ₹{{min}} होना चाहिए। |
| `val.amount_max` | Rate cannot be more than ₹{{max}}. | रेट ₹{{max}} से ज़्यादा नहीं हो सकता। |
| `val.amount_far` | This rate looks very {{high_low}}. Is ₹{{rate}} correct? | यह रेट बहुत {{high_low}} लग रहा है। क्या ₹{{rate}} सही है? |
| `val.qty` | Enter how many vehicles (1 to {{max}}). | कितनी गाड़ी हैं, यह डालें (1 से {{max}})। |
| `val.weight` | Enter weight in tonnes, between 0.1 and {{max}}. | वज़न टन में डालें, 0.1 से {{max}} के बीच। |
| `val.date_past` | Date cannot be in the past. | तारीख बीती हुई नहीं हो सकती। |
| `val.date_after` | This must be after {{other}}. | यह {{other}} के बाद का होना चाहिए। |
| `val.time_past` | This time has already passed. Choose a later time. | यह समय निकल चुका है। बाद का समय चुनें। |
| `val.min_length` | Enter at least {{n}} characters. | कम से कम {{n}} अक्षर डालें। |
| `val.max_length` | Please keep it within {{n}} characters. | कृपया {{n}} अक्षर से कम रखें। |
| `val.name` | Enter a name using letters only. | नाम सिर्फ़ अक्षरों में लिखें। |
| `val.password` | Password needs at least 8 characters with a letter and a number. | पासवर्ड कम से कम 8 अक्षर का हो, जिसमें अक्षर और अंक दोनों हों। |
| `val.otp` | Enter the 6-digit OTP. | 6 अंकों का OTP डालें। |
| `val.otp_wrong` | This OTP is not correct. Try again or get a new OTP. | OTP सही नहीं है। फिर से डालें या नया OTP मँगाएँ। |
| `val.otp_expired` | OTP expired. Get a new OTP. | OTP की अवधि खत्म। नया OTP मँगाएँ। |
| `val.file_type` | This file type is not allowed. Use PDF, Excel or image. | इस तरह की फ़ाइल नहीं चलेगी। PDF, Excel या फ़ोटो डालें। |
| `val.file_size` | This file is too big (max {{mb}} MB). | यह फ़ाइल बहुत बड़ी है (अधिकतम {{mb}} MB)। |
| `val.duplicate` | This looks the same as {{ref}}. Open it or continue. | यह {{ref}} जैसा ही लगता है। उसे खोलें या आगे बढ़ें। |
| `val.unsaved` | You have unsaved changes. Leave without saving? | आपने बदलाव सेव नहीं किए हैं। बिना सेव किए छोड़ें? |

---

## 4. Form specifications

Legend: **R** required, **O** optional, **C** conditional. "Msg" gives the message key. All text inputs trim whitespace. Roles are described in 02. Server rules are authoritative and always rechecked; "Server" lists rules the client cannot check alone.

### 4.1 Enquiry (W-ENQ-02, 03, 04; D-ENQ-01; T-ENQ-02)
Type tabs: single immediate, multiple immediate, RFQ/large, contractual.

| Field | Req | Rules | Msg |
|---|---|---|---|
| Enquiry type | R | One of the four | `val.select_required` |
| Customer (client) | R | Pick from clients; or add new (name 2 to 120 chars); **Server:** client active | `val.required` |
| Contact person and mobile | O | Name rule; mobile rule 2 | `val.name`, `val.mobile` |
| Priority | R | normal (default), urgent, critical | |
| Origin (city or PIN) | R per line | From location master or PIN lookup | `val.required`, `val.pin` |
| Destination | R per line | Master; not equal to origin unless a local run is allowed (warn "same city") | `val.required` |
| Stops | O | Up to 5, each from master | |
| Vehicle category and type | R per line | From masters; type belongs to category | `val.select_required` |
| Quantity | R per line | Integer 1 to 99 (immediate); 1 to 500 monthly (contract) | `val.qty` |
| Material | O (R for contract) | 2 to 80 chars | `val.min_length` |
| Weight (MT) | O | 0.1 to 60, one decimal; must fit vehicle capacity (warn) | `val.weight` |
| Loading date | R (immediate) | Today or later, max 90 days ahead | `val.date_past` |
| Loading time | R (immediate) | If today, later than now plus 30 min (warn if sooner, allow for urgent) | `val.time_past` |
| Response deadline | R | After now; before loading time; default from timers config; **Server:** deadline limit; extending beyond limit needs approval | `val.date_after` |
| Duration (contract) | R for contractual | 3, 6, 12 or custom 1 to 60 months | `val.required` |
| Expected monthly vehicles (contract) | R for contractual | Integer 1 to 500 | `val.qty` |
| Start date (contract) | R for contractual | Today or later | `val.date_past` |
| Customer target rate | O | Rupee rule; **restricted** field shown only to permitted roles | `val.amount_*` |
| Recipients | R | At least 1 branch (and at least 1 broker for immediate types, else a warning "No broker matched" with widen suggestion); contract and RFQ cannot include brokers (**Server** blocks) | `val.required` |
| Attachments | O (R for RFQ) | PDF, XLSX, CSV, images, max 10 MB each, 5 files | `val.file_*` |
| Internal remarks | O | Max 1,000 chars; never shown to brokers | `val.max_length` |
| Duplicate check | | On route + vehicle + customer + date blur; **warning** dialog with link, not an error | `val.duplicate` |
Cross-field: line date and time must be before the response deadline plus lead time; lines must not be identical; total lines max 50. Autosave: yes (draft).

### 4.2 Placement (W-PLC-02; D-PLC-01; T-PLC-02)
Same fields as an immediate enquiry plus:
| Field | Req | Rules | Msg |
|---|---|---|---|
| Source enquiry | O | Link to an existing enquiry | |
| Reporting date and time | R | Reporting at or after now plus 1 hour (warn under 2 hours); not after 90 days | `val.time_past` |
| Quote deadline | R | 30 to 60 minutes default; max per config; before reporting time | `val.date_after` |
| Placement deadline | R | After quote deadline; before reporting time | `val.date_after` |
| Loading point and unloading point | R | Text 5 to 200 chars; optional PIN lookup | `val.min_length` |
| Own-fleet check | | Automatic; user can skip with a reason when a suitable vehicle is free | |
| Allocation line (W-PLC-04) vendor | R | Active vendor; **Server:** not blacklisted or suspended; vendor serves the route (warn) | `val.required` |
| Source | R | own fleet, owner, broker, broker-cum-owner | |
| Vehicle number | R before status confirmed | Vehicle rule 2; **Server:** not blacklisted; not already allocated to an overlapping placement (warn) | `val.vehicle_no`, `val.vehicle_blacklisted` |
| Driver name and mobile | R before confirmed | Name and mobile rules; driver not blacklisted (**Server**) | `val.name`, `val.mobile` |
| Agreed rate | R | Rupee rule per vehicle; benchmark warning; costlier selection than the lowest quote needs a reason and may need approval | `val.amount_*` |
Cross-field: quantity of lines must not exceed pending quantity; sum of confirmed cannot exceed required. Autosave: yes.

### 4.3 Quote (P-QUO-02, 06; T-QUO-02; W-QUO-02; WhatsApp Flow)
| Field | Req | Rules | Msg |
|---|---|---|---|
| Rate per vehicle (₹) | R | Rupee rule: integer, 1,000 to 10,00,000 (configurable); words echo; far-from-benchmark soft confirm (over 40 percent) | `val.amount_number`, `val.amount_min`, `val.amount_max`, `val.amount_far` |
| Quantity offered | R | 1 to requirement quantity (more allowed with warning "more than required") | `val.qty` |
| Availability | R | "Today" or a date-time: not in the past, not after the loading time (warn); not after 7 days | `val.date_past` |
| Vehicle type if different | O | From master | |
| Validity | O | 1 to 72 hours | |
| Remarks | O | Max 200 chars, voice allowed | `val.max_length` |
| Vendor (staff entry) | R | Selected from the eligible list only; **Server:** not blacklisted | `val.required` |
| Call note (staff entry) | O | Max 300 chars | |
Server rules: requirement still open (else `err.quote.deadline_passed`; late quote policy applies); one quote per vendor per line (second becomes a revision); quote locked after selection (`err.quote.locked`); the user may quote only requirements sent to them; rate within hard limits. Offline (mobile): saved to the outbox; the form does not claim success until the server confirms. Autosave: the in-progress quote is kept on the phone per requirement.

### 4.4 Vendor (broker, owner, broker-cum-owner) (W-BRK-03; Team: vendor add)
| Field | Req | Rules | Msg |
|---|---|---|---|
| Vendor type | R | broker, owner, broker-cum-owner | |
| Name | R | Person name rule | `val.name` |
| Firm name | O | 2 to 120 chars | |
| Primary mobile | R | Mobile rule; **Server:** unique among vendors (async check; shows the existing vendor name) | `val.mobile`, `val.mobile_exists` |
| WhatsApp number | O (default same as mobile) | Mobile rule | `val.mobile` |
| Alternate mobile | O | Mobile rule, different from primary | |
| Preferred language | R | Hindi (default) or English | |
| Base city / PIN | R | From master or PIN | `val.pin`, `val.required` |
| GSTIN | O | GSTIN rule with checksum; state code should match the base state (warn); unique (async) | `val.gstin`, `val.gstin_checksum` |
| PAN | O | PAN rule; must equal characters 3-12 of GSTIN if both given | `val.pan` |
| Routes and vehicle types | R for activation | At least 1 route-vehicle mapping | `val.select_required` |
| Linked owners / vehicles | O | Vehicle number rule; each vehicle unique | `val.vehicle_no` |
| Status | R | Pending approval on create (approval by BM) | |
Server: duplicates by mobile, GSTIN, vehicle numbers; blacklisted entities cannot be re-added. Excel import applies the same rules per row with row-level error messages.

### 4.5 Employee / user (W-USR-02)
| Field | Req | Rules | Msg |
|---|---|---|---|
| Full name | R | Name rule | `val.name` |
| User ID (login) | R | 4 to 30 chars, lowercase letters, digits, dot, underscore; **Server:** unique | `val.min_length` |
| Mobile | R | Mobile rule; unique | `val.mobile_exists` |
| Email | R | Email rule; unique | `val.email` |
| Vertical, designation, level | R | From masters; level must be enabled for the vertical | `val.select_required` |
| Area (company, zone, region, branch) | R | Consistent with the level; branch belongs to region, region to zone | `val.required` |
| Roles | R | At least 1 role; the combination must not grant conflicting scope (**Server**) | |
| Reporting manager | R (except MD) | Must be a higher level; no cycles (**Server**) | `val.required` |
| Delegate / backup | O | Active user in the same area | |
| Preferred language | R | Hindi or English | |
| Password (create or reset) | R | 8 to 64 chars, letter and number; not equal to the user ID or mobile; strength meter; **Server:** breached-password check; forced change at first login | `val.password` |
| Status | R | Active, inactive | |
Server: deactivation reassigns open work (prompt); admin cannot remove their own admin role (`err.user.last_admin`). Audit log records every change.

### 4.6 Route (W-MST-02)
| Field | Req | Rules | Msg |
|---|---|---|---|
| Origin and destination | R | From location master; different; combination unique (**Server**) | `val.required` |
| Stops | O | Up to 5 in order | |
| Return route | O | Linked route (destination to origin) offered automatically; may be created together | |
| Road distance (km) | O (auto from the mapping service) | Integer 1 to 5,000; user may override with a reason | `val.amount_number` |
| Vehicle types allowed | O | From master | |
| Branches covering origin / destination | R for matching | At least 1 branch each | `val.required` |
| Active | R | Default on | |
Location aliases (Bengaluru = Bangalore) handled in the location master, not in the route.

### 4.7 Login and OTP
**Staff login (W-AUTH-01, D-AUTH-01, T-AUTH-01, M-AUTH-01)**
| Field | Rules | Messages |
|---|---|---|
| User ID | Required; trimmed; case-insensitive | `val.required` |
| Password | Required; show/hide toggle; no max error | `val.required` |
| Failed attempts | 5 failures lock the account for 15 minutes (**Server**); message never reveals whether the user ID exists | "User ID or password is not correct. 3 tries left." / "यूज़र ID या पासवर्ड सही नहीं है। 3 बार और कोशिश कर सकते हैं।" and lock: "Account locked for 15 minutes. Call helpdesk." / "अकाउंट 15 मिनट के लिए लॉक है। हेल्पडेस्क को कॉल करें।" |
| Optional OTP step | 6 digits | `val.otp`, `val.otp_wrong`, `val.otp_expired` |

**Vendor login (P-AUTH-02, 03)**
| Field | Rules | Messages |
|---|---|---|
| Mobile | Mobile rule; **Server:** the number must belong to an active vendor; if not: "This number is not registered with ATOL. Call helpdesk." / "यह नंबर ATOL में दर्ज नहीं है। हेल्पडेस्क को कॉल करें।" Pending vendor: "Your account is waiting for approval." / "आपके अकाउंट की मंज़ूरी बाकी है।" | `val.mobile` |
| OTP | 6 digits, autofill (`pinput` with SMS/WhatsApp retriever), valid 10 minutes, max 5 wrong tries then a new OTP is needed; resend after 30 s with a visible countdown ("Resend in 28 s" / "28 सेकंड में दोबारा भेजें"); max 5 OTPs per hour per number | `val.otp`, `val.otp_wrong`, `val.otp_expired`, `err.auth.otp_limit` |
| Device change | New device: OTP re-verification; old device logged out | |
Double submit: the Verify button disables and the OTP boxes lock while verifying; the resend button is disabled during the countdown.

### 4.8 Email reply (W-EML-02, T-INB-02, M-INB-02, D-EML-01)
| Field | Req | Rules | Msg |
|---|---|---|---|
| To | R | One or more valid emails; default the sender; **Server:** domain not on the blocked list; external recipients limited to the thread participants unless the role allows adding | `val.email` |
| Cc, Bcc | O | Valid emails; max 10 | `val.email` |
| Subject | R | 1 to 200 chars; default `Re: ...` | `val.required` |
| Body | R | 1 to 20,000 chars; plain and basic rich text; AI draft placeholders in square brackets such as `[rate to be added]` **block sending** until removed ("Please fill [rate to be added] before sending." / "भेजने से पहले [रेट डालें] भर दें।") | `val.required` |
| Language | O | English or Hindi (affects template and AI draft) | |
| Attachments | O | Types and size rules (10 MB each, 25 MB total) | `val.file_*` |
| Linked record | O | Enquiry, client or vendor | |
| Send | | Must have opened the draft (AI drafts cannot be sent in one click from the list); a final "Send" confirm dialog for external recipients on the first reply of a thread | |
Autosave: yes, every 10 s, plus on blur; "Draft saved 10:12 am". The sent email always records the AI draft id (if used) and the final text. Offline: web disabled; mobile queues in the outbox.

---

## 5. Server-error mapping

API error shape (RFC 7807, CLAUDE.md and architecture 03 s3): `{ type, title, status, code, detail, requestId, errors[] }`. `code` is a stable UPPER_SNAKE key; the client maps it to the i18n key `err.<code lowercased>` (for example `QUOTE_DEADLINE_PASSED` -> `err.quote_deadline_passed`). Validation errors:
```json
{
  "type": "https://api.atol.example/problems/validation-failed",
  "title": "Validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "detail": "Please fix the highlighted fields.",
  "requestId": "01JH...",
  "errors": [
    { "field": "lines[0].quantity", "code": "MAX", "message": "Quantity must be at most 99", "params": { "max": 99 } },
    { "field": "mobile", "code": "UNIQUE", "message": "Mobile already used", "params": { "name": "Kamal Roadlines" } }
  ]
}
```
Client mapping rules:
1. **Field errors:** `errors[].field` is the same path as the form field name (dot and bracket notation); the client shows the localised message of `code` (never the server's English `message`) at that field, sets it as touched, and focuses the first.
2. **Business rule errors** (not tied to one field), such as `err.quote.deadline_passed`, `err.placement.vehicle_blacklisted`, `err.enquiry.contract_to_brokers`, `err.vendor.duplicate`: show an inline form-level `Alert` (web) or banner at the top (mobile) with the localised text; if the error is about a field-like item (vehicle number), also mark that field.
3. **Auth errors:** `401` triggers silent refresh, else the session-ended flow keeping the draft; `403` shows the permission message `state.permission.denied`; `err.auth.locked` shows the lock message with helpdesk.
4. **Conflict `409` (`err.conflict`):** "Changed by another user. Please refresh." with Refresh (reload data, keep the user's unsaved text in a compare view on web).
5. **Rate limit `429`:** "Too many tries. Wait a minute." with a countdown.
6. **Server unavailable or timeout:** keep the form; mobile queues to the outbox; web shows "Could not save. Try again." with a Retry button.
7. **Unknown code:** generic "Something went wrong. Try again." and log the code plus request id (shown in "Details" for staff).
8. The i18n key for every server code exists in `en` and `hi` (CI check against the API's published code list in the OpenAPI).
9. Idempotent retries: all POST and PATCH calls send `Idempotency-Key`; a repeated key returns the original response (no duplicate enquiry, quote or message).

Error code families: `err.validation`, `err.auth.*`, `err.permission.*`, `err.enquiry.*`, `err.placement.*`, `err.quote.*`, `err.vendor.*`, `err.user.*`, `err.import.*`, `err.conflict`, `err.rate_limit`, `err.server`.

---

## 6. Double-submit prevention
1. On submit: set a `submitting` flag; button `loading` and disabled; fields read-only except Cancel; Enter key ignored while submitting.
2. Send an `Idempotency-Key` (UUID generated when the form opens and regenerated only after a successful or definitively failed submit).
3. Server stores key + response for 24 hours; same key returns the same result.
4. Mobile outbox rows have a client id; sync retries cannot create duplicates.
5. Timeout handling: after 15 s show "Still working... Do not tap again" with a "Check status" button that queries by key; the submit stays disabled until resolved.
6. Navigation guard while submitting.
7. Rapid taps on confirm dialogs: the confirm button disables on first tap.
8. Tests: automated double-click and double-Enter tests for enquiry, placement, quote, approval and vendor forms; API test sending the same key twice.

---

## 7. Language handling for forms
- Labels, placeholders, hints and errors come from i18n (04). The error shown is in the **current UI language**; switching language re-renders the existing errors without re-validation.
- Input in either script is accepted for names, remarks and firm names (Latin or Devanagari). The server stores as typed; search matches both scripts where aliases exist (cities).
- Numbers are always entered and shown in Latin digits; if the user pastes Devanagari digits (०१२३), the input normalises them to Latin (and the validator accepts them after normalisation).
- Date and time pickers show Latin digits and `DD-MMM-YYYY`; month names are Latin (04 section 2.2).
- Voice input populates the field and then validation runs as usual; the recognised number is shown for confirmation first (01 1.6).
- Right-to-left is not needed.

---

## 8. Dependencies between fields (summary table)
| When this changes | Re-validate / update |
|---|---|
| Origin or destination | Route lookup, matching preview, distance, duplicate check |
| Vehicle type | Capacity vs weight warning, eligible vendors, benchmark |
| Loading date or time | Deadline limits, reporting time, timers |
| Quantity | Allocation totals, recipients preview |
| Vendor | Blacklist check, route mapping warning, language for messages |
| Vehicle number | Format, blacklist, overlap check |
| PIN | City, district, state auto-fill |
| GSTIN | State match with PIN or base state; PAN match |
| Rate | Benchmark variance hint, words echo |
| Level or vertical (employee) | Allowed roles, reporting manager list, escalation chain preview |

---

## 9. Drafts and autosave

| Item | Rule |
|---|---|
| Which forms | Enquiry, placement, vendor, employee (create), route, email reply, announcement, mobile quote in progress. Not: login, OTP, approvals |
| When | 10 seconds after the last change (debounced), on blur of a field, on step change and when the app goes to background |
| Where | **Local first** (IndexedDB on web via `idb-keyval`; SQLite `drift` on mobile) so it survives network loss; **server draft** for enquiry, placement, email and announcement every 30 s when online (`status = draft`, visible in lists as Draft) so it is available on another device |
| Indicator | Small caption "Saved as draft 10:12 am" / "ड्राफ्ट सेव हुआ 10:12 am"; "Saving..." while writing; "Not saved - offline" if only local |
| Restore | On reopening: "Continue your draft?" with Continue or Start new. Draft shows its saved time |
| Conflicts | If the server record changed after the draft was created: "This changed since your draft. Review changes." (web compare) |
| Expiry | Local drafts kept 30 days; server drafts 30 days, then soft-deleted with 30-day recovery; unsent mobile quotes expire with the requirement deadline (then marked "Time over") |
| Privacy | Drafts are per user; restricted fields (customer target rate) are stored only if the user's role may see them; cleared on sign-out for shared Desktop machines when "Shared PC" is selected at login |
| Validation | Drafts save without full validation (partial data allowed); full validation on post |
| Post | A successful post deletes the local and server draft |
| Audit | Posting is audited; draft saves are not |

---

## 10. Test plan (forms)
1. **Unit tests** for every shared validator with at least 6 valid and 8 invalid cases (mobile, GSTIN, PAN, vehicle, PIN, amount, weight, name).
2. **Contract test**: web, API and Flutter validators produce the same result for the same JSON fixtures (shared `fixtures/validation.json`).
3. **E2E (Playwright and integration_test):** each form: required errors, blur timing (no error while typing the first time), first-error focus, server field-error mapping, Hindi messages, double-submit, offline behaviour, draft restore.
4. **Accessibility:** errors announced, labels linked, numeric keypad types, focus order.
5. **Fuzz:** paste with spaces, `+91`, Devanagari digits, very long strings, emoji, HTML tags (escaped, never rendered).
6. **Server:** same invalid fixtures return `err.validation` with correct `field` paths and `code`s; idempotency key replay.
7. **Hindi text length:** longest error messages fit at 1.3x text scale on a 360 dp screen.

---

## 11. Definition of done for any new form
- Fields, rules and messages added to this file (or the module spec) and to the shared schema.
- All messages in `en` and `hi`.
- States from 09 (loading masters, submitting, server error, offline, draft, permission) implemented.
- Double-submit and idempotency verified.
- Indian format helpers reused, not re-implemented.
- Tests from section 10 added.
