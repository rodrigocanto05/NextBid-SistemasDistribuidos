// Tempo real entre processos pelo RabbitMQ (substitui o Redis).
//
// Exchange fanout "nextbid.realtime": cada API declara uma fila exclusiva sua,
// ligada ao exchange, e entrega o que lá chega aos browsers ligados a ela.
// Quem publica (as APIs e os workers) não precisa de saber quantas APIs há.
//
// A fila exclusiva vive no nó RabbitMQ a que a API está ligada. Se esse nó cair,
// a fila desaparece com a ligação; a API liga a outro nó e declara outra.
// Mensagens de tempo real não precisam de durabilidade: o que se perder durante
// a troca de nó o browser recupera no polling seguinte.

const config = require('../config');
const log = require('../lib/log');
const { RabbitClient } = require('../messaging/rabbit');

const EXCHANGE = 'nextbid.realtime';
// mensagem que fique na fila mais do que isto já não interessa
const TTL_MS = 10000;

async function assertExchange(ch) {
    await ch.assertExchange(EXCHANGE, 'fanout', { durable: true });
}

// onMessage({ rooms, event, payload }) só nas APIs; sem ele o processo só publica
function start({ name, onMessage = null }) {
    const client = new RabbitClient({
        urls: config.rabbitmq.urls,
        name,
        topology: assertExchange,
        setup: async ch => {
            if (!onMessage) return;
            const { queue } = await ch.assertQueue('', {
                exclusive: true,
                autoDelete: true,
                arguments: { 'x-message-ttl': TTL_MS },
            });
            await ch.bindQueue(queue, EXCHANGE, '');
            await ch.consume(
                queue,
                msg => {
                    if (!msg) return; // fila apagada pelo broker: a ligação vai ser refeita
                    try {
                        onMessage(JSON.parse(msg.content.toString('utf8')));
                    } catch (err) {
                        log.warn(`tempo real: mensagem ignorada (${err.message})`);
                    }
                },
                { noAck: true },
            );
        },
    });
    return client.start();
}

// devolve false se o RabbitMQ não estiver disponível (quem chama decide o que fazer)
function publish(client, rooms, event, payload) {
    if (!client) return false;
    const body = Buffer.from(JSON.stringify({ rooms, event, payload }));
    return client.publish(EXCHANGE, '', body, { contentType: 'application/json', expiration: String(TTL_MS) });
}

module.exports = { EXCHANGE, start, publish };
