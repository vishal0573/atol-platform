#!/usr/bin/env bash
# Restore test: prove the newest backup can be restored. Restores the latest database dump into a SCRATCH database, runs
# sanity queries and row counts, drops the scratch database, and exits non-zero on any failure. Never touches the live
# database. Runbook: docs/runbooks/backup-and-restore.md ("Restore test").
#
#   restore-test.sh [path-to-dump]        default: newest non-pre-deploy dump in $ATOL_BACKUP_DIR/db
#
# Checks: sha256 matches; archive is readable; restore completes; migrations table has rows and no more rows than the
# migration folders of the live release; core tables exist; `users` is not empty; newest audit/enquiry timestamps are
# printed (and the backup is flagged when older than ATOL_RESTORE_MAX_AGE_HOURS, default 36); uploads archive is readable.
# An encrypted (.gpg) dump needs the private key on this machine; on production it is not (ADR-008): copy the backup to
# staging and run the test there.
#
# Environment: ATOL_ENV_FILE / ATOL_BACKUP_DATABASE_URL (as backup.sh), ATOL_RESTORE_ADMIN_URL (URL of a role that may
# CREATE/DROP DATABASE on the same server; defaults to the backup URL), ATOL_RESTORE_DB (scratch name),
# ATOL_PG_DOCKER (container for the client tools, rehearsal only).
set -euo pipefail
SCRIPT_NAME=restore-test
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"

need node
umask 077
START="$(date +%s)"
SCRATCH="${ATOL_RESTORE_DB:-atol_restore_test_$(date +%Y%m%d%H%M%S)}"
[[ "$SCRATCH" =~ ^atol_restore_test[A-Za-z0-9_]*$ ]] || die "scratch database name must start with atol_restore_test (safety)"
TMP="$(mktemp -d)"
CREATED=0
fail_msg=""

cleanup() {
  local rc=$?
  if [ "$CREATED" = 1 ]; then
    pgx psql --host="$HOSTARG" --port="$PORTARG" --dbname=postgres -v ON_ERROR_STOP=1 -qc "DROP DATABASE IF EXISTS \"$SCRATCH\" WITH (FORCE)" >/dev/null 2>&1 \
      && log "scratch database $SCRATCH dropped" || warn "could not drop $SCRATCH: drop it by hand"
  fi
  find "$TMP" -type f -exec shred -u {} + 2>/dev/null || true
  rm -rf "$TMP"
  if [ "$rc" -ne 0 ]; then
    write_status restore_test fail "${fail_msg:-failed (exit $rc)}" 2>/dev/null || true
    printf '%s [%s] RESULT: FAIL %s\n' "$(ts)" "$SCRIPT_NAME" "${fail_msg:-}" >&2
  fi
}
trap cleanup EXIT
fail() { fail_msg="$1"; die "$1"; }

ADMIN_URL="${ATOL_RESTORE_ADMIN_URL:-${ATOL_BACKUP_DATABASE_URL:-$(env_get DATABASE_URL)}}"
[ -n "$ADMIN_URL" ] || fail "no database URL (set ATOL_ENV_FILE, ATOL_BACKUP_DATABASE_URL or ATOL_RESTORE_ADMIN_URL)"
pg_from_url "$ADMIN_URL"
if [ -n "${ATOL_PG_DOCKER:-}" ]; then HOSTARG=localhost; PORTARG=5432; else HOSTARG="$PGHOST"; PORTARG="$PGPORT"; fi
sql() { pgx psql --host="$HOSTARG" --port="$PORTARG" --dbname="$1" -v ON_ERROR_STOP=1 -X -At -c "$2"; }

# 1) pick and verify the backup ----------------------------------------------------------------------------------------------------
DUMP="${1:-}"
if [ -z "$DUMP" ]; then
  # shellcheck disable=SC2012
  DUMP="$(ls -1t "$ATOL_BACKUP_DIR"/db/atol_*.dump "$ATOL_BACKUP_DIR"/db/atol_*.dump.gpg 2>/dev/null | grep -v 'atol_pre-deploy' | head -n 1 || true)"
fi
[ -n "$DUMP" ] && [ -r "$DUMP" ] || fail "no backup found in $ATOL_BACKUP_DIR/db"
log "testing backup $(basename "$DUMP")"
if [ -r "$DUMP.sha256" ]; then
  (cd "$(dirname "$DUMP")" && sha256sum -c "$(basename "$DUMP").sha256" >/dev/null) || fail "checksum mismatch for $(basename "$DUMP")"
  log "checksum OK"
else
  warn "no .sha256 next to the backup; checksum not verified"
fi
AGE_H=$(( ($(date +%s) - $(stat -c %Y "$DUMP")) / 3600 ))
log "backup age: ${AGE_H}h"
[ "$AGE_H" -le "${ATOL_RESTORE_MAX_AGE_HOURS:-36}" ] || fail "newest backup is ${AGE_H}h old (limit ${ATOL_RESTORE_MAX_AGE_HOURS:-36}h): the nightly backup is not running"

PLAIN="$DUMP"
case "$DUMP" in
  *.gpg)
    need gpg
    PLAIN="$TMP/restore.dump"
    gpg --batch --yes -o "$PLAIN" -d "$DUMP" 2>/dev/null || fail "cannot decrypt (private key not on this machine: run the test on staging)"
    ;;
esac
if [ -n "${ATOL_PG_DOCKER:-}" ]; then
  pgx pg_restore --list < "$PLAIN" >/dev/null || fail "archive is not readable by pg_restore"
else
  pg_restore --list "$PLAIN" >/dev/null || fail "archive is not readable by pg_restore"
fi

# 2) restore into the scratch database ---------------------------------------------------------------------------------------------
log "creating scratch database $SCRATCH"
sql postgres "CREATE DATABASE \"$SCRATCH\"" >/dev/null || fail "cannot create the scratch database (role needs CREATEDB; set ATOL_RESTORE_ADMIN_URL)"
CREATED=1
log "restoring (this takes a while on a large database)"
if [ -n "${ATOL_PG_DOCKER:-}" ]; then
  pgx pg_restore --no-owner --exit-on-error --host="$HOSTARG" --port="$PORTARG" --dbname="$SCRATCH" < "$PLAIN" || fail "pg_restore failed"
else
  pg_restore --no-owner --exit-on-error --jobs=2 --host="$HOSTARG" --port="$PORTARG" --dbname="$SCRATCH" "$PLAIN" || fail "pg_restore failed"
fi

# 3) sanity queries ----------------------------------------------------------------------------------------------------------------------
log "sanity checks"
MIG="$(sql "$SCRATCH" 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL')" || fail "_prisma_migrations is missing"
[ "$MIG" -gt 0 ] || fail "no applied migrations in the restored database"
DIRS="$ATOL_ROOT/current/apps/api/prisma/migrations"
if [ -d "$DIRS" ]; then
  FOLDERS="$(find "$DIRS" -mindepth 1 -maxdepth 1 -type d | wc -l)"
  [ "$MIG" -le "$FOLDERS" ] || fail "restored database has $MIG migrations but the live release has only $FOLDERS folders"
  log "migrations: $MIG applied in backup, $FOLDERS in the live release"
else
  log "migrations: $MIG applied in backup (no release folder here to compare)"
fi
for t in users vendors enquiries placements quotes messages audit_log settings; do
  n="$(sql "$SCRATCH" "SELECT count(*) FROM $t")" || fail "table $t missing or unreadable"
  log "rows $t: $n"
  if [ "$t" = users ] && [ "$n" -lt 1 ]; then fail "users table is empty"; fi
done
LAST_AUDIT="$(sql "$SCRATCH" 'SELECT coalesce(max(at)::text, '"'"'none'"'"') FROM audit_log' || true)"
LAST_ENQ="$(sql "$SCRATCH" 'SELECT coalesce(max(created_at)::text, '"'"'none'"'"') FROM enquiries' || true)"
log "newest audit_log row: ${LAST_AUDIT:-?}; newest enquiry: ${LAST_ENQ:-?}"
sql "$SCRATCH" 'ANALYZE' >/dev/null || fail "ANALYZE failed on the restored database"

# 4) uploads archive ---------------------------------------------------------------------------------------------------------------------
# shellcheck disable=SC2012
FILES="$(ls -1t "$ATOL_BACKUP_DIR"/files/atol_files_*.tar.gz 2>/dev/null | head -n 1 || true)"
if [ -n "$FILES" ]; then
  if [ -r "$FILES.sha256" ]; then (cd "$(dirname "$FILES")" && sha256sum -c "$(basename "$FILES").sha256" >/dev/null) || fail "uploads checksum mismatch"; fi
  tar --force-local -tzf "$FILES" >/dev/null || fail "uploads archive is unreadable"
  log "uploads archive OK: $(basename "$FILES") ($(tar --force-local -tzf "$FILES" | grep -vc '/$') files)"
else
  warn "no uploads archive found"
fi

ELAPSED=$(($(date +%s) - START))
write_status restore_test ok "$(basename "$DUMP") restored and checked in ${ELAPSED}s"
log "RESULT: PASS ($(basename "$DUMP"), ${ELAPSED}s)"
