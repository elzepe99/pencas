#!/usr/bin/env bash
# Valida migraciones + seed + reglas RLS contra un Postgres local descartable (sin Docker).
# Requiere los binarios de Postgres 15+ (initdb, pg_ctl, psql). Uso: npm run db:check
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
TMP="$(mktemp -d)"
PORT="${PGPORT_CHECK:-54329}"
RUN=""
if [ "$(id -u)" = "0" ]; then chown postgres "$TMP"; RUN="su postgres -c"; fi
run() { if [ -n "$RUN" ]; then $RUN "$*"; else bash -c "$*"; fi; }
cleanup() { run "$PGBIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

run "$PGBIN/initdb -D $TMP/data -U postgres --auth=trust -E UTF8 >/dev/null"
run "$PGBIN/pg_ctl -D $TMP/data -o '-p $PORT -k $TMP -c listen_addresses=' -l $TMP/log -w start >/dev/null"
PSQL="$PGBIN/psql -h $TMP -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
chmod -R a+r "$ROOT/supabase" "$ROOT/scripts/sql"

run "$PSQL -f $ROOT/scripts/sql/supabase-stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ $(basename "$f")"
  run "$PSQL -f $f"
done
echo "→ seed.sql"
run "$PSQL -f $ROOT/supabase/seed.sql"
echo "→ pruebas RLS"
run "$PSQL -f $ROOT/scripts/sql/rls-tests.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
