# 01 - UX Principles

Status: Draft v1 for review. Owner: Design (Splicity Dynamics). Audience: designers, Flutter and React developers, QA.

Source of truth: the Requirements and Solution Blueprint, section "Ease of Use and Languages" (R-55, R-56). The test we design to: **anyone who can use WhatsApp can use the Partner, Team and Management apps.**

Who we design for:

| Persona | Typical profile | Device | Primary app |
|---|---|---|---|
| Broker / lorry owner | Low literacy, Hindi first, voice notes and WhatsApp daily, low-end Android, patchy 4G, sunlight use | 5-6.5 inch Android, 2-3 GB RAM | ATOL Partner |
| Traffic / operations executive | Mixed literacy, mixed Hindi and English, fast repetitive work, phone-call heavy | Windows PC plus Android | Desktop, ATOL Team |
| Marketing executive | English comfortable, email heavy | Windows PC plus phone | Desktop, ATOL Team |
| Branch Manager, RM, Zonal Head | Supervises, approves, reads numbers | Phone plus PC | ATOL Management, Web |
| MD, Directors, CXOs | Short sessions, wants one number and one action | Phone | ATOL Management |
| Administrator | Configures rules, roles, masters | PC | Web Admin Portal |

---

## 1. Rules for low-literacy users (Partner app first, then Team and Management)

### 1.1 One job per screen
- Each screen answers one question and has **one primary action** (one filled ATOL-blue button). Examples: "Quote this requirement", "Confirm vehicle".
- No more than 5 content blocks per screen. If a screen needs scrolling to find the primary button, split it.
- Multi-step work (vehicle and driver details) is a **stepper of single-question screens**, with a visible "Step 2 of 4" in digits and dots. Never a long form.
- No tabs inside tabs. Maximum navigation depth from the home screen to any action: 3 taps.
- Bottom navigation has at most 4 items (Partner: Requirements, My quotes, Placements, Profile, as in concept image M04).
- No pop-up stacking. One dialog at a time, never a dialog on top of a dialog.

### 1.2 Touch targets and spacing
- **Minimum touch target 48 x 48 dp; primary buttons 56 dp high and full width** in the Partner app. Spacing between adjacent targets at least 8 dp (16 dp for destructive next to non-destructive).
- Body text 16 sp minimum in the Partner app (Devanagari gets a larger line height, see 03), never below 14 sp anywhere on mobile.
- Place primary actions in the bottom thumb zone. Back arrow top-left is 48 dp.
- Do not rely on swipe-only or long-press-only gestures. Every gesture has a visible button equivalent.
- Numeric steppers (+/-) are 48 dp square, with the number tappable for keypad entry.

### 1.3 Icon + colour + text, always together
Every status, action and alert uses **all three**. Colour alone is never the signal (colour-blind users, sunlight glare).

| Meaning | Icon | Colour | Text (EN / HI) |
|---|---|---|---|
| Accept / quoted / confirmed | check-circle | Green | Quoted / कोटेशन भेजा |
| Reject / failed / blacklisted | x-circle | Red | Failed / असफल |
| Warning / due soon | clock or alert-triangle | Amber | 18 min left / 18 मिनट बाकी |
| Information / pending | info or hourglass | Blue-grey | Waiting / इंतज़ार |
| Not sent (offline) | cloud-off | Amber outlined | Not sent / भेजा नहीं गया |

- One **consistent icon set** (Material Symbols Rounded for Flutter, Ant Design Icons outlined for web). An icon never changes meaning between screens.
- Icons for core nouns appear next to every label: truck (vehicle), rupee (rate), clock (deadline), phone (call), WhatsApp glyph, location pin (route).
- Green for accept and red for reject are used only for accept/reject pairs. All other primary actions are ATOL blue (#0078B4).
- Text is never replaced by an icon-only button, except the universal ones (back, call handset, close), and those carry an accessibility label.

### 1.4 Language and copy
- Language is chosen on the **first launch screen with two big buttons**: "हिन्दी" and "English" (each written in its own script). It can be changed from Profile in 2 taps, and a globe icon is always visible on the sign-in screen.
- Hindi is **designed first** for the Partner app; English copy is written from the Hindi intent, not the other way round. Layouts must work with Devanagari, which needs more line height than Latin.
- Short words. Spoken Hindi (see glossary 04), not Sanskritised Hindi: "कोटेशन भेजें" not "प्रस्ताव प्रस्तुत करें"; "गाड़ी" where brokers say "गाड़ी". Keep English loanwords users say aloud (quote, rate, OTP, driver).
- Sentences 8 words or fewer where possible. One idea per sentence. Active voice.
- Numbers use the Indian system. Digits are Latin (0-9) in both languages, because brokers read Latin digits on rates and in WhatsApp. No Devanagari digits. Format: `₹1,25,000`, `03-Dec-2026`, 12-hour time (see 04).
- Placeholders never replace labels. Labels are always visible above the field.

### 1.5 Minimum typing
- Pick from lists, recent routes, favourites; "copy previous enquiry"; PIN code fills city, district, state; vehicle type as large picture tiles (container, open body, trailer, tanker), not a dropdown.
- Rates use the **numeric keypad** (`keyboardType: number`, no decimals unless configured). Phone numbers use the phone keypad with a 10-digit mask. OTP uses a 6-box numeric input with SMS/WhatsApp auto-read.
- Rate field shows `₹` as a fixed prefix, live Indian grouping as you type (`23500` shows `23,500`), and an **echo line in words** below, for example "तेईस हज़ार पाँच सौ रुपये / Twenty-three thousand five hundred rupees". This prevents the common extra-zero mistake.
- Sanity guard: if a rate is more than 40 percent away from the route benchmark, show a gentle confirm ("बहुत ज़्यादा लग रहा है। क्या ₹2,35,000 सही है?"). Never block.
- Vehicle numbers: forced uppercase, auto-spacing to `MH 04 AB 1234`, camera/OCR scan as an optional shortcut.

### 1.6 Voice input
- A **microphone button (56 dp) sits beside every free-text field and search box** and beside the rate field. Speech is recognised in Hindi (hi-IN) or English (en-IN), following the app language, with a one-tap language toggle.
- Spoken numbers are parsed into digits ("तेईस हज़ार पाँच सौ", "twenty three five hundred", "23.5 thousand") and **always shown back for confirmation** before saving. The same normaliser is used by AI feature 4 and 5 in 06.
- Listening state: pulsing mic, text "बोलिए... / Speak now...", waveform, and a "Stop" target. On failure: "आवाज़ साफ़ नहीं आई। फिर से बोलें या लिखें।" Never a dead end; the keyboard is always available.
- Voice is optional, never the only way in.

### 1.7 Confirmation and undo
- **Confirm before anything that cannot be undone or that has a commercial effect**: submit a quote, withdraw a quote, confirm vehicle, reject, cancel, blacklist. The dialog restates what will happen using actual values: "₹23,500 में Mumbai से Bengaluru, 1 गाड़ी। भेजें?" with two buttons: "हाँ, भेजें" (blue) and "वापस जाएँ" (outlined).
- **Undo instead of confirm where safe**: after sending a quote, a snackbar "कोटेशन भेजा गया - बदलें" stays for 10 seconds, and the quote can be edited until the deadline.
- Destructive confirmation uses the specific verb, never "OK/Cancel" ("हाँ, रद्द करें / नहीं, रहने दें"). The safe choice is on the left.
- Irreversible approvals on the Management app require a second tap with the amount shown; a reason is mandatory for reject, cancel, blacklist and deadline extension.
- After success, always show a **success state** with what happened and the next step ("कोटेशन भेज दिया गया। ATOL से जवाब का इंतज़ार करें।").

### 1.8 Offline, weak network and sent states
Every item the user creates on mobile carries a visible **delivery state chip** (icon + colour + text):

| State | Icon / colour | EN | HI |
|---|---|---|---|
| Draft | pencil, grey | Draft | ड्राफ्ट |
| Saved on phone, waiting for signal | cloud-off, amber | Not sent - will send when network returns | भेजा नहीं गया - नेटवर्क आने पर अपने आप जाएगा |
| Sending | spinner, blue-grey | Sending... | भेज रहे हैं... |
| Received by ATOL (server confirmed) | check, green | Sent | भेज दिया |
| Failed after retries | alert, red | Could not send. Tap to try again. | भेज नहीं पाए। दोबारा कोशिश करें। |

Rules:
- The app is **offline-first for writes**: quotes, vehicle details, call notes and task acknowledgements go to a local outbox and sync automatically with retry and backoff.
- A slim banner appears when offline: "इंटरनेट नहीं है। आप देख सकते हैं, भेजना बाद में होगा।" It is not a modal.
- "Sent" is shown only after the server has confirmed. Never show a green tick for something only saved on the phone.
- If the quote deadline passes while the item is unsent: "समय निकल गया। यह कोटेशन ATOL तक नहीं पहुँचा।" and offer "ATOL को कॉल करें".
- Cached data (requirements, my quotes, contacts) is readable offline with a "last updated 10:12 am" label. Deadlines count down from the server time offset, not the phone clock.
- Partner screens stay light: no required photos or files; target first load under 1.5 MB and under 3 s on low-end 4G.
- A "Call ATOL traffic" outlined button appears on any screen with a running deadline, as the fallback when there is no network (see concept M04).

### 1.9 Error copy style
Format: **what happened, what to do, one button**. No codes, no blame, no technical words.

| Don't | Do (EN) | Do (HI) |
|---|---|---|
| Error 401 Unauthorized | Your session has ended. Sign in again. | आपका लॉगिन खत्म हो गया। दोबारा लॉगिन करें। |
| Invalid input | Please enter the rate in numbers, like 23500. | रेट अंकों में लिखें, जैसे 23500। |
| Network timeout | No internet. Your quote is saved and will go when the network returns. | इंटरनेट नहीं है। आपका कोटेशन सेव है, नेटवर्क आते ही चला जाएगा। |
| Deadline exceeded | Quote time is over. You can call ATOL. | कोटेशन का समय खत्म हो गया। आप ATOL को कॉल कर सकते हैं। |
| Validation failed: otp | This OTP is not correct. Try again or ask for a new OTP. | OTP सही नहीं है। फिर से डालें या नया OTP मँगाएँ। |

Rules:
- Say "we" and "your", never blame. Avoid "invalid", "illegal", "failed" in user text when "not correct" or "could not" works.
- The error sits **next to the field**: red text plus alert icon plus red border (three cues). The first error field is focused and scrolled into view and announced by the screen reader.
- Preserve everything the user typed. Never clear a form on error.
- Business rejections give the reason in plain words ("यह गाड़ी ब्लैकलिस्ट है। दूसरी गाड़ी चुनें।").
- Every error has a stable internal code (`err.quote.deadline_passed`, see 04), shown only under "Details" in the staff apps.
- Empty states say what happens next ("अभी कोई रिक्वायरमेंट नहीं। नई आते ही बताएँगे।") with an illustration.

### 1.10 Help built in
- Guided tour at first login (see 07), 4 to 6 steps, skippable, repeatable from Profile > Help.
- "?" help button on every screen opens a 30-60 second video for that screen in the user's language, plus a **tap-to-call helpdesk** button.
- "Read this screen aloud" (Hindi TTS) on key Partner screens: requirement details and quote confirmation.

### 1.11 Trust cues
- Show who and when for every status ("ATOL Mumbai ने 10:32 am पर चुना").
- Brokers never see other brokers' rates or ATOL's client rate; say so where it helps ("आपका रेट दूसरों को नहीं दिखता").
- A suspended or blacklisted state is explained kindly with the helpdesk call button.

---

## 2. Web and desktop density rules (office staff and administrators)

Concept direction (see the Operations command centre image, client-demo 01; colours now from the ATOL logo, see 03): navy left sidebar, white content area, ATOL-blue primary with lime accents, tinted KPI cards, pill status badges, tables with a light blue-grey header row.

### 2.1 Density modes
| Mode | Row height | Font | Use |
|---|---|---|---|
| Comfortable (default on Web admin) | 48 px | 14 px | Reading and review |
| Compact (default on Desktop operations grids) | 36 px | 14 px | Quote grid, task lists, 50+ rows on a 1080p screen |
| Large text (accessibility, user-chosen) | 56 px | 16 px | Whole UI scaled about 1.15x |

Rule: font size is never below 13 px; density changes row padding, not text size. Desktop operations uses 15 px base.

### 2.2 Layout
- Fixed sidebar 232 px (collapsible to 64 px icons with tooltips), top bar 56 px, content max width 1440 px for forms, fluid for tables. Minimum window 1280 x 720.
- One **primary action per page header**, top right, ATOL-blue filled (for example "New requirement"). Secondary actions are outlined; destructive actions sit in an overflow menu with confirmation.
- Detail screens use two columns: left two-thirds form or timeline, right one-third summary card (status, timers, owner, benchmark).
- Forms: single column, labels above fields; two columns only for short paired fields (loading date and time). Titled sections; sticky footer with Save draft / Post.
- **Keyboard first on Desktop:** `Ctrl+N` new enquiry, `Ctrl+Shift+N` new placement, `Ctrl+K` global search, `Ctrl+S` save, `Ctrl+Enter` post/submit, `Alt+1..9` sidebar items, `F2` edit rate cell, `Enter` moves down a grid column, `Esc` closes drawers, `?` opens the shortcut sheet.
- Click-to-call and click-to-WhatsApp are one click in grids.
- Live countdown chips ("18 min left") tick without layout shift; colour thresholds in 03.
- Every number links to the list behind it (drill-down rule).
- No horizontal scroll for the main table at 1366 px; use the column chooser and frozen first columns.
- Details open in a right **drawer** (560 px) from lists to keep context; full page only for long forms.
- Loading shows skeleton rows. Long exports run as jobs with a toast and a link in the notification centre.
- Critical alerts stay until acknowledged (desktop pop-up with sound); others auto-dismiss after 8 s.
- Confidential fields hidden by role are **absent**, not blurred or disabled, and leave no empty column. The server enforces; the UI follows the permission payload.

### 2.3 Bilingual on the web
- Language switch (EN | हिन्दी) in the top bar, persisted per user. Hindi labels can be 30 to 40 percent longer: no fixed-width buttons; truncate with tooltip only in tables, never in forms.
- Column headers show the active language only. Exports use active-language headers; a stable English key row is available on request.
- User-entered data (remarks, names) is stored as typed. AI translation is a button, never automatic.

---

## 3. Accessibility

Target: WCAG 2.2 AA on web, desktop and mobile, plus the low-literacy rules above.

| Area | Rule |
|---|---|
| Contrast | Text 4.5:1, large text and UI borders 3:1. ATOL blue 0078B4 on white is 4.8:1 (passes) and is the only blue used for small text or white-label buttons; brand blue 008CD1 (3.7:1) is for large text and graphics. Lime B5CC3A is never used for text on white (use 65721E) and carries dark 292927 text when filled. Amber E39B2D is **not** used for text on white; amber badges use dark text 7A4A00 on tint FFF1D6. Red C62F2F on white is 5.5:1. |
| Colour independence | Status always has icon + text (1.3). Charts use direct labels and patterns (03). |
| Focus | Visible 2 px blue (#008CD1) outline with 2 px white offset on every interactive element, never removed. Logical order, no keyboard traps, skip-to-content on web. |
| Screen readers | Semantic roles; `aria-label` on icon buttons in the active language; `aria-live=polite` for countdowns that cross a threshold (not every second); Flutter `Semantics` for TalkBack and VoiceOver; table headers scoped. |
| Text scaling | Mobile supports system font scale to 200 percent with no clipped text; no fixed-height text containers. Web zoom to 200 percent without horizontal scroll at 1280 px. |
| Touch | 48 dp minimum, 56 dp primary (1.2). Web minimum click target 32 px in compact mode, 40 px otherwise; Windows touch screens use Comfortable mode. |
| Motion | Respect reduce-motion. No auto-playing animation over 5 s. Under reduce-motion, pulsing countdowns become static icons. |
| Time limits | Business deadlines stay, but session timeouts warn 60 s before and allow extension. Quote drafts are never lost. |
| Sunlight and low-end devices | Dark text on light surfaces (no dark mode for Partner in v1), 16 sp minimum, no thin fonts (weights 400/500/700 only), body grey never lighter than 5B6B7F. Lower animation under battery saver. |
| Language | `lang="hi"` / `lang="en"` on the document and mixed-language spans; `Locale` in Flutter. Hyphenation off for Devanagari. Ship real 400/500/700 Noto Sans Devanagari weights, never faux bold. |
| Audio | Voice features have text alternatives; TTS read-aloud on key screens. No information in sound alone (desktop critical alerts also show a pop-up). |
| Forms | Programmatic labels, `aria-describedby` for errors, `autocomplete` hints, `inputmode=numeric` for rates and OTP. |
| Media | Help videos carry burned-in Hindi and English captions and a transcript. |

### Per-screen accessibility checklist
1. Contrast measured against the 03 tokens.
2. Full flow by keyboard (web/desktop) or TalkBack and VoiceOver (mobile).
3. System font at 200 percent, Hindi language.
4. Offline and error states reviewed in both languages.
5. A real broker or owner completes the primary task unaided in under 60 seconds.

---

## 4. Usability success metrics
| Metric | Target |
|---|---|
| First-time broker quote, alert to submit | under 45 s |
| Quotes entered directly by brokers (app or WhatsApp one-tap) after 3 months | 60 percent or more |
| Support calls per 100 active brokers per month | under 8 |
| Partner app crash-free sessions | 99.5 percent |
| Unsent items that outlive their deadline | under 1 percent |
| Staff time to post a repeat enquiry with copy-previous | under 30 s |
