# ATOL mobile (Flutter)

One code base, three apps (flavors): `partner`, `team`, `management`.
Architecture: `docs/architecture/11-mobile-architecture.md`.

| Flavor | Entry point | App id | Name |
|---|---|---|---|
| partner | `lib/main_partner.dart` | `com.atol.partner` | ATOL Partner |
| team | `lib/main_team.dart` | `com.atol.team` | ATOL Team |
| management | `lib/main_management.dart` | `com.atol.management` | ATOL Management |

## Run

The Android emulator reaches the local API at `http://10.0.2.2:3000/api/v1`
(set in `env/<flavor>.local.json`; edit `API_BASE_URL` for a real device).

```
flutter pub get
flutter run --flavor partner    -t lib/main_partner.dart    --dart-define-from-file=env/partner.local.json
flutter run --flavor team       -t lib/main_team.dart       --dart-define-from-file=env/team.local.json
flutter run --flavor management -t lib/main_management.dart --dart-define-from-file=env/management.local.json
```

Debug APK: `flutter build apk --debug --flavor partner -t lib/main_partner.dart --dart-define-from-file=env/partner.local.json`

## Code generation

```
dart run build_runner build --delete-conflicting-outputs   # drift (app_database.g.dart)
flutter gen-l10n                                           # lib/l10n from l10n/*.arb
python tool/gen_status_tokens.py                           # status table from docs/design/03 s2.2
```

## Checks

```
flutter analyze
flutter test
dart run tool/check_l10n.dart      # fails if EN and HI keys/placeholders differ
```

## iOS flavors (not generated yet; needs a Mac)

Android flavors are in `android/app/build.gradle.kts`. For iOS, on macOS:

1. Add `flutter_flavorizr` as a dev dependency and a `flavorizr:` block in
   `pubspec.yaml` for the three flavors (app ids above, names above), then
   `dart run flutter_flavorizr`. This creates the schemes and xcconfig files.
2. In Xcode confirm each scheme (partner, team, management) has its own bundle id
   and display name, and that Debug/Release/Profile configs exist per flavor.
3. Run with `flutter run --flavor partner -t lib/main_partner.dart ...`.
4. Add the `atol` URL scheme to `Info.plist` (`CFBundleURLTypes`) for deep links.
5. Signing and Apple accounts are set up later with the release pipeline (doc 11 s10).

## Push notifications (Firebase)

The Firebase config files are not in git (`google-services.json`, `GoogleService-Info.plist`; both are ignored). Without them the apps build and run normally and push is simply off: `createPushService` falls back to a no-op service and Android skips the `google-services` Gradle plugin. To switch push on, copy the files as described in `docs/runbooks/push-notifications.md` (Android: `android/app/google-services.json`, or one per flavor in `android/app/src/<flavor>/`; iOS: per flavor target in Xcode) and rebuild. Code: `lib/features/notifications` (`FirebasePushService`, `PushCoordinator`: token registration, tap to screen, `POST /messages/:id/seen`).

## Notes

- Outbox: `core/db` (drift). `OutboxRepository.enqueue/pending/markSent/markFailed/flush`.
  Isar is not used (ATOL-021 text is outdated).
- Error codes: `lib/core/errors/error_codes.dart` mirrors `packages/shared/src/errors.ts`.
  The l10n key for a code is `err_<lowercase code>`.
- Demo data on the home screen is clearly labelled and is replaced by real features later.
