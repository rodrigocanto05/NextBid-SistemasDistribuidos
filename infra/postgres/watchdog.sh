#!/usr/bin/env bash
# Vigia de failover automático. Corre em cada nó PostgreSQL e verifica os outros a cada 2 s.
# - réplica com principal vivo: confirma que o está a seguir
# - réplica sem principal 5 vezes seguidas (~10 s): promove a réplica com mais WAL
# - principal antigo que vê outro com timeline maior: desliga-se e volta como réplica

NODE_NAME="${NODE_NAME:?NODE_NAME em falta}"
PG_NODES="${PG_NODES:?PG_NODES em falta}"
CHECK_S="${FAILOVER_CHECK_S:-2}"
AFTER="${FAILOVER_AFTER:-5}"
GRACE_S="${FAILOVER_GRACE_S:-30}"
FENCE_CMD="${PG_FENCE_CMD:-kill -INT 1}"

log() { echo "[failover ${NODE_NAME}] $*" >&2; }

host_of() { echo "${1%%:*}"; }
port_of() { local p="${1#*:}"; [ "$p" = "$1" ] && p=5432; echo "$p"; }
addr_of() { echo "$(host_of "$1"):$(port_of "$1")"; }

# Consulta um nó. Sem saída (e código != 0) se o nó não responder.
q() {
    PGPASSWORD="$POSTGRES_PASSWORD" psql -X -q -tA -F' ' \
        "host=$(host_of "$1") port=$(port_of "$1") user=$POSTGRES_USER dbname=postgres connect_timeout=2" \
        -c "$2" 2>/dev/null
}

TLI_SQL="('x' || substr(pg_walfile_name(pg_current_wal_lsn()), 1, 8))::bit(32)::int"
RECEIVED_SQL="select pg_wal_lsn_diff(coalesce(greatest(pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn()), '0/0'), '0/0')::bigint"

# outro principal com a timeline mais alta
find_other_primary() {
    local best="" best_tli=-1 node out rec tli
    for node in ${PG_NODES//,/ }; do
        [ "$node" = "$NODE_NAME" ] && continue
        out=$(q "$node" "select pg_is_in_recovery(), case when pg_is_in_recovery() then 0 else $TLI_SQL end") || continue
        rec="${out%% *}"
        tli="${out##* }"
        if [ "$rec" = "f" ] && [ "$tli" -gt "$best_tli" ]; then
            best="$node"
            best_tli="$tli"
        fi
    done
    [ -n "$best" ] && echo "$best $best_tli"
    return 0
}

# réplica viva com mais WAL (em empate a primeira da lista)
choose_candidate() {
    local best="" best_lsn=-1 node rec lsn
    for node in ${PG_NODES//,/ }; do
        rec=$(q "$node" "select pg_is_in_recovery()") || continue
        [ "$rec" = "t" ] || continue
        lsn=$(q "$node" "$RECEIVED_SQL") || continue
        [ -n "$lsn" ] || continue
        if [ "$lsn" -gt "$best_lsn" ]; then
            best="$node"
            best_lsn="$lsn"
        fi
    done
    echo "$best"
}

follow() {
    local primary="$1"
    local conn="host=$(host_of "$primary") port=$(port_of "$primary") user=${REPLICATION_USER} password=${REPLICATION_PASSWORD} application_name=${NODE_NAME//[^a-zA-Z0-9_]/_}"
    conn="${conn//\'/\'\'}"
    if q "$NODE_NAME" "alter system set primary_conninfo = '$conn'" >/dev/null \
        && q "$NODE_NAME" "select pg_reload_conf()" >/dev/null; then
        log "passa a seguir o principal ${primary}"
    else
        log "não consegui apontar para ${primary}; tento de novo"
    fi
}

current_upstream() {
    local ci
    ci=$(q "$NODE_NAME" "select setting from pg_settings where name = 'primary_conninfo'") || return 0
    local h p
    h=$(echo "$ci" | sed -n 's/.*host=\([^ ]*\).*/\1/p')
    p=$(echo "$ci" | sed -n 's/.*port=\([^ ]*\).*/\1/p')
    [ -n "$h" ] && echo "${h}:${p:-5432}"
}

started=$(date +%s)
misses=0
waiting_for=""
log "vigia ativo (verifica a cada ${CHECK_S}s; failover após ${AFTER} falhas seguidas)"

while sleep "$CHECK_S"; do
    rec=$(q "$NODE_NAME" "select pg_is_in_recovery()") || continue   # este nó ainda não está pronto
    [ -n "$rec" ] || continue

    found=$(find_other_primary)
    primary="${found%% *}"
    ptli="${found##* }"

    # este nó é principal
    if [ "$rec" = "f" ]; then
        misses=0
        [ -n "$primary" ] || continue
        mytli=$(q "$NODE_NAME" "select $TLI_SQL") || continue
        if [ -n "$mytli" ] && [ "$ptli" -gt "$mytli" ]; then
            log "ATENÇÃO: ${primary} é o principal atual (timeline ${ptli}); este nó (timeline ${mytli}) foi substituído."
            log "a desligar este nó para evitar dois principais; ao reiniciar volta como réplica de ${primary}"
            $FENCE_CMD
            exit 0
        fi
        continue
    fi

    # é réplica e há principal
    if [ -n "$primary" ]; then
        [ "$misses" -ge 1 ] && log "principal ${primary} disponível"
        misses=0
        waiting_for=""
        up=$(current_upstream)
        [ "$up" = "$(addr_of "$primary")" ] || follow "$primary"
        continue
    fi

    # é réplica e não há principal
    misses=$((misses + 1))
    [ "$misses" -eq 1 ] && log "o principal não responde (falha 1 de ${AFTER})"
    [ "$misses" -ge "$AFTER" ] || continue
    if [ $(( $(date +%s) - started )) -lt "$GRACE_S" ]; then
        continue   # ainda no arranque
    fi

    cand=$(choose_candidate)
    if [ -z "$cand" ]; then
        continue
    elif [ "$cand" = "$NODE_NAME" ]; then
        log "principal em baixo há ${misses} verificações: este nó é a réplica mais adiantada; a promover"
        if q "$NODE_NAME" "select pg_promote(true, 60)" >/dev/null; then
            q "$NODE_NAME" "checkpoint" >/dev/null
            tli=$(q "$NODE_NAME" "select $TLI_SQL")
            log "PROMOVIDO: este nó é agora o principal (timeline ${tli})"
        else
            log "a promoção falhou; tento de novo"
        fi
        misses=0
    elif [ "$waiting_for" != "$cand" ]; then
        log "principal em baixo: a réplica escolhida para principal é ${cand}; a aguardar a promoção"
        waiting_for="$cand"
    fi
done
