# Modelo de Faltas – NextBid (3.ª entrega)

## 1. Componentes que podem falhar

| Componente | Instâncias | Redundância |
|---|---|---|
| Nginx (entrada e frontend) | 2 | Sim: o site está disponível nas portas 8080 e 8081 |
| API Node.js (servidores) | 2 | Sim: o Nginx reparte os pedidos pelas duas e usa a que estiver viva |
| Workers | 2 | Sim: consomem a mesma fila |
| PostgreSQL | 3 (1 principal + 2 réplicas) | Sim: replicação síncrona e failover automático |
| RabbitMQ | 3 (cluster) | Sim: filas quorum com cópia nos 3 nós; funcionam enquanto houver 2 nós |
| IA (`ia-fraude`) | 2 | Sim: consomem a mesma fila; os resultados ficam no PostgreSQL |
| Rede entre componentes | — | Tratada como a falha do componente que deixa de responder |

O Redis da 2.ª entrega foi removido: o tempo real entre as duas APIs passou para o RabbitMQ (exchange `nextbid.realtime`), por isso deixou de haver um componente com uma única instância.

## 2. Tipos de falha considerados
* **Falha por paragem:** um contentor termina ou deixa de responder (por exemplo, `docker compose kill`). É o tipo de falha que demonstramos.
* **Falha de comunicação:** um componente deixa de conseguir falar com outro. Para o sistema, tem o mesmo efeito que a paragem desse componente, e é detetada pelos mesmos tempos-limite.

Não consideramos falhas bizantinas (um componente que responde com dados errados) nem a falha da máquina inteira, porque todos os contentores correm no mesmo computador.

## 3. Quantas falhas simultâneas o sistema suporta
Uma falha em cada grupo ao mesmo tempo: um Nginx, uma API, um worker, um nó da base de dados, um nó do RabbitMQ e uma instância da IA podem falhar em simultâneo sem perda de serviço nem de dados.

* **Dois nós da base de dados:** o nó que resta não aceita escritas, porque não há nenhuma réplica para confirmar os lances. Preferimos parar as escritas a aceitar lances que se poderiam perder (damos prioridade à consistência).
* **Dois nós do RabbitMQ:** as filas quorum deixam de ter maioria e param. Os lances continuam, porque o evento de cada lance fica guardado no outbox (PostgreSQL) e é publicado quando o cluster voltar a ter 2 nós.

## 4. Funcionalidades que se mantêm após uma falha

| Falha | O que continua a funcionar | O que fica afetado |
|---|---|---|
| Uma API | Tudo, pela outra API | O pedido que estava a meio pode falhar e o utilizador repete-o |
| Uma réplica da BD | Tudo | Nada visível para o utilizador |
| Principal da BD | Consultar leilões, perfil, chat (leituras) | Lances e outras escritas suspensos durante 10 a 20 s, até a réplica ser promovida |
| Um Nginx | Tudo, pelo outro Nginx | O utilizador tem de abrir a outra porta e iniciar sessão de novo |
| Os dois workers | Lances | Avisos, XP e mensagens automáticas no chat ficam na fila até os workers voltarem |
| Um nó do RabbitMQ | Tudo | Quem estava ligado a esse nó volta a ligar-se a outro em menos de 1 s |
| O RabbitMQ inteiro | Lances | Avisos atrasados (os eventos ficam no outbox); o tempo real fica só para os browsers ligados à mesma API, os outros apanham os lances pelo polling da página |
| Uma instância da IA | Tudo, pela outra instância | Nada visível |
| A IA inteira | Lances | Os lances ficam na fila `ia-fraude` e são analisados quando a IA volta |

## 5. Como é detetada uma falha
* **API:** o Nginx deteta o erro de ligação (tempo-limite de 2 s). A API fica fora durante 10 s e o pedido é reencaminhado para a outra.
* **Base de dados:** cada nó tem um vigia (`infra/postgres/watchdog.sh`) que verifica os outros a cada 2 s. Ao fim de 5 verificações falhadas seguidas (cerca de 10 s), considera que o principal falhou.
* **API líder:** a líder mantém um bloqueio (lock) na base de dados. Se a líder falhar, a ligação fecha, o bloqueio é libertado e a outra API obtém-no.
* **RabbitMQ:** as APIs, os workers e a IA detetam a ligação perdida (erro de ligação ou falta de heartbeat, 10 s) e ligam-se a outro nó do cluster. Dentro do cluster, os nós vigiam-se uns aos outros; se o nó que coordena uma fila quorum falhar, os outros dois escolhem um novo coordenador.
* **Workers e IA:** o RabbitMQ deteta a ligação perdida e volta a entregar as mensagens que não tinham sido confirmadas.
* **Docker:** cada contentor tem uma verificação de saúde (healthcheck). A página `/estado` mostra o estado de todos os componentes em tempo real, incluindo os 3 nós do RabbitMQ.

## 6. Como é feita a recuperação
* **API, Nginx, worker e IA:** voltam a funcionar quando o contentor é reiniciado. O Docker reinicia automaticamente os contentores que terminam por erro; nos testes reiniciamo-los com `docker compose start`.
* **Nó do RabbitMQ:** ao voltar, entra outra vez no cluster e as filas quorum copiam-lhe as mensagens que recebeu enquanto esteve em baixo.
* **Principal da base de dados:** a réplica mais atualizada é promovida a principal (a timeline sobe de 1 para 2), a outra réplica passa a segui-la e as APIs descobrem o novo principal sozinhas.
* **Antigo principal:** quando volta, deteta que já existe um principal com uma timeline mais alta, apaga os dados antigos e copia os dados do novo principal, voltando como réplica. Assim nunca há dois principais.
* **Eventos:** quando o RabbitMQ volta, a API líder publica os eventos que ficaram no outbox, pela ordem em que foram criados.

## 7. Informação que pode ser perdida
* **Lances confirmados:** nenhum. Um lance só é confirmado depois de ser guardado no principal e em pelo menos uma réplica.
* **Pedido em curso:** se uma API falhar a meio de um pedido, esse pedido pode falhar e o utilizador tem de o repetir. Um lance repetido não é duplicado: cada lance leva uma chave de idempotência e tem de ser superior ao lance atual.
* **Sessão:** ao mudar de API a sessão mantém-se (token JWT). Ao mudar de Nginx (de porta) é preciso iniciar sessão de novo, porque o browser guarda a sessão por endereço.
* **Eventos, avisos e análises da IA:** nenhum. Os eventos ficam no outbox ou nas filas quorum (com cópia em pelo menos 2 nós) até serem tratados.
* **Atualizações em tempo real:** com o RabbitMQ inteiro em baixo, um browser pode não receber um lance no momento; recebe-o alguns segundos depois, pelo polling da página.

## 8. Consistência entre réplicas
* **Replicação síncrona (`ANY 1`):** cada escrita só é confirmada quando pelo menos uma das réplicas a guardou. Por isso, a réplica promovida no failover tem sempre todos os lances confirmados.
* **Uma única fonte de escritas:** só o principal aceita escritas, e os lances do mesmo leilão são serializados com um bloqueio na linha do leilão.
* **Sem dois principais:** o principal antigo é reconhecido pela timeline mais baixa e volta como réplica. Um principal isolado não consegue confirmar escritas, porque não tem réplicas.
* **Filas quorum:** uma mensagem só é aceite depois de estar guardada na maioria dos nós (2 de 3), por isso a falha de um nó não perde mensagens.
* **Eventos sem duplicados:** cada worker regista os eventos já tratados (`processed_event`) e a IA regista os lances já analisados, por isso um evento entregue duas vezes só tem efeito uma vez.

---

## 9. Cenários de falha

Capturas e registos de cada teste em `../06_Dados_Investigacao/testes_de_falha/`.

### Cenário 01 – Falha de um servidor (API)
1. **Componente que falha:** o servidor 1 (`api1`), com `docker compose kill api1`.
2. **Deteção:** o Nginx deteta o erro de ligação no pedido seguinte.
3. **Mecanismo que mantém o serviço:** o Nginx encaminha os pedidos para o servidor 2; o servidor 2 assume o papel de líder.
4. **Impacto nos utilizadores:** a mudança demorou cerca de 1 segundo. O utilizador continuou com a sessão iniciada e conseguiu licitar.
5. **Perda de dados:** nenhuma. O lance de 1372 feito no servidor 1 e o de 1373 feito no servidor 2 aparecem os dois no histórico do leilão.
6. **Recuperação:** `docker compose start api1`.
7. **Reposição da redundância:** o servidor 1 volta a receber pedidos.

Teste feito na 2.ª entrega, quando o Nginx mantinha cada browser no mesmo servidor. Agora os pedidos são repartidos pelas duas APIs, à vez, mas o mecanismo de deteção e de passagem para a outra API é o mesmo. A 10/12 confirmámos que, depois de `docker compose kill api1` e `start api1`, os pedidos voltam a ser repartidos pelas duas APIs.

### Cenário 02 – Falha de uma réplica da base de dados
1. **Componente que falha:** `pg-replica2`.
2. **Deteção:** o principal deixa de ver a réplica (a página `/estado` mostra só uma réplica ligada).
3. **Mecanismo que mantém o serviço:** a outra réplica continua a confirmar cada escrita (regra `ANY 1`).
4. **Impacto nos utilizadores:** nenhum. O lance feito durante a falha foi aceite normalmente.
5. **Perda de dados:** nenhuma.
6. **Recuperação:** `docker compose start pg-replica2`.
7. **Reposição da redundância:** a réplica liga-se ao principal e recebe tudo o que foi escrito enquanto esteve em baixo (atraso 0 B). O principal volta a ter duas réplicas.

### Cenário 03 – Falha do principal da base de dados
1. **Componente que falha:** `pg-primary`.
2. **Deteção:** os vigias das réplicas deixam de obter resposta do principal; ao fim de 5 verificações (cerca de 10 s) consideram-no em baixo.
3. **Mecanismo que mantém o serviço:** a réplica mais atualizada (`pg-replica1`) promove-se a principal (timeline 2); `pg-replica2` passa a segui-la; as APIs mudam para o novo principal sozinhas.
4. **Impacto nos utilizadores:** durante 10 a 20 segundos o site mostrou os dados, mas não aceitou lances (modo só de leitura). Depois do failover, os lances voltaram a ser aceites.
5. **Perda de dados:** nenhuma. Todos os nós ficaram no mesmo ponto de replicação.
6. **Recuperação:** `docker compose start pg-primary`. O nó deteta que foi substituído e volta como réplica de `pg-replica1`.
7. **Reposição da redundância:** o novo principal volta a ter duas réplicas síncronas. As decisões dos vigias ficam registadas nos logs (`docker compose logs … | grep failover`).

### Cenário 04 – Falha de um Nginx
1. **Componente que falha:** o Nginx da porta 8080 (`nginx`).
2. **Deteção:** o browser deixa de conseguir abrir a porta 8080; a página `/estado` (aberta na porta 8081) mostra o `nginx` em baixo.
3. **Mecanismo que mantém o serviço:** o segundo Nginx (porta 8081) tem a mesma configuração e continua a servir o site e a encaminhar os pedidos.
4. **Impacto nos utilizadores:** quem estava na porta 8080 tem de abrir a porta 8081 e iniciar sessão de novo. O lance feito na porta 8081 foi aceite.
5. **Perda de dados:** nenhuma.
6. **Recuperação:** `docker compose start nginx`.
7. **Reposição da redundância:** as duas portas voltam a estar disponíveis.

### Cenário 05 – Falha dos dois workers
1. **Componente que falha:** `worker1` e `worker2`, com `docker compose kill worker1 worker2`.
2. **Deteção:** o RabbitMQ deixa de ter consumidores na fila `notifications`; a página `/estado` mostra os workers em baixo e as mensagens à espera a subir.
3. **Mecanismo que mantém o serviço:** o lance não depende dos workers. Os eventos ficam guardados na fila quorum.
4. **Impacto nos utilizadores:** os lances são aceites normalmente; os avisos, o XP e a mensagem automática no chat só aparecem quando os workers voltam. No teste, os 3 lances feitos durante a falha ficaram como 3 mensagens à espera na fila.
5. **Perda de dados:** nenhuma.
6. **Recuperação:** `docker compose start worker1 worker2`.
7. **Reposição da redundância:** os workers tratam as mensagens que estavam à espera e a fila volta a 0. No teste, os workers começaram a consumir às 13:30:08,80 e trataram as 3 mensagens até às 13:30:08,84.

### Cenário 06a – Falha de um nó do RabbitMQ
1. **Componente que falha:** `rabbitmq1`, com `docker compose kill rabbitmq1`.
2. **Deteção:** as ligações ao `rabbitmq1` caem (`ECONNRESET`) na `api1` e no `worker1`.
3. **Mecanismo que mantém o serviço:** a `api1` e o `worker1` ligam-se ao `rabbitmq2`. As filas quorum continuam com 2 das 3 cópias (maioria).
4. **Impacto nos utilizadores:** nenhum. A ligação voltou em cerca de 255 ms (no teste de 10/12: perdida às 13:34:29,608 e refeita ao `rabbitmq2` às 13:34:29,864). Os lances feitos a seguir foram aceites e apareceram no chat em tempo real.
5. **Perda de dados:** nenhuma mensagem confirmada.
6. **Recuperação:** `docker compose start rabbitmq1`.
7. **Reposição da redundância:** o nó volta a entrar no cluster e as filas voltam a ter 3 cópias.

Registo completo em `cenario06_rabbitmq/cenario06_rabbitmq_um_no_registo.txt`.

### Cenário 06b – Falha do RabbitMQ inteiro
1. **Componente que falha:** os 3 nós, com `docker compose kill rabbitmq1 rabbitmq2 rabbitmq3`.
2. **Deteção:** as APIs, os workers e a IA perdem a ligação; a página `/estado` mostra o cluster em baixo e os eventos à espera no outbox.
3. **Mecanismo que mantém o serviço:** o evento de cada lance é gravado no outbox, na mesma transação do lance.
4. **Impacto nos utilizadores:** os lances são aceites; os avisos ficam atrasados. O tempo real passa a funcionar só dentro de cada API ("só local" na página `/estado`); um browser ligado à outra API vê os lances novos pelo polling, alguns segundos depois. No teste, os 3 lances feitos com o cluster em baixo ficaram como 3 eventos por publicar no outbox.
5. **Perda de dados:** nenhuma.
6. **Recuperação:** `docker compose start rabbitmq1 rabbitmq2 rabbitmq3`.
7. **Reposição da redundância:** a API líder publica os eventos do outbox, pela ordem em que foram criados, e o outbox volta a 0. No teste, as APIs estiveram 73 s sem RabbitMQ e voltaram a ligar-se sozinhas assim que o cluster arrancou (13:37:28); a IA também voltou sozinha e analisou os 3 lances.

### Cenário 07a – Falha de uma instância da IA
1. **Componente que falha:** uma das instâncias, com `docker stop nextbid-ia-ia-fraude-1`.
2. **Deteção:** o RabbitMQ deteta a ligação perdida e volta a entregar à outra instância as mensagens que não tinham sido confirmadas.
3. **Mecanismo que mantém o serviço:** a outra instância consome a mesma fila; os resultados estão no PostgreSQL, por isso o painel continua a abrir.
4. **Impacto nos utilizadores:** nenhum. No teste, a rajada de 6 lances feita durante a falha (lances #90 a #95) foi analisada pela outra instância à medida que chegava e ficou toda marcada no painel.
5. **Perda de dados:** nenhuma.
6. **Recuperação:** `docker start nextbid-ia-ia-fraude-1`.
7. **Reposição da redundância:** as duas instâncias voltam a repartir os lances.

### Cenário 07b – Falha da IA inteira
1. **Componente que falha:** as duas instâncias, com `docker compose stop` na pasta da IA.
2. **Deteção:** a fila `ia-fraude` fica sem consumidores e as mensagens à espera sobem (página `/estado` ou consola do RabbitMQ).
3. **Mecanismo que mantém o serviço:** o NextBid não depende da IA; os lances ficam na fila quorum `ia-fraude`.
4. **Impacto nos utilizadores:** nenhum no site; o painel da IA mostra "sem resposta" enquanto a IA estiver em baixo.
5. **Perda de dados:** nenhuma.
6. **Recuperação:** `docker compose start` na pasta da IA.
7. **Reposição da redundância:** a IA analisa os lances que estavam na fila, pela ordem em que chegaram, e a fila volta a 0. No teste, as duas instâncias voltaram a consumir às 13:41:16,31 e analisaram os 6 lances à espera (#96 a #101) em menos de 100 ms.
