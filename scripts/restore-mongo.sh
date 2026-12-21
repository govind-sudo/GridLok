#!/usr/bin/env bash
set -euo pipefail

# GridLok MongoDB Restore Script
# Usage: ./scripts/restore-mongo.sh <path-to-archive.gz | s3://bucket/path.gz> [target_mongo_uri]

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <archive.gz | s3://bucket/key.gz> [MONGO_URI]"
  exit 1
fi

SOURCE="$1"
MONGO_URI="${2:-${MONGO_URI:-mongodb://127.0.0.1:27017/gridlok}}"
TMP_ARCHIVE=""

cleanup() {
  if [[ -n "$TMP_ARCHIVE" && -f "$TMP_ARCHIVE" ]]; then
    rm -f "$TMP_ARCHIVE"
  fi
}
trap cleanup EXIT

ARCHIVE_PATH="$SOURCE"
if [[ "$SOURCE" == s3://* ]]; then
  TMP_ARCHIVE="$(mktemp /tmp/gridlok_restore_XXXXXX.gz)"
  S3_ARGS=()
  if [[ -n "${BACKUP_S3_ENDPOINT:-}" ]]; then
    S3_ARGS+=(--endpoint-url "$BACKUP_S3_ENDPOINT")
  fi
  aws s3 cp "$SOURCE" "$TMP_ARCHIVE" "${S3_ARGS[@]}"
  ARCHIVE_PATH="$TMP_ARCHIVE"
fi

if [[ ! -f "$ARCHIVE_PATH" ]]; then
  echo "[restore] Archive not found: $ARCHIVE_PATH"
  exit 1
fi

echo "[restore] Restoring ${ARCHIVE_PATH} into ${MONGO_URI}..."

if command -v mongorestore >/dev/null 2>&1; then
  mongorestore --uri="$MONGO_URI" --archive="$ARCHIVE_PATH" --gzip --drop
else
  echo "[restore] mongorestore not found, checking JSON-gzip fallback archive..."
  ARCHIVE_PATH="$ARCHIVE_PATH" MONGO_URI="$MONGO_URI" node -e "
    import('fs').then(async (fs) => {
      const zlib = await import('zlib');
      const { default: mongoose } = await import('/home/govind/GRIDLOK/server/node_modules/mongoose/index.js');
      const raw = zlib.gunzipSync(fs.readFileSync(process.env.ARCHIVE_PATH)).toString('utf8');
      const dump = JSON.parse(raw);
      await mongoose.connect(process.env.MONGO_URI);
      for (const [colName, docs] of Object.entries(dump)) {
        const col = mongoose.connection.db.collection(colName);
        await col.deleteMany({});
        if (Array.isArray(docs) && docs.length > 0) {
          await col.insertMany(docs);
        }
      }
      await mongoose.disconnect();
      console.log('[restore] Restored collections:', Object.keys(dump).length);
    });
  "
fi

echo "[restore] Restore complete."
