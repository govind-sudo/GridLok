#!/usr/bin/env bash
set -euo pipefail

# GridLok Automated MongoDB Backup Script
# Retention policy: 7 daily snapshots + 4 weekly (Sunday) snapshots on S3-compatible storage.
# Required env for S3 upload: BACKUP_S3_BUCKET (and optional BACKUP_S3_ENDPOINT for R2/B2/MinIO).

MONGO_URI="${MONGO_URI:-mongodb://127.0.0.1:27017/gridlok}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/gridlok}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
DAY_OF_WEEK="$(date -u +%u)" # 7 = Sunday
TIER="daily"
if [[ "$DAY_OF_WEEK" == "7" ]]; then
  TIER="weekly"
fi

mkdir -p "$BACKUP_DIR"
OUT_ARCHIVE="${BACKUP_DIR}/gridlok_${TIER}_${TIMESTAMP}.gz"

echo "[backup] Starting MongoDB backup (${TIER}) -> ${OUT_ARCHIVE}"

if command -v mongodump >/dev/null 2>&1; then
  mongodump --uri="$MONGO_URI" --archive="$OUT_ARCHIVE" --gzip
else
  echo "[backup] mongodump not found, using Node fallback exporter..."
  OUT_ARCHIVE="$OUT_ARCHIVE" MONGO_URI="$MONGO_URI" node -e "
    import('fs').then(async (fs) => {
      const zlib = await import('zlib');
      const { default: mongoose } = await import('/home/govind/GRIDLOK/server/node_modules/mongoose/index.js');
      await mongoose.connect(process.env.MONGO_URI);
      const cols = await mongoose.connection.db.listCollections().toArray();
      const dump = {};
      for (const c of cols) {
        dump[c.name] = await mongoose.connection.db.collection(c.name).find({}).toArray();
      }
      const gz = zlib.gzipSync(Buffer.from(JSON.stringify(dump)));
      fs.writeFileSync(process.env.OUT_ARCHIVE, gz);
      await mongoose.disconnect();
      console.log('[backup] Node JSON backup collections:', cols.length);
    });
  "
fi

# Prune local backups older than 7 days (daily) or 28 days (weekly)
find "$BACKUP_DIR" -name "gridlok_daily_*.gz" -mtime +7 -delete || true
find "$BACKUP_DIR" -name "gridlok_weekly_*.gz" -mtime +28 -delete || true

if [[ -n "${BACKUP_S3_BUCKET:-}" ]] && command -v aws >/dev/null 2>&1; then
  S3_ARGS=()
  if [[ -n "${BACKUP_S3_ENDPOINT:-}" ]]; then
    S3_ARGS+=(--endpoint-url "$BACKUP_S3_ENDPOINT")
  fi
  aws s3 cp "$OUT_ARCHIVE" "s3://${BACKUP_S3_BUCKET}/${TIER}/$(basename "$OUT_ARCHIVE")" "${S3_ARGS[@]}"
  echo "[backup] Uploaded to s3://${BACKUP_S3_BUCKET}/${TIER}/$(basename "$OUT_ARCHIVE")"
else
  echo "[backup] Saved locally at ${OUT_ARCHIVE} (configure BACKUP_S3_BUCKET + aws cli for off-server S3 upload)."
fi
