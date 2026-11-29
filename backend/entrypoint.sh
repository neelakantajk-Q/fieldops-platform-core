#!/bin/sh
# Render free demo entrypoint.
#
# Render free services have an EPHEMERAL disk: a recycled instance loses
# pb_data. This script restores the latest Google Drive backup (created by
# pb_hooks/api_drive_backup.pb.js) only when no local data.db exists, so a
# normal redeploy keeps punches made since the last backup.
#
# Env:
#   FORCE_DRIVE_RESTORE  set to 1 to overwrite local data with Drive backup
#   BACKUP_WEBAPP_URL    Google Apps Script Web App URL (defaults to the
#                        existing clasp Web App deployment)
#   BACKUP_WEBAPP_TOKEN  shared secret for the Web App (optional)
#   PB_ADMIN_EMAIL       superuser email (created/updated below)
#   PB_ADMIN_PASSWORD    superuser password
#   PORT                 PocketBase port (Render injects this)

set -e

if [ -d /data ]; then
  DB=/data/pb_data
else
  DB=/pb/pb_data
fi
mkdir -p "$DB"

# 1. Restore the latest backup only when there is no usable local database.
# Restoring on every boot overwrites punches made after the last 5-minute
# backup whenever Render redeploys. Keep the newer local data across deploys.
: "${BACKUP_WEBAPP_URL:=https://script.google.com/macros/s/AKfycbw8lUdJIdrlqEPAuoyZ4p2-p5UyB2YNnWXLp7KEMyNd9uTp8nJZpPl8DXbahRzshU3IHw/exec}"

if [ -s "$DB/data.db" ] && [ "${FORCE_DRIVE_RESTORE:-0}" != "1" ]; then
  echo "fieldops: using existing local pb_data (Drive restore skipped)"
elif [ -n "$BACKUP_WEBAPP_URL" ]; then
  B64="$(wget -qO- -T 30 "$BACKUP_WEBAPP_URL?action=latest&token=$BACKUP_WEBAPP_TOKEN&ts=$(date +%s)" 2>/dev/null | tr -d '[:space:]' || true)"
  if [ -n "$B64" ] && [ "$B64" != "NONE" ]; then
    if printf '%s' "$B64" | base64 -d > /tmp/fieldops_backup.zip 2>/dev/null && [ -s /tmp/fieldops_backup.zip ]; then
      unzip -o -q /tmp/fieldops_backup.zip -d "$DB"
      echo "fieldops: restored backup from Google Drive"
    else
      echo "fieldops: backup found but could not be decoded; starting fresh"
    fi
  fi
fi

# 2. Apply migrations (idempotent) and make sure the superuser exists.
pocketbase migrate up --dir="$DB" --migrationsDir=/pb/pb_migrations

if [ -n "$PB_ADMIN_EMAIL" ] && [ -n "$PB_ADMIN_PASSWORD" ]; then
  pocketbase admin create "$PB_ADMIN_EMAIL" "$PB_ADMIN_PASSWORD" --dir="$DB" 2>/dev/null || true
  pocketbase admin update "$PB_ADMIN_EMAIL" "$PB_ADMIN_PASSWORD" --dir="$DB" 2>/dev/null || true
fi

# 3. Serve.
exec pocketbase serve --http=0.0.0.0:"${PORT:-7860}" --dir="$DB" \
  --publicDir=/pb/pb_public --migrationsDir=/pb/pb_migrations --hooksDir=/pb/pb_hooks
