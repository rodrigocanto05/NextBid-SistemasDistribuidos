// Permite ao worker mandar eventos Socket.IO para os browsers, pelo Redis.

const { Emitter } = require('@socket.io/redis-emitter');
const config = require('../config');
const log = require('../lib/log');
const { makeClient } = require('../lib/redis');

let emitter;

function get() {
    if (emitter === undefined) {
        const client = makeClient('socket-emitter');
        emitter = client ? new Emitter(client) : null;
        if (!emitter) log.warn('REDIS_URL vazio: o worker não avisa os browsers (ficam com o polling)');
    }
    return emitter;
}

// mesmas salas do socket.js
function toAuction(productId, event, payload) {
    const e = get();
    if (!e) return;
    try {
        e.to([`auction:${productId}`, 'dashboard']).emit(event, { ...payload, instance: config.instanceId });
    } catch (err) {
        log.warn(`falha a emitir ${event}: ${err.message}`);
    }
}

module.exports = { toAuction, init: get };
