// Arranque da API (api1 e api2): HTTP, Socket.IO e tarefas do líder.

const http = require('http');
const config = require('./config');
const log = require('./lib/log');
const db = require('./db/pool');
const schema = require('./db/schema');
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
schema.check(); // verifica as migrações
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
