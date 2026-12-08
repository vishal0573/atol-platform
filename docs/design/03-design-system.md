# 03 - Design System

Status: Draft v2 (palette moved to the ATOL logo; UI kits named; colourful status system added).

One visual language across Web, Desktop (React) and the three Flutter apps. **We build on proven kits and do not build our own components** unless no kit component fits (section 5 lists the exceptions and why). Tokens live once in `packages/shared/design-tokens` (JSON) and are generated into the Ant Design theme (TypeScript) and the Flutter `ThemeData` (Dart). No raw hex in components.

Visual direction: the concept images (client-demo 01-16, mobile-demo M01-M12) set the layout (left sidebar, KPI tiles, pill badges, tinted cards, large mobile buttons). **The colours now come from the ATOL logo** (blue circle with an "A", lime-green truck cab, dark road), not the earlier navy and teal of the deck. The apps must look properly colourful: blue as the brand and action colour, lime as the accent and vendor/truck motif, and a clearly coloured status system (section 2).

---

## 0. UI kits and packages (named)

### 0.1 Web and Desktop (React 18 + TypeScript + Vite; Desktop = Electron loading the same build)
| Need | Kit / package | Notes |
|---|---|---|
| Base components | **Ant Design 5** (`antd`) | Theme via `ConfigProvider` (section 8) |
| Admin shell, page header, breadcrumbs | **@ant-design/pro-components** `ProLayout`, `PageContainer` | Sidebar, collapse, mobile drawer, menu from role permissions |
| Lists and registers | `ProTable` | Server-side pagination, column chooser, saved views, toolbar, search form |
| Forms | `ProForm`, `ProFormText`, `ProFormDigit`, `ProFormSelect`, `StepsForm`, `ModalForm`, `DrawerForm` | Used with `zod` schemas shared from `packages/shared` (see 10) |
| Detail pages | `ProDescriptions`, `ProCard`, `StatisticCard` | KPI tiles, summary panels |
| Icons | **@ant-design/icons** | Outlined by default; plus a small SVG set for vehicle types (the only custom icons) |
| Charts | **echarts-for-react** (Apache ECharts) | Theme registered from section 7 palettes |
| Maps | **@vis.gl/react-google-maps** | Branches, vendor base, routes (Phase 2) |
| i18n | `i18next`, `react-i18next` | See 04 |
| Dates | `dayjs` (AntD native) with `Asia/Kolkata` plugin | |
| Server state | `@tanstack/react-query` | Loading, retry, optimistic updates (see 09) |
| Virtual lists | `rc-virtual-list` (AntD built-in), `@tanstack/react-virtual` for inbox | |
| Phone input | `libphonenumber-js` | Validation of +91 numbers |
| Excel preview | `exceljs` / `xlsx` on server; AntD `Upload` + `Table` for preview | |

### 0.2 Flutter (Android and iOS; three flavors)
| Need | Package | Notes |
|---|---|---|
| Design language | **Material 3** (`useMaterial3: true`) with `ColorScheme.fromSeed` seeded from `#008CD1` plus explicit overrides (section 9) | |
| State | `flutter_riverpod` | |
| Navigation | `go_router` | Deep links from WhatsApp and push |
| Loading skeletons | `skeletonizer` (preferred) or `shimmer` | Skeleton from the real widget tree |
| Charts | `fl_chart` | Palettes from section 7 |
| OTP and PIN | `pinput` | 6-box OTP with SMS autofill |
| Voice | `speech_to_text` | hi-IN and en-IN |
| Images | `cached_network_image` | Avatars, attachments |
| Responsive | `flutter_screenutil` is **not** used (it breaks text scaling); we use `LayoutBuilder`, `MediaQuery` and `responsive_framework` for breakpoints | See 08 |
| Offline outbox | `drift` (SQLite) + `workmanager` | See 09 |
| Connectivity | `connectivity_plus` | |
| Forms | `flutter_form_builder` + `form_builder_validators` | See 10 |
| Phone | `phone_numbers_parser` | |
| Maps | `google_maps_flutter` | Phase 2 |
| Icons | Material Symbols (built-in `Icons`, rounded) | |
| Localisation | `flutter_localizations`, `intl` | |

The authoritative package list is `docs/architecture/08-package-catalog.md`; adding a package needs a one-line justification and a catalog update.

### 0.3 Rule on custom components
Use the kit component first. A custom component is allowed only when no kit component fits, must wrap kit primitives (so theming applies), and must carry a one-line justification in the PR. The approved custom components are listed in section 5.2.

---

## 1. Brand and colour tokens (from the ATOL logo)

Logo: blue circle with a white "A", a lime-green truck cab, a dark road, tagline "No Distance is too far". Sampled values: blue `#0084CC` to `#0090CC`, lime `#B4CC3C` to `#C0D854`.

### 1.1 Brand colours
| Role | Token | Hex | Use |
|---|---|---|---|
| Primary (ATOL blue) | `primary.500` | `#008CD1` | Brand surfaces, large icons, selected indicators, charts, focus ring, logo-adjacent graphics |
| Primary action | `primary.600` | `#0078B4` | **Buttons, links, active tabs, text-size blue** (white text on it is 4.8:1, AA) |
| Secondary (ATOL lime) | `secondary.500` | `#B5CC3A` | Accents, highlights, vendor and truck motif, success-adjacent bars, ribbons |
| Dark lime | `secondary.dark` | `#7A9A1E` | Lime **icons and graphics** on white (3.3:1, passes 3:1 for graphics only) |
| Lime text | `secondary.800` | `#65721E` | Lime-coloured **text** on white (5.3:1) |
| Dark / road | `ink` | `#292927` | Body text, text on lime (8.1:1 on lime) |
| Deep navy | `navy.500` | `#245484` | App bar, sidebar header, page headers (7.9:1 with white text) |
| Navy deep | `navy.700` | `#1A3F66` | Sidebar background |
| Navy darkest | `navy.900` | `#0F2742` | Sidebar hover, desktop title bar |

Note: bright `#008CD1` is 3.7:1 on white. It is fine for large text (24 px, or 19 px bold), icons and graphics, but **never for small body text or for button labels in white**; use `primary.600` for those.

### 1.2 Tonal scales (50-900)
Primary (blue):
| Step | Hex | Contrast on white |
|---|---|---|
| 50 | `#E7F6FE` | 1.1 |
| 100 | `#CAECFC` | 1.2 |
| 200 | `#9EDCFA` | 1.5 |
| 300 | `#69C8F7` | 1.9 |
| 400 | `#34B5F4` | 2.3 |
| **500** | `#008CD1` | 3.7 (graphics and large text only) |
| **600** | `#0078B4` | 4.8 (AA text and white-label buttons) |
| 700 | `#006292` | 6.6 |
| 800 | `#004D73` | 9.1 |
| 900 | `#003854` | 12.4 |

Secondary (lime):
| Step | Hex | Contrast on white | Use |
|---|---|---|---|
| 50 | `#F7F9EB` | 1.1 | Vendor tile bg |
| 100 | `#EDF2D4` | 1.2 | Tint |
| 200 | `#DFE7B1` | 1.3 | Tint |
| 300 | `#CDDA86` | 1.5 | Illustration |
| 400 | `#BBCD5B` | 1.8 | Illustration |
| **500** | `#B5CC3A` | 1.8 | Fill with `ink` text only (8.1:1) |
| 600 | `#9EB32E` | 2.4 | Fill with `ink` text (6.0:1) |
| 700 | `#819226` | 3.5 | Graphics and icons |
| 800 | `#65721E` | 5.3 | Text on white (AA) |
| 900 | `#4A5316` | 8.3 | Text |
(`secondary.dark #7A9A1E`, 3.3:1, sits between 700 and 800 and is the standard lime icon colour.)

Navy: `50 #EAF0F7`, `100 #C9D8E9`, `300 #6F93BC`, `500 #245484`, `700 #1A3F66`, `900 #0F2742`.
Neutrals: `grey.900 #1C2733` (headings), `ink #292927` (body), `grey.700 #3F4E5F`, `grey.600 #5B6B7F` (hint, minimum for text), `grey.400 #A9B4C1` (disabled), `grey.300 #D5DCE4` (borders), `grey.100 #EEF2F6` (table header, tints), `grey.50 #F6F8FA` (app background), `white #FFFFFF`.

Page backgrounds: `grey.50`. Cards: white with a 1 px `grey.300` border and an optional 4 px left edge in a status or primary colour (as in concept 01). The login screen and splash use white with a blue-to-lime road-line motif (section 10).

### 1.3 Contrast rules (WCAG 2.2 AA)
| Pair | Ratio | Rule |
|---|---|---|
| white on `primary.600` | 4.8 | Button labels, link on white |
| `primary.500` on white | 3.7 | Large text and graphics only |
| `ink` on `secondary.500` | 8.1 | Lime buttons and ribbons use dark text |
| white on lime | 1.8 | **Never** |
| `secondary.800` on white | 5.3 | Lime-green text |
| white on `navy.500` | 7.9 | Headers |
| `ink` on white | 14.6 | Body |
| Status text on its tint | 6.2 to 8.5 (see 2.1) | Badges |

---

## 2. Status system (colourful and consistent)

### 2.1 Semantic colour set
One set of ten colours is reused for every entity, so a colour always means the same thing:
- **Blue** = information, sent or new (posted, new, seen).
- **Indigo** = work in progress (quoting, under review, acknowledged).
- **Green** = success, done, accepted, active.
- **Amber** = warning, waiting, due soon, partial.
- **Red** = danger, failed, overdue.
- **Grey** = neutral, draft, closed, inactive.
- **Teal** = read, received by the person (message read).
- **Yellow / Orange / Red / Dark red** = escalation levels 1 to 4 (also Orange = suspended, urgent).

| Colour | Solid (icon, border, dot) | Tint (badge background) | Text on tint | Label colour on solid fill |
|---|---|---|---|---|
| Blue | `#0078B4` | `#E1F1FA` | `#004D73` | White |
| Green | `#1A7F46` | `#DDF2E5` | `#14633A` | White |
| Amber | `#E39B2D` | `#FFF1D6` | `#7A4A00` | #292927 |
| Red | `#C62F2F` | `#FBE4E4` | `#8E1F1F` | White |
| Grey | `#5B6B7F` | `#EEF2F6` | `#3F4E5F` | White |
| Indigo | `#5B4BC4` | `#ECE9FB` | `#3D2F9A` | White |
| Teal | `#0B7F8C` | `#DDF2F4` | `#075A64` | White |
| Yellow | `#F2C200` | `#FFF7CC` | `#6B5400` | #292927 |
| Orange | `#E8730C` | `#FFE9D6` | `#8A3F00` | #292927 |
| DarkRed | `#7F1D1D` | `#F3D9D9` | `#7F1D1D` | White |

Rendering rule: a status **badge** is a pill with `Tint` background, 1 px `Solid` border, the `Solid`-coloured icon, and `Text on tint` label (all combinations pass AA, 6.2:1 or better). A **solid** variant (used for blacklisted, escalated, selected-for-job, critical) fills with `Solid` and the label colour in the last column. Yellow, Orange and Amber solids carry dark labels (`#292927`).

**Colour-blind safety.** Colour is never the only signal:
1. Every status has a unique icon and a text label (table below); two statuses that share a colour never share an icon within one entity.
2. Hue pairs that confuse (red and green; orange and yellow; indigo and blue) are separated by icon shape and by fill style: positive states use a check/flag glyph, negative states an x/stop/warning glyph, waiting states a clock/hourglass.
3. Escalation levels also show the number (L1 to L4) inside the badge and increase in border weight (1 px, 1.5 px, 2 px, 2 px solid fill).
4. Charts add markers, dash patterns and direct labels (section 7).
5. The palette was reviewed against deuteranopia and protanopia simulations before release (checklist item in section 12).

### 2.2 Master status table
Every status of every entity. `Solid` is the icon/border/dot colour; `Tint` is the badge background. AntD icon names are from `@ant-design/icons`; Material icon names are Material Symbols (Flutter `Icons.<name>`). Hindi labels follow the glossary in 04 and may be shortened on small chips.

| Entity | Key | English | Hindi | Colour | Solid | Tint | AntD icon | Material icon |
|---|---|---|---|---|---|---|---|---|
| Enquiry | `draft` | Draft | ड्राफ्ट | Grey | `#5B6B7F` | `#EEF2F6` | `EditOutlined` | `edit_note` |
| Enquiry | `scheduled` | Scheduled | तय समय पर | Grey | `#5B6B7F` | `#EEF2F6` | `ScheduleOutlined` | `schedule` |
| Enquiry | `posted` | Posted | भेजा गया | Blue | `#0078B4` | `#E1F1FA` | `SendOutlined` | `send` |
| Enquiry | `quoting` | Quoting | कोटेशन आ रहे हैं | Indigo | `#5B4BC4` | `#ECE9FB` | `MessageOutlined` | `request_quote` |
| Enquiry | `paused` | Paused | रुका हुआ | Grey | `#5B6B7F` | `#EEF2F6` | `PauseCircleOutlined` | `pause_circle` |
| Enquiry | `under_evaluation` | Under evaluation | जाँच में | Indigo | `#5B4BC4` | `#ECE9FB` | `FileSearchOutlined` | `fact_check` |
| Enquiry | `rate_sent` | Rate sent to client | रेट क्लाइंट को भेजा | Green | `#1A7F46` | `#DDF2E5` | `FileDoneOutlined` | `task_alt` |
| Enquiry | `rate_not_updated` | Rate not updated | रेट अपडेट नहीं | Red | `#C62F2F` | `#FBE4E4` | `ExclamationCircleOutlined` | `error` |
| Enquiry | `converted` | Converted | प्लेसमेंट बना | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Enquiry | `closed_won` | Closed - won | बंद - बिज़नेस मिला | Green | `#1A7F46` | `#DDF2E5` | `TrophyOutlined` | `emoji_events` |
| Enquiry | `closed_lost` | Closed - lost | बंद - बिज़नेस नहीं मिला | Grey | `#5B6B7F` | `#EEF2F6` | `CloseCircleOutlined` | `cancel` |
| Enquiry | `closed_no_response` | Closed - no response | बंद - जवाब नहीं आया | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `do_not_disturb_on` |
| Enquiry | `expired` | Expired | समय खत्म | Grey | `#5B6B7F` | `#EEF2F6` | `FieldTimeOutlined` | `timer_off` |
| Enquiry | `cancelled` | Cancelled | रद्द | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| Placement | `draft` | Draft | ड्राफ्ट | Grey | `#5B6B7F` | `#EEF2F6` | `EditOutlined` | `edit_note` |
| Placement | `posted` | Posted | भेजा गया | Blue | `#0078B4` | `#E1F1FA` | `SendOutlined` | `send` |
| Placement | `quotes_received` | Quotes received | कोटेशन आ गए | Indigo | `#5B4BC4` | `#ECE9FB` | `InboxOutlined` | `inbox` |
| Placement | `vendor_selected` | Vendor selected | वेंडर चुना गया | Indigo | `#5B4BC4` | `#ECE9FB` | `UserAddOutlined` | `how_to_reg` |
| Placement | `partially_placed` | Partially placed | कुछ गाड़ियाँ तय | Amber | `#E39B2D` | `#FFF1D6` | `PieChartOutlined` | `pie_chart` |
| Placement | `fully_placed` | Fully placed | सभी गाड़ियाँ तय | Green | `#1A7F46` | `#DDF2E5` | `CarOutlined` | `local_shipping` |
| Placement | `completed` | Completed | पूरा हुआ | Green | `#1A7F46` | `#DDF2E5` | `FlagOutlined` | `flag_circle` |
| Placement | `failed` | Failed | असफल | Red | `#C62F2F` | `#FBE4E4` | `CloseCircleOutlined` | `cancel` |
| Placement | `cancelled` | Cancelled | रद्द | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| Placement | `overdue` | Overdue | देर हो गई | Red | `#C62F2F` | `#FBE4E4` | `WarningOutlined` | `warning` |
| Allocation line | `pending` | Pending | बाकी | Grey | `#5B6B7F` | `#EEF2F6` | `HourglassOutlined` | `hourglass_empty` |
| Allocation line | `selected` | Selected (vehicle details awaited) | चुना गया, गाड़ी की जानकारी बाकी | Amber | `#E39B2D` | `#FFF1D6` | `FormOutlined` | `pending_actions` |
| Allocation line | `confirmed` | Confirmed | पक्का | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Allocation line | `completed` | Completed (reported for loading) | पूरा, लोडिंग पर पहुँची | Green | `#1A7F46` | `#DDF2E5` | `FlagOutlined` | `flag` |
| Allocation line | `backed_out` | Vendor backed out | ऐन वक्त पर मना किया | Red | `#C62F2F` | `#FBE4E4` | `RollbackOutlined` | `undo` |
| Allocation line | `cancelled` | Cancelled | रद्द | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| Quote | `submitted` | Submitted | कोटेशन आया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `paid` |
| Quote | `withdrawn` | Withdrawn | वापस लिया | Grey | `#5B6B7F` | `#EEF2F6` | `RollbackOutlined` | `undo` |
| Quote | `declined` | Declined | मना किया | Grey | `#5B6B7F` | `#EEF2F6` | `CloseOutlined` | `close` |
| Quote | `selected` | Selected | चुना गया | Green | `#1A7F46` | `#DDF2E5` | `StarFilled` | `verified` |
| Quote | `not_selected` | Not selected | नहीं चुना गया | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `remove_circle_outline` |
| Quote | `expired` | Expired | समय खत्म | Grey | `#5B6B7F` | `#EEF2F6` | `FieldTimeOutlined` | `timer_off` |
| Quote | `late` | Late quote | देर से आया | Amber | `#E39B2D` | `#FFF1D6` | `ClockCircleOutlined` | `schedule` |
| Quote | `revised` | Revised | बदला गया | Indigo | `#5B4BC4` | `#ECE9FB` | `EditOutlined` | `edit` |
| Quote | `not_sent_phone` | Not sent (taken on phone) | भेजा नहीं गया | Amber | `#E39B2D` | `#FFF1D6` | `DisconnectOutlined` | `cloud_off` |
| Vendor contact (per requirement) | `sent` | Sent | भेजा | Grey | `#5B6B7F` | `#EEF2F6` | `SendOutlined` | `send` |
| Vendor contact (per requirement) | `delivered` | Delivered | पहुँच गया | Grey | `#5B6B7F` | `#EEF2F6` | `CheckOutlined` | `check` |
| Vendor contact (per requirement) | `seen` | Seen | देख लिया | Blue | `#0078B4` | `#E1F1FA` | `EyeOutlined` | `visibility` |
| Vendor contact (per requirement) | `called` | Called | कॉल किया | Blue | `#0078B4` | `#E1F1FA` | `PhoneOutlined` | `call` |
| Vendor contact (per requirement) | `quoted` | Quoted | कोटेशन आया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `paid` |
| Vendor contact (per requirement) | `declined` | Declined | मना किया | Grey | `#5B6B7F` | `#EEF2F6` | `CloseOutlined` | `close` |
| Vendor contact (per requirement) | `not_reachable` | Not reachable | फोन नहीं लगा | Red | `#C62F2F` | `#FBE4E4` | `StopOutlined` | `phone_disabled` |
| Vendor | `pending_approval` | Pending approval | मंज़ूरी बाकी | Amber | `#E39B2D` | `#FFF1D6` | `ClockCircleOutlined` | `hourglass_top` |
| Vendor | `active` | Active | चालू | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Vendor | `inactive` | Inactive | बंद | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `do_not_disturb_on` |
| Vendor | `suspended` | Suspended | कुछ समय के लिए रोका | Orange | `#E8730C` | `#FFE9D6` | `PauseCircleOutlined` | `pause_circle` |
| Vendor | `blacklisted` | Blacklisted | ब्लैकलिस्ट | DarkRed | `#7F1D1D` | `#F3D9D9` | `StopOutlined` | `block` |
| Vendor app status | `not_invited` | Not invited | बुलावा नहीं भेजा | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `person_off` |
| Vendor app status | `invited` | Invited | बुलावा भेजा | Blue | `#0078B4` | `#E1F1FA` | `SendOutlined` | `forward_to_inbox` |
| Vendor app status | `installed` | Installed | ऐप इंस्टॉल | Indigo | `#5B4BC4` | `#ECE9FB` | `MobileOutlined` | `install_mobile` |
| Vendor app status | `active` | App active | ऐप चालू | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Fleet vehicle | `available` | Available | खाली | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Fleet vehicle | `on_trip` | On trip | सफर में | Blue | `#0078B4` | `#E1F1FA` | `CarOutlined` | `local_shipping` |
| Fleet vehicle | `maintenance` | Under maintenance | मरम्मत में | Amber | `#E39B2D` | `#FFF1D6` | `ToolOutlined` | `build` |
| Partner vehicle | `free` | Free | खाली है | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Partner vehicle | `not_available` | Not available | खाली नहीं | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `remove_circle_outline` |
| Partner vehicle | `pending_verification` | Pending verification | ATOL की जाँच बाकी | Amber | `#E39B2D` | `#FFF1D6` | `ClockCircleOutlined` | `hourglass_top` |
| Task | `open` | Open (not acknowledged) | नया | Blue | `#0078B4` | `#E1F1FA` | `BellOutlined` | `notifications_active` |
| Task | `acknowledged` | Acknowledged / in progress | देख लिया, काम चालू | Indigo | `#5B4BC4` | `#ECE9FB` | `SyncOutlined` | `autorenew` |
| Task | `paused` | Paused | रुका हुआ | Grey | `#5B6B7F` | `#EEF2F6` | `PauseCircleOutlined` | `pause_circle` |
| Task | `completed` | Completed | हो गया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `task_alt` |
| Task | `cancelled` | Cancelled | रद्द | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| Task timer chip (overlay) | `on_track` | On track | समय पर | Green | `#1A7F46` | `#DDF2E5` | `ClockCircleOutlined` | `schedule` |
| Task timer chip (overlay) | `due_soon` | Due soon | जल्दी करें | Amber | `#E39B2D` | `#FFF1D6` | `FieldTimeOutlined` | `alarm` |
| Task timer chip (overlay) | `overdue` | Overdue | देर हो गई | Red | `#C62F2F` | `#FBE4E4` | `WarningOutlined` | `warning` |
| Task flag (overlay) | `needs_reassignment` | Needs reassignment | किसी और को देना ज़रूरी | Orange | `#E8730C` | `#FFE9D6` | `UserSwitchOutlined` | `switch_account` |
| Escalation level | `l0` | No escalation | कोई एस्केलेशन नहीं | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `remove_circle_outline` |
| Escalation level | `l1` | Level 1 - Branch Manager | स्तर 1 - ब्रांच मैनेजर | Yellow | `#F2C200` | `#FFF7CC` | `WarningOutlined` | `warning` |
| Escalation level | `l2` | Level 2 - Regional Manager | स्तर 2 - रीजनल मैनेजर | Orange | `#E8730C` | `#FFE9D6` | `AlertOutlined` | `notification_important` |
| Escalation level | `l3` | Level 3 - Zonal Head | स्तर 3 - ज़ोनल हेड | Red | `#C62F2F` | `#FBE4E4` | `ExclamationCircleFilled` | `report` |
| Escalation level | `l4` | Level 4 - GM / VP (critical) | स्तर 4 - GM / VP (गंभीर) | DarkRed | `#7F1D1D` | `#F3D9D9` | `ThunderboltFilled` | `crisis_alert` |
| Email thread | `new` | New | नया | Blue | `#0078B4` | `#E1F1FA` | `MailOutlined` | `mark_email_unread` |
| Email thread | `in_progress` | In progress | काम चालू | Indigo | `#5B4BC4` | `#ECE9FB` | `EditOutlined` | `edit_note` |
| Email thread | `replied` | Replied | जवाब दिया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `mark_email_read` |
| Email thread | `closed` | Closed | बंद | Grey | `#5B6B7F` | `#EEF2F6` | `InboxOutlined` | `archive` |
| Email thread | `reply_overdue` | Reply overdue | जवाब में देर | Red | `#C62F2F` | `#FBE4E4` | `WarningOutlined` | `warning` |
| Email thread | `urgent` | Urgent | ज़रूरी | Orange | `#E8730C` | `#FFE9D6` | `FireOutlined` | `priority_high` |
| WhatsApp conversation | `new` | New | नया | Blue | `#0078B4` | `#E1F1FA` | `MessageOutlined` | `mark_chat_unread` |
| WhatsApp conversation | `assigned` | Assigned | सौंपा गया | Indigo | `#5B4BC4` | `#ECE9FB` | `UserSwitchOutlined` | `assignment_ind` |
| WhatsApp conversation | `replied` | Replied | जवाब दिया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `mark_chat_read` |
| WhatsApp conversation | `resolved` | Resolved | निपट गया | Grey | `#5B6B7F` | `#EEF2F6` | `CheckOutlined` | `task_alt` |
| Message delivery | `queued` | Queued | कतार में | Grey | `#5B6B7F` | `#EEF2F6` | `ClockCircleOutlined` | `schedule` |
| Message delivery | `sent` | Sent | भेजा | Grey | `#5B6B7F` | `#EEF2F6` | `CheckOutlined` | `check` |
| Message delivery | `delivered` | Delivered | पहुँच गया | Blue | `#0078B4` | `#E1F1FA` | `CheckOutlined` | `done_all` |
| Message delivery | `read` | Read | देख लिया | Teal | `#0B7F8C` | `#DDF2F4` | `EyeOutlined` | `visibility` |
| Message delivery | `failed` | Failed | नहीं गया | Red | `#C62F2F` | `#FBE4E4` | `CloseCircleOutlined` | `error` |
| Message delivery | `suppressed` | Suppressed (quiet hours or opt-out) | रोका गया | Grey | `#5B6B7F` | `#EEF2F6` | `NotificationOutlined` | `notifications_off` |
| Message delivery | `sms_fallback` | Sent by SMS fallback | SMS से भेजा | Amber | `#E39B2D` | `#FFF1D6` | `MessageOutlined` | `sms` |
| Message delivery | `not_reached` | Not reached | पहुँचा नहीं | Red | `#C62F2F` | `#FBE4E4` | `StopOutlined` | `phone_disabled` |
| Blacklist entry | `requested` | Requested | अनुरोध भेजा | Amber | `#E39B2D` | `#FFF1D6` | `FormOutlined` | `pending_actions` |
| Blacklist entry | `approved_scheduled` | Approved, starts later | मंज़ूर, बाद में लागू | Indigo | `#5B4BC4` | `#ECE9FB` | `CalendarOutlined` | `event_upcoming` |
| Blacklist entry | `active_blacklist` | Blacklisted | ब्लैकलिस्ट | DarkRed | `#7F1D1D` | `#F3D9D9` | `StopOutlined` | `block` |
| Blacklist entry | `active_suspension` | Suspended | कुछ समय के लिए रोका | Orange | `#E8730C` | `#FFE9D6` | `PauseCircleOutlined` | `pause_circle` |
| Blacklist entry | `reinstatement_requested` | Reinstatement requested | दोबारा चालू करने का अनुरोध | Amber | `#E39B2D` | `#FFF1D6` | `RedoOutlined` | `pending_actions` |
| Blacklist entry | `reinstated` | Reinstated | दोबारा चालू | Green | `#1A7F46` | `#DDF2E5` | `RedoOutlined` | `restore` |
| Blacklist entry | `rejected` | Rejected | अनुरोध नामंज़ूर | Grey | `#5B6B7F` | `#EEF2F6` | `CloseCircleOutlined` | `cancel` |
| Blacklist entry | `expired` | Expired (suspension ended) | अवधि पूरी | Grey | `#5B6B7F` | `#EEF2F6` | `FieldTimeOutlined` | `timer_off` |
| Approval request | `pending` | Pending | मंज़ूरी बाकी | Amber | `#E39B2D` | `#FFF1D6` | `ClockCircleOutlined` | `hourglass_top` |
| Approval request | `approved` | Approved | मंज़ूर | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Approval request | `rejected` | Rejected | नामंज़ूर | Red | `#C62F2F` | `#FBE4E4` | `CloseCircleOutlined` | `cancel` |
| Approval request | `cancelled` | Cancelled | रद्द | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| Follow-up / promise | `open` | Open | बाकी | Blue | `#0078B4` | `#E1F1FA` | `ClockCircleOutlined` | `schedule` |
| Follow-up / promise | `done` | Done | हो गया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `task_alt` |
| Follow-up / promise | `missed` | Missed | छूट गया | Red | `#C62F2F` | `#FBE4E4` | `WarningOutlined` | `warning` |
| Follow-up / promise | `cancelled` | Cancelled | रद्द | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| WhatsApp template | `draft` | Draft | ड्राफ्ट | Grey | `#5B6B7F` | `#EEF2F6` | `EditOutlined` | `edit_note` |
| WhatsApp template | `pending` | Pending Meta approval | Meta की मंज़ूरी बाकी | Amber | `#E39B2D` | `#FFF1D6` | `ClockCircleOutlined` | `hourglass_top` |
| WhatsApp template | `approved` | Approved | मंज़ूर | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| WhatsApp template | `rejected` | Rejected | नामंज़ूर | Red | `#C62F2F` | `#FBE4E4` | `CloseCircleOutlined` | `cancel` |
| WhatsApp template | `paused` | Paused | रुका हुआ | Orange | `#E8730C` | `#FFE9D6` | `PauseCircleOutlined` | `pause_circle` |
| WhatsApp template | `disabled` | Disabled | बंद | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `do_not_disturb_on` |
| Import / sync job | `uploaded` | Uploaded | अपलोड हुआ | Grey | `#5B6B7F` | `#EEF2F6` | `UploadOutlined` | `upload_file` |
| Import / sync job | `validated` | Validated | जाँच पूरी | Blue | `#0078B4` | `#E1F1FA` | `FileSearchOutlined` | `fact_check` |
| Import / sync job | `approved` | Approved | मंज़ूर | Indigo | `#5B4BC4` | `#ECE9FB` | `CheckOutlined` | `thumb_up` |
| Import / sync job | `committed` | Committed | दर्ज हो गया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Import / sync job | `failed` | Failed | असफल | Red | `#C62F2F` | `#FBE4E4` | `CloseCircleOutlined` | `error` |
| Import / sync job | `rejected` | Rejected | नामंज़ूर | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `block` |
| Import / sync job | `partial` | Partial | आंशिक | Amber | `#E39B2D` | `#FFF1D6` | `PieChartOutlined` | `pie_chart` |
| Quote link / token | `issued` | Issued | जारी | Blue | `#0078B4` | `#E1F1FA` | `LinkOutlined` | `link` |
| Quote link / token | `consumed` | Used | इस्तेमाल हो गया | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Quote link / token | `revoked` | Revoked | रद्द किया गया | Grey | `#5B6B7F` | `#EEF2F6` | `StopOutlined` | `link_off` |
| Quote link / token | `expired` | Expired | समय खत्म | Grey | `#5B6B7F` | `#EEF2F6` | `FieldTimeOutlined` | `timer_off` |
| User | `active` | Active | चालू | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| User | `locked` | Locked | लॉक | Red | `#C62F2F` | `#FBE4E4` | `LockOutlined` | `lock` |
| User | `disabled` | Disabled | बंद | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `do_not_disturb_on` |
| Employee | `active` | Active | चालू | Green | `#1A7F46` | `#DDF2E5` | `CheckCircleOutlined` | `check_circle` |
| Employee | `on_leave` | On leave (delegate active) | छुट्टी पर | Indigo | `#5B4BC4` | `#ECE9FB` | `CalendarOutlined` | `event_busy` |
| Employee | `inactive` | Inactive | निष्क्रिय | Grey | `#5B6B7F` | `#EEF2F6` | `MinusCircleOutlined` | `do_not_disturb_on` |
| Employee | `exited` | Exited | नौकरी छोड़ी | Grey | `#5B6B7F` | `#EEF2F6` | `LogoutOutlined` | `logout` |

Additional rules:
- **Timer chip thresholds** (also see the Task timer chip rows): more than 50 percent of the window left = Green "on track"; 25 to 50 percent = Blue; under 25 percent = Amber "due soon"; overdue = Red bold with text "Overdue 8 min / 8 मिनट देर"; paused = Grey. The chip always includes the remaining time as text.
- **Priority:** Normal = Grey dot, Urgent = Orange with flame icon (`FireOutlined`, `priority_high`), Critical = Red solid with `ExclamationCircleFilled`.
- **Rate vs benchmark** (variance, D-37): at or below the benchmark Green with down-arrow; up to +10 percent above Amber with up-arrow; more than +10 percent above Red with up-arrow; fewer than 5 samples (3 for month-to-date) Grey "low sample" and no band. Always the signed percentage as text. The two-sided 5 / 15 percent steps apply only to the diverging chart palette.
- **Overlay badges** (Escalated, Overdue) sit beside the main status and never replace it.
- **Labels in the table are the exact text shown to users.** Notes for the reader go here, not in the label: Placement and Task timer "Overdue" are overlay flags; Quote "Late quote" and "Revised" are badges beside the quote status, not statuses; Message delivery "Sent by SMS fallback" and "Not reached" are channel notes; Import / sync job "Partial" applies to sync jobs.
- Row colouring: never colour whole rows; colour the status badge and the timer cell only.

### 2.3 Vehicle-source colours (chips and charts, used everywhere)
| Source | Colour | Hex | Icon (AntD / Material) | Hindi |
|---|---|---|---|---|
| Own fleet | ATOL blue | `#008CD1` | `CarOutlined` / `local_shipping` | अपनी गाड़ी |
| Lorry owner | Dark lime | `#7A9A1E` | `UserOutlined` / `person` | गाड़ी मालिक |
| Broker | Amber | `#E39B2D` | `TeamOutlined` / `groups` | ब्रोकर |
| Broker-cum-owner | Teal | `#0B7F8C` | `ApartmentOutlined` / `handshake` | ब्रोकर और मालिक |
Chip tint backgrounds: blue `#E1F1FA`, lime `#F1F6DA`, amber `#FFF1D6`, teal `#DDF2F4`; text uses the matching dark text colour (blue `#004D73`, lime `#4A5316`, amber `#7A4A00`, teal `#075A64`).

### 2.4 Zone colours
Zones need colours that do not collide with the status or source sets, and carry a letter badge (N, E, S, W).
| Zone | Hex | Tint | Hindi |
|---|---|---|---|
| North | `#3B5BDB` | `#E5EBFC` | उत्तर |
| East | `#E8730C` | `#FFE9D6` | पूर्व |
| South | `#2E9E6B` | `#DDF3E8` | दक्षिण |
| West | `#A855A8` | `#F5E3F5` | पश्चिम |

---

## 3. Typography

Fonts: **Noto Sans** (Latin) and **Noto Sans Devanagari** (Hindi), bundled locally (apps must work offline), weights 400, 500, 700. Stack: `'Noto Sans', 'Noto Sans Devanagari', 'Segoe UI', system-ui, sans-serif`. Tabular numerals on in tables and rate fields.

Devanagari rules: line height about 1.2 times the Latin value; no letter-spacing; no italics; no faux bold; no uppercase transform. The logo tagline is the only italic.

### 3.1 Web and Desktop scale
| Token | Size / line Latin | Size / line Hindi | Weight | Use |
|---|---|---|---|---|
| `display` | 28 / 36 | 28 / 44 | 700 | Page title |
| `h1` | 22 / 30 | 22 / 38 | 700 | Section |
| `h2` | 18 / 26 | 18 / 32 | 700 | Card title |
| `h3` | 16 / 24 | 16 / 30 | 500 | Subsection |
| `body` | 14 / 22 | 14 / 26 | 400 | Default (Desktop ops 15 / 24) |
| `body-strong` | 14 / 22 | 14 / 26 | 500 | Labels, table header |
| `caption` | 13 / 18 | 13 / 22 | 400 | Hints; never below 13 |
| `kpi` | 36 / 40 | 36 / 48 | 700 | KPI number |

### 3.2 Mobile scale (sp)
| Token | Size / line Latin | Size / line Hindi | Weight | Use |
|---|---|---|---|---|
| `title-lg` | 24 / 32 | 24 / 40 | 700 | Screen title |
| `title` | 20 / 28 | 20 / 34 | 700 | Card title |
| `body-lg` | 18 / 26 | 18 / 32 | 500 | Partner primary text, labels |
| `body` | 16 / 24 | 16 / 30 | 400 | Partner body |
| `body-sm` | 14 / 20 | 14 / 26 | 400 | Staff secondary |
| `label` | 14 / 20 | 14 / 24 | 700 | Chips, buttons (Partner button 18) |
| `number-lg` | 32 / 40 | 32 / 44 | 700 | Rate input |

Text scaling must work to 1.3x without breaking and remain usable to 2.0x (see 08).

---

## 4. Spacing, radius, elevation, grid
| Token | Value |
|---|---|
| Spacing scale (4 px base) | 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 |
| Page padding | Web 24 (16 below 768); mobile 16 |
| Card padding | 16 to 20 |
| Field gap | 16 web, 20 mobile |
| Radius `sm` / `md` / `lg` / `pill` | 6 / 10 / 16 / 999 |
| Elevation 0 | 1 px border `grey.300` (default cards) |
| Elevation 1 | `0 1px 2px rgba(36,84,132,.08)` |
| Elevation 2 | `0 4px 12px rgba(36,84,132,.12)` (dropdowns, drawers) |
| Elevation 3 | `0 12px 32px rgba(36,84,132,.18)` (dialogs, alert pop-ups) |
| Layout grid | See 08 |
| Z-order | content 0, sticky 10, drawer 100, modal 200, toast 300, critical alert 400 |

---

## 5. Component to kit mapping

### 5.1 Mapping
| Design-system component | Web / Desktop (Ant Design 5 + Pro) | Flutter (Material 3 + packages) | States |
|---|---|---|---|
| App shell, sidebar, top bar | `ProLayout` (navy sidebar, collapse, mobile drawer) | `Scaffold` + `NavigationBar` / `NavigationRail` (tablet) + `AppBar` | expanded, collapsed, mobile drawer |
| Page header, breadcrumb | `PageContainer` | `SliverAppBar` / `AppBar` | |
| Primary / secondary / danger button | `Button` (`type=primary`, `danger`) | `FilledButton`, `OutlinedButton`, `TextButton` | default, hover, pressed, focus, disabled, loading |
| Icon button | `Button shape=circle` | `IconButton` | with tooltip and semantics label |
| Text input | `ProFormText`, `Input` | `TextFormField` (`flutter_form_builder`) | default, focus, filled, error, disabled, read-only |
| Rate / amount input | `ProFormDigit` with `prefix="₹"` and formatter | `TextFormField` + `CurrencyInputFormatter` (intl) | as input plus unusual-value hint |
| Phone | `ProFormText` + `libphonenumber-js` rule | `phone_numbers_parser` + `FormBuilderTextField` | |
| OTP | `Input.OTP` | `pinput` | filled, error, resend countdown |
| Select, autocomplete | `ProFormSelect`, `AutoComplete` | `DropdownMenu`, `SearchAnchor` / `Autocomplete` | open, searching, empty, loading |
| Date / time | `ProFormDatePicker`, `DatePicker` | `showDatePicker` / `showTimePicker` | |
| Checkbox, radio, switch | `Checkbox`, `Radio`, `Switch` | `Checkbox`, `RadioListTile`, `Switch` | |
| Filter chips, segmented | `Segmented`, `Tag.CheckableTag` | `SegmentedButton`, `FilterChip` | selected, unselected |
| Status badge | `Tag` with token styles (shared `StatusBadge`) | `Chip` (shared `StatusChip`) | per section 2 |
| Timer chip | `Tag` + `Statistic.Countdown` | `Chip` + `Ticker` | thresholds per 2.2 |
| KPI tile | `StatisticCard` (ProCard) | `Card` + `Text` | normal, attention, loading |
| Table / register | `ProTable` | `ListView.builder` of `Card` list items | see 6 |
| Detail page | `ProDescriptions`, `ProCard` | `ListView` of `Card` sections | |
| Multi-step form | `StepsForm` | `Stepper` / `PageView` with step dots | |
| Drawer / modal form | `DrawerForm`, `ModalForm` | `showModalBottomSheet` | |
| Dialog | `Modal.confirm` | `AlertDialog` | one at a time |
| Toast | `message`, `notification` | `ScaffoldMessenger` `SnackBar` | success, error, warning, with undo |
| Banner | `Alert banner` | `MaterialBanner` | offline, system |
| Tabs | `Tabs` | `TabBar`, `NavigationBar` | |
| Skeleton | `Skeleton`, `ProTable loading` | `skeletonizer` | |
| Empty state | `Empty` (custom image) | custom `EmptyState` (see 5.2) | |
| Result / success page | `Result` | custom `ResultView` (5.2) | |
| Progress | `Progress`, `Spin` | `LinearProgressIndicator`, `CircularProgressIndicator` | |
| Steps / timeline | `Steps`, `Timeline` | `Stepper`, custom timeline (5.2) | |
| Charts | `echarts-for-react` | `fl_chart` | loading, no data, error |
| Map | `@vis.gl/react-google-maps` | `google_maps_flutter` | |
| Upload | `Upload.Dragger` | `file_picker` + progress | |
| Voice button | `Button` + Web Speech where supported | `speech_to_text` + `IconButton` | idle, listening, processing, error |
| Pull to refresh (mobile) | n/a (refresh button) | `RefreshIndicator` | |
| Notification bell / centre | `Badge` + `Drawer` + `List` | `Badge` + route | |
| Avatar / vendor chip | `Avatar`, `Tag` | `CircleAvatar`, `Chip` | |
| Language switch | `Segmented` EN / हिन्दी | `SegmentedButton` | |

### 5.2 Approved custom components (no kit component fits)
| Component | Why custom | Built from |
|---|---|---|
| `StatusBadge` / `StatusChip` | Single source for the status table in 2.2; kits have generic tags only | AntD `Tag` / Material `Chip` |
| `RateInput` words echo | Indian number-to-words in Hindi and English, no kit equivalent | Kit text field plus helper text |
| `ContactStatusChain` | Sent, Delivered, Seen, Called, Quoted mini-stepper per broker row | AntD `Steps size=small` / `Row` of icons |
| `EscalationLadder` | Horizontal L1 to L4 with current level | AntD `Steps` |
| `DeliveryStateChip` | "Not sent" offline outbox states on mobile | Material `Chip` |
| `EmptyState` and `ResultView` (Flutter) | No Material equivalent | `Column`, `Icon`, `FilledButton` |
| `Timeline` (Flutter) | No Material equivalent | `ListView` + `CustomPaint` line |
| `VehicleTypeTile` | Picture tiles for container, open body, trailer, tanker | `Card` / `InkWell` |

All custom components are in `packages/shared/ui` (web) and `apps/mobile/lib/core/widgets` (Flutter) with tests at every state.

### 5.3 Component sizing
| Item | Web | Desktop ops | Mobile staff | Partner |
|---|---|---|---|---|
| Button height | 40 | 36 | 48 | 56 |
| Input height | 40 | 36 | 52 | 56 |
| Row height | 48 / 36 compact | 36 | 72 card | 88 card |
| Icon | 16-20 | 16 | 24 | 28 |
| Min touch target | 32 | 32 | 48 | 48, spacing 8 |

---

## 6. Data table rules (ProTable)
1. **Server-side pagination, sort and filter** from the first row; page sizes 25, 50, 100; total count shown.
2. 8 to 10 default columns; column chooser (`columnsState`) for the rest; ID column fixed left, actions fixed right on narrow windows.
3. Column order: ID (link), primary entity (route or customer), vehicle, progress, timer, status badge, owner, actions.
4. Numbers right-aligned with tabular figures and Indian grouping; unit in the header ("Rate (₹)"). Text left-aligned.
5. Header `grey.100`, row hover `primary.50`, selected `primary.100`.
6. Overdue: red text on the timer cell with icon; never whole-row colours.
7. Row click opens the detail drawer; the ID link opens the full page; at most 2 icon actions plus a more menu.
8. Filter chips with counts above the table; saved views; clear-all.
9. Inline edit only for the quote grid rate cell and allocation lines; Enter or blur saves with undo.
10. Bulk action bar on selection; destructive bulk actions confirm with count.
11. Empty state differentiates "nothing yet" from "no results for filters".
12. Every number drills down to its list.
13. Confidential columns are absent, not blurred, and leave no gap.
14. Export respects filters and permissions; job above 5,000 rows.
15. Live rows update in place with a 1 s highlight; the list never reorders under the cursor; a "3 new - refresh" pill appears instead.
16. Dates `03-Dec-2026`, time `10:45 am`; relative time under 24 h with absolute tooltip.
17. Hindi: headers wrap to 2 lines; IDs, numbers and route names never truncate.
18. Below 1024 px, tables switch per 08 (column priority, then card list).

---

## 7. Chart rules (analytics, ECharts and fl_chart)

Principles: one question per chart, direct value labels, bilingual axis text, never colour alone, table toggle for screen readers and low-literacy readers, simple charts on mobile.

### 7.1 Palettes
**Categorical (8, in order; harmonised with brand blue and lime; red is reserved for bad and not used here):**
| # | Name | Hex | Marker |
|---|---|---|---|
| 1 | ATOL blue | `#008CD1` | circle |
| 2 | Dark lime | `#7A9A1E` | square |
| 3 | Amber | `#E39B2D` | triangle |
| 4 | Indigo | `#5B4BC4` | diamond |
| 5 | Teal | `#0B7F8C` | circle hollow |
| 6 | Magenta | `#C94F8A` | square hollow |
| 7 | Brown | `#8C5A3C` | triangle hollow |
| 8 | Slate | `#5B6B7F` | diamond hollow |
Use at most 5 series per chart; group the rest as "Other" in Slate. Secondary series (for example "Completed" next to "Published") use the 200-step tint of the same hue (`#9EDCFA` next to `#008CD1`), as in concept 01.

**Sequential (single hue, 5 steps; heatmaps, rate maps):** blue `#E7F6FE`, `#9EDCFA`, `#34B5F4`, `#0078B4`, `#004D73`. Lime alternative for vendor-related maps: `#F7F9EB`, `#DFE7B1`, `#BBCD5B`, `#819226`, `#4A5316`.

**Diverging (variance vs benchmark, 7 steps; low to high):** `#5B4BC4` (very low), `#0078B4`, `#9EDCFA`, `#F2F4F6` (on benchmark), `#FFD99A`, `#E39B2D`, `#C62F2F` (very high). Legend states the numeric thresholds.

**Fixed-meaning colours:** vehicle source (2.3) and zones (2.4) always use their own colours in any chart, filter chip or legend. Status counts use the status colours of 2.1.

### 7.2 Rules
| Rule | Detail |
|---|---|
| Chart choice | Categories: bars (horizontal when labels are long or Hindi). Trends: lines (max 4). Funnels: horizontal funnel bars with counts and percent. Composition: stacked or 100 percent bar; no pie above 4 slices; no 3D, no dual axis. Heatmap with 5-step sequential and numbers on tap. Targets: bullet bar or dashed line. |
| Labels | Value labels on bars and line ends; direct labels over legends; axis titles with units ("Rate (₹ per vehicle)"). Axis text 12 px/sp minimum. |
| Numbers | Indian grouping; compact on axes (`₹1.25 L`, `₹3.4 Cr`, Hindi `लाख`, `करोड़`); full value in tooltips. |
| Dates | `Mon`, `03-Dec`, `Dec 2026`; MTD labelled "MTD / माह अब तक". |
| Sample size | Averages show n ("n = 14"); under 5 use a dashed line and "few trips". |
| Colour independence | Markers, dash styles and direct labels; target lines dashed. |
| Axes | Bars start at zero. |
| Interaction | Tap or hover tooltip; click drills to the list; period compare toggle. |
| States | Skeleton while loading, "No data for this period / इस अवधि का डेटा नहीं", error with retry (see 09). |
| Mobile | One chart per section; minimum 200 dp high; 48 dp hit areas on bars. |
| Accessibility | "Show as table" toggle and a one-line summary that the screen reader reads. |
| Theme | ECharts theme object `atolEchartsTheme` and a Dart `AtolChartColors` generated from the same JSON. |

---

## 8. Ant Design 5 theme (web and desktop)

`colorPrimary` is `primary.600` (#0078B4) so that white labels pass AA; the brand blue `#008CD1` is exposed as a custom token and used for large graphics.

```ts
// packages/shared/design-tokens/antd-theme.ts
import type { ThemeConfig } from 'antd';

export const brand = {
  blue: '#008CD1', blueAction: '#0078B4', lime: '#B5CC3A', limeDark: '#7A9A1E', limeText: '#65721E',
  ink: '#292927', navy: '#245484', navySidebar: '#1A3F66', navyDeep: '#0F2742',
};

export const atolTheme = (locale: 'en' | 'hi', density: 'comfortable' | 'compact' = 'comfortable'): ThemeConfig => ({
  token: {
    colorPrimary: '#0078B4',
    colorInfo: '#0078B4',
    colorSuccess: '#1A7F46',
    colorWarning: '#E39B2D',
    colorError: '#C62F2F',
    colorLink: '#0078B4',
    colorLinkHover: '#008CD1',
    colorLinkActive: '#006292',
    colorTextBase: '#292927',
    colorText: '#292927',
    colorTextHeading: '#1C2733',
    colorTextSecondary: '#3F4E5F',
    colorTextTertiary: '#5B6B7F',
    colorTextDisabled: '#A9B4C1',
    colorBgBase: '#FFFFFF',
    colorBgLayout: '#F6F8FA',
    colorBgContainer: '#FFFFFF',
    colorBorder: '#D5DCE4',
    colorBorderSecondary: '#EEF2F6',
    fontFamily: "'Noto Sans', 'Noto Sans Devanagari', 'Segoe UI', system-ui, sans-serif",
    fontSize: 14,                                   // Desktop operations: 15
    lineHeight: locale === 'hi' ? 1.85 : 1.57,
    borderRadius: 10, borderRadiusSM: 6, borderRadiusLG: 16,
    controlHeight: density === 'compact' ? 36 : 40,
    controlHeightLG: 48,
    controlOutlineWidth: 2,
    controlOutline: 'rgba(0,140,209,0.35)',
    wireframe: false,
    boxShadow: '0 1px 2px rgba(36,84,132,0.08)',
    boxShadowSecondary: '0 4px 12px rgba(36,84,132,0.12)',
  },
  components: {
    Layout: { siderBg: '#1A3F66', headerBg: '#FFFFFF', headerHeight: 56, bodyBg: '#F6F8FA', triggerBg: '#0F2742' },
    Menu: {
      darkItemBg: '#1A3F66', darkSubMenuItemBg: '#0F2742', darkItemColor: '#FFFFFF',
      darkItemHoverBg: '#245484', darkItemSelectedBg: '#008CD1', darkItemSelectedColor: '#FFFFFF',
      itemHeight: 44, iconSize: 18,
    },
    Button: { primaryShadow: 'none', fontWeight: 500, paddingInline: 16, contentFontSizeLG: 16 },
    Table: {
      headerBg: '#EEF2F6', headerColor: '#245484', headerSplitColor: '#D5DCE4',
      rowHoverBg: '#E7F6FE', rowSelectedBg: '#CAECFC', rowSelectedHoverBg: '#9EDCFA',
      cellPaddingBlock: density === 'compact' ? 6 : 12, cellPaddingInline: 12, borderColor: '#D5DCE4',
    },
    Card: { borderRadiusLG: 10, paddingLG: 20, colorBorderSecondary: '#D5DCE4' },
    Tag: { borderRadiusSM: 999, defaultBg: '#EEF2F6', defaultColor: '#3F4E5F' },
    Input: { activeBorderColor: '#0078B4', hoverBorderColor: '#008CD1', activeShadow: '0 0 0 2px rgba(0,140,209,0.25)' },
    Select: { optionSelectedBg: '#CAECFC' },
    Modal: { borderRadiusLG: 16, titleFontSize: 18 },
    Tabs: { inkBarColor: '#0078B4', itemSelectedColor: '#0078B4', itemHoverColor: '#008CD1' },
    Steps: { colorPrimary: '#0078B4' },
    Statistic: { contentFontSize: 36, titleFontSize: 14 },
    Notification: { width: 380 },
  },
});
```

ProLayout props: `siderWidth={232}`, `layout="side"`, `fixSiderbar`, `siderMenuType="group"`, `token={{ sider: { colorMenuBackground: '#1A3F66', colorTextMenu: '#FFFFFF', colorBgMenuItemSelected: '#008CD1', colorTextMenuSelected: '#FFFFFF' }, header: { colorBgHeader: '#FFFFFF', heightLayoutHeader: 56 } }}`; `breakpoint="lg"`, `collapsedWidth={64}` (see 08).

Status badge CSS variables are generated from the 2.2 legend (`--status-blue-bg`, `--status-blue-solid`, `--status-blue-fg`, and so on for all ten colours).

Desktop (Electron) adds: base font 15, default density compact, window min 1280 x 720, custom title bar `navy.900 #0F2742`, native notification plus in-app alert pop-up.

---

## 9. Flutter ThemeData (partner, team, management)

Fonts bundled in `pubspec.yaml` (`NotoSans`, `NotoSansDevanagari`; 400, 500, 700). `ColorScheme.fromSeed` is seeded from the ATOL blue and then explicitly overridden so primary buttons pass AA.

```dart
// colors.dart
import 'package:flutter/material.dart';

class AtolColors {
  // Brand (from logo)
  static const brandBlue = Color(0xFF008CD1);   // primary.500: graphics, large text
  static const blue      = Color(0xFF0078B4);   // primary.600: actions
  static const blueDark  = Color(0xFF006292);   // primary.700: pressed
  static const blue50    = Color(0xFFE7F6FE);
  static const blue100   = Color(0xFFCAECFC);
  static const blue200   = Color(0xFF9EDCFA);
  static const lime      = Color(0xFFB5CC3A);   // secondary.500: accents (dark text on it)
  static const limeDark  = Color(0xFF7A9A1E);   // lime icons and graphics
  static const limeText  = Color(0xFF65721E);   // lime text on white
  static const lime50    = Color(0xFFF7F9EB);
  static const lime100   = Color(0xFFEDF2D4);
  static const ink       = Color(0xFF292927);
  static const navy      = Color(0xFF245484);   // app bar
  static const navyDeep  = Color(0xFF0F2742);
  // Semantic
  static const success = Color(0xFF1A7F46); static const successTint = Color(0xFFDDF2E5);
  static const warning = Color(0xFFE39B2D); static const warningTint = Color(0xFFFFF1D6); static const warningText = Color(0xFF7A4A00);
  static const danger  = Color(0xFFC62F2F); static const dangerTint  = Color(0xFFFBE4E4);
  static const progress = Color(0xFF5B4BC4); static const progressTint = Color(0xFFECE9FB);
  static const teal    = Color(0xFF0B7F8C); static const tealTint = Color(0xFFDDF2F4);
  static const info    = Color(0xFF0078B4); static const infoTint = Color(0xFFE1F1FA);
  static const neutral = Color(0xFF5B6B7F); static const neutralTint = Color(0xFFEEF2F6);
  static const esc1 = Color(0xFFF2C200); static const esc2 = Color(0xFFE8730C);
  static const esc3 = Color(0xFFC62F2F); static const esc4 = Color(0xFF7F1D1D);
  // Surfaces
  static const border = Color(0xFFD5DCE4);
  static const background = Color(0xFFF6F8FA);
  static const hint = Color(0xFF5B6B7F);
  static const textSecondary = Color(0xFF3F4E5F);
}
```

```dart
// atol_theme.dart
ThemeData atolTheme({required Locale locale, bool partner = false}) {
  final hi = locale.languageCode == 'hi';
  final lh = hi ? 1.25 : 1.0;                          // Devanagari line-height factor
  final family = hi ? 'NotoSansDevanagari' : 'NotoSans';
  const fallback = ['NotoSans', 'NotoSansDevanagari'];
  final bodySize = partner ? 16.0 : 14.0;
  final btnH = partner ? 56.0 : 48.0;

  TextStyle ts(double size, FontWeight w, {double h = 1.4}) => TextStyle(
        fontFamily: family, fontFamilyFallback: fallback,
        fontSize: size, fontWeight: w, height: h * lh, color: AtolColors.ink,
        fontFeatures: const [FontFeature.tabularFigures()]);

  final scheme = ColorScheme.fromSeed(
    seedColor: const Color(0xFF008CD1), brightness: Brightness.light,
  ).copyWith(
    primary: AtolColors.blue, onPrimary: Colors.white,
    primaryContainer: AtolColors.blue100, onPrimaryContainer: const Color(0xFF004D73),
    secondary: AtolColors.lime, onSecondary: AtolColors.ink,
    secondaryContainer: AtolColors.lime100, onSecondaryContainer: const Color(0xFF4A5316),
    tertiary: AtolColors.navy, onTertiary: Colors.white,
    error: AtolColors.danger, onError: Colors.white, errorContainer: AtolColors.dangerTint,
    surface: Colors.white, onSurface: AtolColors.ink,
    surfaceContainerHighest: AtolColors.neutralTint,
    outline: AtolColors.border, outlineVariant: AtolColors.border,
  );

  OutlineInputBorder ob(Color c, double w) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: c, width: w));

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AtolColors.background,
    fontFamily: family,
    textTheme: TextTheme(
      headlineSmall: ts(24, FontWeight.w700), titleLarge: ts(20, FontWeight.w700),
      titleMedium: ts(18, FontWeight.w500),
      bodyLarge: ts(bodySize + (partner ? 2 : 0), FontWeight.w500),
      bodyMedium: ts(bodySize, FontWeight.w400), bodySmall: ts(14, FontWeight.w400),
      labelLarge: ts(partner ? 18 : 16, FontWeight.w700), labelMedium: ts(14, FontWeight.w700),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: AtolColors.navy, foregroundColor: Colors.white, centerTitle: true,
      elevation: 0, scrolledUnderElevation: 0, toolbarHeight: 56,
      titleTextStyle: ts(22, FontWeight.w700).copyWith(color: Colors.white),
    ),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
      backgroundColor: AtolColors.blue, foregroundColor: Colors.white,
      disabledBackgroundColor: AtolColors.border, minimumSize: Size.fromHeight(btnH),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      textStyle: ts(partner ? 18 : 16, FontWeight.w700))),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
      foregroundColor: AtolColors.blue, side: const BorderSide(color: AtolColors.blue, width: 1.5),
      minimumSize: Size.fromHeight(btnH),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      textStyle: ts(partner ? 18 : 16, FontWeight.w700))),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(
      foregroundColor: AtolColors.blue, minimumSize: const Size(48, 48),
      textStyle: ts(16, FontWeight.w700))),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: Colors.white,
      contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: partner ? 18 : 14),
      border: ob(AtolColors.border, 1.2), enabledBorder: ob(AtolColors.border, 1.2),
      focusedBorder: ob(AtolColors.brandBlue, 2), errorBorder: ob(AtolColors.danger, 2),
      focusedErrorBorder: ob(AtolColors.danger, 2),
      labelStyle: ts(16, FontWeight.w500),
      errorStyle: ts(14, FontWeight.w500).copyWith(color: AtolColors.danger),
    ),
    cardTheme: CardThemeData(color: Colors.white, elevation: 0, margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AtolColors.border))),
    chipTheme: ChipThemeData(shape: const StadiumBorder(), side: BorderSide.none,
      labelStyle: ts(14, FontWeight.w700), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8)),
    navigationBarTheme: NavigationBarThemeData(height: 64, backgroundColor: Colors.white,
      indicatorColor: AtolColors.blue100,
      labelTextStyle: WidgetStatePropertyAll(ts(13, FontWeight.w500)),
      iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(size: 28,
        color: s.contains(WidgetState.selected) ? AtolColors.blue : AtolColors.hint))),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating,
      backgroundColor: AtolColors.navyDeep,
      contentTextStyle: ts(16, FontWeight.w500).copyWith(color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
    dialogTheme: DialogThemeData(backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
    dividerTheme: const DividerThemeData(color: AtolColors.border, thickness: 1, space: 1),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: AtolColors.brandBlue),
    materialTapTargetSize: MaterialTapTargetSize.padded,   // enforces 48dp
    visualDensity: VisualDensity.standard,                  // never compact on mobile
  );
}
```

Flutter rules:
- Never use `MaterialTapTargetSize.shrinkWrap` or `VisualDensity.compact` on mobile.
- Wrap the app in a `MediaQuery` that clamps text scale to 0.9 to 2.0 (design target 1.3; see 08).
- Every icon button has a `tooltip` and `Semantics` label from the active locale.
- Status chips use the shared `StatusChip(entity, status)` widget reading section 2.2 (generated into `status_tokens.g.dart`).
- Currency: `NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0)`.
- The three flavors share this theme; only the app-bar accent ribbon (section 10) and the app name differ.

---

## 10. Logo and brand usage

Asset received: `assets/brand/atol-logo.png`, **128 x 128 px only**, on a white background. It is too small for store icons, splash screens on high-density phones, print or the installer. **Action: request a vector (SVG, AI or PDF) or a PNG of at least 1024 x 1024 px with transparent background from ATOL**, plus the colour codes and any brand guidelines. Until then, never upscale the 128 px file for production; use it only as a placeholder in development builds and redraw nothing.

### 10.1 Lockups
- **Mark:** blue circle with the "A" (the app-icon and favicon source).
- **Full logo:** mark plus truck and road plus tagline "No Distance is too far" (italic, as supplied). Used on login, splash, installer, email footer, WhatsApp business profile photo (mark only, 640 x 640 minimum).
- Clear space equal to the height of the "A" counter on all sides; minimum size 24 px for the mark, 120 px wide for the full logo. Do not recolour, rotate, stretch or place on busy backgrounds; on navy use the white-card version (logo in a white rounded tile).
- Hindi tagline (suggestion, needs ATOL approval): "कोई दूरी बहुत दूर नहीं". The English tagline stays as supplied in all places where the logo graphic is used.

### 10.2 App icons (three flavors, same mark, different ribbon)
| Flavor | Name under icon | Corner ribbon / badge | Ribbon colour | Ribbon letter colour |
|---|---|---|---|---|
| Partner | ATOL Partner | "P" | Lime `#B5CC3A` | `ink #292927` |
| Team | ATOL Team | "T" | Amber `#E39B2D` | `ink #292927` |
| Management | ATOL Management | "M" | Navy `#245484` | White |
- Android adaptive icon: foreground = mark (inside the 66 dp safe zone), background = white; the badge sits in the bottom-right and stays inside the safe zone; provide a monochrome layer for themed icons. Sizes via `flutter_launcher_icons` per flavor.
- iOS: 1024 x 1024 opaque (no transparency, no rounded corners; the OS rounds them).
- Play and App Store: 512 x 512 and 1024 x 1024 icons are produced from the vector.

### 10.3 Splash screens
White background, centred full logo (mark 96 dp), tagline below, a 3 dp ATOL-blue progress line at the bottom, flavor name in `grey.600`. Use `flutter_native_splash` per flavor (Android 12 splash uses the mark only). Splash lasts only until the first frame is ready; never artificially longer than 1.5 s.

### 10.4 Web favicon and PWA
Mark only: `favicon.ico` (16, 32, 48), `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` (180), SVG favicon when the vector arrives. Theme colour meta `#245484`. Page title format "ATOL - <page>".

### 10.5 Login screen
- Web and Desktop: split layout. Left panel navy `#245484` with the white-card logo, tagline and a subtle road-line motif (dashed lime line); right panel white with the sign-in form, language switch EN | हिन्दी at the top right. Below 768 px the left panel collapses to a 120 px header band.
- Mobile Partner: full logo at the top (about 96 dp), two language buttons on first launch, then mobile number. Lime used for the road-line divider only.
- A "Call helpdesk" link is always visible on the login screen.

### 10.6 Desktop installer (electron-builder, NSIS)
Multi-size `.ico` (16, 24, 32, 48, 64, 128, 256) from the vector; `installerHeader` 150 x 57, `installerSidebar` 164 x 314 (navy with white-card logo and road line); app name "ATOL Operations"; desktop and Start-menu shortcuts use the same `.ico`. Code-signing certificate recommended to avoid SmartScreen warnings (see architecture docs).

### 10.7 Other touchpoints
Email footer (full logo 160 px wide, alt text "ATOL - No Distance is too far"), WhatsApp business profile photo (mark), PDF/Excel exports header (full logo 120 px), notification small icon on Android (white silhouette of the mark, 24 dp), desktop tray icon (mark, 16/32).

---

## 11. Reference inspirations (to be added)

The owner may share reference designs. When received, add here: the file or link, what to borrow (layout, density, colour use, motion), what not to borrow, and the screens affected. Until then the concept images in `output/client-demo` and `output/mobile-demo` are the reference for layout, with the ATOL-logo palette above for colour.

| # | Reference | What we take | Screens affected | Status |
|---|---|---|---|---|
| - | (none yet) | - | - | Waiting for owner |

---

## 12. Design QA checklist
1. Only tokens used; no raw hex in code review.
2. Both languages rendered; Hindi at 1.3x and 2.0x text scale.
3. Every status shows icon, colour and text, verified in a deuteranopia and protanopia simulation and in greyscale.
4. Touch targets and spacing measured on a 360 dp wide device.
5. Loading, empty, error, offline, not-sent, permission-denied and partial-data states exist (see 09).
6. Confidential-field-hidden variant checked for layout gaps.
7. Charts have value labels, units, a table toggle and a summary line.
8. Kit-first rule: any new custom component justified in the PR (section 5.2).
9. Contrast: automated check with the token pairs in 1.3 and 2.1 in CI.
