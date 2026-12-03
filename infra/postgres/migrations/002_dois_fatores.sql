-- 002: autenticação de dois fatores (TOTP).

-- segredo da app de autenticação (só é exigido quando usr_2fa_enabled = true)
alter table users add column if not exists usr_2fa_secret       text;
alter table users add column if not exists usr_2fa_enabled      boolean     not null default false;

-- último código aceite, para não deixar usar o mesmo duas vezes
alter table users add column if not exists usr_2fa_last_step    bigint      not null default 0;

-- 5 códigos errados seguidos bloqueiam durante 15 minutos
alter table users add column if not exists usr_2fa_failures     integer     not null default 0;
alter table users add column if not exists usr_2fa_locked_until timestamptz;
