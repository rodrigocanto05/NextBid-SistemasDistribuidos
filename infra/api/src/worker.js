// Worker (worker1 e worker2): lê os eventos do RabbitMQ e trata das notificações,
// XP e mensagens no chat. Os dois leem da mesma fila.

const http = require('http');
const config = require('./config');
const log = require('./lib/log');
const db = require('./db/pool');
const schema = require('./db/schema');
const redis = require('./lib/redis');
const emitter = require('./realtime/emitter');
const { RabbitClient } = require('./messaging/rabbit');
const { assertTopology } = require('./messaging/topology');
const { createConsumer } = require('./messaging/consumer');
const notifications = require('./consumers/notifications');
const { ignoreUnhandledRejections, onShutdown } = require('./lib/process');

ignoreUnhandledRejections();

const consumer = createConsumer({ ...notifications, prefetch: config.rabbitmq.prefetch });

const rabbit = new RabbitClient({
    url: config.rabbitmq.url,
    name: config.instanceId,
    topology: assertTopology,
    setup: consumer.setup, // ao ligar ao RabbitMQ
});

const health = http.createServer((req, res) => {
    if (req.url !== '/api/health') {
        res.writeHead(404).end();
        return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(
        JSON.stringify({
            status: 'success',
            instance: config.instanceId,
            role: 'worker',
            queue: notifications.queue,
            rabbitmq: rabbit.isReady() ? 'up' : 'down',
            db_primary: db.status() ? `${db.status().host}:${db.status().port}` : null,
            redis: redis.isReady() ? 'up' : 'down',
            ...consumer.stats(),
            uptime_s: Math.round(process.uptime()),
        }),
    );
});

db.start();
schema.check();
emitter.init();
rabbit.start();
health.listen(config.port, () => log.info(`worker pronto (health na porta ${config.port})`));

onShutdown(async () => {
    await consumer.stop(); // acaba as mensagens a meio
    await rabbit.close();
    health.close();
    await redis.closeAll();
    await db.stop();
});
