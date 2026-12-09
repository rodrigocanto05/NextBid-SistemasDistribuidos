// Regras da 2FA (o algoritmo TOTP está em lib/totp.js).
// O segredo fica cifrado na BD (lib/cifra.js); só é decifrado para verificar um código.

const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const db = require('../db/pool');
const totp = require('../lib/totp');
const cifra = require('../lib/cifra');
const log = require('../lib/log');
const { fail } = require('../lib/http');

const MAX_FAILURES = 5; // erros seguidos antes de bloquear
const LOCK_MINUTES = 15; //   duração do bloqueio

const contexto = userId => `usr:${userId}`;

async function status(userId) {
    const { rows } = await db.read('select usr_2fa_enabled from users where usr_id = $1', [userId]);
    return { enabled: !!(rows[0] && rows[0].usr_2fa_enabled) };
}

// gera um segredo e o QR code (a 2FA só fica ativa depois do enable)
async function setup(userId, email) {
    const secret = totp.generateSecret();
    const { rowCount } = await db.write(
        'update users set usr_2fa_secret = $1, usr_2fa_last_step = 0 where usr_id = $2 and not usr_2fa_enabled',
        [cifra.cifrar(secret, contexto(userId)), userId],
    );
    if (!rowCount) throw fail('A autenticação de dois fatores já está ativa.');

    const otpauth = totp.otpauthUrl(secret, email);
    const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 220 });
    return { secret, otpauth, qr };
}

// verifica um código: bloqueia depois de 5 erros e não aceita códigos já usados.
// Não lança erro para o contador de falhas ficar gravado.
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

        let secret;
        try {
            if (cifra.estaCifrado(u.usr_2fa_secret)) {
                secret = cifra.decifrar(u.usr_2fa_secret, contexto(userId));
            } else {
                // segredo antigo, de antes da cifra: cifra-o já
                secret = u.usr_2fa_secret;
                await c.query('update users set usr_2fa_secret = $2 where usr_id = $1', [userId, cifra.cifrar(secret, contexto(userId))]);
            }
        } catch (e) {
            log.error(`2FA: não foi possível decifrar o segredo do utilizador ${userId} (${e.message})`);
            return { ok: false, message: 'Não foi possível verificar o código.' };
        }

        const step = totp.verify(secret, code, u.usr_2fa_last_step);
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

// ativa a 2FA depois do primeiro código certo
async function enable(userId, code) {
    const { enabled } = await status(userId);
    if (enabled) throw fail('A autenticação de dois fatores já está ativa.');
    const r = await verifyCode(userId, code, { requireEnabled: false });
    if (!r.ok) throw fail(r.message);
    await db.write('update users set usr_2fa_enabled = true where usr_id = $1 and usr_2fa_secret is not null', [userId]);
}

// desativar pede a password e um código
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

// no arranque: cifra os segredos guardados antes de existir a cifra
async function cifrarSegredosAntigos() {
    const { rows } = await db.write(
        "select usr_id, usr_2fa_secret from users where usr_2fa_secret is not null and usr_2fa_secret not like 'v1:%'",
    );
    for (const r of rows) {
        await db.write(
            'update users set usr_2fa_secret = $2 where usr_id = $1 and usr_2fa_secret = $3',
            [r.usr_id, cifra.cifrar(r.usr_2fa_secret, contexto(r.usr_id)), r.usr_2fa_secret],
        );
    }
    return rows.length;
}

// No arranque: um segredo cifrado com a chave que esteve publicada no .env.example está exposto
// (quem tiver a BD gera os códigos). A 2FA desse utilizador é desativada e ele recebe um aviso
// para a configurar de novo; o novo segredo já fica cifrado com a DATA_ENC_KEY desta instalação.
async function anularSegredosExpostos() {
    const { rows } = await db.write("select usr_id, usr_2fa_secret from users where usr_2fa_secret like 'v1:%'");
    let n = 0;
    for (const r of rows) {
        if (!cifra.cifradoComChavePublicada(r.usr_2fa_secret, contexto(r.usr_id))) continue;
        const anulado = await db.tx(async c => {
            const { rowCount } = await c.query(
                `update users set usr_2fa_enabled = false, usr_2fa_secret = null, usr_2fa_last_step = 0,
                        usr_2fa_failures = 0, usr_2fa_locked_until = null
                  where usr_id = $1 and usr_2fa_secret = $2`,
                [r.usr_id, r.usr_2fa_secret],
            );
            if (rowCount) {
                await c.query('insert into notifications (not_usr_id, not_message, not_type) values ($1, $2, $3)', [
                    r.usr_id,
                    'A tua autenticação de dois fatores foi desativada por segurança. Ativa-a de novo no teu perfil.',
                    'security',
                ]);
            }
            return rowCount > 0;
        });
        if (anulado) n++;
    }
    return n;
}

module.exports = { status, setup, verifyCode, enable, disable, cifrarSegredosAntigos, anularSegredosExpostos };
