#!/usr/bin/env bash
# Backup the PostgreSQL database and Redis snapshot.
# Usage: ./infrastructure/scripts/backup.sh [backup-directory]
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

POSTGRES_USER="${POSTGRES_USER:-office_drama}"
POSTGRES_DB="${POSTGRES_DB:-office_drama}"

echo "Backing up PostgreSQL to ${BACKUP_DIR}/postgres-${TIMESTAMP}.sql.gz"
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > "${BACKUP_DIR}/postgres-${TIMESTAMP}.sql.gz"

echo "Backing up Redis RDB to ${BACKUP_DIR}/redis-${TIMESTAMP}.rdb"
docker compose exec -T redis redis-cli SAVE > /dev/null
docker cp office-drama-redis:/data/dump.rdb "${BACKUP_DIR}/redis-${TIMESTAMP}.rdb"

echo "Backup complete:"
ls -lh "$BACKUP_DIR"/postgres-*.sql.gz "$BACKUP_DIR"/redis-*.rdb | tail -n 2
