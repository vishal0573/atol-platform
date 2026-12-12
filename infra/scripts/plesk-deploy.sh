#!/usr/bin/env bash
# Deploy on a Plesk server: run by Plesk Git as the post-deployment action, or by hand. Runbook: docs/runbooks/deploy-plesk.md.
#
#   bash infra/scripts/plesk-deploy.sh [--skip-backup] [--skip-migrate]
#
# Plesk Git copies the repository (without .git) into <site>/source. This script copies that tree into a new release
# directory <site>/atol/releases/<id> and hands it to deploy.sh, which builds it, backs up, migrates, switches
# <site>/atol/current, reloads PM2 and rolls back by itself when the new release is not healthy.
#
# Layout (all inside the site folder, outside the web root except the web build):
#   <site>/source                  Plesk Git deployment directory (never the document root)
#   <site>/atol/releases/<id>      one folder per deploy; the last ATOL_KEEP_RELEASES (3) are kept
#   <site>/atol/current            symlink to the live release; document root = atol/current/apps/web/dist
#   <site>/atol/shared/.env        API settings and secrets (chmod 600); keys/ and uploads/ next to it
#   <site>/atol/backups, logs      database backups and PM2 logs
#
# Environment (defaults in brackets): ATOL_ROOT [<site>/atol], ATOL_API_PORT [PORT from the env file, else 3000],
# ATOL_API_INSTANCES [2], ATOL_WORKER_INSTANCES [1], ATOL_GIT_DIR [~/git/atol-platform.git, for the release id].
set -euo pipefail
PORT_ASKED="${ATOL_API_PORT:-}"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE="$(dirname "$SRC")"

export ATOL_ROOT="${ATOL_ROOT:-$SITE/atol}"
export ATOL_ENV_FILE="${ATOL_ENV_FILE:-$ATOL_ROOT/shared/.env}"
export ATOL_BACKUP_DIR="${ATOL_BACKUP_DIR:-$ATOL_ROOT/backups}"
export ATOL_LOG_DIR="${ATOL_LOG_DIR:-$ATOL_ROOT/logs}"
export ATOL_LOCK_DIR="${ATOL_LOCK_DIR:-$ATOL_ROOT}"
export ATOL_KEEP_RELEASES="${ATOL_KEEP_RELEASES:-3}"
export ATOL_API_INSTANCES="${ATOL_API_INSTANCES:-2}"
export ATOL_WORKER_INSTANCES="${ATOL_WORKER_INSTANCES:-1}"

SCRIPT_NAME=plesk-deploy
# shellcheck source=lib/common.sh
. "$SRC/infra/scripts/lib/common.sh"

[ -r "$ATOL_ENV_FILE" ] || die "settings file not found: $ATOL_ENV_FILE (create it from apps/api/.env.example first)"
PORT_FROM_ENV="$(env_get PORT)"
export ATOL_API_PORT="${PORT_ASKED:-${PORT_FROM_ENV:-3000}}"
export ATOL_HEALTH_URL="http://127.0.0.1:$ATOL_API_PORT/api/v1/health"
export ATOL_VERSION_URL="http://127.0.0.1:$ATOL_API_PORT/api/v1/version"
mkdir -p "$ATOL_ROOT/releases" "$ATOL_ROOT/shared" "$ATOL_BACKUP_DIR" "$ATOL_LOG_DIR"

# Files must be readable by the web server user (Plesk's nginx is not the site user): the web build is served from
# the release folder. Secrets keep their own modes (shared/ 700, .env 600; backup.sh sets umask 077 itself).
umask 022
chmod o+x "$ATOL_ROOT" "$ATOL_ROOT/releases" 2>/dev/null || true

# One deploy at a time. A push that arrives while a deploy runs leaves a "pending" mark and exits; the running deploy
# then goes again once with the newest code, so a burst of pushes becomes one or two deploys.
need flock
exec 8>"$ATOL_LOCK_DIR/atol-plesk-deploy.lock"
if ! flock -n 8; then
  touch "$ATOL_ROOT/deploy.pending"
  log "a deploy is already running: this push will be deployed when it finishes"
  exit 0
fi

GIT_DIR_GUESS="${ATOL_GIT_DIR:-$HOME/git/atol-platform.git}"
STATUS=0
while :; do
  rm -f "$ATOL_ROOT/deploy.pending"
  # Release id: date and time, plus the commit when the Plesk repository can be read.
  COMMIT=""
  if command -v git >/dev/null 2>&1 && [ -d "$GIT_DIR_GUESS" ]; then
    COMMIT="$(git --git-dir="$GIT_DIR_GUESS" rev-parse --short=10 HEAD 2>/dev/null || true)"
  fi
  # Plesk may run the post-deployment action several times for one push: a commit that is already live is skipped
  # (set ATOL_FORCE=1 to deploy it again on purpose).
  LIVE_COMMIT="$(cat "$ATOL_ROOT/shared/live_commit" 2>/dev/null || true)"
  if [ -n "$COMMIT" ] && [ "$COMMIT" = "$LIVE_COMMIT" ] && [ "${ATOL_FORCE:-0}" != 1 ]; then
    log "commit $COMMIT is already live: nothing to deploy"
    STATUS=0
    [ -e "$ATOL_ROOT/deploy.pending" ] && continue
    break
  fi
  ID="$(date +%Y%m%d-%H%M%S)${COMMIT:+-$COMMIT}"
  REL="$ATOL_ROOT/releases/$ID"
  log "copying $SRC into $REL"
  mkdir -p "$REL"
  # node_modules and build output of the source folder are never copied: deploy.sh installs and builds in the release.
  tar -C "$SRC" --exclude=./.git --exclude=./node_modules --exclude='./apps/*/node_modules' --exclude='./packages/*/node_modules' \
    --exclude=./apps/api/dist --exclude=./apps/web/dist -cf - . | tar -C "$REL" -xf -
  STATUS=0
  # fd 8 (this lock) stays here: the deploy and anything it starts (pm2) must not inherit it
  bash "$SRC/infra/scripts/deploy.sh" "$ID" "$@" 8>&- || STATUS=$?
  if [ "$STATUS" = 0 ] && [ -n "$COMMIT" ]; then printf '%s\n' "$COMMIT" > "$ATOL_ROOT/shared/live_commit"; fi
  # a release that is not live (deploy.sh stopped or rolled back) is removed; never the one current points to
  if [ "$STATUS" != 0 ] && [ "$(readlink -f "$ATOL_ROOT/current" 2>/dev/null)" != "$(readlink -f "$REL")" ]; then
    rm -rf "$REL"
  fi
  [ -e "$ATOL_ROOT/deploy.pending" ] || break
  log "new code arrived during the deploy: deploying again"
done
exit "$STATUS"
