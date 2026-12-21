#!/usr/bin/env bash
# Lance les migrations puis les tests SQL sur un Postgres 16 jetable (aucune donnée réelle).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "$(id -u)" = "0" ]; then
  chmod -R a+rX "$HERE/.."
  exec runuser -u postgres -- bash "$HERE/run.sh"
fi
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
DIR="$(mktemp -d)"; SOCK="$DIR/sock"; mkdir -p "$SOCK"
trap '"$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$PGBIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-c listen_addresses='' -c unix_socket_directories=$SOCK" -w -l "$DIR/log" start >/dev/null
PSQL=("$PGBIN/psql" -h "$SOCK" -U postgres -v ON_ERROR_STOP=1 -q -t -A -X)
"${PSQL[@]}" -c "create database catch_test" >/dev/null
PSQL+=(-d catch_test)
"${PSQL[@]}" -f "$HERE/00_supabase_stub.sql" >/dev/null
for f in "$HERE"/../migrations/*.sql; do echo "migration: $(basename "$f")"; "${PSQL[@]}" -f "$f" >/dev/null; done
for f in "$HERE"/*.test.sql; do echo "test: $(basename "$f")"; "${PSQL[@]}" -f "$f" >/dev/null; done
echo "OK : tous les tests SQL passent"
