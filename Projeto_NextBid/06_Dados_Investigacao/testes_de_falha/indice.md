# Testes de falha – capturas

Capturas e registos dos testes de falha (cenários 01 a 04 na 2.ª entrega, 05 a 07 na 3.ª). A análise de cada cenário está em `../../04_Documentacao_Tecnica/modelo_de_faltas.md`.

| Pasta | Cenário | Capturas |
|---|---|---|
| `cenario01_servidor/` | Falha de um servidor (API) | antes, lance, durante, lance, depois, eventos |
| `cenario02_replica_bd/` | Falha de uma réplica da base de dados | antes, durante, lance, depois |
| `cenario03_principal_bd/` | Falha do principal da base de dados (failover automático) | antes, falha, failover, lance, depois, logs |
| `cenario04_nginx/` | Falha de um Nginx | antes, durante, porta 8080, lance, depois |
| `cenario05_workers/` | Falha dos dois workers | antes, durante (fila a subir), lance, depois (fila a 0) |
| `cenario06_rabbitmq/` | Falha de um nó do RabbitMQ (06a) e do cluster inteiro (06b) | registo do 06a; capturas do /estado antes, durante e depois |
| `cenario07_ia/` | Falha de uma instância da IA (07a) e da IA inteira (07b) | painel antes, durante, rajada detetada, fila ia-fraude, depois |

Testes de segurança (2FA): `../seguranca/`.
