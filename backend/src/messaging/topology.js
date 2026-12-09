// Exchanges e filas do RabbitMQ. Quem publica e quem consome declara o mesmo.
// nextbid.events -> fila notifications (worker1 e worker2) -> DLQ se falhar sempre

const EXCHANGE = 'nextbid.events';
const DEAD_LETTER_EXCHANGE = 'nextbid.events.dlx';

// cada consumidor tem a sua fila (a IA tem a fila ia-fraude)
const QUEUES = {
    notifications: {
        name: 'notifications',
        bindings: ['bid.placed', 'auction.closed'],
        deadLetter: 'notifications.dlq',
        // depois de 10 entregas vai para a DLQ
        deliveryLimit: 10,
    },
};

async function assertTopology(ch) {
    await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
    await ch.assertExchange(DEAD_LETTER_EXCHANGE, 'direct', { durable: true });
    for (const q of Object.values(QUEUES)) {
        await ch.assertQueue(q.deadLetter, { durable: true, arguments: { 'x-queue-type': 'quorum' } });
        await ch.bindQueue(q.deadLetter, DEAD_LETTER_EXCHANGE, q.name);
        await ch.assertQueue(q.name, {
            durable: true,
            arguments: {
                'x-queue-type': 'quorum',
                'x-dead-letter-exchange': DEAD_LETTER_EXCHANGE,
                'x-dead-letter-routing-key': q.name,
                'x-delivery-limit': q.deliveryLimit,
            },
        });
        for (const key of q.bindings) await ch.bindQueue(q.name, EXCHANGE, key);
    }
}

module.exports = { EXCHANGE, DEAD_LETTER_EXCHANGE, QUEUES, assertTopology };
