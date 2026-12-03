// Publica no RabbitMQ os eventos do outbox (só na API líder).
// Com o RabbitMQ em baixo os eventos ficam à espera na BD.

const config = require('../config');
const outbox = require('../messaging/outbox');
const publisher = require('../messaging/publisher');

// devolve true se ainda houver eventos por publicar
async function tick() {
    if (!publisher.isReady()) return false;
    const sent = await outbox.publishPending(publisher, config.jobs.outboxBatchSize);
    return sent >= config.jobs.outboxBatchSize;
}

module.exports = { tick };
