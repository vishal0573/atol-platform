#!/usr/bin/env bash
# Upload Dart debug symbols and the Android R8 mapping of a mobile release build to Sentry. Optional: exits 0 without
# doing anything unless SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT_MOBILE are set. Runbook: docs/runbooks/mobile-release.md.
#
#   mobile-upload-symbols.sh <flavor> [<version>+<build>]    (run from the repo root, after the release build)
#
# The release name must equal what the app sends: atol-<flavor>@<version>+<build> (read from apps/mobile/pubspec.yaml
# when not given). The build must have used --obfuscate --split-debug-info=build/symbols.
set -euo pipefail
FLAVOR="${1:?usage: mobile-upload-symbols.sh <partner|team|management> [version+build]}"
if [ -z "${SENTRY_AUTH_TOKEN:-}" ] || [ -z "${SENTRY_ORG:-}" ] || [ -z "${SENTRY_PROJECT_MOBILE:-}" ]; then
  echo "[mobile-upload-symbols] SENTRY_AUTH_TOKEN/SENTRY_ORG/SENTRY_PROJECT_MOBILE not set: skipping"
  exit 0
fi
APP_DIR="${MOBILE_DIR:-apps/mobile}"
VERSION="${2:-$(sed -n 's/^version:[[:space:]]*//p' "$APP_DIR/pubspec.yaml" | head -n 1 | tr -d '\r')}"
[ -n "$VERSION" ] || { echo "cannot determine version+build" >&2; exit 1; }
RELEASE="atol-$FLAVOR@$VERSION"
CLI="@sentry/cli@${SENTRY_CLI_VERSION:-4.8.0}"
export SENTRY_PROJECT="$SENTRY_PROJECT_MOBILE"

echo "[mobile-upload-symbols] release $RELEASE"
npx --yes "$CLI" releases new "$RELEASE" >/dev/null
# Dart symbols (flutter --split-debug-info output)
npx --yes "$CLI" debug-files upload --include-sources --release "$RELEASE" "$APP_DIR/build/symbols"
# Android R8 mapping
MAPPING="$APP_DIR/build/app/outputs/mapping/${FLAVOR}Release/mapping.txt"
if [ -f "$MAPPING" ]; then
  npx --yes "$CLI" upload-proguard "$MAPPING"
else
  echo "[mobile-upload-symbols] no mapping file at $MAPPING (not an Android build?)"
fi
echo "[mobile-upload-symbols] done"
