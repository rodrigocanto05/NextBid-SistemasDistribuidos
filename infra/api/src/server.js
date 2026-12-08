// Arranque da API (api1 e api2): HTTP, Socket.IO e tarefas do líder.

const http = require('http');
const config = require('./config');
const log = require('./lib/log');
const db = require('./db/pool');
const schema = require('./db/schema');
const twofa = require('./services/twofa');
const admins = require('./services/admins'); // sem ADMIN_PASSWORD válida a API não arranca
const realtime = require('./realtime/socket');
const publisher = require('./messaging/publisher');
const jobs = require('./jobs');
const { createApp } = require('./app');
const { ignoreUnhandledRejections, onShutdown } = require('./lib/process');

ignoreUnhandledRejections();

const server = http.createServer(createApp());
realtime.init(server); // Socket.IO, eventos entre APIs pelo RabbitMQ

db.start(); // ligação ao PostgreSQL
// verifica as migrações, anula os segredos 2FA expostos e cifra os que ainda estejam em claro
schema
    .check()
    .then(async ok => {
        if (!ok) return;
        const expostos = await twofa.anularSegredosExpostos();
        if (expostos) log.warn(`2FA: desativada em ${expostos} conta(s) com o segredo cifrado pela chave publicada`);
        const n = await twofa.cifrarSegredosAntigos();
        if (n) log.info(`2FA: ${n} segredo(s) antigo(s) cifrado(s)`);
    })
    .catch(e => log.warn(`2FA: verificação dos segredos no arranque falhou (${e.message})`));

// tira a password pública (nextbid123) às contas de administrador dos dados de teste.
// Repete enquanto não houver BD principal (ex.: arranque durante um failover). Até lá o
// login já recusa essas contas com a password pública (users.verifyCredentials).
(async function protegerAdmins() {
    try {
        const emails = await admins.protegerContasAdmin();
        if (emails.length) log.info(`contas admin com a ADMIN_PASSWORD do .env: ${emails.join(', ')}`);
    } catch (e) {
        log.warn(`contas admin ainda com a password pública; nova tentativa em 5 s (${e.message})`);
        setTimeout(protegerAdmins, 5000).unref();
    }
})();

publisher.start(); // ligação ao RabbitMQ
jobs.start(); // tarefas do líder

server.listen(config.port, () => log.info(`API a ouvir na porta ${config.port}`));

onShutdown(async () => {
    await jobs.stop(); // larga a liderança
    await realtime.close();
    await new Promise(resolve => server.close(resolve));
    await publisher.close();
    await db.stop();
});
