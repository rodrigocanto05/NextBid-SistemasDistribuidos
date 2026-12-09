// Contas de administrador dos dados de teste.
//
// O 02_seed.sql cria todas as contas com a password nextbid123, que está no README.
// As contas normais podem ficar assim (servem para a turma experimentar o site), mas um
// administrador com essa password, atrás do Cloudflare Tunnel, abre o /estado, o painel
// da IA e as rotas de administração a quem tiver o link.
//
// No arranque, cada conta admin que ainda tenha a password dos dados de teste passa a ter
// a ADMIN_PASSWORD do .env. A versão do token sobe, por isso as sessões abertas com a
// password antiga deixam de valer. Uma conta cuja password já foi mudada não é tocada.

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

// true se for um admin que ainda tem a password pública dos dados de teste.
// O login recusa estas contas, por isso a password pública nunca serve para entrar como
// admin, mesmo antes de protegerContasAdmin() correr (ex.: arranque durante um failover).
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
