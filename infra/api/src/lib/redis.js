// Clientes Redis, só para o tempo real entre as APIs.
// Usamos o ioredis porque volta a ligar sozinho quando o Redis volta.

const Redis = require('ioredis');
const config = require('../config');
const log = require('./log');

const clients = [];

// o cliente de subscrição espera pela religação; os outros falham logo
function makeClient(name, { subscriber = false } = {}) {
    if (!config.redisUrl) return null;
    const client = new Redis(config.redisUrl, {
        connectTimeout: 2000,
        maxRetriesPerRequest: subscriber ? null : 1,
        enableOfflineQueue: subscriber,
        retryStrategy: times => Math.min(times * 200, 3000),
    });
    let up = false;
    client.on('ready', () => {
        up = true;
        log.info(`Redis (${name}) ligado`);
    });
    client.on('error', err => {
        if (up) log.warn(`Redis (${name}): ${err.message}`);
        up = false;
    });
    clients.push(client);
    return client;
}

// 'up' se todos os clientes criados por este processo estão ligados
const isReady = () => clients.length > 0 && clients.every(c => c.status === 'ready');

async function closeAll() {
    await Promise.all(clients.map(c => c.quit().catch(() => c.disconnect())));
}

module.exports = { makeClient, isReady, closeAll };
