#!/usr/bin/env bash
# Deploy a release on the ATOL server (runs as the `deploy` user). Zero-downtime PM2 reload, health check, automatic
# rollback when the new release is not healthy. Runbook: docs/runbooks/deploy.md.
#
#   deploy.sh <sha> [--artifact FILE.tar.gz | --git] [--skip-backup] [--skip-migrate] [--dry-run]
#
#   <sha>            release id; becomes /srv/atol/releases/<sha> and is reported as gitSha by /api/v1/version
#   --artifact FILE  unpack a CI build (tar.gz of the repo with apps/api/dist and apps/web/dist) into the release
#   --git            export <sha> from the clone in $ATOL_REPO_DIR (default /srv/atol/repo) after `git fetch`,
#                    then build on the server (pnpm install --frozen-lockfile, build api and web)
#   (neither)        use the already unpacked directory /srv/atol/releases/<sha>
#
# Environment: ATOL_ROOT (/srv/atol), ATOL_ENV_FILE, ATOL_BACKUP_DIR, ATOL_MIGRATE_DATABASE_URL (migration role URL; falls
# back to DATABASE_URL of the env file, with a warning), ATOL_KEEP_RELEASES (5), ATOL_HEALTH_WAIT (90 seconds).
set -euo pipefail
SCRIPT_NAME=deploy
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"

SHA="" ARTIFACT="" FROM_GIT=0 SKIP_BACKUP=0 SKIP_MIGRATE=0 DRY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --artifact) ARTIFACT="${2:?--artifact needs a file}"; shift ;;
    --git) FROM_GIT=1 ;;
    --skip-backup) SKIP_BACKUP=1 ;;
    --skip-migrate) SKIP_MIGRATE=1 ;;
    --dry-run) DRY=1 ;;
    -h | --help) sed -n '2,16p' "$0"; exit 0 ;;
    -*) die "unknown option $1" ;;
    *) SHA="$1" ;;
  esac
  shift
done
[ -n "$SHA" ] || die "usage: deploy.sh <sha> [--artifact FILE | --git] [--skip-backup] [--skip-migrate] [--dry-run]"
[[ "$SHA" =~ ^[A-Za-z0-9._-]+$ ]] || die "release id may only contain letters, digits, dot, dash and underscore"

REL="$ATOL_ROOT/releases/$SHA"
KEEP="${ATOL_KEEP_RELEASES:-5}"
START="$(date +%s)"
run() { if [ "$DRY" = 1 ]; then log "DRY-RUN: $*"; else "$@"; fi; }

lock_or_die deploy
export ATOL_LOCK_HELD=1
need pnpm; need node; need curl
[ -r "$ATOL_ENV_FILE" ] || die "env file not found: $ATOL_ENV_FILE"
mkdir -p "$ATOL_ROOT/releases" "$ATOL_ROOT/shared"

# 1) get the code ------------------------------------------------------------------------------------------------
if [ -n "$ARTIFACT" ]; then
  [ -r "$ARTIFACT" ] || die "artifact not readable: $ARTIFACT"
  [ ! -e "$REL" ] || die "release $SHA already exists; remove it or use a new id"
  [ ! -r "$ARTIFACT.sha256" ] || (cd "$(dirname "$ARTIFACT")" && sha256sum -c "$(basename "$ARTIFACT").sha256") || die "artifact checksum mismatch"
  log "unpacking $ARTIFACT into $REL"
  run mkdir -p "$REL"
  run tar -xzf "$ARTIFACT" -C "$REL"
elif [ "$FROM_GIT" = 1 ]; then
  need git
  REPO="${ATOL_REPO_DIR:-$ATOL_ROOT/repo}"
  [ -d "$REPO/.git" ] || die "no git clone at $REPO (set ATOL_REPO_DIR)"
  [ ! -e "$REL" ] || die "release $SHA already exists; remove it or use a new id"
  log "exporting $SHA from $REPO"
  run git -C "$REPO" fetch --prune origin
  run mkdir -p "$REL"
  if [ "$DRY" = 0 ]; then git -C "$REPO" archive "$SHA" | tar -x -C "$REL"; fi
else
  [ -d "$REL" ] || die "release directory $REL does not exist (use --artifact or --git)"
fi

# Optional Sentry symbol upload (skipped silently unless SENTRY_AUTH_TOKEN and SENTRY_ORG are set). The token is only
# passed through the environment, never echoed. Never fails the deploy.
for v in SENTRY_AUTH_TOKEN SENTRY_ORG SENTRY_PROJECT_API SENTRY_PROJECT_WEB; do # also read from the settings file
  [ -n "${!v:-}" ] || export "$v=$(env_get "$v")"
done
SENTRY_CLI_VERSION="${SENTRY_CLI_VERSION:-4.8.0}"
sentry_upload() { # <label> <project> <release> <dir>
  local label="$1" project="$2" release="$3" dir="$4"
  [ -n "${SENTRY_AUTH_TOKEN:-}" ] && [ -n "${SENTRY_ORG:-}" ] && [ -n "$project" ] && [ -d "$dir" ] || return 0
  log "uploading $label source maps to Sentry (release $release)"
  if (SENTRY_PROJECT="$project" npx --yes "@sentry/cli@$SENTRY_CLI_VERSION" sourcemaps inject "$dir" >/dev/null &&
    SENTRY_PROJECT="$project" npx --yes "@sentry/cli@$SENTRY_CLI_VERSION" sourcemaps upload --release "$release" "$dir" >/dev/null); then
    log "$label source maps uploaded"
  else
    warn "$label source map upload failed (deploy continues)"
  fi
}

# 2) install and build ---------------------------------------------------------------------------------------------
if [ "$DRY" = 0 ]; then
  cd "$REL"
  # Release id and environment the web bundle reports to Sentry (the web adds the "atol-web@" prefix itself).
  export VITE_APP_VERSION="${VITE_APP_VERSION:-$SHA}"
  export VITE_APP_ENV="${VITE_APP_ENV:-$(env_get APP_ENV)}"
  if [ ! -f apps/api/dist/main.js ]; then
    log "no build in the release: installing with the frozen lockfile and building on the server"
    pnpm install --frozen-lockfile
    pnpm --filter @atol/shared build # api and web import its dist/
    pnpm --filter @atol/api build
    [ ! -d apps/web ] || pnpm --filter @atol/web build
  else
    log "installing production dependencies (frozen lockfile)"
    pnpm install --prod --frozen-lockfile
    pnpm --filter @atol/api exec prisma generate
  fi
  [ -f apps/api/dist/main.js ] && [ -f apps/api/dist/worker.js ] || die "build incomplete: apps/api/dist/main.js or worker.js missing"
  sentry_upload api "${SENTRY_PROJECT_API:-}" "$SHA" apps/api/dist
  if [ -d apps/web/dist ]; then
    sentry_upload web "${SENTRY_PROJECT_WEB:-}" "atol-web@${VITE_APP_VERSION}" apps/web/dist
    # Source maps must never be served: remove them once uploaded (or when there was nothing to upload to).
    if [ -n "${SENTRY_AUTH_TOKEN:-}" ] && [ -n "${SENTRY_ORG:-}" ] && [ -n "${SENTRY_PROJECT_WEB:-}" ]; then
      find apps/web/dist -name '*.map' -type f -delete
    fi
  fi
  ln -sfn "$ATOL_ENV_FILE" apps/api/.env
  printf 'GIT_SHA=%s\nBUILD_TIME=%s\nDEPLOYED_AT=%s\n' "$SHA" "$(date -u +%FT%TZ)" "$(date -u +%FT%TZ)" > .release-info
else
  log "DRY-RUN: install, build, link env, write .release-info"
fi

# 3) backup point before the schema changes ---------------------------------------------------------------------------
if [ "$SKIP_BACKUP" = 0 ]; then
  log "pre-deploy backup"
  run "$HERE/backup.sh" "pre-deploy-$SHA" || die "pre-deploy backup failed; not deploying (use --skip-backup only on staging)"
fi

# 4) migrations (forward-only) ----------------------------------------------------------------------------------------
PREVIOUS=""
[ -L "$ATOL_ROOT/current" ] && PREVIOUS="$(readlink -f "$ATOL_ROOT/current" 2>/dev/null || true)" # empty on the first deploy
if [ "$SKIP_MIGRATE" = 0 ]; then
  MIGRATE_URL="${ATOL_MIGRATE_DATABASE_URL:-}"
  if [ -z "$MIGRATE_URL" ]; then
    warn "ATOL_MIGRATE_DATABASE_URL not set: migrating with the application role (DATABASE_URL)"
    MIGRATE_URL="$(env_get DATABASE_URL)"
  fi
  [ -n "$MIGRATE_URL" ] || die "no database URL for migrations"
  log "prisma migrate deploy"
  if [ "$DRY" = 0 ]; then
    (cd "$REL/apps/api" && DATABASE_URL="$MIGRATE_URL" pnpm exec prisma migrate deploy) || die "migration failed; the previous release is still live (restore the pre-deploy backup only with the lead's approval)"
  fi
fi

# 5) switch and reload ----------------------------------------------------------------------------------------------------
if [ -n "$PREVIOUS" ] && [ "$PREVIOUS" != "$(readlink -f "$REL" 2>/dev/null || echo "$REL")" ]; then
  run bash -c "printf '%s\n' '$PREVIOUS' > '$ATOL_ROOT/shared/previous_release'"
fi
log "switching current -> $REL"
if [ "$DRY" = 1 ]; then log "DRY-RUN: switch_current, pm2 reload, health check, prune"; exit 0; fi
switch_current "$REL"
export_release_info "$REL"
pm2_reload

# 6) health check and automatic rollback --------------------------------------------------------------------------------------
log "waiting for /health and /version to report $SHA"
if ! wait_healthy "$SHA" "${ATOL_HEALTH_WAIT:-90}"; then
  warn "release $SHA is not healthy after ${ATOL_HEALTH_WAIT:-90}s: rolling back"
  warn "health: $(curl -sS --max-time 5 "$ATOL_HEALTH_URL" 2>&1 | head -c 400)"
  warn "version: $(curl -sS --max-time 5 "$ATOL_VERSION_URL" 2>&1 | head -c 400)"
  warn "last API log lines:"
  pm2_cmd logs atol-api --lines 40 --nostream 2>&1 | tail -n 60 >&2 || true
  if [ -n "$PREVIOUS" ] && [ -d "$PREVIOUS" ]; then
    "$HERE/rollback.sh" "$PREVIOUS" --reason "auto: $SHA failed health check" || warn "rollback failed too: act manually (docs/runbooks/rollback.md)"
  else
    warn "no previous release to roll back to (first deploy?)"
  fi
  exit 1
fi
pm2_cmd save >/dev/null 2>&1 || true

# 7) prune old releases (never the live one or the previous one)
LIVE="$(readlink -f "$ATOL_ROOT/current")"
# shellcheck disable=SC2012
ls -1dt "$ATOL_ROOT"/releases/*/ 2>/dev/null | sed 's:/$::' | tail -n +"$((KEEP + 1))" | while read -r old; do
  [ "$(readlink -f "$old")" = "$LIVE" ] && continue
  [ "$old" = "$PREVIOUS" ] && continue
  log "pruning old release $old"
  rm -rf "$old"
done

log "deployed $SHA in $(($(date +%s) - START))s; previous release: ${PREVIOUS:-none}"
log "now run: node $ATOL_ROOT/current/infra/scripts/smoke.mjs and check-system.mjs (docs/runbooks/smoke-tests.md)"
