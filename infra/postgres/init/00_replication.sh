#!/usr/bin/env bash
# Só no primeiro arranque: cria o utilizador de replicação e o da aplicação.
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-SQL
    create role "${REPLICATION_USER}" with replication login password '${REPLICATION_PASSWORD}';
    create role "${APP_DB_USER}" with login password '${APP_DB_PASSWORD}';
    alter database "${POSTGRES_DB}" set timezone to 'Europe/Lisbon';
SQL

echo "host replication ${REPLICATION_USER} all scram-sha-256" >> "$PGDATA/pg_hba.conf"
