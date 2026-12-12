# 11 - Mobile Architecture (apps/mobile, Flutter)

Status: draft v0.1. One Flutter project (Flutter 3.22+, Dart 3.4+), three flavors - `partner`, `team`, `management` - Android 8+ (min SDK 26) and iOS 15+ (D-112). Material 3. Packages: [08](./08-package-catalog.md). API: [03](./03-api-spec.md). Low-literacy UX rules from `docs/design/` and CLAUDE.md apply to every screen: one job per screen, touch targets >= 48 dp, icon + colour + text, voice input on rate fields, Indian number format, EN/HI.

## 1. Flavors and entry points

| Flavor | Entry point | App id (Android / iOS) | Users | Feature set (`FeatureSet`) |
|---|---|---|---|---|
| `partner` | `lib/main_partner.dart` | `com.atol.partner` | brokers, owners, broker-cum-owners | OTP login, requirements, one-screen quote, my quotes/placements, vehicle + driver details, score/leaderboard, call ATOL, announcements, help |
| `team` | `lib/main_team.dart` | `com.atol.team` | marketing, operations, branch staff | tasks + timers, quote grid, assisted quote (voice), call/WhatsApp vendors, post enquiry/placement, WhatsApp inbox, email assigned, vendor finder, own-fleet board |
| `management` | `lib/main_management.dart` | `com.atol.management` | MD, Directors, CxO, GM/VP, Zonal, RM, BM, admins | KPIs/funnels by level, red items, escalations (ack/reassign), approvals, vendor finder, email/WhatsApp unanswered, daily AI briefing, announcements, admin device actions |

Mechanics: `flutter_flavorizr` generates Android product flavors and iOS schemes/xcconfig; each `main_*.dart` calls `bootstrap(flavorConfig)` with `FlavorConfig { flavor, appName, apiBaseUrl, featureSet, router, theme, sentryDsn }`. Shared code lives in `lib/core` and `lib/shared`; flavor-specific code in `lib/features/<flavor>/...`. A feature compiled into the wrong flavor is prevented by import lint (`dart_code_metrics`/`custom_lint`: `features/partner` must not import `features/management`). Build scripts: `flutter build appbundle --flavor team -t lib/main_team.dart --dart-define-from-file=env/team.prod.json`.

## 2. Architecture: feature-first clean architecture

```
apps/mobile/
  lib/
    main_partner.dart main_team.dart main_management.dart
    bootstrap.dart                    # init Sentry, Firebase, drift, secure storage, l10n, ProviderScope overrides, runApp
    app.dart                          # MaterialApp.router (go_router), theme, localeResolution
    core/
      config/ (flavor_config.dart, env.dart)
      network/ (dio_client.dart, interceptors/{auth,refresh,retry,error,logging,app_version}.dart, api_error.dart)
      auth/ (token_store.dart, session_controller.dart, device_id.dart, biometric.dart)
      db/ (app_database.dart (drift), tables/*.dart, daos/*.dart, migrations)
      outbox/ (outbox_entry.dart, outbox_dao.dart, outbox_engine.dart, handlers/*.dart, conflict_policy.dart)
      push/ (push_service.dart, notification_channels.dart, deep_link_handler.dart)
      realtime/ (socket_service.dart)           # optional foreground socket (team/management)
      l10n/ (app_en.arb, app_hi.arb in /l10n; generated app_localizations.dart)
      theme/ (tokens.dart, app_theme.dart, status_style.dart, typography.dart)
      utils/ (inr.dart, dates_ist.dart, phone.dart, debouncer.dart, result.dart)
      error/ (failure.dart, error_mapper.dart)
    shared/
      widgets/ (big_button.dart, status_chip.dart, rate_input.dart(voice), empty_state.dart, error_state.dart,
                offline_banner.dart, not_sent_chip.dart, skeleton.dart, call_whatsapp_buttons.dart, language_switch.dart)
      voice/ (voice_input_controller.dart, tts_service.dart)
    features/
      <feature>/                      # e.g. requirements, quotes, tasks, inbox, analytics, vendors, approvals, auth, profile
        presentation/ (screens/, widgets/, controllers/*.dart  # Riverpod AsyncNotifiers, UI state)
        application/  (use_cases/*.dart, services/*.dart)       # orchestration; talks to repositories (interfaces)
        domain/       (entities/*.dart (freezed), repositories/*_repository.dart (abstract), value_objects/)
        data/         (datasources/{remote,local}/*.dart, dtos/*.dart (freezed+json), repositories/*_repository_impl.dart, mappers/)
    flavors/{partner,team,management}/ (router.dart, home_shell.dart, feature_set.dart)
  l10n/ app_en.arb app_hi.arb
  test/ integration_test/ env/ android/ ios/
```

Dependency rule: `presentation -> application -> domain <- data`; domain depends on nothing (pure Dart); data implements domain repositories; Riverpod wires them in `providers.dart` per feature. UI never touches Dio/drift directly.

### 2.1 Riverpod conventions

* `riverpod_generator` (`@riverpod`) for providers; `AsyncNotifier` per screen controller; repositories are `Provider`s overridable in tests.
* Streams from drift (`watch()`) back lists, so UI updates instantly from cache and when sync/socket/push writes the DB; network refresh = repository `refresh()` that writes to drift (single source of truth is local DB for cached lists, network for detail screens needing freshness).
* Global providers: `sessionControllerProvider`, `flavorConfigProvider`, `connectivityProvider`, `outboxStatusProvider`, `localeProvider`, `featureSetProvider`.
* Navigation: `go_router` with `redirect` based on session/onboarding state; typed routes (`go_router_builder`); deep links `atol://placement/{id}`, `atol://task/{id}`, `atol://quote/{id}`, `atol://inbox/{id}` and https app links.

## 3. Networking (Dio)

| Interceptor (order) | Behaviour |
|---|---|
| `AppVersionInterceptor` | adds `X-App-Version`, `X-App-Flavor`, `X-Device-Id`, `Accept-Language`; handles `426` -> force-update screen |
| `AuthInterceptor` | attaches `Authorization: Bearer`; on 401 `TOKEN_EXPIRED` calls `RefreshInterceptor` |
| `RefreshInterceptor` | **single-flight** refresh (`Completer` shared across concurrent 401s) using the refresh token from secure storage (`flutter_secure_storage`); success replays original requests; `REFRESH_REUSED`/`DEVICE_REVOKED` -> clear session -> login |
| `RetryInterceptor` (`dio_smart_retry`) | retries idempotent GETs and POSTs carrying an `Idempotency-Key` on network errors/429/5xx; backoff 1 s, 3 s, 8 s with jitter; respects `Retry-After` |
| `ErrorMapperInterceptor` | parses RFC 7807 into `ApiError(code, params, fieldErrors)`; maps to `Failure` (`NetworkFailure`, `UnauthorizedFailure`, `ValidationFailure`, `ConflictFailure`, `ServerFailure`); localises through ARB keys `error_<CODE>` with params |
| `LoggingInterceptor` (debug only) | redacted request/response logs; Sentry breadcrumbs in all builds |

Settings: connect timeout 10 s, receive timeout 20 s, gzip on, certificate validation default (optional pinning via `dio` `IOHttpClientAdapter` for production later). Typed API clients are generated with `retrofit` + `freezed`/`json_serializable` DTOs (mirroring OpenAPI) and verified by a contract test that loads the committed `openapi.json` snapshot and asserts every client method path/verb exists (fails CI when the backend contract drifts).

## 4. Local database and outbox sync engine

### 4.1 drift (SQLite) schema

| Table | Purpose |
|---|---|
| `cached_requirements`, `cached_recipients`, `cached_quotes`, `cached_tasks`, `cached_vendors`, `cached_notifications`, `cached_conversations` | read caches per flavor (only what that flavor needs), each with `server_version`, `fetched_at`, `deleted` |
| `ref_data` (locations, vehicle types, routes, reason codes) | reference data synced by `If-None-Match` ETag, version stamp |
| `outbox_entries` | pending/failed actions (below) |
| `kv` | small flags (last sync time, onboarding done) |

Migrations via drift `MigrationStrategy` with schema snapshots (`drift_dev schema dump/steps`); DB encryption (SQLCipher) optional switch for the Management flavor, key from secure storage. Cache purge on logout; partner caches limited to the vendor's own data.

### 4.2 Outbox (offline-first for quotes and status updates)

```mermaid
stateDiagram-v2
  [*] --> PENDING: user acts (saved locally first)
  PENDING --> SENDING: engine picks (online)
  SENDING --> SENT: 2xx / idempotent replay
  SENDING --> PENDING: network error (attempt++, backoff)
  SENDING --> CONFLICT: 409 / 410 / 422 business reject
  SENDING --> FAILED: attempts > 8 or 4xx permanent
  CONFLICT --> [*]: user resolves (edit/discard)
  FAILED --> PENDING: user taps Retry
  SENT --> [*]
```

`outbox_entries`: `id (client UUID v4)`, `type` (`quote.submit`, `quote.revise`, `quote.withdraw`, `task.acknowledge`, `vehicle.details`, `allocation.confirm`, `fleet.status`, `wa.reply`, `rate.assisted`, `followup.done`), `payload` json, `entity_ref`, `created_at`, `attempts`, `next_attempt_at`, `state`, `last_error_code`, `depends_on` (optional id for ordering), `idempotency_key` (= `id`).

Engine rules:

| Rule | Detail |
|---|---|
| Local-first | the action writes the outbox row **and** an optimistic cache row (`pending: true`) in one drift transaction; UI shows a red **"Not sent - will send when online"** chip (icon + text + colour, EN/HI) until `SENT`; never pretend success |
| Triggers | connectivity regained, app resume, new entry, push "sync" data message, periodic `workmanager` task (Android 15 min / iOS BGAppRefresh best effort), manual "Send now" button |
| Order | FIFO per `entity_ref`; independent entities in parallel (max 3); `depends_on` respected |
| Idempotency | request header `Idempotency-Key: <entry id>`; server replays stored response on retries (doc 03 s5) so duplicate sends are safe |
| Backoff | 5 s, 15 s, 1 min, 5 min, 15 min, 1 h (jitter); stops after 8 attempts -> `FAILED` |
| Conflict policy (`conflict_policy.dart`) | **Quote submit/revise**: server enforces deadline and "one live quote per line". `422 QUOTE_DEADLINE_PASSED`/`REQUIREMENT_CLOSED` -> state `CONFLICT`, message "Closed before it could be sent", entry kept for review (no auto-retry). `409 VERSION_CONFLICT` on revise -> fetch latest, show diff, user re-confirms. **Acknowledge task**: `409 ALREADY_ACKNOWLEDGED` treated as success. **Vehicle/driver details**: server wins on `409`; show server values. **Fleet status/WA reply/follow-up done**: last-write-wins, replayed in order. Vendor blacklisted (`403 VENDOR_BLACKLISTED`) -> `FAILED` with explanation. |
| Visibility | `OutboxStatusBar` (count, red when failed), per-item chips on lists and detail, "Pending items" screen listing entries with retry/discard |
| Data safety | payload stored as sent; sensitive tokens never in payload; entries purged 7 days after `SENT`; on logout pending items are kept encrypted for the same user only and discarded for a different user (explicit warning) |

Read-side offline: lists open instantly from drift, a banner "Offline - showing saved data (updated 14:32)"; detail screens needing live data (quote grid ranking) show last known with a stale label.

## 5. Push, local notifications, deep links, realtime

| Aspect | Design |
|---|---|
| FCM setup | `firebase_core`, `firebase_messaging`; per-flavor Firebase app config; APNs key via Firebase; token registration `PUT /me/devices/current` on login, on `onTokenRefresh`, and app start |
| Message types | **notification+data** for user-visible alerts; **data-only** for silent sync (`type=sync`) |
| Channels (Android) | `critical` (max importance, alarm-like sound, bypass DND only if user allows), `requirements` (high), `info` (default); channels created at bootstrap by `flutter_local_notifications` |
| Foreground | FCM `onMessage` -> local notification (heads-up) + update caches + in-app banner; critical shows a modal with Acknowledge |
| Background/terminated | system notification; tap -> `onMessageOpenedApp`/`getInitialMessage` -> `DeepLinkHandler` -> `go_router.go(deepLink)` after session restore |
| Actions | Android notification actions (Acknowledge / Quote now) post through the outbox from a background isolate handler (top-level `@pragma('vm:entry-point')`) |
| iOS | `interruption-level: time-sensitive` for critical; permission prompt after login with explanation screen (EN/HI) |
| Deep links | custom scheme `atol://` + Android App Links / iOS Universal Links on `app.<domain>` (`/m/placement/{id}`) with `app_links`; unauthenticated links stash the target and redirect after login |
| Realtime (team/management, foreground only) | optional `socket_io_client` to `/live` for live grid updates; every event just triggers `repository.refresh()`; disconnected in background (FCM takes over) |
| Badge | unread notification count -> app icon badge (`flutter_app_badger`/FCM) |

## 6. Localisation, voice, accessibility

* **Generated l10n**: `l10n/app_en.arb`, `l10n/app_hi.arb`; `flutter gen-l10n` (`l10n.yaml`: `synthetic-package: false`, `nullable-getter: false`); CI step fails when keys are missing in either ARB (script compares key sets and placeholders). Strings use ICU plurals/placeholders; error keys `error_<CODE>`; **no hard-coded text** (custom lint `avoid_hardcoded_strings_in_widgets`). Language chosen on first launch with two large buttons (Hindi / English each in own script), changeable in Profile; stored in `shared_preferences` and synced to `PATCH /me`.
* Fonts: Noto Sans + Noto Sans Devanagari bundled; minimum body 16 sp; respects system font scale up to 1.3 with layout tested.
* Numbers/dates: `intl` `NumberFormat.currency(locale: 'en_IN', symbol: 'Rs ')` via `Inr.format(paise)`; `dd-MMM-yyyy`, 12-hour time, IST conversion helpers (`timezone` package for tz data; server sends UTC).
* **Voice input**: `speech_to_text` on rate and remark fields: a microphone button next to the keypad; locale `hi_IN`/`en_IN`; the recognised text is parsed with a small, tested number parser (words/digits "pachchis hazaar" / "25000" -> 2500000 paise via a maintained parser dependency or ICU spell-out table; falls back to manual keypad) and always shown for confirmation before submit; permission rationale screen; works on-device where available. `flutter_tts` reads requirement details aloud (button "Listen").
* Accessibility: `Semantics` labels, >= 48 dp targets, contrast AA (see design tokens; action blue `#0078B4`), no colour-only status (icon + text), screen-reader tested on key flows, `TextScaler` clamp.

## 7. Auth and security on device

* Partner: mobile + OTP (`pinput`, `sms_autofill` on Android), 90-day refresh token in `flutter_secure_storage` (Keystore/Keychain), single device binding with re-verification on phone change.
* Team: password + optional OTP; Management: same + `local_auth` biometric gate on resume (> 5 min in background) and optional `FLAG_SECURE` screenshot blocking.
* Device id: UUID generated at first run, kept in secure storage (survives reinstall on iOS Keychain best-effort).
* No secrets in the bundle (only public Sentry DSN/API base URL); `--dart-define-from-file`; obfuscation: `--obfuscate --split-debug-info` for release, symbols uploaded to Sentry.
* Root/jailbreak checks not enforced; certificate pinning optional (plan: pin the intermediate CA via config after stable go-live).
* Logout wipes tokens, drift caches (except an encrypted pending outbox kept per section 4.2), and FCM token registration (`DELETE /me/devices/{id}`).

## 8. App updates and versioning

| Mechanism | Detail |
|---|---|
| Version source | `pubspec.yaml` `version: x.y.z+build`; build number = CI run number; Sentry release `atol-<flavor>@x.y.z+build` |
| Minimum version | API header `X-Min-App-Version` / `426 APP_UPGRADE_REQUIRED` -> blocking "Update required" screen with store button (flavor-specific store URL) |
| Soft update | `/me.latestVersion` > current -> dismissible banner/dialog (once per 3 days); Android Play **in-app update** (`in_app_update`, flexible; immediate when below min); iOS `upgrader` prompting to the App Store listing |
| Partner direct APK | optional sideload for brokers without Play access: signed with the same key, hosted at `app.<domain>/partner.apk` + version manifest; in-app check against the manifest |
| Remote config | feature flags from `/me.flags` (no Firebase Remote Config needed) |

## 9. Observability and quality

* `sentry_flutter` (errors, ANRs, performance traces 5 %), breadcrumbs for navigation/network (redacted), user id only; release health per flavor; `FlutterError.onError`, `PlatformDispatcher.onError`, and zone guards route to Sentry.
* Analytics: none of third-party trackers; product usage is derived server-side (`agg_*`) from API calls; app adoption from `devices`.
* Tests: unit (domain, use cases, outbox engine with fake clock), widget/golden tests (`golden_toolkit`) for BigButton/StatusChip/Rate input in EN + HI at font scale 1.0 and 1.3, integration tests (`integration_test`) for OTP login, quote submit offline -> online, task acknowledge, Hindi rendering; contract test vs OpenAPI snapshot. `very_good_analysis` lints + `custom_lint`.
* Performance budget: cold start < 2.5 s mid-range Android (2 GB RAM), list scroll 60 fps, APK size per flavor < 35 MB (split ABIs), no jank on 5k-row caches (paged drift queries).

## 10. Store build and release pipeline

```mermaid
flowchart LR
  TAG[Tag mobile-vX.Y.Z] --> CI[GitHub Actions]
  CI --> ANA[analyze + test + l10n check + codegen diff]
  ANA --> AND[Linux runner: flutter build appbundle x3 flavors<br/>--obfuscate --split-debug-info]
  ANA --> IOS[macOS runner: flutter build ipa x3 flavors<br/>signing via fastlane match]
  AND --> PLAY[fastlane supply -> Play internal -> closed -> production]
  IOS --> TF[fastlane pilot -> TestFlight -> App Store review]
  AND --> SYM[Upload symbols to Sentry]
  IOS --> SYM
```

| Item | Decision |
|---|---|
| Accounts | Google Play Console (US$25) and Apple Developer Program (US$99/yr) in **ATOL's name**, Splicity as admin; D-U-N-S for Apple organisation |
| Signing | Android upload keys per flavor in GitHub secrets (Play App Signing enabled); iOS certificates/profiles via `fastlane match` (private repo) |
| Tracks | internal (every tag) -> closed testing (UAT users) -> production (staged 10 % -> 50 % -> 100 %); TestFlight groups per flavor |
| Listings | EN/HI store text, screenshots per flavor, privacy policy URL, data-safety/Privacy Nutrition Labels (DPDP aligned) |
| Cadence | monthly planned releases, hotfix via same pipeline; mandatory-update flag only for breaking API changes |
| Release checklist | contract test green, migrations backward compatible, min-version unchanged unless needed, Hindi strings reviewed, crash-free sessions >= 99.5 % in previous release |
