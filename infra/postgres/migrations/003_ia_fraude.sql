-- 003: utilizador da IA (repositório NextBid-IA).
-- Só lê as colunas de que precisa e só escreve no esquema "ia".

-- cria o utilizador se ainda não existir
select format('create role %I with login password %L', :'ia_user', :'ia_password')
 where not exists (select 1 from pg_roles where rolname = :'ia_user') \gexec

create schema if not exists ia authorization :"ia_user";

grant usage on schema public to :"ia_user";

-- Features do lance (ia-fraude/servico/bd.py)
grant select (bid_id, bid_prd_id, bid_usr_id, bid_amount, bid_created_at) on bid to :"ia_user";
grant select (prd_id, prd_name, prd_usr_id, prd_start_price, prd_created_at) on product to :"ia_user";

-- nome e idade da conta, e papel/versão do token para o login no painel
grant select (usr_id, usr_name, usr_created_at, usr_role, usr_token_version) on users to :"ia_user";

-- tokens revogados (logout)
grant select on revoked_token to :"ia_user";
