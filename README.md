# NextBid — Plataforma Distribuída de Leilões On-line

Projeto multidisciplinar do 5.º semestre da Licenciatura em Engenharia Informática (2026-2027).
O NextBid é uma plataforma de leilões em tempo real que, nesta fase, passou de uma arquitetura
centralizada para um **sistema distribuído e tolerante a faltas**.

**Equipa:** Rodrigo Canto, Marco Fonseca, Martim Fonseca e Rodrigo Daibert.

A documentação do projeto (memória descritiva, imagens, documentação técnica) está em
[`Projeto_NextBid/`](Projeto_NextBid/). Relatório da 2.ª entrega:
[`relatorio_2a_entrega.md`](Projeto_NextBid/05_Artefactos/relatorio_2a_entrega.md).

A componente de **Inteligência Artificial** (deteção de lances fraudulentos com Isolation Forest)
está num repositório próprio: **[NextBid-IA](https://github.com/rodrigocanto05/NextBid-IA)**.
Ver a secção [Inteligência Artificial](#inteligência-artificial-nextbid-ia).

---

## Arquitetura

Todos os componentes correm em contentores Docker, com redundância em cada camada:

| Camada | Componente | Instâncias | Função |
|---|---|---|---|
| Entrada / cliente | Nginx | 2 (portas 8080 e 8081, só HTTPS) | Servem o frontend e repartem os pedidos pelas APIs. Se um cair, o site continua no outro. |
| Frontend | HTML, CSS e JavaScript | servido pelos 2 Nginx | Site de leilões, com lances e chat em tempo real (WebSocket / Socket.IO). |
| Serviços | API Node.js (Express) | 2 (`api1`, `api2`) | Sem estado (login com JWT): qualquer instância atende qualquer pedido. Atendem as duas ao mesmo tempo. |
| Processamento assíncrono | Workers Node.js | 2 | Consomem os eventos dos lances (avisos, XP, mensagens no chat). |
| Mensagens | RabbitMQ | 3 (cluster `rabbitmq1`–`rabbitmq3`) | Fila `notifications` e DLQ como quorum queues, replicadas nos 3 nós. Também leva os eventos de tempo real de uma API para a outra (exchange `nextbid.realtime`). |
| Dados | PostgreSQL 17 | 3 (1 principal + 2 réplicas) | Replicação síncrona (`ANY 1`) e **failover automático**. |
| Inteligência Artificial | Serviço `ia-fraude` (Python) | 2 | Analisa cada lance (Isolation Forest) e marca os suspeitos. Repositório [NextBid-IA](https://github.com/rodrigocanto05/NextBid-IA). |

Mecanismos principais:

- **Balanceamento:** cada Nginx reparte os pedidos pelas 2 APIs (round-robin: um pedido
  para cada uma, à vez). Não há sessões fixas: as APIs não guardam estado e o tempo real
  passa pelo RabbitMQ. Se uma API falhar, fica 10 s de fora e a outra atende tudo.
- **Cluster RabbitMQ:** 3 nós com as filas quorum replicadas (precisam de 2 nós em 3 para
  funcionar). As APIs, os workers e a IA conhecem os 3 nós e, se o seu cair, ligam a outro.
- **Tempo real pelo RabbitMQ:** cada API tem uma fila temporária ligada ao exchange
  `nextbid.realtime` e entrega o que lá chega aos browsers ligados a ela (Socket.IO).
- **Replicação síncrona:** um lance só é confirmado depois de pelo menos uma réplica o ter guardado,
  por isso a falha do principal não perde lances aceites.
- **Failover automático da base de dados:** cada nó PostgreSQL tem um vigia
  ([`infra/postgres/watchdog.sh`](infra/postgres/watchdog.sh)). Se o principal não responder
  durante ~10 s, a réplica mais adiantada é promovida; o principal antigo, quando volta, é
  clonado de novo como réplica (sem dois principais ao mesmo tempo).
- **Transactional outbox:** o evento de cada lance é gravado na mesma transação do lance e
  publicado depois no RabbitMQ; com o RabbitMQ em baixo os lances continuam.
- **Líder único:** só uma API fecha leilões e publica o outbox (lock na base de dados); se ela
  cair, outra assume.

---

## Como pôr a correr

Requisitos: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS, Windows ou Linux)
e um terminal bash (no Windows, o Git Bash que vem com o Git).

```bash
git clone https://github.com/rodrigocanto05/NextBid-SistemasDistribuidos.git
cd NextBid-SistemasDistribuidos
bash arrancar.sh              # a primeira vez demora alguns minutos
bash testar.sh                # verifica contentores, cluster, segurança e faz o smoke test
```

O `arrancar.sh` serve para instalar e para atualizar (depois de um `git pull`), e pode correr-se as
vezes que for preciso sem apagar dados:

1. cria o `.env` se não existir e gera valores aleatórios para os segredos que faltem ou que ainda
   tenham o valor de exemplo (`muda-…`); os que já tens ficam como estão;
2. arranca o PostgreSQL e o RabbitMQ e acerta as passwords guardadas neles com as do `.env`
   (`infra/postgres/sincronizar-passwords.sh`), porque a base de dados só lê o `.env` quando é criada;
3. aplica as migrações que faltem no nó principal (`infra/postgres/migrate.sh`);
4. arranca o resto e espera que as 2 APIs fiquem prontas.

`bash arrancar.sh --publico` arranca também o Cloudflare Tunnel e mostra o link público.

Imagens: o Nginx, o PostgreSQL, o RabbitMQ e a API são construídos localmente a partir das imagens
oficiais (`backend/Dockerfile` e `infra/*/Dockerfile`), com `apk upgrade` para as correções de segurança do Alpine. O
`arrancar.sh` vai buscar as imagens base mais recentes de cada vez (`docker compose build --pull`);
para forçar tudo de novo: `docker compose build --pull --no-cache`.
Sem o script: `cp .env.example .env`, trocar todos os valores `muda-…` e `docker compose up -d --build`
(numa base de dados que já existe, correr também os passos 2 e 3 à mão).

| Endereço | O quê |
|---|---|
| https://localhost:8080 | Site (Nginx 1) |
| https://localhost:8081 | Site (Nginx 2) |
| https://localhost:8080/estado | Página **Estado da arquitetura**: estado de cada componente em tempo real |
| http://localhost:15672 | Consola do RabbitMQ no `rabbitmq1` (`15673` e `15674` para os outros nós; utilizador `nextbid`, password do `.env`) |
| https://localhost:8080/ia/ | Painel da IA, só administradores (com o [NextBid-IA](https://github.com/rodrigocanto05/NextBid-IA) a correr) |

Contas de teste com a password **`nextbid123`**: `sandra@hotmail.com` e as outras contas normais
dos dados de teste. As contas de administrador (`rodrigocanto@hotmail.com`,
`rodrigodaibert@hotmail.com`, `mf2006@gmail.com` e `dexpaulo@hotmail.com`) usam a password
`ADMIN_PASSWORD` do `.env`: no arranque, a API substitui a `nextbid123` destas contas, porque essa
password está neste README e o link do Cloudflare Tunnel é público. A página `/estado` e o painel da IA
pedem uma destas contas.

Parar: `docker compose down` (os dados ficam guardados).

Atualizar uma instalação antiga (por exemplo, de antes do cluster RabbitMQ): `git pull` e
`bash arrancar.sh`. O volume antigo `rabbitmq-data` pode ser apagado; os eventos por publicar estão
no outbox, no PostgreSQL.
Apagar tudo e recriar a base de dados do zero: `docker compose down -v`.

### HTTPS

O site só funciona em **HTTPS** (também os lances em tempo real, que passam a `wss://`).
Um endereço `http://localhost:8080` é redirecionado para `https://`. No primeiro arranque, o serviço
`certs` gera um certificado autoassinado em `infra/nginx/certs/` (não vai para o Git: cada pessoa tem
o seu). Como não é emitido por uma autoridade reconhecida, o browser mostra um aviso na primeira vez.
Para o tirar, confiar no certificado no computador:

- **macOS:** `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain infra/nginx/certs/nextbid.crt`
- **Windows (PowerShell como administrador):** `Import-Certificate -FilePath infra\nginx\certs\nextbid.crt -CertStoreLocation Cert:\LocalMachine\Root`

Depois, fechar e voltar a abrir o browser. Sem este passo também funciona: basta aceitar o aviso
uma vez em cada porta (8080 e 8081). Com o Cloudflare Tunnel o certificado é o do Cloudflare,
sem aviso, e o tráfego entre o túnel e o Nginx também vai em HTTPS.

### Segurança das contas

- **Mudar a password** pede a password atual. As outras sessões abertas são terminadas.
- **Autenticação de dois fatores (2FA):** em *Perfil → Configurações → Autenticação de dois fatores*.
  Lê-se o código QR com uma app de autenticação (Google Authenticator, Microsoft Authenticator,
  Authy) e confirma-se com o primeiro código. A partir daí, o login pede a password e o código de
  6 dígitos da app. Códigos já usados não voltam a ser aceites, e 5 códigos errados seguidos
  bloqueiam a verificação durante 15 minutos. Para desativar, é preciso a password e um código.
- **Segredo do 2FA cifrado na base de dados** (AES-256-GCM). A chave é a `DATA_ENC_KEY` do `.env`
  e nunca vai para a base de dados: quem ler a tabela `users` não consegue gerar os códigos.
  Cada instalação gera a sua (`openssl rand -hex 32`, ou o `arrancar.sh` faz isso sozinho); a API
  recusa arrancar com o valor de exemplo. Os segredos guardados antes da cifra são cifrados quando
  a API arranca. A chave que esteve no `.env.example` até ao commit `fb0471d` continua no histórico
  do Git e por isso é pública: a API recusa-a e, ao arrancar, desativa a 2FA das contas cujo segredo
  foi cifrado com ela (cada uma recebe um aviso para a ativar de novo).

Base de dados criada antes destas alterações (volumes já existentes): aplicar a migração do 2FA no
nó principal (normalmente o `pg-primary`; ver a página `/estado`):

```bash
docker compose exec -T pg-primary bash /scripts/migrate.sh
```

---

## Inteligência Artificial (NextBid-IA)

Repositório: **https://github.com/rodrigocanto05/NextBid-IA** (serviço `ia-fraude`, em Python).

A IA deteta lances fraudulentos (rajadas de lances, saltos de preço, *shill bidding* e contas
novas) com um **Isolation Forest** (scikit-learn), treinado com dados sintéticos. Funciona ao lado
do NextBid, sem mexer no caminho do lance:

- recebe uma cópia de cada evento `bid.placed` numa fila própria do RabbitMQ (`ia-fraude`), ligada
  à mesma exchange que os workers usam;
- calcula as features do lance com `SELECT` ao PostgreSQL e classifica-o;
- guarda os resultados no esquema `ia` do PostgreSQL (replicado), com o utilizador `nextbid_ia`,
  que só pode ler as colunas de que precisa (migração
  [`003_ia_fraude.sql`](infra/postgres/migrations/003_ia_fraude.sql));
- corre em 2 instâncias: se uma falhar, a outra continua; com a IA toda desligada, os lances ficam
  na fila e são analisados quando ela volta.

O painel dos alertas abre-se pelos Nginx, em HTTPS: **https://localhost:8080/ia/**. Só
administradores (ex.: `rodrigocanto@hotmail.com`); um utilizador normal recebe "sem permissão".

O `bash arrancar.sh` arranca também a IA, se a pasta `NextBid-IA` estiver ao lado desta, e cria-lhe o `.env`.
Sem o script:

```bash
# 1. NextBid a correr (nesta pasta). Base de dados criada antes da migração 003:
docker compose exec -T pg-primary bash /scripts/migrate.sh
# 2. Na pasta do NextBid-IA (ao lado desta):
cp .env.example .env            # mesmos valores do .env do NextBid
docker compose up -d --build
```

Instruções completas e testes no [README do NextBid-IA](https://github.com/rodrigocanto05/NextBid-IA#readme).

---

## Demonstração obrigatória (servidores)

Com o site e a página `/estado` abertos lado a lado:

1. O `/estado` mostra a que servidor está ligado o WebSocket deste browser (ex.: **Servidor 1 (api1)**) e quantos pedidos foi atendendo cada API.
2. No site, licitar num leilão.
3. Ver o lance no **Histórico de licitações** do leilão.
4. Matar o servidor 1: `docker compose kill api1`
5. Em poucos segundos o `/estado` mostra a `api1` em baixo e o WebSocket ligado ao **Servidor 2 (api2)**.
6. Licitar de novo.
7. O histórico mostra os dois lances, o de antes e o de depois da falha: a base de dados é partilhada e
   replicada, por isso nenhum lance se perde com a queda do servidor.
8. Ligar o servidor 1: `docker compose start api1` → a `api1` volta a aparecer UP e os pedidos voltam a ser
   repartidos pelas duas (o WebSocket deste browser fica na `api2` até a página ser recarregada).

### Registo de eventos (auditoria) no `/estado`

A base de dados, o RabbitMQ, as filas e o registo de eventos só aparecem com **sessão de administrador**
(contas `admin` dos dados de teste, com a `ADMIN_PASSWORD` do `.env`). Sem ela, o `/estado` mostra um aviso
com o botão **Entrar como administrador**, que volta ao `/estado` depois do login.

O registo junta o que fazem as 2 APIs e os 2 workers (tabela `audit_log`, migração `004_auditoria.sql`):

| Tipo | Exemplos |
|---|---|
| Segurança | login (de admin em destaque), login falhado, 2FA, logout, mudança de password, acesso negado (401/403) |
| Lance | lance aceite, lance recusado (com o motivo), lance repetido ignorado (idempotência) |
| Leilão / Carteira / Conta | leilão criado, cancelado ou fechado pela líder, mensagens no chat, depósitos, contas novas |
| Sistema | API/worker a arrancar e a terminar, nova líder, BD principal (failover e timeline), RabbitMQ em baixo e de volta |

Durante o failover da BD os eventos ficam em memória e são gravados quando há novo principal, com a hora
original. Cada evento diz que instância o registou (`api1`, `worker2`...). Guardam-se 7 dias.

### Com endereço público (Cloudflare Tunnel)

Para a demonstração se ver fora do `localhost` (no projetor e nos telemóveis da turma), o sistema continua
a correr no portátil e um contentor `cloudflared` publica-o num endereço `https://….trycloudflare.com`.
Não é preciso conta, IP público nem abrir portas no router da rede.

```powershell
docker compose --profile publico up -d                       # arranca tudo + o túnel
docker compose logs cloudflared | Select-String trycloudflare  # macOS/Linux: | grep trycloudflare
```

Abrir o link que aparece (e `<link>/estado` ao lado) e seguir os passos 1 a 8 acima; os comandos
`docker compose kill/start api1` continuam a ser dados no portátil.

- O link muda sempre que o contentor `cloudflared` é recriado: obtê-lo uns minutos antes de começar.
- O túnel liga ao Nginx 1, por uma entrada só dele (porta 8443, numa rede onde só estão o `nginx` e o
  `cloudflared`). Só essa entrada aceita o IP do visitante que a Cloudflare envia; nas portas 8080 e 8081
  um cabeçalho `CF-Connecting-IP` é ignorado, para ninguém fugir ao limite de logins inventando IPs.
  Matar o `nginx` corta o link público (o Nginx 2 continua em `localhost:8081`).
- As portas 8080 e 8081 só abrem no próprio computador. Para as abrir na rede local: `NGINX_BIND=0.0.0.0` no `.env`.
- Enquanto o túnel estiver ligado, qualquer pessoa com o link entra no site com as contas de teste.
  Desligar no fim: `docker compose --profile publico stop cloudflared`.
- Se a rede da sala bloquear o túnel, usar o hotspot do telemóvel.

---

## Testes de falha

| Cenário | Provocar | O que acontece | Recuperar |
|---|---|---|---|
| Falha de um servidor da API | `docker compose kill api1` | O Nginx deteta a falha e passa os pedidos para a `api2`; se era a líder, a `api2` assume o fecho de leilões. | `docker compose start api1` |
| Falha de uma réplica da BD | `docker compose kill pg-replica2` | As escritas continuam: a outra réplica confirma cada lance. | `docker compose start pg-replica2` (volta a sincronizar sozinha) |
| Falha do principal da BD | `docker compose kill pg-primary` | Em ~10-20 s uma réplica é promovida a principal (timeline sobe) e as APIs passam a usá-la. Durante esse tempo os lances são recusados (modo só de leitura). | `docker compose start pg-primary` (volta como réplica) |
| Falha de um Nginx | `docker compose kill nginx` | O site deixa de abrir em https://localhost:8080 e continua em https://localhost:8081 (é preciso iniciar sessão de novo nessa porta). | `docker compose start nginx` |
| Falha dos workers | `docker compose kill worker1 worker2` | Os lances continuam; os eventos ficam na fila `notifications` até os workers voltarem. | `docker compose start worker1 worker2` |
| Falha de um nó do RabbitMQ | `docker compose kill rabbitmq1` | Nada para: as filas quorum continuam nos outros 2 nós e quem estava ligado ao `rabbitmq1` liga a outro nó em ~0,3 s. | `docker compose start rabbitmq1` (volta a entrar no cluster) |
| Falha do RabbitMQ inteiro | `docker compose kill rabbitmq1 rabbitmq2 rabbitmq3` | Os lances continuam; os eventos ficam guardados no outbox (PostgreSQL) e são publicados por ordem quando o cluster volta. O tempo real fica só para os clientes da própria API (os outros apanham no polling). | `docker compose start rabbitmq1 rabbitmq2 rabbitmq3` |
| Falha de uma instância da IA | `docker stop nextbid-ia-ia-fraude-1` | A outra instância continua a analisar os lances e o painel continua a abrir. | `docker start nextbid-ia-ia-fraude-1` |
| Falha da IA inteira | na pasta do NextBid-IA: `docker compose kill` | O site não é afetado; os lances esperam na fila `ia-fraude` e o painel mostra "sem resposta". | `docker compose start` (a IA analisa os lances que ficaram na fila) |

Para ver as decisões do failover da base de dados:

```bash
docker compose logs pg-primary pg-replica1 pg-replica2 | grep failover
```

Testes automáticos e de carga (com o sistema a correr):

```bash
docker compose exec -T api1 node scripts/smoke-test.js https://nginx
docker compose exec -T api1 node scripts/stress-bids.js https://nginx 8 300 20
docker compose exec -T api1 node scripts/bench-hot-auction.js https://nginx 20 1500 40 50   # leilão muito disputado
```

---

## Estrutura do repositório

| Pasta | Conteúdo |
|---|---|
| `compose.yaml` | Definição de todos os serviços |
| `arrancar.sh`, `testar.sh` | Instalar/atualizar e verificar o sistema |
| `frontend/` | Site (HTML, CSS, JavaScript), incluindo a página `/estado` |
| `backend/` | API e workers em Node.js (Express, Socket.IO, RabbitMQ): o mesmo código e a mesma imagem, com arranques diferentes (`src/server.js` e `src/worker.js`) |
| `infra/postgres/` | Arranque dos nós, esquema, dados de teste, migrações (incluindo o utilizador da IA), vigia de failover (`watchdog.sh`) e failover manual (`failover.sh`) |
| `infra/nginx/` | Configuração dos Nginx (HTTPS, balanceamento pelas 2 APIs, deteção de falhas, painel da IA em `/ia/`); `certs/` é gerada no arranque |
| `infra/rabbitmq/` | Configuração do cluster RabbitMQ (formação do cluster, partições, réplicas das filas quorum) |
| `infra/seed-uploads/` | Imagens dos leilões implementadas para realizar testes  |
| `.env.example` | Modelo das passwords e componentes confidenciais |
| `Projeto_NextBid/` | Memória, relatórios e arquivo documental do projeto |
