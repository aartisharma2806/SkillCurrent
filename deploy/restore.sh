#!/usr/bin/env bash
set -euo pipefail

# Usage: DATABASE_URL=... ./deploy/restore.sh backup_file
FILE="${1:?backup file required}"
# pg_restore does not accept SQLAlchemy driver suffixes such as +psycopg.
PGURL="${DATABASE_URL/postgresql+psycopg/postgresql}"
PGURL="${PGURL/postgresql+psycopg2/postgresql}"
pg_restore --clean --if-exists --no-owner --no-privileges \
  -d "$PGURL" "$FILE"
echo "Restored from $FILE"
