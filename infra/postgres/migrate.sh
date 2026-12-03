#!/usr/bin/env bash
# Aplica as migrações que faltam, no nó principal.
# Uso: docker compose exec -T pg-primary bash /scripts/migrate.sh
# Numa BD nova não é preciso (o 04_migrations.sh já o chama).
set -Eeuo pipefail

DIR="${MIGRATIONS_DIR:-/scripts/migrations}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname "${POSTGRES_DB:-nextbid}")

if [ "$("${PSQL[@]}" -tAc 'select pg_is_in_recovery()')" = "t" ]; then
    echo "este nó é uma réplica: corre o script no nó principal" >&2
    exit 1
fi

"${PSQL[@]}" -c "set client_min_messages = warning" -c "create table if not exists schema_migration (
                     version    text primary key,
                     applied_at timestamptz not null default now())"

applied=0
for f in $(ls "$DIR"/*.sql | sort); do
    v="$(basename "$f" .sql)"
    if [ -n "$("${PSQL[@]}" -tAc "select 1 from schema_migration where version = '$v'")" ]; then
        continue
    fi
    echo "migração $v"
    tr -d '\r' < "$f" > /tmp/migration.sql   # tira o CRLF do Windows
    "${PSQL[@]}" -v app_user="${APP_DB_USER:-nextbid}" \
        -v ia_user="${IA_DB_USER:-nextbid_ia}" -v ia_password="${IA_DB_PASSWORD:?define IA_DB_PASSWORD no .env}" \
        --single-transaction \
        -f /tmp/migration.sql \
        -c "insert into schema_migration (version) values ('$v')"
    applied=$((applied + 1))
done
echo "migrações aplicadas: $applied"
