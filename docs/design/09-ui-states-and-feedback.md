# 09 - UI States and Feedback

Status: Draft v1. Every screen ships with: loading, empty, error (with retry), offline or "not sent", permission-denied and partial-data states, plus clear feedback for actions. This file defines them for each screen type (list, detail, form, dashboard, chat/inbox, map) and the shared feedback rules. Builds on 01 (UX), 03 (components, status tokens), 08 (responsive). Copy follows 01 section 1.9 (what happened, what to do, one button) and 04 (English and Hindi).

Kits: web `Skeleton`, `Empty`, `Result`, `Alert`, `message`, `notification`, `Modal.confirm`, `Progress`, `Upload` (Ant Design) and TanStack Query; Flutter `skeletonizer`, `SnackBar`, `MaterialBanner`, `RefreshIndicator`, `showDialog`, Riverpod `AsyncValue` (`when(loading, error, data)`).

---

## 1. Universal rules

### 1.1 State checklist (every screen)
| # | State | Must exist | Test |
|---|---|---|---|
| 1 | Loading | Skeleton or spinner per 2.1 | Throttle network to Slow 3G |
| 2 | Empty ("nothing yet") | Illustration, one-line reason, one action | Empty database |
| 3 | No results (filters) | Message plus "Clear filters" | Filter to nothing |
| 4 | Error | Message, Retry button, support call on mobile | Force 500 and timeout |
| 5 | Offline | Banner, cached data with "last updated" time, writes queued | Airplane mode |
| 6 | Not sent / pending sync | Delivery chip (01 1.8) with retry | Offline write |
| 7 | Permission denied | Explanation of who can see it, no data leak | Log in as a limited role |
| 8 | Partial data | Per-section failure, rest of the page still works | Fail one API call |
| 9 | Stale or changed by another user | "Changed by another user. Refresh." with a refresh button | Concurrent edit |
| 10 | Success feedback | Toast, inline or result screen per 3 | Complete the action |
| 11 | Both languages and 1.3x text scale | | Hindi at large text |

### 1.2 Copy templates (i18n keys under `state.*`)
| Key | English | Hindi |
|---|---|---|
| `state.loading` | Loading... | लोड हो रहा है... |
| `state.empty.generic` | Nothing here yet. | अभी कुछ नहीं है। |
| `state.empty.no_results` | No results for these filters. | इन फ़िल्टर से कुछ नहीं मिला। |
| `state.error.generic` | Could not load. Please try again. | लोड नहीं हो पाया। फिर कोशिश करें। |
| `state.error.retry` | Try again | फिर कोशिश करें |
| `state.offline.banner` | No internet. You can view saved data. | इंटरनेट नहीं है। सेव किया हुआ डेटा देख सकते हैं। |
| `state.offline.last_updated` | Last updated {{time}} | आखिरी अपडेट {{time}} |
| `state.permission.denied` | You do not have access to this. Ask your manager. | आपको इसका एक्सेस नहीं है। अपने मैनेजर से पूछें। |
| `state.partial.section_failed` | This part could not load. | यह हिस्सा लोड नहीं हो पाया। |
| `state.conflict` | Changed by another user. Please refresh. | किसी और ने बदल दिया है। कृपया रीफ्रेश करें। |
| `state.session_expired` | Your session has ended. Sign in again. | आपका लॉगिन खत्म हो गया। दोबारा लॉगिन करें। |

---

## 2. Loading and update policies

### 2.1 Skeleton versus spinner
| Situation | Use | Rules |
|---|---|---|
| First load of a list, detail, dashboard or card grid | **Skeleton** shaped like the real content (rows, cards, tiles) | Show only if loading takes over 300 ms (no flash); max 10 s then error state. Mobile: `skeletonizer` over the real widget tree; shimmer disabled on low-RAM devices and when reduce-motion is on |
| Refresh of already visible content | **Thin progress bar** at the top (web `Progress`/ProTable `loading`, mobile `RefreshIndicator`) | Content stays visible; never blank it |
| Button action (save, send, approve) | **Spinner inside the button** (button `loading`) and the button is disabled | Width fixed; label changes to "Sending..." / "भेज रहे हैं..." on mobile |
| Small independent widget (a KPI, a chart) | Widget-level skeleton or spinner | Other widgets stay interactive |
| Full-screen blocking (app start, sign-in, import in progress) | Spinner with text and a cancel option if safe | Only for 3 s or less, else use progress with steps |
| Search typing | Inline spinner in the input suffix | Debounce 300 ms |
| Long jobs (export, import, report) | Progress (see 4.5) and a notification when done | Never keep the user waiting on a spinner |

### 2.2 Optimistic-update policy
Optimistic updates (UI changes first, server confirms later, rolls back on failure) are allowed **only** for low-risk, easily reversible actions. Money, selection and approval actions wait for the server.
| Action | Policy | On failure |
|---|---|---|
| Acknowledge a task | Optimistic | Revert the chip and show an inline error toast "Could not save. Try again." |
| Mark notification read, mute, favourite, save view | Optimistic | Silent revert plus toast |
| Change language, density, preferences | Optimistic (local first) | Revert |
| Reassign owner, change assignee | Optimistic with an "Updating..." tag | Revert and message |
| Add remarks and call notes | Optimistic, shown as "Sending" until confirmed | Mark "Not sent" with retry |
| **Submit or edit a quote (mobile)** | **Local-first via outbox** (saved on the phone, shown as "Not sent" until the server confirms; never shows a success tick before the server confirms) | Remains "Not sent" with retry; shows deadline warning |
| Enter assisted quote (staff) | Server-confirmed (spinner), because it triggers a WhatsApp to the broker | Error inline, form kept |
| Select broker, confirm vehicle, approve, reject, cancel, blacklist, extend deadline, close enquiry | **Not optimistic**: wait for the server, show spinner and then result | Error inline, state unchanged |
| Post requirement or placement | Not optimistic (creates messages) | Error inline, draft kept |

Implementation: TanStack Query `onMutate` / `onError` rollback (web); Riverpod notifier with outbox for mobile writes (`drift` table `outbox` with status `pending, sending, sent, failed`). All writes carry an idempotency key to make retries safe.

### 2.3 Real-time updates
- Lists and dashboards update by server push (WebSocket or SSE) with polling fallback every 30 s.
- **Indicator:** a small "Live" dot (green when connected, grey with "Reconnecting..." when not) beside the page title on dashboards and registers.
- Changes appear in place with a 1-second highlight (`primary.100` background); **rows never jump or reorder under the cursor**: if new items arrive while the user is scrolled or hovering, show a pill "3 new - Show" at the top (web) or a "3 new" chip (mobile) instead of reordering.
- Timers tick locally from the server time offset; threshold changes (for example amber to red) change the chip colour and icon together and announce via `aria-live="polite"`.
- Reduce-motion: no pulsing; static icon plus colour.
- Page visibility: pause live updates when the tab or app is in the background; refetch on focus.

### 2.4 Pull to refresh, infinite scroll, pagination
| Context | Pattern | Why |
|---|---|---|
| Mobile lists (requirements, tasks, quotes, inbox) | **Pull-to-refresh** (`RefreshIndicator`) plus **infinite scroll** with "Load more" fallback button after 3 automatic loads | Natural on phones; the button helps low-end devices and screen readers |
| Mobile lists with deadline sensitivity (Partner requirements) | Pull-to-refresh plus automatic refresh when a push arrives | Brokers must see new requirements fast |
| Web and Desktop registers (enquiries, placements, vendors, audit) | **Server-side pagination** (25, 50, 100 per page) with total count and page jump | Users need to jump, export and share a place; stable counts |
| Web inbox and chat threads | Infinite scroll upwards for older messages (virtualised, `@tanstack/react-virtual`) | Chat convention |
| Report viewer | Pagination, with export for full data | |
| Selects with many options (city, vendor) | Search-as-you-type with 20 results per query | Never load all |
Mobile infinite scroll page size 20; keep scroll position when returning from detail; show a skeleton row at the bottom while fetching; show "That's all / बस इतना ही" at the end.

---

## 3. Feedback: toasts, inline, dialogs, undo

### 3.1 When to use what
| Feedback | Use for | Do not use for | Behaviour |
|---|---|---|---|
| **Inline message** (field error, `Alert` in the page, banner) | Validation errors, business rejections the user must fix, warnings that stay relevant (offline, "deadline passed"), partial failures | Success of trivial actions | Stays until fixed; next to the cause; red or amber with icon and text |
| **Toast** (`message` / `SnackBar`) | Short success after a completed action ("Saved", "Reassigned"), non-blocking errors on background tasks, undo offers | Anything that needs reading for long, form errors, anything critical | Success 4 s; error stays until dismissed; with Undo for 10 s on mobile; max 1 visible at a time on mobile, 3 on web; never covers the primary button |
| **Result / success screen** | Completing a multi-step job (quote sent, vehicle confirmed, enquiry posted) | Quick saves | Shows what happened, summary and next step button; auto-return not used |
| **Notification card** (`notification`, bell inbox) | Real-time events from the system (new quote, escalation) | Results of the user's own action | Persisted in the inbox; critical stays until acknowledged |
| **Banner** (persistent bar) | Offline, system maintenance, integration down, outdated app version | One-off messages | Dismissible only if non-critical |
| **Dialog** | Confirmations, destructive actions, required decisions | Information that can be inline | One at a time; focus trapped; Esc and Back close (except critical) |

Message tone and wording: 01 section 1.9. Success messages say what happened in 3 to 6 words ("कोटेशन भेज दिया गया।").

### 3.2 Confirm dialogs
- **Required** for: submit quote, withdraw quote, confirm vehicle, select broker, approve and reject, cancel and close, blacklist, extend deadline beyond limit, reassign other people's work, delete or deactivate masters, bulk actions, leave a form with unsaved changes.
- **Not required** (use undo or just do it) for: acknowledge task, mark read, save draft, change filter, mute notification.
- Content: title with the verb ("Withdraw quote?"), body restating the real values ("₹23,500 for PL-1042 Mumbai -> Bengaluru"), buttons: specific verbs, safe choice first and visually secondary; destructive choice in red with the verb ("हाँ, रद्द करें"). Reason field (required) for reject, cancel, blacklist, extension.
- Typed confirmation (type the word) only for irreversible admin actions (deactivate all of a branch's users, bulk delete drafts).
- Double-confirm is avoided; one clear dialog is better.

### 3.3 Undo
| Action | Undo window | Mechanism |
|---|---|---|
| Quote submitted (mobile) | Until the deadline | "Edit" and "Withdraw" on the success screen and in My quotes (a revision is stored) |
| Task acknowledged, reassign | 10 s toast "Undo" | Reverse mutation; audit trail keeps both |
| Archive or mute, remove from list | 10 s toast "Undo" | Soft delete |
| Delete draft | 10 s toast "Undo" | Soft delete for 30 days |
| Post requirement | None (messages are sent) | Edit or cancel instead (informs recipients) |
| Approve, select broker, blacklist | None | Reinstate or reverse by a new action with approval; no "undo" shown |

### 3.4 Double-submit protection
- Every submit button goes to `loading` and disabled at once; the form also sets a `submitting` flag (guard against Enter key and rapid taps).
- Server-side idempotency key per submit (`Idempotency-Key` header) so retries return the original result.
- On mobile, outbox items have a unique client id; the server ignores duplicates.
- A navigation-away guard during an in-flight submit ("Sending... please wait").

---

## 4. States by screen type

### 4.1 List screens (registers, quote lists, task lists, vendor lists)
Examples: W-ENQ-01, W-PLC-01, W-BRK-01, D-ENQ-02, P-DSH-01, P-QUO-05, T-ESC-01, T-ENQ-01, M-APR-01.

| State | Web / Desktop (`ProTable`) | Mobile (card list) |
|---|---|---|
| Loading | Skeleton rows matching the column layout (10 rows); toolbar, filters and column chooser visible but disabled; subsequent loads use the top progress bar and keep old rows | `skeletonizer` over 5 cards; pull-to-refresh uses the indicator and keeps old cards |
| Empty | `Empty` with an illustration (truck on road, ATOL blue and lime), "No enquiries yet", primary button "New enquiry" (only if the role can create), secondary "Import from Excel" | Illustration, "अभी कोई रिक्वायरमेंट नहीं। नई आते ही बताएँगे।" (Partner), no button when the user cannot create; Partner shows "Call ATOL" |
| No results | "No results for these filters" with the active filters shown as chips and "Clear filters" | Same, "फ़िल्टर हटाएँ" |
| Error | Alert in the table body: message, "Try again", and "Details" (request id) for staff; the toolbar remains | Full-width card with retry button and "Call helpdesk" |
| Offline | Banner on top; the table shows the last loaded rows with "Last updated 10:12 am"; actions that need the server are disabled with a tooltip | Banner; cached rows with a "last updated" caption; unsent items have the "Not sent" chip at the top section "Waiting to send" |
| Not sent | n/a (web needs a connection to write) | "Waiting to send" group with retry per item and "Retry all" |
| Permission denied | Whole page: `Result status=403`, "You do not have access. Ask your manager.", button "Go to dashboard" | Full screen with lock icon and Call helpdesk |
| Partial data | Column-level: a cell with "-" and a warning icon tooltip "Could not load"; a banner "Some columns could not load. Retry" | Card field shows "-" with a small retry icon |
| Row-level permission | Confidential columns are **absent**, not blank; counts of hidden rows are not shown | Same |
| Refresh | Refresh button and auto-refresh with Live dot; "N new - Show" pill | Pull-to-refresh |
| Paging | Pagination (25, 50, 100) | Infinite scroll with "Load more" fallback |
| Selection | Bulk bar with count; destructive bulk confirms | Long-press multi-select is **not** used (01); use a "Select" mode button |
| Slow list | After 10 s, a message "Taking longer than usual..." with Cancel and Retry | Same |

### 4.2 Detail screens (enquiry, placement, vendor, task)
Examples: W-ENQ-06, W-PLC-03, W-BRK-02, P-QUO-01, P-PLC-02, T-ESC-02.

| State | Behaviour |
|---|---|
| Loading | Skeleton of the header (ID, status badge, timer), summary card and tabs; the sections (quotes, timeline, attachments) load independently with their own skeletons |
| Empty sections | Section-level empty: "No quotes yet" with the timer and a "Call brokers" action; "No attachments"; timeline always has at least "Created" |
| Error | If the main record fails: full-page error with Retry and Back. If one section fails: section-level alert with Retry; the rest stays usable (partial data) |
| Offline | Cached record with "Last updated"; actions disabled except those queued by the outbox (quote, call note, acknowledge); stale banner |
| Not found / deleted | `Result 404`: "This record is not available" with Back; for Partner, "यह रिक्वायरमेंट अब उपलब्ध नहीं है।" |
| Closed or expired | Status badge, read-only fields, a banner "Closed on 03-Dec. Quotes are not accepted." and the call button |
| Permission denied | Whole record: 403 page; **partial permission**: confidential fields absent; edit buttons not rendered (not disabled) unless the reason helps ("Only the owner can edit") |
| Conflict | On save: "Changed by another user" with "Refresh" and "Compare" (web) |
| Real-time | Live dot; the timer chip ticks; new quotes appear in the quotes section with highlight and count badge on the tab |
| Actions | Primary action in header (web) or bottom bar (mobile); secondary in overflow; every transition shows confirm (3.2) and then a result toast |
| Deep link | Opening from push, WhatsApp or email shows the skeleton immediately; if the user is signed out, sign in then land on the record |

### 4.3 Form screens (enquiry, placement, quote, vendor, employee, route, login, email reply)
Fields, rules and messages are in 10. States:
| State | Behaviour |
|---|---|
| Loading | Skeleton fields while masters (cities, vehicle types, vendors) load; the form is not interactive until masters are ready; masters are cached so the second open is instant |
| Initial (empty) | Sensible defaults (loading date today, qty 1, language), "Copy previous", recent routes and favourites |
| Pre-filled (AI, copy) | Fields marked with an "AI suggestion" or "Copied" tag with a clear "Check" hint; changes remove the tag |
| Validation | Per 10: inline per field, summary on submit with focus on the first error; the form data is preserved |
| Submitting | Button spinner, form disabled except Cancel; double-submit guard |
| Server error | Mapped to fields when possible (`errors[]`), else an inline form-level `Alert` at the top with retry; never a generic toast alone |
| Success | Toast then navigate to the record (web), or a result screen (mobile) |
| Offline | Mobile: submit goes to the outbox with "Not sent" chip and clear text "Will send when network returns"; Web: the submit button is disabled with a tooltip "No internet", the draft is saved locally |
| Draft | Autosave (10) with "Saved as draft 10:12 am" label; on return, "Continue your draft?" |
| Unsaved changes | Leaving shows a confirm dialog "Discard changes?" |
| Permission | Fields not allowed for the role are absent; submit errors due to scope show "You cannot post for this branch." |
| Long forms | `StepsForm` (web) / stepper (mobile) with per-step validation and a review step |
| Timeout | After 15 s of submitting, a message "Still working..." with a "Check status" option rather than allowing a second submit |

### 4.4 Dashboard screens (command centre, role dashboards, analytics)
Examples: W-DSH-01, M-DSH-01, W-ANA-02, D-DSH-01.
| State | Behaviour |
|---|---|
| Loading | Tile and chart skeletons; each widget loads independently (progressive); the most important (attention items) load first |
| Empty | Widgets show zeros with a helpful line ("0 open placements, great!"); no data for a chart: "No data for this period" with a change-period link |
| Error | Per-widget error card with Retry; the others remain |
| Partial data | A banner "Some figures are still updating" when a widget is stale; each tile shows "as of 10:12 am" in the tooltip |
| Offline | Mobile: last cached dashboard with "Last updated" and a banner; the AI briefing says "Showing yesterday's briefing" if today's is not cached |
| Permission | Tiles the user cannot see are **not rendered**; no empty holes (grid reflows); an admin-visible note "Some widgets are hidden for your role" is not shown to end users |
| Real-time | Live dot; numbers animate for 400 ms (not under reduce-motion); red items bubble to the top with the pill |
| Drilldown | Every number is a link to the list with the same filters; back returns to the dashboard with scroll kept |
| Period change | Skeletons per widget; the previous values stay greyed until new ones arrive |
| Export / schedule | Toast "Export started"; progress in the bell |
| Stale AI | AI briefing card shows "AI summary" tag; if generation failed: the data-only briefing with a note |

### 4.5 Chat and inbox screens (WhatsApp inbox, email inbox, Team and Management Inbox)
Examples: W-WAP-01, W-EML-01/02, T-INB-01..03, M-INB-01..03.
| State | Behaviour |
|---|---|
| Loading | Conversation list skeleton (avatar, 2 lines, time); thread skeleton with bubble placeholders; older messages load upward with a small spinner |
| Empty inbox | "All caught up. No unanswered messages." with a check illustration; per tab (Mine, Unassigned, Overdue) |
| Empty thread | "No messages yet" |
| Error | List-level retry; message-level "Could not load this message" with retry |
| Message delivery | WhatsApp ticks as status chips with icons (sent, delivered, read) and failed with "Retry" and "Send by SMS"; all colours and icons from the status master table (03 section 2.2) |
| Sending | Optimistic bubble with "Sending..." (grey clock); on failure the bubble turns red with "Not sent - Retry"; the text is never lost |
| 24-hour window | When the WhatsApp window has closed, the composer shows "Window closed: choose an approved template" and opens the template picker (no free text) |
| Offline | Mobile: read cached threads; compose queued in the outbox with "Not sent"; web: composer disabled with banner |
| Real-time | New message appears at the bottom with scroll anchoring: if the user is at the bottom, auto-scroll; if reading older messages, show "1 new message" chip; unread counters update; typing indicator is not used |
| AI | AI draft or extracted rate chip above the composer with "Use" and "Dismiss"; never inserted without a tap; label "AI suggestion"; failure shows nothing (silent) with a small "AI not available" text |
| Assignment and timers | Header shows assignee, reply timer chip (status colours), "Assign" and "Escalate"; overdue shows red timer with icon |
| Permission | Only mailboxes and conversations the role may see are listed; denied deep link shows 403 |
| Attachments | Upload progress per file (4.5), preview before send, size and type errors inline; large files (over 10 MB) blocked with a message |
| Voice notes | Voice notes display a play control and the transcript (when generated) with a "Transcript may have mistakes" note |
| Search | Debounced, highlights matches; no results state |

### 4.6 Map screens (Phase 2: W-FLT-03 and map views in Management)
| State | Behaviour |
|---|---|
| Loading | Map container with a neutral grey tile and a centred spinner; markers load after the base map; skeleton for the side list |
| Empty | Map with a message "No branches or vendors match these filters" and a "Reset filters" button; the map stays at the default India view (centre about 22.5, 79 with zoom 5) |
| Error | If the map key fails or tiles do not load: message "Map could not load" with Retry and a **list fallback** (table of the same data) so the page remains useful |
| Offline | Mobile: shows the list view only with "Map needs internet" |
| Permission | Layers the role may not see are absent; the legend reflects what is shown |
| Partial data | Entries without coordinates are listed under "Not on map (12)" with a link to fix the PIN or address |
| Clustering | Marker clustering at low zoom; cluster count text; tap to zoom; markers use the vehicle-source colours (03 section 2.3) and zone colours (2.4) with letters (no colour only) |
| Interaction | Marker tap opens a bottom sheet (mobile) or popup card (web) with the record and call and WhatsApp actions; focus and keyboard access: markers also appear in the side list |
| Performance | Max 500 markers rendered at once (clustered); debounce on pan and zoom; do not refetch while dragging |
| Accessibility | Map is marked decorative-plus-list; all information is available in the list |

---

## 5. Progress for imports, uploads, exports and long jobs

### 5.1 Uploads (attachments, Excel, documents)
- Ant Design `Upload` (web) with `Progress` per file; Flutter `file_picker` plus `LinearProgressIndicator`; direct-to-storage presigned upload with retry and resume (chunked above 5 MB).
- Rules: allowed types and size shown before choosing (PDF, Excel, CSV, images; 10 MB each, 25 MB per message). Immediate client check; error text "This file is too big (max 10 MB)".
- States per file: queued, uploading (percent), uploaded (check), failed (retry, remove), virus-scan pending (spinner, then ok). Leave-page warning while uploading.
- Mobile: uploads continue through the outbox if the network drops.

### 5.2 Excel import (W-MST-07, W-ENQ-10, W-QUO-06, D-IMP-01)
Stepper with 5 steps and clear progress:
1. **Download template** (with a sample row and Hindi help text).
2. **Upload** (drag or pick; progress bar).
3. **Validate** (server job; progress "Checking row 320 of 1,200", percent, estimated time; the user may leave the page and will be notified, EV-52).
4. **Preview** (summary tiles: rows OK, errors, warnings, duplicates; table with row-level errors highlighted; filter "Only errors"; download error file; nothing is partially imported).
5. **Approve and import** (confirm dialog with counts; progress; result screen with "Added 482, skipped 6" and a link to the audit entry).
Errors are plain: "Row 12: mobile number must be 10 digits" (EN/HI), never codes.

### 5.3 Exports and reports
Button state "Preparing..." then a toast "Export ready - Download" (and a bell notification) if it takes over 5 s; rows over 5,000 run as a background job; the user can continue working. Failure toast with retry. Expiring links (24 h).

### 5.4 Sync progress (mobile)
Outbox counter in Profile and on the home screen: "2 waiting to send"; per-item states; "Sync now" button; a success toast "All sent" after catching up. A "Syncing..." slim bar under the app bar while the outbox flushes.

### 5.5 Multi-step server processes
Posting a requirement shows a progress summary on the result screen: "Posted. Sent to 28 brokers: 20 delivered, 6 pending, 2 not reached" updating live (status chips from 03).

---

## 6. Error handling model

| Layer | Behaviour |
|---|---|
| Network | Offline banner, queue writes (mobile), retry with exponential backoff (1 s, 2 s, 4 s, up to 5 tries) for GET; user-visible Retry button |
| 4xx validation (`400/422`) | Map RFC 7807 `errors[]` to fields (10), show summary |
| 401 | Silent token refresh once; if it fails, "Your session has ended. Sign in again." preserving the draft and returning to the same screen after sign-in |
| 403 | Permission-denied state (no data leak); log for audit |
| 404 | Not-found result |
| 409 conflict | "Changed by another user" with Refresh |
| 429 | "Too many tries. Wait a minute." with a countdown |
| 5xx / timeout | Friendly generic error with Retry; request id in "Details" for staff; Partner shows "Call helpdesk" |
| Offline with expired token | Allow offline view; require sign-in only when syncing |
| Client crash | Error boundary (web, `react-error-boundary`) and `FlutterError.onError` show a "Something went wrong" screen with "Restart screen", reported to the crash service (Sentry); the draft is preserved |

Error codes map to i18n keys `err.<module>.<reason>` (04). Unknown codes show the generic message.

---

## 7. Accessibility of states
- Loading regions have `aria-busy="true"`; skeletons are `aria-hidden`; a visually hidden "Loading" live message is announced once.
- Errors use `role="alert"`; success toasts use `role="status"` (polite).
- Focus moves to the first error on submit, to the dialog on open and back to the trigger on close, and to the page heading after navigation.
- Empty-state action buttons are reachable first by keyboard.
- Mobile: `SemanticsService.announce` for toasts and sync results; snackbars last at least 6 s for screen-reader users (or until dismissed).
- All state text exists in English and Hindi; icons carry labels.

---

## 8. Acceptance checklist (per screen, Definition of Done)
1. All 11 states in 1.1 exist and were visually reviewed.
2. Skeleton shapes match the final layout.
3. Offline and outbox behaviour tested with airplane mode (mobile).
4. 403 and partial-permission variants tested with a limited role.
5. Toast versus inline choice follows 3.1.
6. Confirm and undo rules match 3.2 and 3.3.
7. Double-submit tested (rapid double click, Enter key, retry after timeout).
8. Real-time behaviour: no row jumping; pill shown; timer thresholds announced.
9. Import and upload progress and error states tested with bad files.
10. Hindi at 1.3x text scale has no clipping in any state.
