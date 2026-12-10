// Os admins dos dados de teste vêm com a password pública nextbid123.
// No arranque passam a ter a ADMIN_PASSWORD do .env e as sessões antigas deixam de valer.

const bcrypt = require('bcryptjs');
const db = require('../db/pool');

// hash bcrypt de "nextbid123" usado em todas as contas do 02_seed.sql
const SEED_HASH = '$2a$10$Br9bDCKxh9JoSYY2GV7XJeVWaVlLQxIzvkdlMiUaQ4l956KSbfcay';

function lerPassword() {
    if (process.env.NODE_ENV === 'test') return 'password-de-teste-admin';
    const p = process.env.ADMIN_PASSWORD || '';
    if (p.length < 12 || p.startsWith('muda-') || p.includes('nextbid123')) {
        throw new Error(
            'ADMIN_PASSWORD em falta ou fraca no .env (mínimo 12 caracteres e diferente do exemplo; gerar com: openssl rand -hex 12)',
        );
    }
    if (Buffer.byteLength(p) > 72) throw new Error('ADMIN_PASSWORD não pode ter mais de 72 bytes (limite do bcrypt)');
    return p;
}

const PASSWORD = lerPassword();

// true se for um admin que ainda tem a password pública (o login recusa-o)
const temPasswordPublica = u => !!u && u.usr_role === 'admin' && u.usr_password === SEED_HASH;

// devolve os emails das contas alteradas (lista vazia se já estava tudo protegido)
async function protegerContasAdmin() {
    const hash = await bcrypt.hash(PASSWORD, 10);
    // a condição no hash torna isto seguro com as 2 APIs a arrancar ao mesmo tempo:
    // a segunda já não encontra contas com a password antiga
    const { rows } = await db.write(
        `update users set usr_password = $1, usr_token_version = usr_token_version + 1
          where usr_role = 'admin' and usr_password = $2
         returning usr_email`,
        [hash, SEED_HASH],
    );
    return rows.map(r => r.usr_email);
}

module.exports = { protegerContasAdmin, temPasswordPublica, SEED_HASH };
