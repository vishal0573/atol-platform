# 10 - Web and Desktop Architecture (apps/web, apps/desktop)

Status: draft v0.1. React 18 + Vite + TypeScript, Ant Design 5 + `@ant-design/pro-components`, TanStack Query, i18next, ECharts. The desktop app is Electron loading the **same** web build. Package choices: [08](./08-package-catalog.md). API contract: [03](./03-api-spec.md). Screen IDs, tokens and Hindi glossary: `docs/design/`.

## 1. Folder structure (feature-based)

```
apps/web/
  index.html
  vite.config.ts                     # aliases, manualChunks, define VITE_*, visualizer
  orval.config.ts                    # generates src/api/generated from /api/docs-json
  src/
    main.tsx                         # providers: QueryClient, ConfigProvider(theme), I18n, Router, Socket, Sentry
    app/
      App.tsx
      providers/                     # QueryProvider, ThemeProvider, AuthProvider, SocketProvider, DesktopBridgeProvider
      router/
        routes.tsx                   # route table with permission metadata
        guards.tsx                   # <RequireAuth/>, <RequirePermission code="..."/>, <RequireRole/>
        layout.tsx                   # ProLayout (menu from permissions), breadcrumbs, header actions
      error/ErrorBoundary.tsx        # react-error-boundary + Sentry
    api/
      axios.ts                       # instance, interceptors (auth, refresh, error map, request id, device id)
      generated/                     # orval output (do not edit): endpoints, models, zod, query hooks
      queryKeys.ts                   # key factory conventions (section 3)
      problem.ts                     # RFC 7807 parser -> AppError{code, params, fieldErrors}
    features/
      auth/            (login, otp, 2fa, change password, device list)
      org/             (zones, regions, branches, employees, hierarchy tree)
      masters/         (locations, routes, vehicle types, clients, reason codes, settings)
      supply/          (vendors, vendor routes, owners/brokers, vehicles, drivers, own fleet, blacklist)
      enquiries/       (list, create wizard, detail, recipients, rate-sent, close)
      placements/      (list, create, detail, quote grid, allocation, confirm)
      quotes/          (grid, assisted entry drawer, benchmark chips)
      tasks/           (my tasks, timers, escalations)
      wa-inbox/        (conversations, thread, quick replies)
      email/           (inbox, thread, AI draft, promises)
      analytics/       (dashboards, funnels, vendor finder, heatmaps, ask)
      reports/         (registers, export centre, schedules)
      comms/           (templates, delivery log, cost)
      access/          (users, roles, permission matrix, devices, approvals)
      admin/           (integrations status, AI settings, audit log, imports)
      notifications/   (bell, inbox, announcements)
      <feature>/
        pages/ components/ hooks/ schemas/ i18n/ index.ts      # same shape in each feature
    components/                      # shared UI: BigButton, StatusChip, RateCell, INR, PermissionGate, EmptyState, ErrorState,
                                     #   OfflineBanner, TableToolbar, ConfirmAction, PhoneLink, CallWhatsAppButtons, TimerBadge
    hooks/                           # usePermission, useScope, useDebounce, useInterval, useDesktop
    stores/                          # zustand: uiStore, workspaceTabsStore, filtersStore
    i18n/
      index.ts                       # i18next init, lazy namespaces
      locales/en/*.json  locales/hi/*.json   # per feature namespace
    theme/                           # AntD token overrides (action blue #0078B4, brand #008CD1), dark/lightness, status colour map, chart palettes
    utils/                           # formatInr, dates (dayjs IST), phone, download, sentry
    types/
  e2e/                               # Playwright
apps/desktop/
  src/main/      index.ts window.ts tray.ts updater.ts notifications.ts ipc.ts store.ts menu.ts
  src/preload/   index.ts          # contextBridge API (typed)
  electron-builder.yml  resources/ (icons, installer assets)
```

Rules: a feature never imports another feature's internals (only its `index.ts` public exports or shared `components/`); pages are thin (compose hooks + components); every user-visible string is an i18n key (CI `i18next-parser` check, both locales complete); no inline colours - use theme tokens / status map from the design system.

## 2. Routing and permission guards

* React Router 6 data router, **lazy** route modules (`lazy: () => import('./pages/EnquiryList')`) so each feature is a separate chunk.
* Route metadata: `handle: { perm: 'enquiries.view', titleKey: 'enquiries.title', menu: {icon, order}, layout: 'default'|'bare'|'desktop' }`.
* `/me` is fetched at boot (`useMe`): profile, permission codes, field groups, resolved scope, language, flags, min version. The **menu is generated from route metadata filtered by permissions**; guards (`RequirePermission`) redirect to a permission-denied page (never silently blank). `PermissionGate` component/`usePermission('quotes.select')` hides buttons; the server still enforces (UI is convenience only).
* Route-level states: `errorElement` (route boundary), `pendingElement` skeleton, 404, 403, offline.
* Deep links: URL holds list filters, page, sort (`useSearchParams` + zod-parsed) so views are shareable; the same URLs are used by notification links (`/placements/{id}`, `/tasks/{id}`), WhatsApp templates (`app.<domain>/t/{id}` short links redirect after login), and the desktop app.
* Desktop multi-tab workspace: `workspaceTabsStore` (zustand, persisted) keeps open entities as tabs; route = `/w/:tabId/...` only when `layout='desktop'`.

## 3. API layer and server state

### 3.1 Typed client

`orval` reads the OpenAPI JSON exported by the API build and generates, per tag: axios functions, TanStack Query hooks (`useListEnquiries`, `usePostEnquiry`), model types, zod schemas (for forms). Mutator: custom axios instance (`api/axios.ts`). CI regenerates and fails if the committed output differs (`git diff --exit-code`). No hand-written fetch calls; a hand-written wrapper is allowed only in `api/` for non-OpenAPI cases (file download).

### 3.2 Axios instance behaviour

| Concern | Behaviour |
|---|---|
| Base | `VITE_API_BASE_URL=/api/v1`, `withCredentials: true` (refresh cookie), `X-Client: web`, `Accept-Language` from i18n, `X-Device-Id`, `X-App-Version`, `X-Request-Id` |
| Auth | access token in memory (zustand, not localStorage); the refresh token lives only in the httpOnly `atol_rt` cookie (`SameSite=Strict`, `Path=/api/v1/auth`, set by the API for `X-Client: web`; JavaScript never sees it, nothing in sessionStorage). The desktop app loaded from bundled files (`app://atol`, a different site from the API) cannot use a SameSite=Strict cookie, so it asks for the body token (no `X-Client`) and keeps it in memory only: a reload signs the user in again; on 401 `TOKEN_EXPIRED` single-flight refresh via `axios-auth-refresh`; refresh failure -> logout + redirect with return URL |
| Idempotency | mutation helper adds `Idempotency-Key: uuid` to flagged POSTs (stable per user action; reused on retry) |
| Errors | response interceptor parses RFC 7807 into `AppError { status, code, params, fieldErrors }`; `422 VALIDATION_FAILED` -> forms (`setError` per field); `409 VERSION_CONFLICT` -> conflict modal ("changed by another user", reload); `426` -> blocking update screen; `429` -> toast with retry-after; `5xx/network` -> retry (queries only) + error state with Retry |
| Localisation | UI messages come from `errors.<CODE>` i18n keys with `params`; falls back to server `detail` |

### 3.3 TanStack Query conventions

| Topic | Convention |
|---|---|
| Keys | factory per resource: `qk.enquiries.list(filters)`, `qk.enquiries.detail(id)`, `qk.placements.quotes(id)`; first element = domain string so `invalidateQueries({ queryKey: ['enquiries'] })` is coarse and precise keys are available |
| Defaults | `staleTime` 30 s lists, 5 min masters/reference (locations, vehicle types), 0 for quote grids; `gcTime` 10 min; `retry` 2 for GET (not for 4xx), 0 for mutations; `refetchOnWindowFocus` true for tasks/inbox, false for masters |
| Pagination | `placeholderData: keepPreviousData`; table state in URL |
| Mutations | `onSuccess` invalidates affected keys (listed in the hook's `invalidates` constant, one place); optimistic updates **only** for low-risk, reversible UI actions: acknowledge task, mark notification read, assign conversation, toggle active; rollback in `onError`; never optimistic for quotes/allocations/confirmations (server rules, concurrency) |
| Dependent data | `select` to shape data; prefetch on row hover for detail pages; `useSuspenseQuery` avoided except route loaders |
| Persistence | `@tanstack/react-query-persist-client` is **not** used for transactional data (staleness risk); masters may persist to IndexedDB (reference data only) |
| Mutation UX | `useMutation` wrapper `useAction` adds double-submit protection (disabled while pending), toast on success/failure with i18n keys, and `Idempotency-Key` |

### 3.4 Socket.IO -> query cache sync

```ts
// app/providers/SocketProvider.tsx (sketch)
const socket = io('/live', { transports: ['websocket'], auth: (cb) => cb({ token: getAccessToken() }) });
socket.on('quote.created', (e) => {
  qc.invalidateQueries({ queryKey: qk.placements.quotes(e.requirementId) });
  qc.invalidateQueries({ queryKey: qk.quotes.countByRequirement(e.requirementId) });
});
socket.on('task.escalated', (e) => { qc.invalidateQueries({ queryKey: ['tasks'] }); notifyCritical(e); });
socket.on('notification.new', (e) => { qc.setQueryData(qk.notifications.unread(), (n) => (n ?? 0) + 1); desktop?.notify(e); });
socket.on('connect', () => qc.invalidateQueries({ type: 'active' }));   // heal gaps after reconnect
socket.on('session.revoked', () => auth.forceLogout());
```

Rules: events carry ids only (doc 03); handlers invalidate (REST is the truth) or patch a tiny cached value (counters); detail screens `join` the `requirement:*` room on mount and `leave` on unmount; a `SocketStatus` badge (connected/reconnecting) shows in the header; if disconnected > 30 s the app polls active queries every 15 s.

## 4. State management

| State | Where | Notes |
|---|---|---|
| Server state | TanStack Query | all API data |
| Auth/session | `authStore` (zustand, memory) + refresh cookie | `me`, permissions, groups |
| UI state | `uiStore` (zustand, persisted subset): sider collapsed, density, language, theme | |
| Workspace tabs (desktop) | `workspaceTabsStore` (persisted) | |
| Form state | react-hook-form (ProForm for CRUD forms) | never in global store |
| URL state | `useSearchParams` | filters, pagination, selected tab |
| Ephemeral | component state | |

No Redux, no Context for frequently changing data (re-render storms). zustand stores are small, selector-based (`useUi(s => s.lang)`).

## 5. Forms and validation

* ProForm for simple master CRUD; **react-hook-form + zod resolver** for complex forms (enquiry wizard, quote entry, allocation).
* Zod schemas come from orval output (mirroring server DTO rules: max lengths, enums, patterns) and are extended in `features/*/schemas` only for UI cross-field rules.
* Inputs: `PhoneInput` (libphonenumber-js), `InrInput` (integer rupees in UI converted to paise at the boundary: **one conversion function** `rupeesToPaise()` tested), PIN auto-fill (`usePincode(pin)` -> city/district/state), searchable selects with server-side search (`q`), date pickers in IST.
* Errors: field errors from `AppError.fieldErrors` mapped to RHF fields; messages from i18n (`validation.max` + params), English + Hindi provided for every rule.
* Double-submit prevented by `useAction`; leaving a dirty form prompts (`useBlocker`).

## 6. Tables, charts, maps

* Tables: AntD `Table`/`ProTable` with server-side pagination/sort/filter bound to URL, column chooser + saved views (`user preferences` endpoint planned), row selection, sticky header, export button (starts `/exports` job, toast with link via `export.ready`). Quote grid and vendor lists > 200 rows use `@tanstack/react-virtual`.
* Charts: ECharts through `echarts-for-react` with tree-shaken imports (`echarts/core` + only used charts/components), theme registered from design tokens, colour-blind-safe palettes, click-through handlers navigate to filtered lists, resize via `ResizeObserver`, "no data" state, accessible table fallback.
* Maps: `@vis.gl/react-google-maps` (lazy chunk, only on map screens).

## 7. i18n and formatting

* `i18next` + `react-i18next`; namespaces per feature (`enquiries`, `common`, `errors`, `validation`, `notifications`), JSON in `src/i18n/locales/{en,hi}`; loaded lazily via `i18next-http-backend` from `/locales/{lng}/{ns}.json` (cache-busted by build hash); language from `me.language` -> `localStorage` -> browser; switch without reload.
* Missing key policy: dev = throws/overlay, CI = `i18next-parser` fails on missing/unused keys or keys present in only one language.
* Formatting: `Intl.NumberFormat('en-IN')` wrapper `formatInr(paise)` -> `Rs 1,25,000` (en) / `₹1,25,000`; dates `DD-MMM-YYYY`, 12-hour time, IST; plural rules via ICU (`i18next-icu`) where needed.
* Fonts: Noto Sans + Noto Sans Devanagari (self-hosted via `@fontsource`), font-size baseline 15-16 px.

## 8. Error handling, resilience and states

| Layer | Mechanism |
|---|---|
| Render errors | `react-error-boundary` at app, route and widget level; fallback shows retry + "report" (Sentry event id) |
| Async errors | query error states (`ErrorState` with Retry), toast for mutations |
| Network | `OfflineBanner` (navigator.onLine + failed ping), queries paused; mutations blocked with clear message ("not sent") - web has no offline outbox (desktop optionally queues quote assists, section 10.5) |
| Permission | `PermissionDenied` page; hidden controls via gates |
| Loading | skeletons (AntD `Skeleton`) per page shape; no spinners-only screens |
| Empty | `EmptyState` with next action |
| Version conflict | modal comparing server version, "reload" action |
| Telemetry | `@sentry/react` with release + user id (no PII), `ErrorBoundary` integration, performance traces sample 5 % |

## 9. Performance, code splitting, theming

* Budgets: initial JS (gzip) <= 350 KB for login + shell; each feature chunk <= 200 KB; ECharts/maps/Tiptap in separate lazy chunks; LCP < 2.5 s on office network; `rollup-plugin-visualizer` in CI.
* `manualChunks`: `react`, `antd`, `echarts`, `query`, `i18n`; AntD imported by component (tree-shaking by default in v5); icons imported individually.
* Prefetching: route chunks on menu hover; dictionaries (locations, vehicle types) prefetched after login.
* Theming: `ConfigProvider` with token overrides (`colorPrimary #0078B4` for actions - the brand blue #008CD1 is only 3.7:1 on white and fails AA, so it is used for logo/brand surfaces; accent lime, radius, font size +1), component tokens for Table/Button sizes; light theme default, high-contrast option; status colours/icons from the master status map (never colour alone); charts palettes from design system; RTL not needed.
* Accessibility: AntD ARIA baseline, `eslint-plugin-jsx-a11y`, focus management in drawers/modals, keyboard shortcuts on desktop layout.

## 10. Desktop (Electron)

### 10.1 Process model

```mermaid
flowchart LR
  subgraph Main[Main process - Node]
    WIN[BrowserWindow manager]
    UPD[electron-updater]
    NOTIF[Notification + tray + badge]
    STORE[electron-store + safeStorage]
    IPC[IPC handlers - whitelisted]
  end
  subgraph Preload[Preload - isolated]
    BRIDGE[contextBridge: window.atolDesktop]
  end
  subgraph Renderer[Renderer - sandboxed web build]
    APP[React app]
  end
  APP <--> BRIDGE <--> IPC
  UPD --> FEED[(https://app.<domain>/desktop/latest.yml)]
  APP <--> API[(API + Socket.IO)]
```

### 10.2 Security configuration

`BrowserWindow({ webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, preload } })`; CSP via `session.webRequest` headers; `setWindowOpenHandler` denies new windows except `https://wa.me`/`tel:` which open externally (`shell.openExternal` with allow-list); `will-navigate` locked to `DESKTOP_APP_URL`; no `remote`; permissions handler denies everything except `notifications`; single-instance lock; `app://atol` protocol for packaged assets only if loading local build (default: load `https://app.<domain>` so the web release is the desktop release; fallback local `dist` for offline start page).

### 10.3 IPC whitelist (typed)

| Channel | Direction | Purpose |
|---|---|---|
| `app:getInfo` | renderer -> main (invoke) | version, platform, update state |
| `auth:storeRefresh` / `auth:loadRefresh` / `auth:clear` | invoke | refresh token in `safeStorage` (OS-encrypted); web build uses cookie when not desktop |
| `notify:show` | invoke | native notification `{id, titleKey->text, body, severity, deepLink}`; critical ones persist until acknowledged (`requireInteraction` via toast XML on Windows), sound for critical |
| `notify:clicked` | main -> renderer (event) | focus window and navigate to `deepLink` |
| `tray:setBadge` | invoke | unread/critical count (overlay icon + tray tooltip) |
| `update:check` / `update:install` | invoke | manual check; install when downloaded |
| `update:status` | main -> renderer | progress/ready/error events |
| `shell:openTel` / `shell:openWhatsApp` | invoke | validated `tel:` / `https://wa.me/<digits>` only |
| `files:save` | invoke | Save-as dialog for exports (stream from signed URL) |
| `power:idle` | main -> renderer | idle seconds for auto-logout (via `powerMonitor`) |

Anything not listed is rejected; payloads validated with zod in main. The preload exposes only `window.atolDesktop = { getInfo, auth, notify, tray, update, openTel, openWhatsApp, saveFile, onNotificationClick, onIdle, onUpdateStatus }`.

### 10.4 Native notifications, tray, startup

* Critical events (escalation, placement failed, deadline) arrive over Socket.IO; renderer calls `notify:show`; main shows a Windows toast that remains until action/ack (`scenario="reminder"`), plays sound for CRITICAL; click opens the entity and, for escalations, a one-click Acknowledge posts `POST /tasks/{id}/acknowledge`.
* Tray icon with unread count, context menu (Open, Mute 1 h non-critical, Quit); optional auto-start (`app.setLoginItemSettings`), start minimised to tray; window state restored (`electron-store`).
* Idle auto-logout after `settings.desktop.idleMinutes` (default 30) via `powerMonitor.getSystemIdleTime`.

### 10.5 Auto-update

`electron-updater` with the generic provider `https://app.<domain>/desktop/` serving `latest.yml` + NSIS installers built by `desktop-release.yml` (signed with the OV certificate). Policy: check at start and every 4 h; download in background; prompt "Restart to update" at a quiet moment; **mandatory update** when `/me.minDesktopVersion` > current (blocking screen, installer runs on next click). Staged rollout by `stagingPercentage` in `latest.yml`. Rollback = publish previous version with higher number (never downgrade silently). Differential updates enabled (blockmap).

### 10.6 Offline behaviour

* Because the renderer is the live web app, offline means API unreachable: show `OfflineBanner`, keep last loaded screens readable from the Query cache, block mutations with a clear "not sent" message.
* Phase 2 option (flagged): a small **assisted-quote outbox** (IndexedDB via `idb-keyval`, `Idempotency-Key` per entry) so traffic staff can save a rate typed during a call when the connection drops; entries show a red "Not sent" chip and flush on reconnect. Everything else requires connectivity.
* If the web origin is unreachable at launch, a bundled static page offers "Retry", app version, log folder, and support contact.

### 10.7 Packaging and diagnostics

`electron-builder.yml`: NSIS (per-machine optional, per-user default), `appId com.atol.desktop`, `publish: generic`, code signing via env (`CSC_LINK`), icons from `assets/brand`. Logs by `electron-log` (`%APPDATA%/ATOL/logs`, 7-day rotation); crashes via `@sentry/electron` (release tagged); "Copy diagnostics" menu item for support. Smoke tests: Playwright `_electron` launches the packaged app against staging.
