#!/usr/bin/env bash
# Acerta as passwords guardadas no PostgreSQL com as do .env, no nó principal.
# Uso: docker compose exec -T pg-primary bash /scripts/sincronizar-passwords.sh  (o arrancar.sh já o faz)
#
# O PostgreSQL só usa as passwords do .env quando cria a base de dados. Se o .env mudar depois
# (uma password nova, um .env perdido e criado de novo), a API, as réplicas e a IA deixam de
# conseguir entrar. Este script volta a pôr na BD as passwords do .env, que é a fonte da verdade.
# Os valores vêm do ambiente do contentor (docker-compose.yml), não da linha de comandos, e o
# psql liga-se pelo socket local, que não pede password dentro do contentor.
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
