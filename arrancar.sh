#!/usr/bin/env bash
# Arranca o NextBid (e a IA, se a pasta NextBid-IA estiver ao lado) no Docker Desktop.
# Uso:  bash arrancar.sh            (no Windows: Git Bash)
#       bash arrancar.sh --publico  (também o link público do Cloudflare Tunnel)
#
# Serve para uma instalação nova e para atualizar uma que já existe (depois de um git pull).
# O .env é a fonte da verdade: o script preenche o que lá falta, acerta com ele as passwords
# guardadas nos volumes (PostgreSQL e RabbitMQ) e aplica as migrações. Pode correr-se as vezes
# que for preciso: não apaga dados.
set -euo pipefail

cd "$(dirname "$0")"
NB="$(pwd)"
IA="$NB/../NextBid-IA"
PERFIL=()   # (a forma ${PERFIL[@]+...} abaixo é para o bash 3.2 do macOS, com set -u)
if [ "${1:-}" = "--publico" ]; then PERFIL=(--profile publico); fi

passo() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }
falha() { printf '\n\033[31mERRO: %s\033[0m\n' "$1"; exit 1; }
aviso() { printf '\033[33mAVISO: %s\033[0m\n' "$1"; }
aleatorio() { openssl rand -hex "$1"; }
valor() { grep "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r' || true; }

# substitui NOME=... no sítio onde está, ou acrescenta no fim
definir() {
    local tmp
    tmp=$(mktemp)
    if grep -q "^$1=" .env; then
        awk -v k="$1" -v v="$2" 'index($0, k "=") == 1 { if (!f) print k "=" v; f = 1; next } { print }' .env > "$tmp"
    else
        cat .env > "$tmp"
        printf '\n%s=%s\n' "$1" "$2" >> "$tmp"
    fi
    cat "$tmp" > .env
    rm -f "$tmp"
}

# 1. Docker -----------------------------------------------------------------
passo "1/7 Docker Desktop"
command -v docker >/dev/null 2>&1 ||
    falha "o Docker não está instalado. Instala o Docker Desktop (https://www.docker.com/products/docker-desktop/) e corre o script outra vez."
if ! docker info >/dev/null 2>&1; then
    echo "O Docker Desktop não está a correr; a abrir..."
    case "$(uname -s)" in
        Darwin) open -a Docker || true ;;
        MINGW* | MSYS* | CYGWIN*)
            for exe in "${LOCALAPPDATA:-}/Programs/DockerDesktop/Docker Desktop.exe" "${PROGRAMFILES:-}/Docker/Docker/Docker Desktop.exe"; do
                [ -f "$exe" ] && { "$exe" >/dev/null 2>&1 & break; }
            done ;;
    esac
    for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
    docker info >/dev/null 2>&1 || falha "o Docker Desktop não arrancou em 3 minutos. Abre-o à mão e corre o script outra vez."
fi
echo "Docker OK ($(docker version --format '{{.Server.Version}}'))"

# 2. .env -------------------------------------------------------------------
passo "2/7 Segredos (.env)"
[ -f .env ] || { cp .env.example .env; echo ".env criado a partir do .env.example"; }

# segredos e tamanho do valor aleatório (bytes, em hex). Um valor em falta ou ainda de exemplo
# (muda-...) é gerado; os que já tens ficam como estão.
SEGREDOS="DB_PASSWORD:16 IA_DB_PASSWORD:16 PG_ADMIN_PASSWORD:16 PG_REPLICATION_PASSWORD:16
          ADMIN_PASSWORD:12 JWT_SECRET:32 DATA_ENC_KEY:32 RABBITMQ_PASSWORD:16 RABBITMQ_ERLANG_COOKIE:32"
# chave que esteve no .env.example até ao commit fb0471d: é pública (ver lib/cifra.js)
CHAVE_PUBLICADA=4d7f2a9c0e6b13f58a2d47c9e1b0f6a3c8d25e7b9f04a1c63e8d5b2f7a90c1e4
novos=""
for s in $SEGREDOS; do
    nome=${s%%:*}
    v=$(valor "$nome")
    gerar=""
    case "$v" in "" | muda-*) gerar=1 ;; esac
    [ "$nome" = JWT_SECRET ] && [ ${#v} -lt 32 ] && gerar=1
    if [ "$nome" = DATA_ENC_KEY ]; then
        echo "$v" | grep -Eq '^[0-9a-fA-F]{64}$' || gerar=1
        [ "$(echo "$v" | tr 'A-F' 'a-f')" = "$CHAVE_PUBLICADA" ] && gerar=1
    fi
    if [ -n "$gerar" ]; then
        definir "$nome" "$(aleatorio "${s##*:}")"
        novos="$novos $nome"
    fi
done
if [ -n "$novos" ]; then
    echo "gerados no .env:$novos"
    case "$novos" in *DATA_ENC_KEY*)
        docker volume inspect nextbid_pg-primary-data >/dev/null 2>&1 &&
            aviso "DATA_ENC_KEY nova numa base de dados que já existe: quem tinha 2FA ativa tem de a configurar outra vez." ;;
    esac
else
    echo ".env completo (mantido)"
fi

# 3. Contentores antigos ----------------------------------------------------
passo "3/7 Parar a versão anterior (os dados ficam)"
docker compose --profile publico down --remove-orphans

# 4. Imagens e dados: PostgreSQL e RabbitMQ ---------------------------------
passo "4/7 Imagens, base de dados e RabbitMQ"
# --pull: imagens base mais recentes (correções de segurança). Sem rede, usa as que já existem.
if ! docker compose --profile publico build --pull; then
    aviso "não foi possível ir buscar as imagens base mais recentes; uso as que já existem"
    docker compose --profile publico build
fi
docker compose --profile publico pull --ignore-buildable -q || aviso "não foi possível atualizar o alpine e o cloudflared"
docker compose up -d --wait --wait-timeout 300 pg-primary pg-replica1 pg-replica2 rabbitmq1 rabbitmq2 rabbitmq3

# o principal pode não ser o pg-primary (depois de um failover)
principal=""
for n in pg-primary pg-replica1 pg-replica2; do
    r=$(docker compose exec -T "$n" psql -U postgres -d nextbid -tAc 'select pg_is_in_recovery()' 2>/dev/null | tr -d '\r[:space:]' || true)
    if [ "$r" = f ]; then principal=$n; break; fi
done
[ -n "$principal" ] || falha "nenhum nó PostgreSQL está como principal. Manda o resultado de: docker compose logs --tail 50 pg-primary"
echo "principal: $principal"

# passwords da BD iguais às do .env (os scripts leem-nas do ambiente do contentor, não da linha de comandos)
corre() { docker compose exec -T "$principal" bash -c "tr -d '\r' < /scripts/$1 > /tmp/$1 && bash /tmp/$1"; }
corre sincronizar-passwords.sh
corre migrate.sh

# password do RabbitMQ igual à do .env (o utilizador só é criado no primeiro arranque do volume)
for n in rabbitmq1 rabbitmq2 rabbitmq3; do
    if docker compose exec -T "$n" sh -c 'rabbitmqctl -q change_password "$RABBITMQ_DEFAULT_USER" "$RABBITMQ_DEFAULT_PASS"' >/dev/null 2>&1; then
        echo "RabbitMQ: password do utilizador nextbid igual à do .env"
        break
    fi
done

# 5. NextBid ----------------------------------------------------------------
passo "5/7 Construir e arrancar o NextBid (a primeira vez demora alguns minutos)"
docker compose ${PERFIL[@]+"${PERFIL[@]}"} up -d --build --remove-orphans

echo "À espera que as APIs fiquem prontas..."
pronto=""
for _ in $(seq 1 60); do
    s1=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q api1)" 2>/dev/null || echo "?")
    s2=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q api2)" 2>/dev/null || echo "?")
    if [ "$s1" = healthy ] && [ "$s2" = healthy ]; then pronto=1; break; fi
    sleep 5
done
[ -n "$pronto" ] || { docker compose ps; falha "as APIs não ficaram prontas em 5 min. Manda o resultado de: docker compose logs --tail 50 api1"; }
echo "APIs prontas"

echo
echo "Cluster RabbitMQ:"
docker compose exec -T rabbitmq1 rabbitmq-diagnostics -q cluster_status 2>/dev/null \
    | awk '/^Running Nodes/{f=1; next} f && /^rabbit@/{print "  " $0} f && /^[A-Z]/{exit}' \
    || echo "(não foi possível ler o estado do cluster)"

# 6. IA ---------------------------------------------------------------------
passo "6/7 Serviço de IA (NextBid-IA)"
if [ -d "$IA" ]; then
    # o .env da IA tem de ter os mesmos valores do NextBid
    {
        echo "# gerado pelo arrancar.sh do NextBid (mesmos valores do .env do NextBid)"
        echo "IA_DB_PASSWORD=$(valor IA_DB_PASSWORD)"
        echo "RABBITMQ_PASSWORD=$(valor RABBITMQ_PASSWORD)"
        echo "JWT_SECRET=$(valor JWT_SECRET)"
    } > "$IA/.env"
    (cd "$IA" && docker compose up -d --build)
else
    echo "Pasta $IA não encontrada: a IA fica desligada (o resto funciona)"
fi

# 7. Resumo -----------------------------------------------------------------
passo "7/7 Estado"
docker compose ${PERFIL[@]+"${PERFIL[@]}"} ps --format 'table {{.Name}}\t{{.Status}}'
if [ -d "$IA" ]; then (cd "$IA" && docker compose ps --format 'table {{.Name}}\t{{.Status}}'); fi

link=""
if [ ${#PERFIL[@]} -gt 0 ]; then
    for _ in $(seq 1 15); do
        link=$(docker compose logs cloudflared 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)
        [ -n "$link" ] && break
        sleep 2
    done
fi

cat <<FIM

Pronto. Abre no browser (aceita o aviso do certificado, é autoassinado):
  https://localhost:8080          site (Nginx 1)
  https://localhost:8081          site (Nginx 2)
  https://localhost:8080/estado   estado da arquitetura
  https://localhost:8080/ia/      painel da IA (só administradores)
  http://localhost:15672          consola do RabbitMQ (utilizador nextbid, password RABBITMQ_PASSWORD do .env)
${link:+  $link   link público (Cloudflare Tunnel; desligar: docker compose --profile publico stop cloudflared)
}Contas de teste: password nextbid123 (ex.: sandra@hotmail.com)
Contas de administrador (rodrigocanto@hotmail.com, ...): password ADMIN_PASSWORD do .env
Verificar tudo: bash testar.sh
Parar: docker compose down   (os dados ficam guardados)
FIM
