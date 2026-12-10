# Memória Descritiva – NextBid

## 1. Identificação
* **Nome do projeto:** NextBid – Plataforma Distribuída de Leilões On-line
* **Ano letivo:** 2026-2027
* **Semestre:** 5.º semestre
* **Unidades curriculares:** Projeto de Desenvolvimento de Software, Engenharia de Software, Segurança Informática, Sistemas Distribuídos e Inteligência Artificial
* **Docentes:** Rui Pascoal, Miguel Boavida, Rui Ramos, Sérgio Nunes, Pedro Brandão, Pedro Rosa e Samuel Gomes

## 2. Resumo
O NextBid é uma plataforma web de leilões on-line. Os utilizadores publicam artigos ou serviços, licitam em tempo real, conversam no chat de cada leilão e recebem avisos quando alguém cobre a sua oferta. A primeira versão foi desenvolvida no semestre anterior, com um único servidor PHP e uma única base de dados MySQL. Se o servidor ou a base de dados falhassem, o site inteiro parava, o que num leilão pode acontecer nos últimos segundos, quando chegam mais lances.

Neste semestre o objetivo foi transformar o NextBid num sistema distribuído e tolerante a faltas. O backend foi reescrito em Node.js com Express e passou a correr em duas instâncias iguais. À frente delas estão dois Nginx, que servem o site em HTTPS e repartem os pedidos pelos dois servidores, à vez. Se um servidor cair, o Nginx deixa de lhe enviar pedidos e o outro atende tudo. Como as sessões usam tokens JWT e os servidores não guardam estado, o utilizador não dá pela mudança.

Os dados ficam numa base de dados PostgreSQL com três nós: um principal, que recebe as escritas, e duas réplicas síncronas. Um lance só é aceite depois de pelo menos uma réplica o ter guardado, por isso a falha do principal não faz perder lances confirmados. Um processo de vigilância em cada nó deteta a falha do principal e promove a réplica mais atualizada, sem intervenção manual. Quando o antigo principal volta, entra como réplica do novo, o que evita ter dois principais ao mesmo tempo.

O lance é processado de forma síncrona e atómica: a linha do leilão é bloqueada, o valor é validado e o lance é gravado. O que pode ser feito depois (avisos, pontos de experiência e mensagem no chat) segue como evento para o RabbitMQ e é tratado por dois workers. O evento é gravado na mesma transação do lance, por isso mesmo que o RabbitMQ esteja em baixo nenhum evento se perde. O RabbitMQ corre num cluster de três nós com as filas replicadas, e quem estava ligado a um nó que falhe passa para outro em menos de meio segundo. Também leva o tempo real de um servidor para o outro.

Cada lance também é analisado por um serviço de Inteligência Artificial, em Python, que corre em duas instâncias e recebe os lances por uma fila própria do RabbitMQ. Um modelo Isolation Forest compara o lance com o comportamento normal (valor, ritmo, histórico do licitador) e marca os suspeitos, como rajadas de lances ou saltos de preço invulgares. Os alertas ficam na base de dados replicada e aparecem num painel só para administradores. O login passou também a ter autenticação de dois fatores.

Todos os componentes correm em contentores Docker. Testámos a falha de cada componente (servidores, réplicas e principal da base de dados, Nginx, workers, nós do RabbitMQ e instâncias da IA), e em todos os casos o site continuou disponível e nenhum lance se perdeu.

## 3. Contexto
* **Problema abordado:** a versão anterior do NextBid tinha um único servidor e uma única base de dados. Qualquer falha num deles deixava o site indisponível, e não havia forma de aguentar picos de lances no fim dos leilões.
* **Motivação:** num site de leilões, a disponibilidade e a integridade dos dados são essenciais. Um lance aceite não pode desaparecer, e o site não pode parar nos minutos finais de um leilão.
* **Objetivos:** eliminar os pontos únicos de falha com redundância em todas as camadas (entrada, servidores e base de dados), detetar falhas e recuperar delas automaticamente sempre que possível, e demonstrar na prática que o sistema cumpre estas garantias.

## 4. Processo
* **Metodologia utilizada:** desenvolvimento ágil, com iterações curtas. Em cada iteração acrescentámos uma camada de redundância e testámos a falha correspondente antes de passar à seguinte.
* **Ferramentas utilizadas:** Git e GitHub (versões e trabalho em equipa), Docker e Docker Compose, VS Code, Figma (mockups e design system) e Draw.io (diagramas).
* **Tecnologias utilizadas:** HTML, CSS e JavaScript com Socket.IO (frontend); Node.js com Express (API e workers); PostgreSQL 17 com replicação síncrona; RabbitMQ em cluster; Nginx com HTTPS; bcrypt, JWT e TOTP para as palavras-passe, as sessões e a autenticação de dois fatores; Python com scikit-learn, pandas e Flask para a Inteligência Artificial.
* **Estrutura da equipa:** quatro elementos, com a mesma parte do trabalho. Rodrigo Canto: Inteligência Artificial, modelo de faltas, testes de falha e relatórios. Marco Fonseca: cluster RabbitMQ, tempo real pelo RabbitMQ, reforço da segurança da API e testes automáticos. Martim Fonseca: HTTPS, autenticação de dois fatores, cifra do segredo do 2FA e documentação de segurança. Rodrigo Daibert: arquitetura em Docker, scripts de arranque, imagens Docker sem vulnerabilidades e link público. A apresentação e o vídeo foram feitos pelos quatro.

## 5. Resultados
* **Descrição da solução desenvolvida:** uma plataforma de leilões distribuída, com dois pontos de entrada (Nginx), dois servidores de aplicação, uma base de dados PostgreSQL replicada com failover automático, processamento assíncrono e tempo real com um cluster RabbitMQ de três nós, workers e Socket.IO, e um serviço de Inteligência Artificial que deteta lances suspeitos.
* **Funcionalidades principais:**
  * registo, início de sessão e gestão do perfil e do saldo;
  * publicação de leilões e licitação em tempo real, com chat e notificações;
  * balanceamento de carga pelos dois servidores; se um falhar, o outro atende todos os pedidos;
  * cluster RabbitMQ de três nós com filas replicadas; a falha de um nó não interrompe o serviço;
  * deteção de lances suspeitos com Inteligência Artificial (Isolation Forest) e painel de alertas para administradores;
  * HTTPS e autenticação de dois fatores (TOTP);
  * replicação síncrona da base de dados e failover automático do principal;
  * processamento assíncrono dos efeitos de cada lance, sem perda de eventos;
  * página de estado do sistema, que mostra cada componente em tempo real e é usada nas demonstrações de falhas.
* **Contributos relevantes:** os testes de falha mostram que o sistema continua disponível quando falha um servidor (a mudança demora cerca de um segundo), uma réplica ou um Nginx. Quando falha o principal da base de dados, os lances ficam suspensos entre 10 e 20 segundos e depois voltam a ser aceites, sem perda de dados. Quando falha um nó do RabbitMQ, os servidores e os workers passam para outro nó em cerca de 0,3 segundos. Com os workers, o RabbitMQ inteiro ou a IA em baixo, os lances continuam a ser aceites e os efeitos atrasados são tratados quando o componente volta, sem perdas. No teste de carga, o sistema processou 1500 lances num só leilão em 2,3 segundos (cerca de 650 por segundo), sem erros e sem eventos perdidos ou repetidos.

## 6. Reflexão
* **Lições aprendidas:** ter várias cópias de um componente não chega. É preciso decidir como se deteta a falha, quem assume o lugar e como se evita que dois componentes façam o mesmo trabalho ao mesmo tempo, como dois principais na base de dados ou dois servidores a fechar o mesmo leilão. Aprendemos também que nem tudo deve passar por uma fila: o lance precisa de resposta imediata e consistente, enquanto as notificações podem chegar um pouco depois.
* **Limitações:** todos os contentores correm na mesma máquina, por isso a falha da própria máquina não é tolerada. O cluster RabbitMQ precisa de dois nós em três: se falharem dois, os lances continuam, mas as notificações e a análise da IA ficam à espera, e o tempo real fica limitado aos utilizadores de cada servidor. O modelo de IA foi treinado com dados sintéticos e deve ser retreinado com lances reais. Ao mudar de Nginx (de uma porta para a outra) o utilizador tem de iniciar sessão outra vez.
* **Resultados da 3.ª entrega:** o que tínhamos previsto como trabalho futuro ficou feito: a componente de Inteligência Artificial em Python para detetar licitações anómalas, a autenticação de dois fatores e o HTTPS, o cluster de três nós no RabbitMQ e a demonstração de todos os cenários de falha.
* **Trabalho futuro:** distribuir os contentores por várias máquinas, cifrar o tráfego interno (base de dados e RabbitMQ) e retreinar o modelo de IA com lances reais.
