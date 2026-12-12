# Mobile release (Android and iOS)

Builds the three apps (partner, team, management) from `apps/mobile`. Minimum versions (D-112): Android 8 (min SDK 26) and iOS 15.

## Build settings (dart-define)

Pass them with `--dart-define-from-file=env/<flavor>.<env>.json`.

| Key | Meaning |
|---|---|
| `API_BASE_URL` | API address, must be `https://` unless `ENV` is `local` |
| `ENV` | `local`, `staging` or `prod` |
| `SENTRY_DSN` | Crash reporting. Leave empty to switch it off (nothing is sent) |
| `WEB_BASE_URL` | Website address for the privacy policy link (`<WEB_BASE_URL>/privacy`). Empty means the address of `API_BASE_URL` without its path |

Crash reporting needs the phones to reach the host in the DSN over `https` (port 443). If a firewall or proxy filters outgoing traffic for the phones, allow that host. No phone numbers, emails, tokens, request bodies, screenshots or screen layouts are sent. The release is named `atol-<flavor>@<version>+<build>` and the environment `<flavor>-<ENV>`.

## Android

1. Put `android/key.properties` and the upload keystore in place (see `key.properties.example`). Without them the release build is signed with the debug key and must not be published.
2. Build: `flutter build appbundle --release --flavor partner -t lib/main_partner.dart --dart-define-from-file=env/partner.prod.json` (same for `team` and `management`). For a test APK use `flutter build apk --release --flavor partner ...`.
3. Release builds use R8 code and resource shrinking. The keep rules are in `android/app/proguard-rules.pro`. After every plugin upgrade, install the release APK and check: sign in, a push notification, voice input on a rate field, an offline save (database), biometric unlock (management). A crash that shows only in release is almost always a missing keep rule.
4. Readable crash reports (optional, needs a Sentry auth token): build with obfuscation and keep the symbols, then upload them.
   ```
   flutter build appbundle --release --flavor partner -t lib/main_partner.dart \
     --dart-define-from-file=env/partner.prod.json \
     --obfuscate --split-debug-info=build/symbols
   export SENTRY_AUTH_TOKEN=... SENTRY_ORG=<org> SENTRY_PROJECT_MOBILE=<project>   # never commit the token
   infra/scripts/mobile-upload-symbols.sh partner        # from the repo root; skips silently when the variables are unset
   ```
   The script runs these `@sentry/cli` commands for the release `atol-<flavor>@<version>+<build>` (the name the app sends; the version comes from `pubspec.yaml`):
   - `sentry-cli debug-files upload --include-sources apps/mobile/build/symbols` (Dart symbols)
   - `sentry-cli upload-proguard apps/mobile/build/app/outputs/mapping/<flavor>Release/mapping.txt` (Android R8 mapping)

   Keep `build/symbols` and `mapping.txt` with each release even if you do not upload them: without them obfuscated traces cannot be read later. Do the same for `team` and `management`.
5. Push needs `google-services.json` (see [push notifications](push-notifications.md)).
6. Play Console: privacy policy URL and the account-deletion page URL are the public `/privacy` and `/account-deletion` pages of the website.

## iOS

Needs a Mac with Xcode. The project holds config only; these steps are done once in Xcode.

1. Open `ios/Runner.xcworkspace`. Check Runner > General > Minimum Deployments is iOS 15.0.
2. Flavors (schemes): the project has one scheme today. For each of partner, team and management: Product > Scheme > Manage Schemes > duplicate `Runner`, name it `partner` (etc.), and duplicate the Debug, Release and Profile build configurations as `Debug-partner`, `Release-partner`, `Profile-partner`. Set the scheme's build configurations to those. Give each configuration its own bundle identifier (`com.atol.partner`, `com.atol.team`, `com.atol.management`) and display name. Build with `flutter build ipa --flavor partner -t lib/main_partner.dart --dart-define-from-file=env/partner.prod.json`.
3. Push: Runner > Signing and Capabilities > add `Push Notifications` and `Background Modes > Remote notifications`. `ios/Runner/Runner.entitlements` (with `aps-environment` set to `development`) is already in the repository but is not linked on purpose (a build without the Push capability on the Apple account would fail). When adding the capability, point `Code Signing Entitlements` at `Runner/Runner.entitlements`; for App Store builds use the `production` value. Upload the APNs key to Firebase (see push notifications).
4. Place `GoogleService-Info.plist` per flavor (see push notifications).
5. Hindi permission texts are in `ios/Runner/hi.lproj/InfoPlist.strings` and are already part of the project. Check on a phone set to Hindi that the microphone prompt is in Hindi.
6. App Store Connect: privacy policy URL, and in App Privacy declare the data collected. Account deletion is inside the app (Profile > Delete my account).

## Integration tests

`apps/mobile/integration_test/app_flow_test.dart` runs on a device or emulator with a fake API (no server needed): staff sign-in, an offline quote saved as "Not sent", then sent when the network returns.

```
cd apps/mobile
flutter test integration_test/app_flow_test.dart -d <device id>
```

Find the id with `flutter devices`. The Android emulator must be running. Do not run it against production data.
