#!/usr/bin/env bash
set -euo pipefail

# Usage: DATABASE_URL=... ./deploy/backup.sh [output_dir]
OUT_DIR="${1:-./backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date +%Y%m%d_%H%M%S)"
FILE="$OUT_DIR/skillcurrent_${STAMP}.dump"

# pg_dump does not accept SQLAlchemy driver suffixes such as +psycopg.
PGURL="${DATABASE_URL/postgresql+psycopg/postgresql}"
PGURL="${PGURL/postgresql+psycopg2/postgresql}"

pg_dump --format=custom --no-owner --no-privileges \
  "$PGURL" > "$FILE"

echo "Backup written to $FILE"
