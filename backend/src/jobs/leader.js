// Eleição de líder entre as 2 APIs com um advisory lock do PostgreSQL.
// Quem tem o lock é a líder. Se cair, a ligação fecha e a outra API fica com o lock.

const { Client } = require('pg');
const db = require('../db/pool');
const config = require('../config');
const log = require('../lib/log');

const LOCK_ID = 4242; // igual nas 2 APIs

let client = null; // ligação que segura o lock
let lockedOn = null; // nó onde está o lock
let timer = null;
let checking = false;

async function drop(reason) {
    if (!client) return;
    log.warn(`deixei de ser a líder (${reason})`);
    require('../lib/audit').registar('sistema', `deixou de ser a LÍDER (${reason})`, { nivel: 'aviso' });
    const c = client;
    client = null;
    lockedOn = null;
    await c.end().catch(() => {});
}

async function check() {
    if (checking) return;
    checking = true;
    try {
        const primary = db.status();
        if (!primary) return void (await drop('sem BD principal'));
        const where = `${primary.host}:${primary.port}`;

        if (client) {
            if (lockedOn !== where) return void (await drop('o principal mudou'));
            try {
                await client.query('select 1');
                return;
            } catch {
                return void (await drop('ligação perdida'));
            }
        }

        const c = new Client(db.connOptions(primary));
        c.on('error', () => {});
        try {
            await c.connect();
            const { rows } = await c.query('select pg_try_advisory_lock($1) as ok', [LOCK_ID]);
            if (rows[0].ok) {
                client = c;
                lockedOn = where;
                log.info(`sou a líder (lock em ${primary.host}): fecho de leilões e relay do outbox`);
                require('../lib/audit').registar('sistema', `passou a ser a LÍDER (fecho de leilões e outbox; lock em ${primary.host})`);
                return;
            }
        } catch {
            // BD indisponível: tenta na próxima verificação
        }
        await c.end().catch(() => {});
    } finally {
        checking = false;
    }
}

module.exports = {
    start() {
        timer = setInterval(check, config.jobs.leaderCheckMs);
        timer.unref();
        setTimeout(check, 500).unref();
    },
    async stop() {
        clearInterval(timer);
        await drop('a terminar');
    },
    isLeader: () => !!client,
};
