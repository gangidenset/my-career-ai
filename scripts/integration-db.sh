#!/usr/bin/env bash
# =============================================================
# 統合テスト用の PostgreSQL + PostgREST を起動・停止する（Linux向け）
#   scripts/integration-db.sh start   # 起動してマイグレーションを適用
#   scripts/integration-db.sh stop    # 停止して削除
# 必要なもの：PostgreSQL 15以上（initdb, pg_ctl, psql）、PostgREST（PATH または POSTGREST_BIN）
# 起動後、表示される環境変数を設定して npm run test:integration を実行する。
# =============================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORKDIR="${INTEGRATION_WORKDIR:-/tmp/my-career-ai-integration}"
PG_PORT="${INTEGRATION_PG_PORT:-54329}"
REST_PORT="${INTEGRATION_REST_PORT:-54330}"
JWT_SECRET="integration-test-secret-integration-test-secret"
PG_BIN="$(dirname "$(ls /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1 || command -v initdb)")"
POSTGREST_BIN="${POSTGREST_BIN:-$(command -v postgrest || true)}"

run_pg() {
  # postgres は root では起動できないため、root の場合は postgres ユーザーで実行する
  if [ "$(id -u)" = "0" ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi
}

psql_app() { "$PG_BIN/psql" -v ON_ERROR_STOP=1 -q -h "$WORKDIR" -p "$PG_PORT" -U postgres -d app "$@"; }

start() {
  [ -x "$POSTGREST_BIN" ] || { echo "PostgREST が見つかりません（POSTGREST_BIN を指定してください）"; exit 1; }
  stop >/dev/null 2>&1 || true
  mkdir -p "$WORKDIR"
  [ "$(id -u)" = "0" ] && chown postgres "$WORKDIR"
  run_pg "'$PG_BIN/initdb' -D '$WORKDIR/data' -A trust -U postgres >/dev/null"
  run_pg "'$PG_BIN/pg_ctl' -D '$WORKDIR/data' -o \"-p $PG_PORT -k $WORKDIR -c listen_addresses=localhost\" -l '$WORKDIR/postgres.log' -w start >/dev/null"
  "$PG_BIN/psql" -q -h "$WORKDIR" -p "$PG_PORT" -U postgres -c "create database app" >/dev/null

  psql_app -f "$ROOT/tests/support/supabase-stub.sql"
  for f in "$ROOT"/supabase/migrations/*.sql; do psql_app -f "$f"; done
  psql_app -f "$ROOT/tests/support/supabase-grants.sql"
  psql_app -c "create role authenticator login noinherit password 'authenticator'; grant anon, authenticated to authenticator;"

  PGRST_DB_URI="postgres://authenticator:authenticator@localhost:$PG_PORT/app" \
  PGRST_DB_SCHEMAS="public" PGRST_DB_ANON_ROLE="anon" PGRST_JWT_SECRET="$JWT_SECRET" \
  PGRST_SERVER_PORT="$REST_PORT" PGRST_LOG_LEVEL="error" \
    nohup "$POSTGREST_BIN" > "$WORKDIR/postgrest.log" 2>&1 &
  echo $! > "$WORKDIR/postgrest.pid"

  for _ in $(seq 1 50); do
    curl -fs "http://localhost:$REST_PORT/" >/dev/null 2>&1 && break
    sleep 0.2
  done

  echo "export INTEGRATION_REST_URL=http://localhost:$REST_PORT"
  echo "export INTEGRATION_JWT_SECRET=$JWT_SECRET"
  echo "export INTEGRATION_PG_URL=postgres://postgres@localhost:$PG_PORT/app"
}

stop() {
  if [ -f "$WORKDIR/postgrest.pid" ]; then kill "$(cat "$WORKDIR/postgrest.pid")" 2>/dev/null || true; fi
  if [ -d "$WORKDIR/data" ]; then run_pg "'$PG_BIN/pg_ctl' -D '$WORKDIR/data' -m fast stop" >/dev/null 2>&1 || true; fi
  rm -rf "$WORKDIR"
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  *) echo "usage: $0 start|stop"; exit 1 ;;
esac
