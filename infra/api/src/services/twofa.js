// Autenticação de dois fatores (2FA) com códigos TOTP. O algoritmo está em lib/totp.js;
// aqui ficam as regras e o SQL:
//
//   ativar:     setup()  -> gera um segredo e devolve o código QR (2FA ainda desligada)
//               enable() -> o utilizador escreve um código da app; se estiver certo, liga a 2FA
//   login:      verifyCode() -> chamado pelo /api/auth/login_2fa depois da password certa
//   desativar:  disable() -> exige a password E um código válido
//
// Tudo fica no PostgreSQL (replicado), por isso funciona igual nas 2 instâncias da API e
// sobrevive a um failover da base de dados.

const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const db = require('../db/pool');
const totp = require('../lib/totp');
const { fail } = require('../lib/http');

const MAX_FAILURES = 5; //    códigos errados seguidos antes de bloquear
const LOCK_MINUTES = 15; //   duração do bloqueio

async function status(userId) {
    const { rows } = await db.read('select usr_2fa_enabled from users where usr_id = $1', [userId]);
    return { enabled: !!(rows[0] && rows[0].usr_2fa_enabled) };
}

// Gera um segredo novo e o código QR para a app. A 2FA só fica ativa depois do enable().
// Pedir outra vez o QR (ex.: a pessoa fechou a página) gera um segredo novo e invalida o anterior.
async function setup(userId, email) {
    const secret = totp.generateSecret();
    const { rowCount } = await db.write(
        'update users set usr_2fa_secret = $1, usr_2fa_last_step = 0 where usr_id = $2 and not usr_2fa_enabled',
        [secret, userId],
    );
    if (!rowCount) throw fail('A autenticação de dois fatores já está ativa.');

    const otpauth = totp.otpauthUrl(secret, email);
    const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 220 });
    return { secret, otpauth, qr };
}

// Verifica um código do utilizador, com proteção contra força bruta e contra reutilização.
// Corre numa transação com a linha do utilizador bloqueada (for update): se as 2 APIs
// receberem 2 tentativas ao mesmo tempo, uma espera pela outra e a contagem fica certa.
// Devolve { ok: true } ou { ok: false, message }; não lança erro de propósito, para o
// contador de falhas ser gravado (um erro desfazia a transação).
async function verifyCode(userId, code, { requireEnabled = true } = {}) {
    return db.tx(async c => {
        const { rows } = await c.query(
            `select usr_2fa_secret, usr_2fa_enabled, usr_2fa_last_step, usr_2fa_failures,
                    usr_2fa_locked_until > now() as locked,
                    ceil(extract(epoch from (usr_2fa_locked_until - now())) / 60)::int as minutes_left
               from users where usr_id = $1 for update`,
            [userId],
        );
        const u = rows[0];
        if (!u || !u.usr_2fa_secret || (requireEnabled && !u.usr_2fa_enabled)) {
            return { ok: false, message: 'A autenticação de dois fatores não está configurada.' };
        }
        if (u.locked) {
            return { ok: false, message: `Demasiados códigos errados. Tenta novamente daqui a ${u.minutes_left} min.` };
        }

        const step = totp.verify(u.usr_2fa_secret, code, u.usr_2fa_last_step);
        if (step === null) {
            const failures = u.usr_2fa_failures + 1;
            if (failures >= MAX_FAILURES) {
                await c.query(
                    `update users set usr_2fa_failures = 0,
                            usr_2fa_locked_until = now() + make_interval(mins => $2) where usr_id = $1`,
                    [userId, LOCK_MINUTES],
                );
                return { ok: false, message: `Demasiados códigos errados. Tenta novamente daqui a ${LOCK_MINUTES} min.` };
            }
            await c.query('update users set usr_2fa_failures = $2 where usr_id = $1', [userId, failures]);
            return { ok: false, message: 'Código inválido ou expirado.' };
        }

        await c.query(
            'update users set usr_2fa_last_step = $2, usr_2fa_failures = 0, usr_2fa_locked_until = null where usr_id = $1',
            [userId, step],
        );
        return { ok: true };
    });
}

// Liga a 2FA depois de o utilizador provar que a app gera códigos certos.
async function enable(userId, code) {
    const { enabled } = await status(userId);
    if (enabled) throw fail('A autenticação de dois fatores já está ativa.');
    const r = await verifyCode(userId, code, { requireEnabled: false });
    if (!r.ok) throw fail(r.message);
    await db.write('update users set usr_2fa_enabled = true where usr_id = $1 and usr_2fa_secret is not null', [userId]);
}

// Desliga a 2FA. Exige a password e um código: quem só tiver acesso a uma sessão aberta
// (ex.: um computador esquecido com a sessão iniciada) não consegue retirar a proteção.
async function disable(userId, password, code) {
    const { rows } = await db.read('select usr_password, usr_2fa_enabled from users where usr_id = $1', [userId]);
    const u = rows[0];
    if (!u || !u.usr_2fa_enabled) throw fail('A autenticação de dois fatores não está ativa.');
    if (!(await bcrypt.compare(password, u.usr_password))) throw fail('Password incorreta.');

    const r = await verifyCode(userId, code);
    if (!r.ok) throw fail(r.message);

    await db.write(
        `update users set usr_2fa_enabled = false, usr_2fa_secret = null, usr_2fa_last_step = 0,
                usr_2fa_failures = 0, usr_2fa_locked_until = null
          where usr_id = $1`,
        [userId],
    );
}

module.exports = { status, setup, verifyCode, enable, disable };
