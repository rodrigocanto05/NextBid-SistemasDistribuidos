#!/usr/bin/env bash
# Põe na BD as passwords que estão no .env (o arrancar.sh já o faz).
# Preciso porque o PostgreSQL só lê o .env quando a BD é criada.
set -Eeuo pipefail

PSQL=(psql -X -q -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname "${POSTGRES_DB:-nextbid}")

if [ "$("${PSQL[@]}" -tAc 'select pg_is_in_recovery()')" = "t" ]; then
    echo "este nó é uma réplica: corre o script no nó principal" >&2
    exit 1
fi

"${PSQL[@]}" \
    -v admin_user="${POSTGRES_USER:-postgres}" -v admin_pw="${POSTGRES_PASSWORD:?}" \
    -v app_user="${APP_DB_USER:-nextbid}" -v app_pw="${APP_DB_PASSWORD:?}" \
    -v repl_user="${REPLICATION_USER:-replicator}" -v repl_pw="${REPLICATION_PASSWORD:?}" \
    -v ia_user="${IA_DB_USER:-nextbid_ia}" -v ia_pw="${IA_DB_PASSWORD:?}" <<'SQL'
-- só os utilizadores que existem (o da IA só aparece com a migração 003)
select format('alter role %I with password %L', u, p)
  from (values (:'admin_user', :'admin_pw'), (:'app_user', :'app_pw'),
               (:'repl_user', :'repl_pw'), (:'ia_user', :'ia_pw')) as v(u, p)
 where exists (select 1 from pg_roles where rolname = u) \gexec
SQL
echo "passwords da BD iguais às do .env: $("${PSQL[@]}" -tAc "select string_agg(rolname, ', ' order by rolname) from pg_roles where rolname in ('${POSTGRES_USER:-postgres}', '${APP_DB_USER:-nextbid}', '${REPLICATION_USER:-replicator}', '${IA_DB_USER:-nextbid_ia}')")"
