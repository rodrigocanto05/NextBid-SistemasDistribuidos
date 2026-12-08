#!/usr/bin/env bash
# Arranca o NextBid (e a IA, se a pasta NextBid-IA estiver ao lado) no Docker Desktop.
# Uso:  bash arrancar.sh
# Pode correr-se mais do que uma vez: não apaga dados.
set -euo pipefail

cd "$(dirname "$0")"
NB="$(pwd)"
IA="$NB/../NextBid-IA"

passo() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }
falha() { printf '\n\033[31mERRO: %s\033[0m\n' "$1"; exit 1; }
aleatorio() { openssl rand -hex "$1"; }

# 1. Docker -----------------------------------------------------------------
passo "1/6 Docker Desktop"
if ! command -v docker >/dev/null 2>&1; then
    falha "o Docker não está instalado. Instala o Docker Desktop (https://www.docker.com/products/docker-desktop/) e corre o script outra vez."
fi
if ! docker info >/dev/null 2>&1; then
    echo "O Docker Desktop não está a correr; a abrir..."
    open -a Docker || true
    for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
    docker info >/dev/null 2>&1 || falha "o Docker Desktop não arrancou em 3 minutos. Abre-o à mão e corre o script outra vez."
fi
echo "Docker OK ($(docker version --format '{{.Server.Version}}'))"

# 2. .env do NextBid --------------------------------------------------------
passo "2/6 Segredos (.env)"
if [ ! -f .env ]; then
    if docker volume inspect nextbid_pg-primary-data >/dev/null 2>&1; then
        falha "há uma base de dados de uma instalação anterior (volume nextbid_pg-primary-data), mas não há .env nesta pasta.
As passwords novas não iam bater certo com essa base de dados. Duas opções:
  a) copiar para aqui o .env antigo e correr o script outra vez;
  b) apagar a instalação anterior (perdem-se os dados de teste, que voltam a ser criados):
     docker compose down -v --remove-orphans && bash arrancar.sh"
    fi
    cp .env.example .env
    # passwords novas, aleatórias (só ficam neste .env, que não vai para o Git)
    perl -pi -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(aleatorio 16)/;
                 s/^IA_DB_PASSWORD=.*/IA_DB_PASSWORD=$(aleatorio 16)/;
                 s/^PG_ADMIN_PASSWORD=.*/PG_ADMIN_PASSWORD=$(aleatorio 16)/;
                 s/^PG_REPLICATION_PASSWORD=.*/PG_REPLICATION_PASSWORD=$(aleatorio 16)/;
                 s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$(aleatorio 12)/;
                 s/^JWT_SECRET=.*/JWT_SECRET=$(aleatorio 32)/;
                 s/^DATA_ENC_KEY=.*/DATA_ENC_KEY=$(aleatorio 32)/;
                 s/^RABBITMQ_PASSWORD=.*/RABBITMQ_PASSWORD=$(aleatorio 16)/;
                 s/^RABBITMQ_ERLANG_COOKIE=.*/RABBITMQ_ERLANG_COOKIE=$(aleatorio 32)/;" .env
    echo ".env criado com passwords aleatórias"
else
    echo ".env já existe (mantido)"
fi
if ! grep -q '^RABBITMQ_ERLANG_COOKIE=' .env; then
    printf '\n# cookie Erlang do cluster RabbitMQ\nRABBITMQ_ERLANG_COOKIE=%s\n' "$(aleatorio 32)" >> .env
    echo "acrescentado RABBITMQ_ERLANG_COOKIE ao .env"
fi
# chave da cifra do 2FA: em falta, de exemplo ou a que esteve publicada no .env.example
CHAVE_PUBLICADA=4d7f2a9c0e6b13f58a2d47c9e1b0f6a3c8d25e7b9f04a1c63e8d5b2f7a90c1e4
if ! grep -Eq '^DATA_ENC_KEY=[0-9a-fA-F]{64}$' .env || grep -qi "^DATA_ENC_KEY=$CHAVE_PUBLICADA" .env; then
    sed -i.bak '/^DATA_ENC_KEY=/d' .env && rm -f .env.bak
    printf '\n# chave da cifra do segredo 2FA\nDATA_ENC_KEY=%s\n' "$(aleatorio 32)" >> .env
    echo "DATA_ENC_KEY nova no .env (quem tinha 2FA ativa tem de a configurar outra vez)"
fi
if ! grep -q '^ADMIN_PASSWORD=' .env || grep -q '^ADMIN_PASSWORD=muda-' .env; then
    sed -i.bak '/^ADMIN_PASSWORD=/d' .env && rm -f .env.bak
    printf '\n# password das contas de administrador\nADMIN_PASSWORD=%s\n' "$(aleatorio 12)" >> .env
    echo "acrescentado ADMIN_PASSWORD ao .env"
fi
valor() { grep "^$1=" .env | tail -1 | cut -d= -f2-; }

# 3. Contentores antigos ----------------------------------------------------
passo "3/6 Parar a versão anterior (os dados ficam)"
docker compose down --remove-orphans

# 4. NextBid ----------------------------------------------------------------
passo "4/6 Construir e arrancar o NextBid (a primeira vez demora alguns minutos)"
docker compose up -d --build

echo "À espera que as APIs fiquem prontas..."
pronto=""
for _ in $(seq 1 60); do
    s1=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q api1)" 2>/dev/null || echo "?")
    s2=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q api2)" 2>/dev/null || echo "?")
    if [ "$s1" = healthy ] && [ "$s2" = healthy ]; then pronto=1; break; fi
    sleep 5
done
[ -n "$pronto" ] || { docker compose ps; falha "as APIs não ficaram prontas em 5 min. Manda o resultado de: docker compose logs --tail 50 rabbitmq1 api1"; }
echo "APIs prontas"

echo
echo "Cluster RabbitMQ:"
# linhas rabbit@... a seguir a "Running Nodes"
docker compose exec -T rabbitmq1 rabbitmq-diagnostics -q cluster_status 2>/dev/null \
    | awk '/^Running Nodes/{f=1; next} f && /^rabbit@/{print "  " $0} f && /^[A-Z]/{exit}' \
    || echo "(não foi possível ler o estado do cluster)"

# 5. IA ---------------------------------------------------------------------
passo "5/6 Serviço de IA (NextBid-IA)"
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

# 6. Resumo -----------------------------------------------------------------
passo "6/6 Estado"
docker compose ps --format 'table {{.Name}}\t{{.Status}}'
[ -d "$IA" ] && (cd "$IA" && docker compose ps --format 'table {{.Name}}\t{{.Status}}')

cat <<FIM

Pronto. Abre no browser (aceita o aviso do certificado, é autoassinado):
  https://localhost:8080          site (Nginx 1)
  https://localhost:8081          site (Nginx 2)
  https://localhost:8080/estado   estado da arquitetura
  https://localhost:8080/ia/      painel da IA (só administradores)
  http://localhost:15672          consola do RabbitMQ (utilizador nextbid, password RABBITMQ_PASSWORD do .env)
Contas de teste: password nextbid123 (ex.: sandra@hotmail.com)
Contas de administrador (rodrigocanto@hotmail.com, ...): password ADMIN_PASSWORD do .env
Parar: docker compose down   (os dados ficam guardados)
FIM
