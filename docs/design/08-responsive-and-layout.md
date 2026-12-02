# 08 - Responsive Layout

Status: Draft v1. Breakpoints, grid, navigation collapse, table behaviour, desktop window sizes, and Flutter layout rules (text scaling, Devanagari line height, safe areas). Builds on 01 (UX), 03 (tokens, kits). Kits: Ant Design 5 `Grid` and `ProLayout`, `ProTable`; Flutter `LayoutBuilder`, `MediaQuery`, `responsive_framework`.

---

## 1. Web breakpoints

The web portal is mainly used on desktop monitors, but managers also open it on tablets and phone browsers (for example from a link in an email), so every page must work from 360 px up.

| Name | Min width | Typical device | Layout class | Antd `Grid` key |
|---|---|---|---|---|
| `xs` | 360 | Phone portrait | 1 column, bottom actions, card lists | `xs` |
| `sm` | 768 | Tablet portrait, large phone landscape | 1 to 2 columns, drawer menu | `md` |
| `md` | 1024 | Tablet landscape, small laptop | Collapsed sidebar (icons), 2 to 3 columns | `lg` |
| `lg` | 1280 | Laptop, standard office monitor (design baseline) | Full sidebar, 12-column grid | `xl` |
| `xl` | 1600 and above | Wide monitor | Full sidebar, wider content, optional right panel | `xxl` |

Use Ant Design's `Grid.useBreakpoint()` with the theme's `screenXS=360`, `screenSM=768`, `screenMD=1024`, `screenLG=1280`, `screenXL=1600` overrides (set via `token.screen*` in the theme). A shared hook `useBp()` returns `xs | sm | md | lg | xl`; components never read `window.innerWidth` directly.

### 1.1 Grid and spacing
| Breakpoint | Columns | Gutter | Page margin | Content max width |
|---|---|---|---|---|
| xs (360 to 767) | 4 | 12 | 16 | fluid |
| sm (768 to 1023) | 8 | 16 | 24 | fluid |
| md (1024 to 1279) | 12 | 16 | 24 | fluid |
| lg (1280 to 1599) | 12 | 24 | 24 | forms 1200, tables fluid |
| xl (1600 and up) | 12 | 24 | 32 | forms 1440, tables fluid, dashboards up to 1760 |

Dashboards: KPI tiles 1 per row on xs, 2 on sm, 4 on md and above. Charts: full width on xs and sm, two per row on md and above.

### 1.2 ProLayout behaviour (admin shell)
| Breakpoint | Sidebar | Header | Notes |
|---|---|---|---|
| xs | Hidden; opens as a left **drawer** from a hamburger button (`ProLayout` `layout="mix"` with `siderMenuType`, drawer via built-in mobile mode) | 56 px: hamburger, logo mark, bell, language, avatar menu | Page title below header; primary action becomes a floating or sticky bottom button |
| sm | Drawer as above | 56 px: hamburger, page title, bell, language | |
| md | **Collapsed** to 64 px (icons only, tooltips), expands on hover or toggle | 56 px with breadcrumb | `breakpoint="lg"`, `collapsedWidth=64` |
| lg | Expanded 232 px, user can collapse | 56 px with breadcrumb, global search | Default |
| xl | Expanded 232 px | Same, plus optional right "context" panel on detail pages (summary, timers) | |

Rules:
- Collapse state is remembered per user.
- The sidebar shows 8 items maximum at the top level (Overview, Enquiries, Placements, Broker network, Rate history, Escalations, Reports, Administration, as in concept 01); sub-items appear in groups.
- The language switch (EN | हिन्दी) stays visible at all widths; on xs it moves into the avatar menu **and** stays as a globe icon in the header.
- The header never wraps; actions collapse into an overflow "..." menu in priority order: language, help, notifications stay last to collapse.
- Sticky page header with the primary action (`PageContainer` `affixProps`).
- Drawers (detail panels) are 560 px on lg and xl, 480 px on md, **full screen** on sm and xs.
- Modals: width 520 on lg and above, 90 percent on sm, full screen sheet on xs (using `Modal` `width` and `style.top=0`).

### 1.3 Forms (ProForm)
- lg and above: single column labels above fields, two columns only for short paired fields (date and time, qty and unit); max field width 560.
- md: same as lg but one column for groups of 3 or more fields.
- sm and xs: one column only; buttons full width in a sticky footer (Save draft left, Post right on sm; stacked on xs with the primary on top).
- `StepsForm`: horizontal steps on md and above; vertical compact "Step 2 of 4" header with a progress bar on sm and xs.
- Keyboard: numeric `inputMode` for rate, phone and PIN at all sizes so soft keyboards on tablets show digits.

### 1.4 Tables on tablet and mobile web (`ProTable`)
Strategy by breakpoint:
| Breakpoint | Behaviour |
|---|---|
| lg and xl | Full table, up to about 10 columns; column chooser for more |
| md | **Column priority:** show priority 1 and 2 columns; others in the column chooser and in the row detail drawer |
| sm | Priority 1 only plus status and actions (about 4 columns); tap opens a full-screen detail |
| xs | **Card list** (`ProList` with `metas` or `List` of cards): each row becomes a card |

**Column priority** is declared on every column with a custom `priority: 1 | 2 | 3` field (a helper wraps `columns` and hides by breakpoint through `responsive` or conditional `hideInTable`). Standard priorities:
| Register | Priority 1 | Priority 2 | Priority 3 |
|---|---|---|---|
| Enquiries | ID, route, status, timer | Customer, vehicle, owner | Created by, branch, priority, type |
| Placements | ID, route, progress (10 of 15), status, timer | Vehicle, deadline, owner | Customer, branch, created |
| Quote grid | Broker, rate, status | Qty, availability, source | Location, app, entered by |
| Vendors | Name, type, status | Base city, score, routes | App user, last active, languages |
| Audit log | Time, user, action | Record, old and new | Device, role, branch |

**Card layout (xs):** line 1: ID link + status badge (right); line 2: route (title style); line 3: vehicle x qty; line 4: timer chip + owner; footer actions (max 2 plus "More"). Card min height 88 px, full-width tap area opens the drawer. Filters collapse into a "Filters (3)" button that opens a bottom sheet; sort is a select above the list; pagination becomes "Load more" button (see 09 for the infinite scroll rule).

The quote grid is the exception: on md and below it keeps a **horizontally scrollable table** with a frozen first column (broker) and frozen rate column, because comparing numbers needs columns; a "Card view" toggle is also offered.

### 1.5 Charts
ECharts `resize` observer on the container; legends move below the chart on sm and xs; axis labels rotate no more than 0 degrees (use horizontal bars for long labels); minimum chart height 240 px; touch tooltips by tap; "Show as table" toggle available at all sizes. Dashboard cards stack in the priority order: attention items, KPIs, funnels, trends, tables.

### 1.6 Typography and density by breakpoint
- Base font 14 px at all breakpoints (15 on Desktop). On xs and sm touch targets are at least 40 px (use Comfortable density; Compact density is only offered from md up).
- Hindi line height as in 03; allow 2-line wrap in table headers and buttons; no ellipsis in forms.
- Images and illustrations scale with `max-width: 100%`.

### 1.7 Testing matrix (web)
Chrome and Edge latest two versions; Safari on iPad and iPhone; widths 360, 390, 768, 1024, 1280, 1366, 1440, 1600, 1920; zoom 100, 150, 200 percent; both languages; keyboard-only; one visual regression snapshot per page at 360, 768, 1280 (Playwright).

---

## 2. Windows Desktop app (Electron) window sizes

| Item | Value |
|---|---|
| Minimum window | 1280 x 720 (the app refuses to go smaller) |
| Default window on first launch | 1440 x 900, or 90 percent of the work area if the screen is smaller; maximised if the work area is 1366 x 768 |
| Remembered | Size, position and maximised state per user; restored to the screen where it was if still connected, else the primary screen |
| Layout | Always `lg` or `xl` (never `md` and below); sidebar can be collapsed manually to 64 px to give tables more room |
| Multi-tab workspace | Up to 12 tabs; tab titles show ID and short route ("PL-1042 Mumbai -> Bengaluru"); overflow into a tab list menu |
| High DPI | Honour Windows scaling 100, 125, 150, 175 percent; test at 1366 x 768 with 125 percent (effective 1093 px): this is below `lg`, so the app uses a **desktop compact mode**: sidebar auto-collapsed to icons, density Compact, 36 px rows. Windows scaling above 125 percent on 1366 px screens is shown a one-time suggestion to lower scaling or use full screen |
| Alert pop-up | Separate always-on-top frameless window 380 x 140 px at bottom right of the work area, stacks up to 3 and then collapses to "+N more"; survives main window minimise; critical alerts do not auto-close |
| Tray | Tray icon with unread count; closing the window minimises to tray if "Keep running" is on (default on for ops roles) |
| Multi-monitor | A tab can be popped out into its own window (minimum 960 x 600) for the quote grid |
| Touch | Windows touch screens use Comfortable density automatically when touch is detected |
| Fullscreen | F11 toggles; kiosk mode for branch wall displays (dashboard only, auto-refresh every 30 s) |

---

## 3. Flutter apps (phones and small tablets)

Three apps (Partner, Team, Management) share layout rules. Supported: Android 8+ and iOS 15+, phones 320 to 480 dp wide, small tablets up to 840 dp, portrait first. Landscape is supported but not optimised on phones (layout reflows, nothing breaks, content is scrollable).

### 3.1 Window size classes (use `responsive_framework` or `MediaQuery.sizeOf`)
| Class | Width (dp) | Devices | Layout |
|---|---|---|---|
| Compact | under 600 | Phones | Single column, bottom `NavigationBar`, full-width cards |
| Medium | 600 to 839 | Large phones landscape, small tablets, foldables unfolded | Two panes for list and detail on Team and Management (list left 360 dp, detail right); Partner stays single column with wider margins; `NavigationRail` instead of the bottom bar on Team and Management |
| Expanded | 840 and above | Tablets | Same as Medium with more space; content max width 840 dp centred on Partner |

Design baseline is **360 x 640 dp** (very common low-end Android). Every screen is checked at 320, 360, 411 and 600 dp.

### 3.2 Layout rules
- Page margin 16 dp (24 dp on Medium and above); vertical spacing from the scale in 03; cards full width on Compact.
- Use `LayoutBuilder` and `ConstrainedBox`; no hard-coded widths for text containers; no fixed heights for anything containing text. Prefer `Expanded`, `Flexible`, `Wrap` and `SliverList`.
- **Scroll:** every screen is scrollable (`CustomScrollView`/`ListView`) so large text or the on-screen keyboard never hides content; the primary action is in a **bottom bar** (`SafeArea`, `bottomNavigationBar` or sticky `Column` footer) that stays above the keyboard (`resizeToAvoidBottomInset: true`, `MediaQuery.viewInsetsOf`).
- Keep one job per screen (01); at Medium and above, use a master-detail layout instead of adding content.
- Lists use `ListView.builder` with `itemExtent` or `prototypeItem` only when text scale is 1.0; otherwise let rows size themselves.
- Images and avatars use `cached_network_image` with fixed placeholder size to prevent shifts.

### 3.3 Text scaling (target 1.3x, tolerate up to 2.0x)
- The app **honours the OS font size** and must not break at **1.3x** on any screen; it is designed and tested at 1.0, 1.3 and 2.0.
- Clamp: `MediaQuery.withClampedTextScaling(minScaleFactor: 0.9, maxScaleFactor: 2.0)` at the root; at 1.3x and above, layouts switch to their large-text variant:
  - Rows of two buttons become stacked full-width buttons.
  - Bottom navigation labels stay (they are never removed) and wrap up to 2 lines; icon size stays at 28 dp.
  - Chips wrap onto the next line (`Wrap`), never truncate.
  - KPI tiles go 1 per row.
  - Table-like rows become label-above-value.
- No `maxLines: 1` with ellipsis on important text (route, rate, status); allow up to 3 lines then expand.
- Fixed-size containers use `minHeight` and `IntrinsicHeight`/`Flexible` rather than fixed `height`. Buttons use `minimumSize` with padding, so they grow with the text (the Partner primary button is min 56 dp and grows).
- Golden tests at 1.0, 1.3 and 2.0 scale in Hindi and English for all key screens (quote form, requirement card, task card, approval, confirmation dialogs).

### 3.4 Devanagari line height and fonts
- Use Noto Sans Devanagari for Hindi text and Noto Sans for Latin (bundled; see 03).
- **Line-height factor 1.25 for Hindi** over the Latin value (as implemented in `atolTheme`): for example body 16 sp uses height 1.5 x 1.25 = about 1.9 so matras above and below the line are never clipped.
- `TextStyle(height: ...)` plus `leadingDistribution: TextLeadingDistribution.even` on text styles that are single-line in buttons and chips so the text is vertically centred (avoids top-heavy Devanagari in buttons).
- Do not use `letterSpacing`, `fontStyle: italic`, `TextOverflow.ellipsis` on single-line titles, or text-transform to upper case.
- Mixed-language lines (Hindi with Latin numbers or IDs) set `fontFamilyFallback: ['NotoSans', 'NotoSansDevanagari']`.
- Buttons and chips have 4 dp extra vertical padding in Hindi to keep touch targets at 48 dp and avoid clipping; in the Partner app the 56 dp button already provides this.
- Test strings with the tallest conjuncts (for example "श्र", "क्ष", "ट्र", "द्ध", "ह्न") and with matras like "ि", "ी", "ॉ" on every text style.

### 3.5 Safe areas, notches and system bars
- Wrap the root in `SafeArea` or use `Scaffold` (which handles the status bar). For full-bleed elements (splash, images) use `MediaQuery.paddingOf` explicitly.
- **Bottom:** the bottom action bar and `NavigationBar` add `MediaQuery.paddingOf(context).bottom` (gesture bar on iOS and Android 10+ navigation). Edge-to-edge is enabled on Android 15; set system bar icon colours for contrast (light icons on the navy app bar, dark icons on white).
- **Top:** the navy app bar extends under the status bar; content starts below it. On notched or cutout devices, left and right insets are honoured in landscape (`SafeArea(left: true, right: true)`).
- **Keyboard:** `MediaQuery.viewInsetsOf` pushes the sticky action bar above the keyboard; the focused field scrolls into view with `Scrollable.ensureVisible`. Numeric keypad types (`TextInputType.number`, `phone`) are set on all rate, quantity, phone and OTP fields.
- **Foldables and split screen:** use `MediaQuery.sizeOf` and rebuild; never assume the orientation; keep state when the size class changes (Riverpod state, not widget state).
- **Orientation:** Partner locked to portrait on phones (setting `SystemChrome.setPreferredOrientations`), because brokers hold the phone with one hand; Team and Management allow landscape on Medium and above only.
- **Back handling:** hardware and gesture back follow `go_router`; destructive flows (unsent quote) ask to keep the draft rather than discard.
- **Low-end devices:** avoid heavy blur and shadows (`elevation` 0 or 1 in lists), cap image sizes, `const` constructors, `RepaintBoundary` around charts and countdown chips, skeletons without continuous shimmer on devices flagged as low RAM.

### 3.6 Responsive checklist (Flutter)
1. Renders at 320, 360, 411, 600 and 840 dp widths without overflow (no yellow/black stripes).
2. 1.0, 1.3 and 2.0 text scale in Hindi and English.
3. Bottom bar is above the keyboard and the gesture area.
4. Landscape on Team and Management works; Partner is portrait only.
5. Primary action reachable by thumb (bottom third) on a 6.7-inch phone.
6. Touch targets 48 dp minimum; 56 dp Partner primary.
7. Golden tests exist for key screens in both languages.

---

## 4. Print and export layouts
- Reports exported to PDF use A4 landscape for tables and A4 portrait for single-record views (placement sheet, quote comparison); header with the ATOL logo and report title; footer with page number, date `03-Dec-2026` and "Generated by ATOL Platform".
- Excel exports keep the visible columns of the on-screen table in the same order (no hidden confidential columns), header row bold, frozen header, Indian number format (`#,##,##0`).
- Print stylesheet for web detail pages: hides sidebar and header, expands tables, forces black text on white.
