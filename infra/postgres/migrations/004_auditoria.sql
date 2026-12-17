-- 004: registo de auditoria (página /estado, só administradores).
-- Logins, acessos negados, lances, leilões, carteira, 2FA e eventos do sistema
-- (líder, failover da BD, RabbitMQ). Escrito pelas 2 APIs e pelos 2 workers.

create table if not exists audit_log (
    aud_id        bigint      generated always as identity primary key,
    aud_uid       uuid        not null unique,      -- id do evento (não grava 2 vezes ao repetir)
    aud_at        timestamptz not null,             -- quando aconteceu (pode ser gravado mais tarde)
    aud_instance  text        not null,             -- api1, api2, worker1...
    aud_category  text        not null,             -- seguranca, lance, leilao, carteira, sistema
    aud_level     text        not null default 'info', -- info, aviso, erro
    aud_actor     text,                             -- utilizador ou email usado
    aud_ip        text,
    aud_text      text        not null
);
create index if not exists idx_audit_log_at on audit_log (aud_at);

grant select, insert, delete on audit_log to :"app_user";
grant usage, select on all sequences in schema public to :"app_user";
