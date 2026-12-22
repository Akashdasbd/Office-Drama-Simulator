#!/usr/bin/env bash
# Restore PostgreSQL from a gzipped dump.
# Usage: ./infrastructure/scripts/restore.sh <path-to-backup.sql.gz>
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz>" >&2
  exit 1
fi

BACKUP_FILE="$1"
POSTGRES_USER="${POSTGRES_USER:-office_drama}"
POSTGRES_DB="${POSTGRES_DB:-office_drama}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

echo "Restoring ${BACKUP_FILE} into database ${POSTGRES_DB}..."
gunzip -c "$BACKUP_FILE" | docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"

echo "Restore complete. Verify with:"
echo "  docker compose exec postgres psql -U ${POSTGRES_USER} -d ${POSTGRES_DB} -c '\\dt'"
