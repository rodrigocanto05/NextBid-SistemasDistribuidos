-- 003: utilizador próprio para a componente de IA (serviço ia-fraude, repositório NextBid-IA).
--
-- Privilégio mínimo: a IA só LÊ as colunas de que precisa para calcular as features de cada lance
-- e para validar o token dos administradores no painel. Não vê passwords, emails, saldos nem o
-- segredo do 2FA, e não consegue alterar nenhum dado do NextBid. Só escreve no seu próprio esquema
-- "ia" (alertas e lances analisados), cujas tabelas o próprio serviço cria no arranque.
--
-- Corre como superutilizador, pelo infra/postgres/migrate.sh, que define as variáveis ia_user e
-- ia_password (IA_DB_USER / IA_DB_PASSWORD do .env). Idempotente.

-- \gexec executa o comando devolvido pela consulta (as variáveis do psql não funcionam dentro de um
-- bloco DO). Só cria o utilizador se ainda não existir.
select format('create role %I with login password %L', :'ia_user', :'ia_password')
 where not exists (select 1 from pg_roles where rolname = :'ia_user') \gexec

create schema if not exists ia authorization :"ia_user";

grant usage on schema public to :"ia_user";

-- Features do lance (ia-fraude/servico/bd.py)
grant select (bid_id, bid_prd_id, bid_usr_id, bid_amount, bid_created_at) on bid to :"ia_user";
grant select (prd_id, prd_name, prd_usr_id, prd_start_price, prd_created_at) on product to :"ia_user";

-- Nome e idade da conta (features) e papel/versão do token (login dos administradores no painel)
grant select (usr_id, usr_name, usr_created_at, usr_role, usr_token_version) on users to :"ia_user";

-- Tokens terminados com logout: um token revogado também deixa de abrir o painel da IA
grant select on revoked_token to :"ia_user";
