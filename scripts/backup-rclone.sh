#!/usr/bin/env bash
set -euo pipefail

# Nightly MongoDB Atlas M0 backup using mongodump -> rclone (Backblaze B2 or Cloudflare R2)
# Enforces 7-day retention on remote and local staging dir.
# Prereqs: mongodump + rclone configured with remote name (e.g. RCLONE_REMOTE="b2:gridlok-backups")

MONGO_URI="${MONGO_URI:?MONGO_URI is required}"
RCLONE_REMOTE="${RCLONE_REMOTE:-b2:gridlok-backups}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/gridlok-rclone}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
ARCHIVE="${BACKUP_DIR}/gridlok_${STAMP}.archive.gz"

mkdir -p "$BACKUP_DIR"

echo "[backup-rclone] Dumping Atlas database..."
if command -v mongodump >/dev/null 2>&1; then
  mongodump --uri="$MONGO_URI" --archive="$ARCHIVE" --gzip
else
  echo "[backup-rclone] mongodump not found, using Node archive fallback..."
  OUT_ARCHIVE="$ARCHIVE" MONGO_URI="$MONGO_URI" node -e "
    import('fs').then(async (fs) => {
      const zlib = await import('zlib');
      const { default: mongoose } = await import('/home/govind/GRIDLOK/server/node_modules/mongoose/index.js');
      await mongoose.connect(process.env.MONGO_URI);
      const cols = await mongoose.connection.db.listCollections().toArray();
      const dump = {};
      for (const c of cols) {
        dump[c.name] = await mongoose.connection.db.collection(c.name).find({}).toArray();
      }
      fs.writeFileSync(process.env.OUT_ARCHIVE, zlib.gzipSync(Buffer.from(JSON.stringify(dump))));
      await mongoose.disconnect();
    });
  "
fi

find "$BACKUP_DIR" -name "gridlok_*.archive.gz" -mtime +"$RETENTION_DAYS" -delete || true

if command -v rclone >/dev/null 2>&1; then
  rclone copy "$ARCHIVE" "${RCLONE_REMOTE}/daily/"
  rclone delete "${RCLONE_REMOTE}/daily/" --min-age "${RETENTION_DAYS}d"
  echo "[backup-rclone] Uploaded to ${RCLONE_REMOTE}/daily/$(basename "$ARCHIVE") and pruned >${RETENTION_DAYS}d"
else
  echo "[backup-rclone] rclone not installed; local archive saved at ${ARCHIVE}"
fi
