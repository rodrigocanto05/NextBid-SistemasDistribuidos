# Segurança – NextBid (3.ª entrega)

## 1. Propriedades que queremos garantir

* **Confidencialidade:** as passwords, os segredos do 2FA e o tráfego entre o browser e o servidor não podem ser lidos por terceiros.
* **Integridade:** um lance, um saldo ou uma sessão só podem ser alterados por quem tem permissão, e um token alterado é recusado.
* **Autenticidade:** cada pedido é feito por quem diz ser. Com 2FA ativa, saber a password não chega para entrar.
* **Disponibilidade:** tratada na parte de Sistemas Distribuídos (redundância e failover). Aqui entra só o limite de tentativas de login, para um ataque de força bruta não sobrecarregar a API.

## 2. Ameaças e medidas

| Ameaça | Medida no NextBid | Onde está |
|---|---|---|
| Alguém na mesma rede lê o tráfego (ex.: Wi-Fi público) | HTTPS em todo o site, só TLS 1.2 e 1.3. Um pedido em HTTP é redirecionado para HTTPS. No link público (Cloudflare Tunnel) também há HSTS. | `infra/nginx/nextbid.conf` |
| Fuga da base de dados | Passwords guardadas com bcrypt (custo 10), que não se consegue reverter. Segredo do 2FA cifrado com AES-256-GCM, com a chave fora da base de dados. | `services/users.js`, `lib/cifra.js` |
| Força bruta nas passwords | Máximo de 5 pedidos por segundo por IP nas rotas de autenticação (`/api/auth/`), com uma folga de 10; a partir daí o Nginx responde 429. | `infra/nginx/nextbid.conf` |
| IP falsificado para fugir ao limite de logins ou sujar os registos (cabeçalho `CF-Connecting-IP` inventado) | O Nginx tem duas entradas. Nas portas 8080 e 8081 o IP é sempre o da ligação e o cabeçalho é ignorado. Só a entrada do túnel (porta 8443, que não está aberta no computador) aceita o cabeçalho, e só vindo do contentor `cloudflared`, que tem um IP fixo numa rede própria. As portas 8080 e 8081 só abrem no próprio computador (`NGINX_BIND`). | `infra/nginx/nextbid.conf`, `compose.yaml` |
| Password roubada (ex.: phishing) | 2FA com códigos TOTP de 6 dígitos. Um código já usado não volta a servir e 5 códigos errados seguidos bloqueiam a verificação durante 15 minutos. | `services/twofa.js`, `lib/totp.js` |
| Sessão roubada ou token alterado | Tokens JWT assinados (HS256), válidos 7 dias. Em cada pedido a API confirma na base de dados se o token não foi terminado. O logout revoga o token, o "terminar todas as sessões" e a mudança de password invalidam os tokens antigos. Mudar a password pede a password atual. | `lib/auth.js`, `services/tokens.js` |
| Login a meio (só com a password) usado como sessão | Com 2FA, a password dá apenas um "desafio" de 5 minutos, que não abre nenhuma rota. | `lib/auth.js`, `routes/auth.js` |
| SQL injection | Todas as consultas são parametrizadas (`$1, $2…`); o texto do utilizador nunca entra no SQL. | `services/*.js` |
| Clickjacking e páginas a "adivinhar" o tipo de ficheiro | Cabeçalhos `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff` e `Referrer-Policy`. | `infra/nginx/nextbid.conf` |
| Upload de ficheiros perigosos | Só imagens JPEG, PNG e WEBP, até 5 MB (fotos dos leilões) ou 3 MB (foto de perfil). O Nginx nunca serve `.php`, `.js` ou `.html` da pasta de uploads. | `lib/uploads.js`, `infra/nginx/nextbid.conf` |
| Alguém com o link público entra como administrador com a password dos dados de teste (`nextbid123`, que está no README) | As contas admin usam a `ADMIN_PASSWORD` do `.env`, diferente em cada instalação. No arranque, a API troca a password pública destas contas e invalida as sessões abertas com ela. A API não arranca sem uma `ADMIN_PASSWORD` com pelo menos 12 caracteres. | `services/admins.js`, `server.js` |
| Utilizador normal a usar funções de administrador | O papel é verificado no servidor em cada pedido (não basta esconder o botão). O painel da IA também só aceita administradores. | `lib/auth.js`, `NextBid-IA/servico/painel.py` |
| Texto malicioso nos nomes (XSS) no painel da IA | O painel escapa todo o texto que vem da base de dados antes de o mostrar. | `NextBid-IA/servico/painel.py` |
| Um componente comprometido | Privilégio mínimo: a API usa um utilizador da base de dados que só lê e escreve dados (não cria nem apaga tabelas); a IA usa outro que só lê as colunas de que precisa. A consola do RabbitMQ só abre no próprio computador e a base de dados não tem portas abertas para fora do Docker. | `infra/postgres/init/03_grants.sh`, migração `003` |
| Vulnerabilidades conhecidas nas imagens Docker | Versões suportadas (Nginx 1.30, Node 24, Alpine 3.25, cloudflared 2026.12.0). Nginx, PostgreSQL, RabbitMQ e API são construídos sobre a imagem oficial com `apk upgrade`, e o `musl` e o `busybox` vêm do Alpine estável mais recente (as imagens oficiais ainda usam um Alpine sem essas correções). A API sai sem npm, npx, corepack e yarn, que não usa. O PostgreSQL troca o `gosu` (em Go) pelo `su-exec` (em C) e é achatado numa só camada, para o `gosu` antigo não ficar dentro da imagem. O `arrancar.sh` reconstrói com `--pull`. | `backend/Dockerfile`, `infra/*/Dockerfile`, `compose.yaml`, `arrancar.sh` |
| Pedido de lance repetido | Cada lance leva uma `Idempotency-Key`; repetir o pedido não cria outro lance. | `services/bids.js` |
| Passwords e chaves no GitHub | Ficam no `.env`, que não vai para o repositório. No GitHub só está o `.env.example`, com valores `muda-…` que a API recusa (`JWT_SECRET`, `DATA_ENC_KEY`, `ADMIN_PASSWORD`) e que o `arrancar.sh` troca por valores aleatórios. | `.gitignore`, `config.js`, `lib/cifra.js`, `services/admins.js`, `arrancar.sh` |
| Instalação antiga a arrancar com segredos de exemplo, ou com passwords na BD diferentes das do `.env` | O `arrancar.sh` gera os segredos em falta, acerta as passwords guardadas no PostgreSQL e no RabbitMQ com as do `.env` e aplica as migrações em falta. O `docker compose` recusa arrancar sem `IA_DB_PASSWORD` (antes usava um valor de exemplo sem avisar). | `arrancar.sh`, `infra/postgres/sincronizar-passwords.sh`, `compose.yaml` |
| Chave da cifra que ficou publicada (o `.env.example` trouxe uma `DATA_ENC_KEY` verdadeira até ao commit `fb0471d`, e o histórico do Git não se apaga) | A API recusa essa chave. No arranque, a 2FA cujo segredo foi cifrado com ela é desativada e o utilizador recebe um aviso para a configurar de novo. | `lib/cifra.js`, `services/twofa.js` |

## 3. Que dados ciframos

* **Passwords:** não são cifradas, são transformadas com **bcrypt**. A diferença é que uma cifra pode ser desfeita com a chave e um hash não. Para o login só precisamos de comparar, por isso o hash é a opção mais segura.
* **Segredo do 2FA:** é **cifrado** com AES-256-GCM, porque a API precisa do valor original para calcular os códigos. A chave (`DATA_ENC_KEY`) está no `.env`, só as duas APIs a recebem, e nunca é gravada na base de dados. O que fica na coluna `usr_2fa_secret` é `v1:` seguido do texto cifrado. O GCM também deteta alterações: se alguém copiar o valor cifrado de um utilizador para outro, a verificação falha (o id do utilizador entra na autenticação da cifra).
* **Tráfego:** cifrado pelo HTTPS.
* **Não ciframos** os emails, os nomes, os saldos nem os lances. São usados em consultas e listagens, e cifrá-los complicava muito o sistema. Ficam protegidos pelas permissões da base de dados (só a API os lê e a IA não vê os emails nem os saldos) e por a base de dados não estar acessível de fora.

## 4. Testes feitos

| Teste | Resultado |
|---|---|
| Ver a coluna das passwords na base de dados | Só aparecem hashes `$2a$10$…` |
| Ver a coluna do segredo 2FA na base de dados | Só aparece `v1:` + texto cifrado |
| Copiar o segredo cifrado de um utilizador para outro e tentar o login | Recusado ("Não foi possível verificar o código") |
| Utilizador com 2FA: login só com a password | Recebe um desafio, não uma sessão; com o código da app entra |
| 20 tentativas de login seguidas com a password errada | As primeiras 11 dão 401; a partir daí 429 (bloqueado pelo Nginx) |
| Usar um token depois do logout | "Token inválido." |
| Token com a assinatura alterada | "Token inválido." |
| Utilizador normal numa rota de administrador | 403, "Apenas administradores." |
| Login de um administrador dos dados de teste com `nextbid123` | 401; entra com a `ADMIN_PASSWORD` do `.env` |
| 30 logins seguidos na porta 8080, cada um com um `CF-Connecting-IP` inventado diferente | Antes: nenhum 429 e o IP inventado aparecia nos registos. Agora: 429 como sem o cabeçalho, e o registo mostra o IP da ligação |
| Pedido em `localhost` com um `CF-Connecting-IP` inventado | Antes: o browser recebia HSTS de um ano para `localhost`. Agora: sem HSTS |
| Docker Scout às imagens em uso (críticas / altas) | Antes: Nginx 34/101, PostgreSQL 5/52, cloudflared 11/39, RabbitMQ 1/10, API 1/32, Alpine 1/1. Depois: 0/0 em todas, exceto o cloudflared 0/1, que é um falso positivo (ver limitações) |
| Arrancar a API com a `DATA_ENC_KEY` de exemplo ou com a chave que esteve publicada | A API não arranca e explica como gerar uma chave |
| Conta com a 2FA cifrada pela chave publicada, ao arrancar com uma chave nova | 2FA desativada, aviso nas notificações; o login volta a pedir só a password até a 2FA ser ativada de novo |
| Login com `' or '1'='1` no email e na password | "Credenciais inválidas." |
| Pedir `.php` e `.js` na pasta de uploads | 403 |
| Abrir o site em HTTP | Redirecionado para HTTPS (301) |
| Ligar com TLS 1.1 | Ligação recusada |
| Utilizador da aplicação a criar uma tabela | `permission denied for schema public` |
| Utilizador da IA a ler as passwords | `permission denied for table users` |

## 5. Limitações

* O certificado em `localhost` é autoassinado: o browser mostra um aviso até se confiar nele. No link público o certificado é o da Cloudflare.
* O token fica no `localStorage` do browser. Se houvesse uma falha de XSS no site, o token podia ser lido. Um cookie `HttpOnly` evitava isso, mas obrigava a mudar a autenticação toda.
* A chave da cifra está no `.env`. Num servidor real devia estar num gestor de segredos e ser trocada de vez em quando. Trocá-la obriga quem tem 2FA a configurá-la outra vez (não há rotação com duas chaves).
* Os emails e os saldos não estão cifrados na base de dados (ver secção 3).
* Docker Scout: o cloudflared 2026.12.0 aparece com 1 alta (CVE-2020-24356, "afeta versões < 2020.8.1"). É um falso positivo: o Scout lê a versão do módulo Go como `0.0.0-…` e não como 2026.12.0. Ficam ainda 1 baixa no PostgreSQL e no Nginx (`libxml2`, CVE-2025-8732) e nenhuma correção publicada pelo Alpine.
* As linhas que vão buscar o `musl` e o `busybox` ao Alpine estável mais recente misturam versões do Alpine dentro da mesma imagem. Funciona (o `musl` mantém a compatibilidade e o `testar.sh` passa todo), mas deixa de ser preciso quando as imagens oficiais mudarem de versão do Alpine, e nessa altura não altera nada.
