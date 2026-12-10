# NextBid – Plataforma Distribuída de Leilões On-line

**Relatório do Projeto · 3.ª entrega (final)**

Licenciatura em Engenharia Informática · 2026-2027 · 5.º semestre
IADE – Faculdade de Design, Tecnologia e Comunicação · Universidade Europeia

**Unidades curriculares:** Projeto de Desenvolvimento de Software · Engenharia de Software · Segurança Informática · Sistemas Distribuídos · Inteligência Artificial

**Data de entrega:** 20 de dezembro de 2026 (apresentação a 18 de dezembro)

---

## Identificação

| Estudante | Número | Curso | Ano | Contacto |
|---|---|---|---|---|
| Martim de Oliveira Alves Fonseca | 20241218 | Licenciatura em Engenharia Informática | 3.º | 20241218@iade.pt |
| Marco Estrela Fonseca | 20241582 | Licenciatura em Engenharia Informática | 3.º | 20241582@iade.pt |
| Rodrigo Alexandre Lebre do Canto | 20241084 | Licenciatura em Engenharia Informática | 3.º | 20241084@iade.pt |
| Rodrigo Toscano Daibert | 20241750 | Licenciatura em Engenharia Informática | 3.º | 20241750@iade.pt |

**Docentes:** Rui Pascoal e Miguel Boavida (Projeto de Desenvolvimento de Software), Rui Ramos (Engenharia de Software), Sérgio Nunes e Pedro Brandão (Segurança Informática), Pedro Rosa (Sistemas Distribuídos), Samuel Gomes (Inteligência Artificial).

**Repositórios:**
* Sistema distribuído: https://github.com/rodrigocanto05/NextBid-SistemasDistribuidos
* Inteligência Artificial: https://github.com/rodrigocanto05/NextBid-IA

---

## Resumo

O NextBid é uma plataforma web de leilões on-line. No semestre anterior corria num único servidor PHP, com uma única base de dados MySQL: se algum deles falhasse, o site inteiro parava. Ao longo deste semestre transformámo-lo num sistema distribuído e tolerante a faltas. A 1.ª entrega definiu a arquitetura e o modelo de faltas, a 2.ª pôs o protótipo distribuído a funcionar e esta 3.ª entrega fecha o projeto:

- **2 Nginx** (portas 8080 e 8081), agora em **HTTPS**, que servem o site e repartem os pedidos pelas duas APIs;
- **2 APIs** Node.js sem estado; se uma cair, a outra atende tudo;
- **base de dados PostgreSQL com 3 nós** (1 principal e 2 réplicas síncronas) e **failover automático**;
- **cluster RabbitMQ de 3 nós**, com filas replicadas, que leva os eventos dos lances aos workers e à IA e o tempo real de uma API para a outra (o Redis da 2.ª entrega foi removido);
- **2 workers** para os efeitos de cada lance (avisos, pontos de experiência e chat), com o padrão *transactional outbox*;
- **serviço de Inteligência Artificial** em Python, com 2 instâncias, que deteta lances suspeitos com um **Isolation Forest** e mostra os alertas num painel para administradores;
- **autenticação de dois fatores** (TOTP), com o segredo cifrado na base de dados;
- uma página **/estado**, que mostra o estado de todos os componentes em tempo real.

Testámos a falha de cada componente: APIs, réplicas e principal da base de dados, Nginx, workers, nós do RabbitMQ e instâncias da IA. Em todos os casos o site continuou disponível (na falha do principal da base de dados, só para leitura durante 10 a 20 s) e nenhum lance confirmado se perdeu. Num teste de carga, o sistema processou 1500 lances num só leilão em 2,3 s, sem erros.

| 14 | 7 | 0 | ~1 s |
|---|---|---|---|
| contentores Docker (12 do NextBid e 2 da IA) | cenários de falha testados | lances confirmados perdidos | mudança de API quando uma cai |

---

## O que mudou desde a 2.ª entrega

| Tema | 2.ª entrega | 3.ª entrega | Motivo |
|---|---|---|---|
| RabbitMQ | 1 nó, com outbox na base de dados | Cluster de 3 nós, filas quorum replicadas nos 3 | Pedido dos docentes na apresentação da 2.ª entrega. A falha de um nó deixou de atrasar os avisos. |
| Tempo real entre as APIs | Redis | RabbitMQ (exchange `nextbid.realtime`) | Também pedido pelos docentes. O Redis era o único componente com uma só instância; agora o tempo real aproveita o cluster. |
| Repartição dos pedidos | Afinidade por cookie (cada browser no mesmo servidor) | Os pedidos vão à vez para cada API (round-robin) | As duas APIs passam a dividir a carga de verdade; a afinidade só servia para a demonstração. |
| HTTPS | Não | HTTPS em todo o site (TLS 1.2 e 1.3), certificado gerado no primeiro arranque | Previsto para a 3.ª entrega. |
| Autenticação | Password (bcrypt) e JWT | Mais 2FA com TOTP; segredo do 2FA cifrado com AES-256-GCM; mudar a password pede a atual | Previsto para a 3.ª entrega. |
| Contas de administrador | Password dos dados de teste | Password própria em cada instalação (`ADMIN_PASSWORD` do `.env`) | A password dos dados de teste está no README, e o site pode ser aberto por um link público. |
| Inteligência Artificial | Planeada | Serviço `ia-fraude` (2 instâncias), modelo Isolation Forest e painel `/ia/` | Previsto para a 3.ª entrega. |
| Instalação | `docker compose up` e passos à mão | `bash arrancar.sh` instala, atualiza e gera os segredos; `bash testar.sh` verifica tudo | Qualquer elemento da equipa consegue pôr o sistema a correr no seu computador. |
| Organização do código | API em `infra/api/` | API em `backend/`, `compose.yaml` na raiz | Separar o código da aplicação da configuração da infraestrutura. |

---

## 1. Arquitetura distribuída

![Figura 1 – Arquitetura do NextBid](../02_Imagens/img_01.jpg)

*Figura 1 – Arquitetura final do NextBid.*

| Camada | Função | Tecnologia | Redundância |
|---|---|---|---|
| Entrada | Serve o frontend em HTTPS e reparte os pedidos pelas APIs. Deteção passiva de falhas: um erro tira a API durante 10 s. | Nginx 1.30 | 2 (portas 8080 e 8081) |
| Frontend | Site de leilões; lances, chat e notificações em tempo real. | HTML, CSS, JavaScript, Socket.IO | Servido pelos 2 Nginx |
| APIs | Login (JWT e 2FA), leilões, lances e Socket.IO. Uma das APIs é a líder (bloqueio na base de dados): fecha os leilões e publica os eventos. | Node.js 24, Express | 2, sem estado; se a líder cair, a outra assume |
| Mensagens | Eventos dos lances (fila `notifications`), tempo real entre as APIs (`nextbid.realtime`) e fila da IA (`ia-fraude`). | RabbitMQ 4.1 | Cluster de 3 nós, filas quorum |
| Workers | Avisos, pontos de experiência e mensagens no chat a partir dos eventos. | Node.js | 2, consomem a mesma fila |
| Inteligência Artificial | Classifica cada lance e guarda os suspeitos no esquema `ia` da base de dados. | Python, scikit-learn, Flask | 2, consomem a mesma fila |
| Dados | Utilizadores, leilões, lances, saldos, chat, eventos e alertas da IA. | PostgreSQL 17 | 3 nós, replicação síncrona, failover automático |

Todos os componentes correm em contentores Docker. O `compose.yaml` descreve o NextBid; a IA tem o seu próprio `docker-compose.yml` no repositório NextBid-IA e liga-se às redes do NextBid.

### Decisões principais

| Decisão | Porquê |
|---|---|
| Lance síncrono e atómico; efeitos assíncronos | O licitador precisa de saber logo se o lance foi aceite, e os lances do mesmo leilão têm de ser aplicados por ordem. O bloqueio da linha do leilão (`FOR NO KEY UPDATE`) põe-nos em fila sem bloquear os outros leilões. Os avisos, os pontos, o chat e a análise da IA saem da transação. |
| Transactional outbox | O evento é gravado na mesma transação do lance e publicado depois pela API líder. Não há eventos de lances que não existem, nem lances sem evento, mesmo com o RabbitMQ inteiro em baixo. |
| Replicação síncrona `ANY 1` | O `COMMIT` só é confirmado depois de pelo menos uma réplica ter o lance. A promoção de uma réplica não perde lances confirmados e a falha de uma réplica não bloqueia as escritas. |
| Failover com um vigia em cada nó | Sem principal durante cerca de 10 s, as réplicas promovem a que recebeu mais dados. Todas aplicam a mesma regra, por isso não é preciso um gestor central que pudesse ele próprio falhar. |
| Cluster RabbitMQ com filas quorum | Uma mensagem só é aceite quando está guardada em 2 dos 3 nós. A falha de um nó não perde mensagens; as APIs, os workers e a IA conhecem os 3 nós e ligam-se a outro. |
| Tempo real pelo RabbitMQ | Cada API tem uma fila própria ligada à exchange `nextbid.realtime` e entrega aos seus browsers os eventos que a outra API publica. Assim, um lance tratado pela api1 aparece num browser ligado à api2. |
| Consumidores idempotentes | O RabbitMQ entrega cada mensagem pelo menos uma vez. Os workers registam os eventos já tratados (`processed_event`) e a IA os lances já analisados, por isso uma repetição só tem efeito uma vez. |
| IA fora do caminho do lance | A IA recebe uma cópia de cada evento numa fila própria. Se estiver em baixo, os lances continuam e esperam na fila; o NextBid funciona igual com ou sem a IA. |

---

## 2. Fluxo de um lance

![Figura 2 – Diagrama de sequência de um lance](../02_Imagens/img_04.jpg)

*Figura 2 – Diagrama de sequência de um lance (UML).*

1. O browser envia o lance com o token JWT, por HTTPS. O Nginx encaminha-o para uma das APIs, à vez.
2. Numa transação, a API bloqueia o leilão, valida o valor e o saldo, grava o lance, devolve o valor ao licitador anterior e grava o evento `bid.placed` no outbox.
3. O `COMMIT` espera que uma réplica confirme. O licitador recebe "Licitação aceite!". A API envia o lance aos seus browsers e publica-o na exchange `nextbid.realtime`, de onde a outra API o entrega aos seus.
4. Depois, a API líder publica o evento no RabbitMQ. O RabbitMQ entrega uma cópia à fila dos workers (avisos, XP e chat) e outra à fila da IA, que classifica o lance.

A versão detalhada do diagrama está em `04_Documentacao_Tecnica/diagramas/05_sequencia_lance_detalhada.svg`.

---

## 3. Engenharia de Software

Atores: Visitante, Utilizador registado, Licitador, Vendedor, Administrador e o Relógio (tarefa automática que fecha os leilões).

![Figura 3 – Diagrama de casos de uso](../02_Imagens/img_02.jpg)

*Figura 3 – Diagrama de casos de uso (UML).*

| ID | Requisito | Estado | Implementação e verificação |
|---|---|---|---|
| RF1 | Autenticação de dois fatores (TOTP) | Feito | Ativação no perfil com código QR; login em 2 passos; segredo cifrado na base de dados. Testado com o Google Authenticator. |
| RF2 | Atualização instantânea do valor e do temporizador | Feito | Socket.IO, com o RabbitMQ a levar os eventos de uma API para a outra. |
| RF3 | Deteção de lances anómalos (IA) | Feito | Serviço `ia-fraude` com Isolation Forest e painel para administradores (secção 6). |
| RF4 | Estimativa do preço final (IA) | Não feito | Demos prioridade à deteção de fraude, que tem mais impacto na confiança na plataforma. |
| Extra | Bots *snipers* (Minimax com poda Alfa-Beta) | Não feito | Ficou fora do âmbito final, pela mesma razão. |
| RNF1 | Alta disponibilidade: 1 falha por camada | Feito | Testado com `docker compose kill` em todas as camadas (secção 5). |
| RNF2 | Nenhum lance confirmado se perde; ordem por leilão | Feito | Replicação síncrona e bloqueio por leilão. Verificado nos testes de falha da base de dados. |
| RNF3 | Comunicações cifradas, JWT e 2FA | Feito | HTTPS entre o browser e os Nginx, JWT e 2FA. O tráfego dentro da rede Docker não é cifrado (secção 7). |

![Figura 4 – Estrutura da base de dados](../02_Imagens/img_03.jpg)

*Figura 4 – Estrutura da base de dados.*

Nesta entrega a base de dados ganhou as colunas da 2FA na tabela `users` (migração `002`) e o esquema `ia`, com as tabelas `lances_analisados` e `alertas`, que só o utilizador da IA pode escrever (migração `003`).

---

## 4. Modelo de faltas

**Garantia:** com no máximo uma falha de cada vez em cada grupo, o NextBid continua disponível e nenhum lance confirmado se perde. Os efeitos assíncronos (avisos, chat e análise da IA) podem atrasar-se, mas acabam por acontecer, uma única vez.

**Componentes que podem falhar:** Nginx (2), APIs (2), workers (2), nós PostgreSQL (3), nós RabbitMQ (3), instâncias da IA (2) e a comunicação entre eles.

**Tipos de falha considerados:** paragem de um contentor (*crash-stop*) ou perda de comunicação com ele. Ficam fora do âmbito as falhas bizantinas e a perda da máquina anfitriã, porque todos os contentores correm no mesmo computador.

**Falhas simultâneas suportadas:** uma em cada grupo. Com dois nós da base de dados em baixo, o que resta deixa de aceitar escritas (preferimos parar as escritas a aceitar lances que se poderiam perder). Com dois nós do RabbitMQ em baixo, as filas param, mas os lances continuam: os eventos ficam no outbox até o cluster voltar a ter 2 nós.

| Componente | Como se deteta a falha | Como o sistema recupera | Perda de dados |
|---|---|---|---|
| Nginx | O browser não obtém resposta nessa porta | O utilizador usa o outro Nginx; é preciso iniciar sessão de novo, porque o browser guarda a sessão por endereço | Nenhuma |
| API | O Nginx recebe erro ou tempo esgotado (2 s) | Os pedidos vão para a outra API; se era a líder, a outra fica com o bloqueio e assume o fecho dos leilões e a publicação dos eventos | Nenhuma |
| Principal da BD | Vigia: 5 verificações falhadas de 2 s (~10 s) | Promove a réplica mais adiantada; as APIs encontram o novo principal sozinhas; durante 10 a 20 s só leitura | Nenhuma (replicação síncrona) |
| Réplica da BD | O principal deixa de a ver | A outra réplica continua a confirmar as escritas | Nenhuma |
| Nó do RabbitMQ | Ligação perdida ou sem heartbeat (10 s) | Quem estava ligado passa para outro nó; as filas continuam com 2 cópias | Nenhuma |
| RabbitMQ inteiro | Ligações perdidas em todos os nós | Os lances continuam; os eventos ficam no outbox e são publicados por ordem quando o cluster volta | Nenhuma |
| Worker | O RabbitMQ deteta a ligação perdida | As mensagens por confirmar vão para o outro worker | Nenhuma (consumidores idempotentes) |
| Instância da IA | O RabbitMQ deteta a ligação perdida | A outra instância continua; com as duas em baixo, os lances esperam na fila `ia-fraude` | Nenhuma |

O modelo completo, com os oito pontos pedidos para cada componente, está em `04_Documentacao_Tecnica/modelo_de_faltas.md`.

---

## 5. Demonstração de tolerância a faltas

A página **/estado** mostra em tempo real os dois Nginx, as APIs (estado, líder, principal em uso), os nós PostgreSQL (papel, timeline, atraso), os 3 nós do RabbitMQ, as filas, os workers e o outbox. Os cenários foram executados com o sistema a funcionar, com `docker compose kill`. As capturas estão em `06_Dados_Investigacao/testes_de_falha/`.

### Cenários 01 a 04 (testados na 2.ª entrega)

| Cenário | Falha | Resultado |
|---|---|---|
| 01 | Uma API (`api1`) | O Nginx passou os pedidos para a outra em cerca de 1 s; o utilizador manteve a sessão e os lances feitos antes e depois aparecem os dois no histórico. |
| 02 | Uma réplica da BD | Nenhum impacto; ao voltar, a réplica recuperou tudo o que foi escrito (atraso 0 B). |
| 03 | Principal da BD | A `pg-replica1` foi promovida (timeline 1 → 2); 10 a 20 s só de leitura; nenhum lance perdido; o antigo principal voltou como réplica. |
| 04 | Um Nginx (porta 8080) | O site continuou na porta 8081; foi preciso iniciar sessão de novo. |

![Cenário 03 – decisões dos vigias](../06_Dados_Investigacao/testes_de_falha/cenario03_principal_bd/cenario03_principal_bd_6_logs.png)

*Figura 5 – Registo das decisões automáticas dos três vigias durante o failover.*

### Cenário 05 – Falha dos dois workers

| | |
|---|---|
| 1. Componente que falha | `worker1` e `worker2` |
| 2. Deteção | A fila `notifications` fica sem consumidores; o /estado mostra as mensagens à espera a subir |
| 3. Mecanismo que mantém o serviço | O lance não depende dos workers; os eventos ficam guardados na fila quorum |
| 4. Impacto nos utilizadores | Os 3 lances feitos durante a falha foram aceites de imediato; os avisos, o XP e as mensagens no chat ficaram à espera na fila (3 mensagens) |
| 5. Perda de dados | Nenhuma |
| 6. Recuperação | `docker compose start worker1 worker2` |
| 7. Reposição da redundância | Os workers ligaram-se à fila e trataram as 3 mensagens em cerca de 50 ms; a fila voltou a 0 |

![Cenário 05 – lances aceites com os workers em baixo](../06_Dados_Investigacao/testes_de_falha/cenario05_workers/cenario05_workers_3_durante.png)

*Figura 6 – Com os dois workers em baixo, os 3 lances ficam à espera na fila notifications, sem consumidores.*

### Cenário 06a – Falha de um nó do RabbitMQ

| | |
|---|---|
| 1. Componente que falha | `rabbitmq1` |
| 2. Deteção | As ligações ao `rabbitmq1` caem (`ECONNRESET`) na `api1` e no `worker1` |
| 3. Mecanismo que mantém o serviço | A `api1` e o `worker1` ligam-se ao `rabbitmq2`; as filas quorum continuam com 2 das 3 cópias |
| 4. Impacto nos utilizadores | Nenhum: a `api1` passou do `rabbitmq1` para o `rabbitmq2` (ligação perdida às 13:34:29,608 e refeita às 13:34:29,864, ou seja, 256 ms); os 3 lances feitos a seguir foram aceites e apareceram no chat em tempo real |
| 5. Perda de dados | Nenhuma mensagem confirmada |
| 6. Recuperação | `docker compose start rabbitmq1` |
| 7. Reposição da redundância | O nó voltou ao cluster e as filas voltaram a ter 3 cópias |

![Cenário 06a – um nó do RabbitMQ em baixo](../06_Dados_Investigacao/testes_de_falha/cenario06_rabbitmq/cenario06_rabbitmq_2_um_no.png)

*Figura 7 – Com o rabbitmq1 em baixo, a api1 passou a usar o rabbitmq2 e o site continuou a funcionar.*

### Cenário 06b – Falha do RabbitMQ inteiro

| | |
|---|---|
| 1. Componente que falha | `rabbitmq1`, `rabbitmq2` e `rabbitmq3` |
| 2. Deteção | As APIs, os workers e a IA perdem a ligação; o /estado mostra o outbox a subir |
| 3. Mecanismo que mantém o serviço | O evento de cada lance fica no outbox, gravado na mesma transação do lance |
| 4. Impacto nos utilizadores | Os 3 lances foram aceites e ficaram 3 eventos por publicar no outbox. Enquanto o cluster esteve em baixo, o tempo real só funcionou dentro de cada API ("só local" no /estado) e os avisos e o chat atrasaram-se |
| 5. Perda de dados | Nenhuma |
| 6. Recuperação | `docker compose start rabbitmq1 rabbitmq2 rabbitmq3` |
| 7. Reposição da redundância | As APIs e os workers voltaram a ligar-se sozinhos assim que o cluster arrancou (as APIs estiveram 73 s sem RabbitMQ, o tempo que o cluster esteve em baixo); a API líder publicou os 3 eventos do outbox, por ordem, e o outbox voltou a 0 |

![Cenário 06b – RabbitMQ inteiro em baixo](../06_Dados_Investigacao/testes_de_falha/cenario06_rabbitmq/cenario06_rabbitmq_5_cluster_em_baixo.png)

*Figura 8 – Com os 3 nós em baixo, os lances continuam a ser aceites e os eventos ficam guardados no outbox.*

### Cenário 07a – Falha de uma instância da IA

| | |
|---|---|
| 1. Componente que falha | `nextbid-ia-ia-fraude-1` |
| 2. Deteção | O RabbitMQ deteta a ligação perdida e entrega à outra instância as mensagens por confirmar |
| 3. Mecanismo que mantém o serviço | A outra instância consome a mesma fila; os resultados estão no PostgreSQL, por isso o painel continua a abrir |
| 4. Impacto nos utilizadores | Nenhum. A rajada de 6 lances feita durante a falha (lances #90 a #95) foi analisada pela `ia-fraude-2` à medida que chegava, um lance a cada 3 s, e ficou toda marcada no painel |
| 5. Perda de dados | Nenhuma |
| 6. Recuperação | `docker start nextbid-ia-ia-fraude-1` |
| 7. Reposição da redundância | As duas instâncias voltaram a repartir os lances |

![Cenário 07a – rajada detetada com uma instância da IA](../06_Dados_Investigacao/testes_de_falha/cenario07_ia/cenario07_ia_2_rajada_com_uma_instancia.png)

*Figura 9 – Com a ia-fraude-1 em baixo, a rajada (lances #90 a #95) foi detetada pela outra instância.*

### Cenário 07b – Falha da IA inteira

| | |
|---|---|
| 1. Componente que falha | As duas instâncias da IA |
| 2. Deteção | A fila `ia-fraude` fica sem consumidores e as mensagens à espera sobem |
| 3. Mecanismo que mantém o serviço | O NextBid não depende da IA; os lances ficam na fila quorum `ia-fraude` |
| 4. Impacto nos utilizadores | Nenhum no site; os lances foram aceites e esperaram na fila `ia-fraude`. O painel da IA mostra "sem resposta" enquanto a IA estiver em baixo |
| 5. Perda de dados | Nenhuma |
| 6. Recuperação | `docker compose start` na pasta da IA |
| 7. Reposição da redundância | As duas instâncias voltaram a consumir às 13:41:16,31 e analisaram os 6 lances que estavam na fila (#96 a #101) em menos de 100 ms; o painel passou de 34 para 40 lances analisados |

![Cenário 07b – IA em baixo](../06_Dados_Investigacao/testes_de_falha/cenario07_ia/cenario07_ia_3_ia_em_baixo.png)

*Figura 10 – Com a IA toda em baixo, o painel mostra "sem resposta"; os lances continuam a ser aceites e esperam na fila ia-fraude.*

### Testes automáticos e de carga

- **`testar.sh`:** verifica os contentores, os dois Nginx em HTTPS, a repartição pelas duas APIs, o cluster RabbitMQ (3 nós e filas com 3 cópias), a segurança e corre o teste completo da aplicação (registo, leilões, lances, fotos, chat, notificações).
- **Leilão muito disputado (`bench-hot-auction.js`):** 20 licitadores fazem 1500 lances no mesmo leilão, 40 de cada vez, com 50 utilizadores a seguir o leilão. Resultado:

| Medida | Valor |
|---|---|
| Lances processados | 1500 em 2,32 s (647 por segundo), 0 erros |
| Aceites / recusados por valor | 429 / 1071 |
| Latência (todos os pedidos) | p50 55 ms, p95 104 ms, p99 131 ms |
| Latência (lances aceites) | p50 51 ms, p95 95 ms |
| Avisos e chat | todos visíveis 264 ms depois do último lance |
| Verificações | 449 lances na BD e 449 mensagens no chat (contando os 20 de aquecimento), lances sempre a subir, dinheiro conservado |

Os 1071 recusados são o comportamento esperado: com 40 lances do mesmo valor a chegar ao mesmo tempo, o bloqueio do leilão põe-nos em fila e só o primeiro é válido; os outros já ficam abaixo do novo mínimo. Nenhum evento se perdeu nem foi duplicado.

![Teste de carga](../06_Dados_Investigacao/testes_de_falha/stress_test_resultado.png)

---

## 6. Inteligência Artificial

A componente de IA deteta lances fraudulentos de forma automática. Está descrita em detalhe no relatório de Inteligência Artificial; aqui fica o resumo e a forma como se integra no sistema distribuído.

**Problema:** para cada lance, decidir se é normal ou suspeito, no momento em que chega e só com a informação que existe nesse momento. Os tipos de fraude considerados são o *shill bidding* (contas ligadas ao vendedor a fazer subir o preço), as rajadas de lances feitas por bots e os saltos de preço feitos por contas novas.

**Modelo:** Isolation Forest (scikit-learn), um algoritmo não supervisionado, porque o NextBid não tem fraudes identificadas para treinar um modelo supervisionado. Cada lance é descrito por cinco valores: tempo desde o lance anterior do mesmo utilizador no leilão, subida do preço em percentagem, número de lances do utilizador no leilão, número de outros leilões do mesmo vendedor em que já licitou e idade da conta. O modelo foi treinado com 4041 lances sintéticos (11,2% de fraude), divididos por data em 70% para treino e 30% para teste.

| Métrica (lances de teste) | Resultado |
|---|---|
| Precisão | 55,3% (60,2% com a regra das rajadas) |
| Recall | 79,7% (97,2% com a regra das rajadas) |
| ROC-AUC | 0,887 |
| Falsos alarmes nos 61 lances reais dos dados de teste do NextBid | 0 |

A "regra das rajadas" resolve o único tipo de fraude que o modelo apanhava mal: o primeiro lance de um bot é igual a um lance normal. Quando um lance é marcado por estar a menos de um minuto do anterior do mesmo utilizador, os lances dessa conta no mesmo leilão no último minuto também passam a alerta.

**Integração:** o serviço `ia-fraude` corre em 2 instâncias, que consomem a fila `ia-fraude` do cluster RabbitMQ (uma cópia de cada evento `bid.placed`). Cada lance é classificado em cerca de 20 ms e o alerta aparece no painel cerca de 150 ms depois do lance. Os resultados ficam no esquema `ia` do PostgreSQL, por isso são replicados e qualquer instância serve o painel. O painel abre-se pelos Nginx em `https://localhost:8080/ia/`, só para administradores, que confirmam cada alerta como fraude ou falso alarme; nos testes, a precisão revista pelos administradores foi de 96%.

![Painel da IA](../06_Dados_Investigacao/testes_de_falha/cenario07_ia/cenario07_ia_4_depois.png)

*Figura 11 – Painel da IA em /ia/, depois de a IA voltar: a rajada feita com a IA em baixo (lances #96 a #101) já aparece nos alertas, cada um com a pontuação, o motivo e os botões de revisão.*

---

## 7. Segurança Informática

**Propriedades que o sistema garante:** confidencialidade (passwords, segredos do 2FA e tráfego entre o browser e o servidor), integridade (lances, saldos e sessões só mudam com permissão), autenticidade (com 2FA, saber a password não chega) e disponibilidade (secções 4 e 5, e limite de tentativas de login).

| Ameaça | Medida |
|---|---|
| Alguém na mesma rede lê o tráfego | HTTPS em todo o site, só TLS 1.2 e 1.3; HTTP redirecionado para HTTPS; HSTS no link público |
| Fuga da base de dados | Passwords com bcrypt; segredo do 2FA cifrado com AES-256-GCM, com a chave fora da base de dados |
| Força bruta nas passwords | Máximo de 5 pedidos por segundo por IP nas rotas de autenticação (resposta 429); o login demora o mesmo com ou sem conta, para não revelar que emails existem |
| Password roubada | 2FA com códigos TOTP; um código não serve duas vezes; 5 erros seguidos bloqueiam durante 15 minutos |
| Sessão roubada ou token alterado | JWT assinado (só HS256), confirmado na base de dados em cada pedido; o logout revoga o token |
| Administrador com a password dos dados de teste | As contas de administrador usam a `ADMIN_PASSWORD` de cada instalação; a API não arranca sem ela |
| SQL injection | Consultas parametrizadas |
| Clickjacking, uploads perigosos | Cabeçalhos de segurança; só imagens até 5 MB; o Nginx nunca serve código da pasta de uploads |
| Pedidos de outros sites | CORS só para o próprio site |
| Componente comprometido | Privilégio mínimo: a API não altera a estrutura da base de dados; a IA só lê as colunas de que precisa e não vê passwords, emails nem saldos |
| Vulnerabilidades nas imagens Docker | Imagens construídas sobre as oficiais, com as correções de segurança do Alpine; o Docker Scout não encontra vulnerabilidades críticas nem altas (há um falso positivo no cloudflared) |

**Dados cifrados:** o segredo do 2FA é cifrado, porque a API precisa do valor original para calcular os códigos. As passwords não são cifradas mas transformadas com bcrypt, que não se consegue reverter. Os emails, nomes, saldos e lances não são cifrados: são usados em consultas e listagens e ficam protegidos pelas permissões da base de dados.

Os testes de segurança (20, com o resultado de cada um) e as limitações estão em `04_Documentacao_Tecnica/seguranca.md`. As principais limitações são o certificado autoassinado em `localhost`, o token guardado no `localStorage` do browser e o tráfego dentro da rede Docker sem cifra.

![Login com 2FA](../06_Dados_Investigacao/seguranca/2fa_login_codigo.png)

*Figura 12 – Com o 2FA ativo, depois da password o site pede o código da aplicação de autenticação.*

---

## 8. Planeamento e organização

| Entrega | Data | Conteúdo |
|---|---|---|
| 1.ª | 11-10-2026 | Conceção: arquitetura, modelo de faltas, UML, relatório e slides |
| 2.ª | 15-11-2026 | Protótipo distribuído: 2 Nginx, 2 APIs, base de dados com 3 nós e failover automático, RabbitMQ e workers, página /estado, testes de falha |
| 3.ª | 20-12-2026 | Cluster RabbitMQ e tempo real pelo RabbitMQ; HTTPS, 2FA e reforço da segurança; Inteligência Artificial; testes de falha de todos os componentes; relatório final, vídeo e apresentação |

O trabalho seguiu uma metodologia ágil, com iterações semanais. Em cada iteração acrescentámos uma peça e testámos a sua falha antes de passar à seguinte. O código e o arquivo documental (`Projeto_NextBid/`) estão versionados no GitHub.

| Elemento | Principais tarefas | Contribuição |
|---|---|---|
| Rodrigo Canto | Serviço de IA (modelo, integração com o RabbitMQ e o PostgreSQL, painel /ia/); modelo de faltas; diagramas de arquitetura; testes de falha dos workers, do RabbitMQ e da IA e teste de carga; relatórios da 2.ª e 3.ª entregas | 25% |
| Marco Fonseca | Cluster RabbitMQ de 3 nós e tempo real pelo RabbitMQ (remoção do Redis); script `testar.sh`; reforço da segurança da API (JWT, CORS, login em tempo constante, dependências sem vulnerabilidades); documentação técnica da 3.ª entrega | 25% |
| Martim Fonseca | HTTPS em todo o site; autenticação de dois fatores; segredo do 2FA cifrado na base de dados; documento de segurança; ficheiros técnicos e memória descritiva | 25% |
| Rodrigo Daibert | Arquitetura em Docker (2 Nginx, 2 APIs, 2 workers, PostgreSQL com 3 nós); script `arrancar.sh`; imagens Docker sem vulnerabilidades; link público com Cloudflare Tunnel; password própria para os administradores; diagramas de casos de uso e mockups | 25% |

A apresentação, o vídeo de demonstração e os ensaios foram feitos pelos quatro.

---

## Conclusão

O NextBid começou o semestre como um site num único servidor, que parava se o servidor ou a base de dados falhassem. Termina como um sistema em que cada peça tem uma reserva: dois Nginx, duas APIs, dois workers, três nós de base de dados com failover automático, um cluster RabbitMQ de três nós e duas instâncias da IA. Provocámos a falha de cada uma destas peças e o site continuou sempre disponível, sem perder nenhum lance confirmado.

As decisões que mais pesaram foram manter o lance síncrono e atómico, com o outbox a garantir que nenhum evento se perde, e pôr tudo o que pode esperar (avisos, chat e IA) atrás de filas replicadas. Foi isso que permitiu acrescentar a Inteligência Artificial sem tocar no caminho do lance: se a IA falhar, os lances continuam e são analisados quando ela voltar. Na segurança, o HTTPS, a autenticação de dois fatores e o privilégio mínimo na base de dados fecham as principais portas de entrada.

Ficam como trabalho futuro distribuir os contentores por várias máquinas, cifrar o tráfego dentro da rede Docker, retreinar o modelo de IA com lances reais e implementar a estimativa do preço final.
