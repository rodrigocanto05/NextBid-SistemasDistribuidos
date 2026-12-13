#!/usr/bin/env bash
# Verifica o NextBid a correr (depois de "bash arrancar.sh" ou de qualquer alteração).
# Uso:  bash testar.sh
# No fim diz quantas verificações passaram e quais falharam.

cd "$(dirname "$0")"
URL=https://localhost:8080
passou=0
falhou=0

ok()   { printf '  \033[32mok\033[0m    %s\n' "$1"; passou=$((passou + 1)); }
erro() { printf '  \033[31mFALHA\033[0m %s\n' "$1"; falhou=$((falhou + 1)); }
verifica() { if eval "$2" >/dev/null 2>&1; then ok "$1"; else erro "$1"; fi; }
titulo() { printf '\n\033[1m%s\033[0m\n' "$1"; }

titulo "1. Contentores"
for s in api1 api2 worker1 worker2 pg-primary pg-replica1 pg-replica2 rabbitmq1 rabbitmq2 rabbitmq3; do
    estado=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q "$s" 2>/dev/null)" 2>/dev/null)
    [ "$estado" = healthy ] && ok "$s healthy" || erro "$s está '${estado:-parado}'"
done
for s in nginx nginx2; do
    [ -n "$(docker compose ps -q --status running $s 2>/dev/null)" ] && ok "$s a correr" || erro "$s parado"
done

titulo "2. Entrada (os 2 Nginx em HTTPS)"
verifica "nginx  (8080) responde"           "curl -sfk $URL/nginx-health"
verifica "nginx2 (8081) responde"           "curl -sfk https://localhost:8081/nginx-health"
verifica "HTTP na porta HTTPS é redirecionado" "curl -sk -o /dev/null -w '%{http_code}' http://localhost:8080/ | grep -q 301"
verifica "site abre"                         "curl -sfk -L $URL/ | grep -qi nextbid"

titulo "3. Repartição pelas 2 APIs"
inst=$(for i in $(seq 1 20); do curl -sk -D - -o /dev/null "$URL/api/health" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-instance"{print $2}'; done | sort -u | tr '\n' ' ')
case "$inst" in *api1*api2*) ok "20 pedidos repartidos por: $inst";; *) erro "pedidos só foram para: ${inst:-nenhuma}";; esac

titulo "4. Cluster RabbitMQ"
nos=$(docker compose exec -T rabbitmq1 rabbitmq-diagnostics -q cluster_status 2>/dev/null \
      | awk '/^Running Nodes/{f=1; next} f && /^rabbit@/{n++} f && /^[A-Z]/{exit} END{print n+0}')
[ "$nos" = 3 ] && ok "3 nós no cluster" || erro "cluster com $nos nó(s) em vez de 3"
filas=$(docker compose exec -T rabbitmq1 rabbitmqctl -q list_queues name type members 2>/dev/null | grep quorum)
for f in notifications notifications.dlq; do
    linha=$(echo "$filas" | awk -v f="$f" '$1==f')
    [ "$(echo "$linha" | grep -o 'rabbit@' | wc -l | tr -d ' ')" = 3 ] && ok "fila $f com 3 réplicas" || erro "fila $f sem 3 réplicas"
done
for a in api1 api2; do
    verifica "$a ligada ao RabbitMQ e com tempo real" \
        "curl -sfk $URL/_inst/$a/health | grep -q '\"rabbitmq\":\"up\"' && curl -sfk $URL/_inst/$a/health | grep -q '\"realtime\":\"up\"'"
done

titulo "5. Segurança"
verifica "/api/cluster recusado sem sessão (401)" "curl -sk -o /dev/null -w '%{http_code}' $URL/api/cluster | grep -q 401"
verifica "outro site não passa no CORS (403)" \
    "curl -sk -o /dev/null -w '%{http_code}' -X OPTIONS -H 'Origin: https://evil.com' $URL/api/health | grep -q 403"
verifica "o próprio site passa no CORS" \
    "curl -sk -D - -o /dev/null -X OPTIONS -H 'Origin: https://localhost:8080' $URL/api/health | grep -qi 'access-control-allow-origin: https://localhost:8080'"
verifica "cabeçalhos de segurança (nosniff)" "curl -sk -D - -o /dev/null $URL/api/health | grep -qi 'x-content-type-options: nosniff'"
verifica "login errado recusado (401)" \
    "curl -sk -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{\"email\":\"ninguem@nextbid.pt\",\"password\":\"errada\"}' $URL/api/auth/login | grep -q 401"

# um CF-Connecting-IP inventado na porta 8080 não muda o IP do cliente.
# 30 pedidos em paralelo: em série, um curl no Windows demora tanto que nunca passava dos 5 por segundo.
codigos=$(for i in $(seq 1 30); do
    curl -sk -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' -H "CF-Connecting-IP: 198.51.100.$i" \
        -d '{"email":"ninguem@nextbid.pt","password":"errada"}' "$URL/api/auth/login" &
done; wait)
echo "$codigos" | grep -q 429 && ok "IP inventado (CF-Connecting-IP) não escapa ao limite de logins" \
                              || erro "IP inventado (CF-Connecting-IP) escapa ao limite de logins"
verifica "sem HSTS em localhost, mesmo com CF-Connecting-IP inventado" \
    "! curl -skI -H 'CF-Connecting-IP: 1.2.3.4' $URL/frontend/html/pages/index.html | grep -qi strict-transport"
verifica "porta do túnel (8443) não está aberta no computador" "! curl -sk --max-time 3 https://localhost:8443/"

titulo "6. Teste completo da aplicação (registo, leilões, lances, fotos, chat...)"
if docker compose exec -T api1 node scripts/smoke-test.js https://nginx > /tmp/nextbid-smoke.txt 2>&1; then
    ok "smoke test: $(grep -c '  ok ' /tmp/nextbid-smoke.txt) verificações passaram"
else
    erro "smoke test falhou:"; grep -E 'FAIL|Error' /tmp/nextbid-smoke.txt | head -10 | sed 's/^/        /'
fi

printf '\n\033[1mResultado: %d ok, %d falhas\033[0m\n' "$passou" "$falhou"
[ "$falhou" = 0 ]
