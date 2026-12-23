#!/usr/bin/env bash
set -euo pipefail

# Verify backup + restore round-trip (pulls latest archive from rclone or local dir into a temporary DB)
TARGET_MONGO_URI="${1:-${TEST_RESTORE_MONGO_URI:-mongodb://127.0.0.1:27017/gridlok_rclone_verify}}"
BACKUP_DIR="${BACKUP_DIR:-/tmp/gridlok-rclone-test}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"

mkdir -p "$BACKUP_DIR"

if [[ -n "$RCLONE_REMOTE" ]] && command -v rclone >/dev/null 2>&1; then
  LATEST="$(rclone lsf "${RCLONE_REMOTE}/daily/" --files-only | sort | tail -n 1)"
  if [[ -z "$LATEST" ]]; then
    echo "[test-restore] No remote archives found in ${RCLONE_REMOTE}/daily/"
    exit 1
  fi
  rclone copy "${RCLONE_REMOTE}/daily/${LATEST}" "$BACKUP_DIR"
  ARCHIVE="${BACKUP_DIR}/${LATEST}"
else
  echo "[test-restore] Running local backup + restore smoke test..."
  BACKUP_DIR="$BACKUP_DIR" /home/govind/GRIDLOK/scripts/backup-rclone.sh
  ARCHIVE="$(ls -1t "${BACKUP_DIR}"/gridlok_*.archive.gz | head -n 1)"
fi

echo "[test-restore] Verifying restore from ${ARCHIVE} -> ${TARGET_MONGO_URI}"
if command -v mongorestore >/dev/null 2>&1 && head -c 2 "$ARCHIVE" | grep -q $'\x1f\x8b'; then
  mongorestore --uri="$TARGET_MONGO_URI" --archive="$ARCHIVE" --gzip --drop || \
    /home/govind/GRIDLOK/scripts/restore-mongo.sh "$ARCHIVE" "$TARGET_MONGO_URI"
else
  /home/govind/GRIDLOK/scripts/restore-mongo.sh "$ARCHIVE" "$TARGET_MONGO_URI"
fi

echo "[test-restore] Verified restore succeeded cleanly."
