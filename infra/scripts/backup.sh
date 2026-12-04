#!/usr/bin/env bash
# Local backup of the ATOL database and uploaded files (ADR-008: local only, no cloud). Runbook: docs/runbooks/backup-and-restore.md.
#
#   backup.sh [label]        label: nightly (default), pre-deploy-<sha>, manual-<date>, ...
#
# Writes into $ATOL_BACKUP_DIR (/data/backups):
#   db/atol_<label>_<timestamp>.dump        pg_dump custom format (-Fc), verified with pg_restore --list
#   db/...dump.gpg                          when ATOL_BACKUP_GPG_RECIPIENT is set: encrypted, the plain file is removed
#   db/<file>.sha256                        checksum of the final file (verify with sha256sum -c)
#   files/atol_files_<timestamp>.tar.gz     uploads folder (STORAGE_LOCAL_ROOT) + .sha256   (skipped for pre-deploy labels)
#   status.json                             last result per part, read by check-system.mjs (alert when older than 26 hours)
# Rotation: nightly/manual keep ATOL_KEEP_DAILY days (30); pre-deploy ATOL_KEEP_PREDEPLOY days (14); the dump taken on the
# 1st of a month is copied to archive/ and kept ATOL_KEEP_MONTHLY months (12).
#
# Environment: ATOL_ENV_FILE (DATABASE_URL, STORAGE_LOCAL_ROOT are read from it), ATOL_BACKUP_DATABASE_URL (a backup role
# URL; defaults to DATABASE_URL), ATOL_FILES_DIR (overrides STORAGE_LOCAL_ROOT), ATOL_BACKUP_GPG_RECIPIENT,
# ATOL_PG_DOCKER (run pg_dump inside that container, for rehearsals without client tools).
# Cron (IST, doc 07 section 9): 30 1 * * *  /srv/atol/current/infra/scripts/backup.sh nightly
set -euo pipefail
SCRIPT_NAME=backup
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"

LABEL="${1:-nightly}"
[[ "$LABEL" =~ ^[A-Za-z0-9._-]+$ ]] || die "label may only contain letters, digits, dot, dash and underscore"
STAMP="$(date +%Y%m%d_%H%M%S)"
DB_DIR="$ATOL_BACKUP_DIR/db"
FILES_DIR_OUT="$ATOL_BACKUP_DIR/files"
ARCHIVE_DIR="$ATOL_BACKUP_DIR/archive"
KEEP_DAILY="${ATOL_KEEP_DAILY:-30}"
KEEP_PREDEPLOY="${ATOL_KEEP_PREDEPLOY:-14}"
KEEP_MONTHLY="${ATOL_KEEP_MONTHLY:-12}"

need node; need sha256sum
if [ -n "${ATOL_PG_DOCKER:-}" ]; then need docker; else need pg_dump; need pg_restore; fi
umask 077
mkdir -p "$DB_DIR" "$FILES_DIR_OUT" "$ARCHIVE_DIR"
lock_or_die backup

fail() {
  write_status backup fail "$1"
  die "$1"
}

URL="${ATOL_BACKUP_DATABASE_URL:-$(env_get DATABASE_URL)}"
[ -n "$URL" ] || fail "no DATABASE_URL (set ATOL_ENV_FILE or ATOL_BACKUP_DATABASE_URL)"
pg_from_url "$URL"
if [ -n "${ATOL_PG_DOCKER:-}" ]; then HOSTARG=localhost; PORTARG=5432; else HOSTARG="$PGHOST"; PORTARG="$PGPORT"; fi

# 1) database ------------------------------------------------------------------------------------------------------------------
DUMP="$DB_DIR/atol_${LABEL}_${STAMP}.dump"
log "dumping database $PGDATABASE to $DUMP"
if ! pgx pg_dump --format=custom --no-owner --compress=6 --dbname="$PGDATABASE" --host="$HOSTARG" --port="$PORTARG" > "$DUMP.partial"; then
  rm -f "$DUMP.partial"
  fail "pg_dump failed"
fi
mv "$DUMP.partial" "$DUMP"
[ -s "$DUMP" ] || fail "dump is empty"
if [ -n "${ATOL_PG_DOCKER:-}" ]; then
  pgx pg_restore --list < "$DUMP" > /dev/null || fail "dump failed pg_restore --list verification"
else
  pg_restore --list "$DUMP" > /dev/null || fail "dump failed pg_restore --list verification"
fi

FINAL="$DUMP"
if [ -n "${ATOL_BACKUP_GPG_RECIPIENT:-}" ]; then
  need gpg
  gpg --batch --yes --trust-model always -r "$ATOL_BACKUP_GPG_RECIPIENT" -o "$DUMP.gpg" -e "$DUMP" || fail "gpg encryption failed"
  rm -f "$DUMP"
  FINAL="$DUMP.gpg"
else
  warn "ATOL_BACKUP_GPG_RECIPIENT is not set: the backup is NOT encrypted (ADR-008 requires encryption in production)"
fi
(cd "$DB_DIR" && sha256sum "$(basename "$FINAL")" > "$(basename "$FINAL").sha256")
log "database backup ok: $(basename "$FINAL") ($(du -h "$FINAL" | cut -f1))"

# 2) uploads (not for the quick pre-deploy points: files do not change with a release) ---------------------------------------
FILES_NOTE="skipped"
case "$LABEL" in
  pre-deploy*) ;;
  *)
    SRC="${ATOL_FILES_DIR:-$(env_get STORAGE_LOCAL_ROOT)}"
    if [ -n "$SRC" ] && [ -d "$SRC" ]; then
      OUT="$FILES_DIR_OUT/atol_files_${STAMP}.tar.gz"
      tar --force-local -czf "$OUT.partial" -C "$SRC" . || { rm -f "$OUT.partial"; fail "uploads archive failed"; }
      mv "$OUT.partial" "$OUT"
      tar --force-local -tzf "$OUT" > /dev/null || fail "uploads archive is unreadable"
      (cd "$FILES_DIR_OUT" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256")
      FILES_NOTE="$(basename "$OUT")"
      log "uploads backup ok: $FILES_NOTE ($(du -h "$OUT" | cut -f1))"
    else
      warn "uploads folder not found (${SRC:-STORAGE_LOCAL_ROOT unset}); files not backed up"
    fi
    ;;
esac

# 3) monthly copy and rotation ----------------------------------------------------------------------------------------------------
if [ "$LABEL" = nightly ] && [ "$(date +%d)" = 01 ]; then
  cp -p "$FINAL" "$FINAL.sha256" "$ARCHIVE_DIR/"
  log "monthly copy kept in archive/"
fi
find "$DB_DIR" -maxdepth 1 -type f \( -name 'atol_pre-deploy*' \) -mtime +"$KEEP_PREDEPLOY" -delete
find "$DB_DIR" -maxdepth 1 -type f \( -name 'atol_*' ! -name 'atol_pre-deploy*' \) -mtime +"$KEEP_DAILY" -delete
find "$FILES_DIR_OUT" -maxdepth 1 -type f -name 'atol_files_*' -mtime +"$KEEP_DAILY" -delete
find "$ARCHIVE_DIR" -maxdepth 1 -type f -name 'atol_*' -mtime +"$((KEEP_MONTHLY * 31))" -delete

write_status backup ok "$(basename "$FINAL"); files: $FILES_NOTE"
log "backup finished"
