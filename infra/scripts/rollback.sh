#!/usr/bin/env bash
# Roll the server back to the previous release: switch the `current` symlink and reload PM2 (code only; no database work).
# Target: finished in under 5 minutes, normally 1 to 2. Runbook: docs/runbooks/rollback.md.
#
#   rollback.sh [<release dir or sha>] [--reason TEXT]
#
# With no argument the release recorded in /srv/atol/shared/previous_release (written by deploy.sh) is used.
#
# DATABASE RULE: migrations are forward-only and must stay backward compatible for one release, so the previous code runs
# on the newer schema. This script never reverts, drops or restores anything in the database. A restore is a separate,
# lead-approved decision (docs/runbooks/rollback.md, "If the new migration is the problem").
set -euo pipefail
SCRIPT_NAME=rollback
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"

TARGET="" REASON="manual"
while [ $# -gt 0 ]; do
  case "$1" in
    --reason) REASON="${2:?--reason needs text}"; shift ;;
    -h | --help) sed -n '2,13p' "$0"; exit 0 ;;
    -*) die "unknown option $1" ;;
    *) TARGET="$1" ;;
  esac
  shift
done
START="$(date +%s)"
# deploy.sh already holds the deploy lock when it calls us after a failed health check
[ -n "${ATOL_LOCK_HELD:-}" ] || lock_or_die deploy
need curl

CURRENT="$(readlink -f "$ATOL_ROOT/current" 2>/dev/null || true)"
if [ -z "$TARGET" ]; then
  [ -r "$ATOL_ROOT/shared/previous_release" ] || die "no previous_release file; pass the release (ls -1dt $ATOL_ROOT/releases/*)"
  TARGET="$(head -n 1 "$ATOL_ROOT/shared/previous_release")"
fi
[ -d "$TARGET" ] || TARGET="$ATOL_ROOT/releases/$TARGET"
[ -d "$TARGET" ] || die "release not found: $TARGET"
TARGET="$(readlink -f "$TARGET")"
[ "$TARGET" != "$CURRENT" ] || die "$TARGET is already the live release"
[ -f "$TARGET/apps/api/dist/main.js" ] && [ -d "$TARGET/node_modules" ] || die "$TARGET is not a complete build (dist or node_modules missing); pick another release"
[ -f "$TARGET/$ATOL_PM2_FILE_REL" ] || die "$TARGET has no $ATOL_PM2_FILE_REL"

# Information only: if the live release has migrations the target does not know, the target runs on a newer schema
# (expected and safe for one release). Never reverted here.
if [ -d "$CURRENT/apps/api/prisma/migrations" ] && [ -d "$TARGET/apps/api/prisma/migrations" ]; then
  NEWER="$(comm -23 <(ls "$CURRENT/apps/api/prisma/migrations" | sort) <(ls "$TARGET/apps/api/prisma/migrations" | sort) | grep -c . || true)"
  [ "$NEWER" = 0 ] || log "note: $NEWER migration(s) of the live release stay applied (forward-only); the target must tolerate them"
fi

log "rolling back: ${CURRENT:-none} -> $TARGET (reason: $REASON)"
switch_current "$TARGET"
# remember where we came from, so a rollback can itself be undone
[ -z "$CURRENT" ] || printf '%s\n' "$CURRENT" > "$ATOL_ROOT/shared/previous_release"
export_release_info "$TARGET"
pm2_reload

WANT_SHA="$GIT_SHA"
if ! wait_healthy "$WANT_SHA" "${ATOL_HEALTH_WAIT:-90}"; then
  # the .release-info sha may predate /version; accept plain health as the minimum
  wait_healthy "" 30 || die "rolled back to $TARGET but /health still fails: check pm2 logs (docs/runbooks/rollback.md)"
  warn "/version does not report $WANT_SHA but /health is OK"
fi
pm2_cmd save >/dev/null 2>&1 || true

ELAPSED=$(($(date +%s) - START))
log "rollback complete in ${ELAPSED}s: live release is now $TARGET"
[ "$ELAPSED" -le 300 ] || warn "rollback took longer than the 5 minute target"
printf '%s %s rollback %s -> %s (%s) %ss\n' "$(ts)" "${USER:-deploy}" "${CURRENT:-none}" "$TARGET" "$REASON" "$ELAPSED" >> "$ATOL_ROOT/shared/ops.log" 2>/dev/null || true
