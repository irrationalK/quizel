#!/usr/bin/env bash
# Spielt alle Migrationen in eine frische Test-Datenbank ein und führt die SQL-Tests aus.
# Benötigt einen lokalen Postgres-Server (Superuser), z. B.:
#   DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
set -euo pipefail

cd "$(dirname "$0")/.."

BASE_URL="${DATABASE_URL:-postgres://postgres:postgres@localhost:5432/postgres}"
DB_NAME="quizel_test"
TEST_URL="${BASE_URL%/*}/${DB_NAME}"
export PGOPTIONS="-c client_min_messages=warning"
PSQL=(psql -X -q -v ON_ERROR_STOP=1)

"${PSQL[@]}" "$BASE_URL" -c "drop database if exists ${DB_NAME} with (force)" -c "create database ${DB_NAME}"

echo "→ Supabase-Nachbildung"
"${PSQL[@]}" "$TEST_URL" -f supabase/tests/supabase_stub.sql

for f in supabase/migrations/*.sql; do
  echo "→ Migration $(basename "$f")"
  "${PSQL[@]}" "$TEST_URL" -f "$f"
done

status=0
for t in supabase/tests/*.test.sql; do
  echo "→ Test $(basename "$t")"
  if ! "${PSQL[@]}" -t -A "$TEST_URL" -f "$t"; then
    status=1
  fi
done

if [ "$status" -eq 0 ]; then
  echo "✓ Alle Datenbank-Tests grün"
else
  echo "✗ Datenbank-Tests fehlgeschlagen"
fi
exit "$status"
