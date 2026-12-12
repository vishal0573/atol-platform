#!/usr/bin/env bash
# Shared helpers for the ATOL server scripts (deploy.sh, rollback.sh, backup.sh, restore-test.sh).
# Sourced, never executed. Layout (doc 07): /srv/atol/{releases,current,shared}, backups in /data/backups.
# shellcheck shell=bash

ATOL_ROOT="${ATOL_ROOT:-/srv/atol}"
ATOL_ENV_FILE="${ATOL_ENV_FILE:-$ATOL_ROOT/shared/.env}"
ATOL_BACKUP_DIR="${ATOL_BACKUP_DIR:-/data/backups}"
ATOL_API_PORT="${ATOL_API_PORT:-3000}"
ATOL_HEALTH_URL="${ATOL_HEALTH_URL:-http://127.0.0.1:$ATOL_API_PORT/api/v1/health}"
ATOL_VERSION_URL="${ATOL_VERSION_URL:-http://127.0.0.1:$ATOL_API_PORT/api/v1/version}"
ATOL_PM2_FILE_REL="infra/pm2/ecosystem.config.js"

ts() { date '+%Y-%m-%dT%H:%M:%S%z'; }
log() { printf '%s [%s] %s\n' "$(ts)" "${SCRIPT_NAME:-atol}" "$*"; }
warn() { printf '%s [%s] WARN %s\n' "$(ts)" "${SCRIPT_NAME:-atol}" "$*" >&2; }
die() {
  printf '%s [%s] ERROR %s\n' "$(ts)" "${SCRIPT_NAME:-atol}" "$*" >&2
  exit 1
}
need() { command -v "$1" >/dev/null 2>&1 || die "required command not found: $1"; }

# env_get KEY [FILE]: read one value from a dotenv file without sourcing it (values may hold $, spaces, #).
# Prints nothing when the key is missing or empty. Never echo the result of secret keys.
env_get() {
  local key="$1" file="${2:-$ATOL_ENV_FILE}" line
  [ -r "$file" ] || return 0
  line="$(grep -E "^${key}=" "$file" | tail -n 1 || true)"
  line="${line#"${key}="}"
  # strip surrounding quotes, or an unquoted trailing "  # comment"
  case "$line" in
    \"*\") line="${line#\"}"; line="${line%\"}" ;;
    \'*\') line="${line#\'}"; line="${line%\'}" ;;
    *) line="$(printf '%s' "$line" | sed -E 's/[[:space:]]+#.*$//')" ;;
  esac
  printf '%s' "$line"
}

# Lock so two deploys/rollbacks/backups never overlap. lock_or_die NAME
lock_or_die() {
  if ! command -v flock >/dev/null 2>&1; then warn "flock (util-linux) not found: running without a lock"; return 0; fi
  local dir="${ATOL_LOCK_DIR:-/tmp}"
  exec 9>"$dir/atol-$1.lock"
  flock -n 9 || die "another $1 is running (lock $dir/atol-$1.lock)"
}

# Wait for the API to be healthy AND, when a sha is given, to report that release. wait_healthy [sha] [seconds]
wait_healthy() {
  local sha="${1:-}" max="${2:-90}" waited=0 body
  need curl
  while [ "$waited" -lt "$max" ]; do
    if curl -fsS --max-time 5 "$ATOL_HEALTH_URL" >/dev/null 2>&1; then
      if [ -z "$sha" ]; then return 0; fi
      body="$(curl -fsS --max-time 5 "$ATOL_VERSION_URL" 2>/dev/null || true)"
      case "$body" in *"\"gitSha\":\"$sha\""*) return 0 ;; esac
    fi
    sleep 3
    waited=$((waited + 3))
  done
  return 1
}

# Atomic symlink switch: current -> target
switch_current() {
  local target="$1"
  ln -sfn "$target" "$ATOL_ROOT/current.new"
  mv -T -f "$ATOL_ROOT/current.new" "$ATOL_ROOT/current"
}

# Read GIT_SHA / BUILD_TIME written by deploy.sh into a release and export them so `pm2 reload --update-env` passes them on.
export_release_info() {
  local dir="$1"
  GIT_SHA="$(basename "$dir")"
  BUILD_TIME=""
  if [ -r "$dir/.release-info" ]; then
    GIT_SHA="$(sed -n 's/^GIT_SHA=//p' "$dir/.release-info" | head -n 1)"
    BUILD_TIME="$(sed -n 's/^BUILD_TIME=//p' "$dir/.release-info" | head -n 1)"
  fi
  export GIT_SHA BUILD_TIME
}

# Run pm2 without the deploy/backup lock descriptors (8 and 9). If this call starts the pm2 daemon, the daemon would
# otherwise inherit them and hold the locks for ever, so every later deploy would report "already running".
pm2_cmd() {
  pm2 "$@" 8>&- 9>&-
}

pm2_reload() {
  need pm2
  ATOL_ROOT="$ATOL_ROOT/current" pm2_cmd reload "$ATOL_ROOT/current/$ATOL_PM2_FILE_REL" --update-env
}

# Parse a postgres:// URL into PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE (the password never appears in a process list).
pg_from_url() {
  local url="$1" re='^postgres(ql)?://([^:@/]+)(:([^@]*))?@([^:/?]+)(:([0-9]+))?/([^?]+)'
  [[ "$url" =~ $re ]] || die "cannot parse database URL (expected postgresql://user:pass@host:port/db)"
  PGUSER="$(urldecode "${BASH_REMATCH[2]}")"
  PGPASSWORD="$(urldecode "${BASH_REMATCH[4]:-}")"
  PGHOST="${BASH_REMATCH[5]}"
  PGPORT="${BASH_REMATCH[7]:-5432}"
  PGDATABASE="${BASH_REMATCH[8]}"
  export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE
}
urldecode() { printf '%b' "${1//%/\\x}"; }

# pgx CMD ARGS...: run a PostgreSQL client tool. With ATOL_PG_DOCKER=<container> it runs inside that container
# (development and rehearsal on a machine without client tools); host and port then mean "inside the container".
pgx() {
  if [ -n "${ATOL_PG_DOCKER:-}" ]; then
    docker exec -i -e PGPASSWORD="${PGPASSWORD:-}" -e PGUSER="${PGUSER:-}" "$ATOL_PG_DOCKER" "$@"
  else
    "$@"
  fi
}

# Update one section of the backup status file read by the alert check (infra/scripts/check-system.mjs)
write_status() { # write_status KEY STATUS DETAIL
  local file="$ATOL_BACKUP_DIR/status.json" tmp
  tmp="$file.tmp.$$"
  node -e '
    const fs = require("fs");
    const [file, key, status, detail] = process.argv.slice(1);
    let s = {};
    try { s = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
    s[key] = { status, detail, at: new Date().toISOString() };
    fs.writeFileSync(process.argv[1] + ".tmp", JSON.stringify(s, null, 2));
  ' "$file" "$1" "$2" "$3" && mv -f "$file.tmp" "$file" || warn "could not write $file"
  rm -f "$tmp"
}
