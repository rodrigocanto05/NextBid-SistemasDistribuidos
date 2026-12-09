// Permite ao worker mandar eventos Socket.IO para os browsers:
// publica no exchange nextbid.realtime e as APIs entregam aos clientes ligados a elas.

const config = require('../config');
const log = require('../lib/log');
const bus = require('./bus');

let client;
let warned = false;

function init() {
    if (client === undefined) {
        client = config.rabbitmq.enabled ? bus.start({ name: `${config.instanceId}-realtime` }) : null;
        if (!client) log.warn('RABBITMQ_HOSTS vazio: o worker não avisa os browsers (ficam com o polling)');
    }
    return client;
}

// mesmas salas do socket.js
function toAuction(productId, event, payload) {
    const ok = bus.publish(init(), [`auction:${productId}`, 'dashboard'], event, { ...payload, instance: config.instanceId });
    if (!ok && !warned) log.warn(`tempo real indisponível: ${event} não foi enviado (os browsers apanham no polling)`);
    warned = !ok;
}

const isReady = () => !!client && client.isReady();

async function close() {
    if (client) await client.close();
}

module.exports = { toAuction, init, isReady, close };
