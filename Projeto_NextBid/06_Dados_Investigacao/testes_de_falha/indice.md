# Testes de falha – capturas

Capturas e registos dos testes de falha (cenários 01 a 04 na 2.ª entrega, 05 a 07 na 3.ª). A análise de cada cenário está em `../../04_Documentacao_Tecnica/modelo_de_faltas.md`.

| Pasta | Cenário | Capturas |
|---|---|---|
| `cenario01_servidor/` | Falha de um servidor (API) | antes, lance, durante, lance, depois, eventos |
| `cenario02_replica_bd/` | Falha de uma réplica da base de dados | antes, durante, lance, depois |
| `cenario03_principal_bd/` | Falha do principal da base de dados (failover automático) | antes, falha, failover, lance, depois, logs |
| `cenario04_nginx/` | Falha de um Nginx | antes, durante, porta 8080, lance, depois |
| `cenario05_workers/` | Falha dos dois workers | antes (`1_antes`, `1_antes_servidores`), falha, durante (3 mensagens na fila), depois (fila a 0) |
| `cenario06_rabbitmq/` | Falha de um nó do RabbitMQ (06a) e do cluster inteiro (06b) | registo do 06a; antes, um nó em baixo, lances aceites com um nó em baixo, nó de volta, cluster em baixo (outbox com 3), outbox a 0 |
| `cenario07_ia/` | Falha de uma instância da IA (07a) e da IA inteira (07b) | rajada detetada com uma instância em baixo, IA em baixo, depois (rajada analisada) |

Testes de segurança (2FA): `../seguranca/`.

Teste de carga (`bench-hot-auction.js`): `stress_test_resultado.png`.
