# Push notifications (FCM)

**Who:** developer, with the Firebase project owner. **When:** first setup of push, a new environment, a rotated service account, or push does not arrive.

Rule (M08): a vendor who uses the app gets a push first; the WhatsApp copy follows if the push is not seen within `channel.push.whatsappDelayMin` minutes (default 5) and the requirement is still open. Urgent and critical requirements send both at once. A push that cannot be delivered (no token, token rejected) is re-sent by WhatsApp at once.

## What lives where

| Item | Where | In git? |
|---|---|---|
| Service account JSON (server) | file on the VPS, path in `FIREBASE_SERVICE_ACCOUNT_PATH` (for example `/srv/atol/shared/keys/firebase-sa.json`, mode 600, owner `deploy`) | Never |
| `google-services.json` (Android) | `apps/mobile/android/app/google-services.json`, or one per flavor in `apps/mobile/android/app/src/<partner\|team\|management>/google-services.json` (all three) | Never (ignored) |
| `GoogleService-Info.plist` (iOS) | one per flavor, added to the matching Xcode target on a Mac | Never (ignored) |
| APNs auth key (.p8) | uploaded in Firebase console, Project settings, Cloud Messaging | Never |

One Firebase project with three app registrations: `com.atol.partner`, `com.atol.team`, `com.atol.management`.

## Turn push on (server)

1. Put the service account JSON on the server at the path above. Do not paste its content anywhere.
2. In the API and worker environment set `PUSH_ENABLED=true` and `FIREBASE_SERVICE_ACCOUNT_PATH=<path>`, then restart `atol-api` and `atol-worker`. The Firebase SDK starts on the first push, not at boot.
3. Delay: Settings, group comms, `channel.push.whatsappDelayMin` (0 to 240; 0 = push and WhatsApp together for every requirement).

## Build the apps with push

Without the config files the apps build and run normally with push switched off (the Gradle plugin is applied only when the Android file exists; the app starts the no-op push service when Firebase cannot start).

1. Download each app's config from Firebase console, Project settings, Your apps.
2. Android: copy to the path in the table; build as usual (`flutter build apk --flavor partner -t lib/main_partner.dart ...`).
3. iOS (Mac): add the plist to the flavor's target, enable Push Notifications and Background Modes, remote notifications; upload the APNs key to Firebase.

## Check it works

1. Sign in on a phone with a build that has the config; accept the notification prompt. In the database the device row has an `fcm_token` (`/me/devices` shows the device).
2. Post a normal placement to a vendor whose contact has that app user. In Communication Centre the PUSH message goes `SENT`; a WhatsApp message with the key `pushfb:<push id>` is `QUEUED` and due after the delay.
3. Tap the push: the push turns `READ` and the waiting WhatsApp message turns `SUPPRESSED` with code `PUSH_SEEN`.
4. Not tapping: after the delay the WhatsApp message is `SENT`. If the requirement closed meanwhile it is `SUPPRESSED` with code `REQUIREMENT_CLOSED`.

## If it did not work

| Symptom | Likely cause and fix |
|---|---|
| Push message `FAILED`, code `PROVIDER_NOT_CONFIGURED` | `FIREBASE_SERVICE_ACCOUNT_PATH` unset, unreadable or not valid JSON. Fix the file or path, restart, use Retry in the delivery log. |
| `FAILED`, code `NO_DEVICE` or `TOKEN_INVALID` | The user has no device with a token, or FCM rejected it (the token is cleared). The WhatsApp fallback already went out. The app registers a new token at next start. |
| `FAILED`, code `messaging/third-party-auth-error` | APNs key or Firebase project mismatch. Re-upload the APNs key. |
| Retries (`messaging/server-unavailable`, `quota-exceeded`) | Transient; the queue backs off (`MESSAGING_BACKOFF_MS`, `MESSAGING_MAX_ATTEMPTS`). Nothing to do unless it persists. |
| App shows no prompt, no token | The build has no Firebase config (see above) or the person denied notifications in phone settings. |
| Push `SENT` but never `READ` although opened | The app could not reach `POST /messages/:id/seen` (offline); it retries at next sign-in or tap. The WhatsApp copy may be sent; that is the safe side. |
