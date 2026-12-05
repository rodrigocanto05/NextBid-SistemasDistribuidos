// Arranque da API (api1 e api2): HTTP, Socket.IO e tarefas do líder.

const http = require('http');
const config = require('./config');
const log = require('./lib/log');
const db = require('./db/pool');
const schema = require('./db/schema');
const twofa = require('./services/twofa');
const redis = require('./lib/redis');
const realtime = require('./realtime/socket');
const publisher = require('./messaging/publisher');
const jobs = require('./jobs');
const { createApp } = require('./app');
const { ignoreUnhandledRejections, onShutdown } = require('./lib/process');

ignoreUnhandledRejections();

const server = http.createServer(createApp());
realtime.init(server); // Socket.IO + Redis

db.start(); // ligação ao PostgreSQL
// verifica as migrações e cifra os segredos 2FA que ainda estejam em claro
schema
    .check()
    .then(ok => ok && twofa.cifrarSegredosAntigos())
    .then(n => n && log.info(`2FA: ${n} segredo(s) antigo(s) cifrado(s)`))
    .catch(e => log.warn(`2FA: não foi possível cifrar os segredos antigos (${e.message})`));
publisher.start(); // ligação ao RabbitMQ
jobs.start(); // tarefas do líder

server.listen(config.port, () => log.info(`API a ouvir na porta ${config.port}`));

onShutdown(async () => {
    await jobs.stop(); // larga a liderança
    await realtime.close();
    await new Promise(resolve => server.close(resolve));
    await publisher.close();
    await redis.closeAll();
    await db.stop();
});
