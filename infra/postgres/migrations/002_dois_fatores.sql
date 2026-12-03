-- 002: autenticação de dois fatores (2FA) com códigos TOTP (Google Authenticator, Authy, ...).
--
-- Idempotente (if not exists): pode correr mais do que uma vez sem erro.
-- Corre como superutilizador, pelo infra/postgres/migrate.sh. As colunas novas herdam as
-- permissões da tabela users (03_grants.sh), por isso o utilizador da aplicação já as pode usar.

-- Segredo partilhado com a app de autenticação (base32). Fica preenchido quando o utilizador
-- pede o código QR; só passa a ser exigido no login quando usr_2fa_enabled = true, depois de o
-- utilizador provar que a app está bem configurada (introduzindo um código válido).
alter table users add column if not exists usr_2fa_secret       text;
alter table users add column if not exists usr_2fa_enabled      boolean     not null default false;

-- Anti-reutilização: intervalo de 30 s (step TOTP) do último código aceite. Um código já usado
-- não volta a ser aceite, mesmo dentro da sua janela de validade (ex.: alguém que o veja no ecrã).
alter table users add column if not exists usr_2fa_last_step    bigint      not null default 0;

-- Proteção contra tentativas sucessivas (força bruta): 5 códigos errados seguidos bloqueiam
-- a verificação durante 15 minutos.
alter table users add column if not exists usr_2fa_failures     integer     not null default 0;
alter table users add column if not exists usr_2fa_locked_until timestamptz;
