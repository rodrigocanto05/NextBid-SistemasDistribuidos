// Consumo de uma fila do RabbitMQ:
// - ack só depois do commit (se o worker morrer, a mensagem volta à fila)
// - cada evento fica em processed_event, por isso uma repetição é ignorada
// - erros temporários da BD: tenta outra vez; mensagem inválida vai para a DLQ

const db = require('../db/pool');
const log = require('../lib/log');
const { isEnvelope } = require('./events');

const TRANSIENT_CODES = new Set(['40P01', '40001', '53300', '57014']); // erros temporários
const isTransient = err => !!err && (err.status === 503 || db.isConnectionError(err) || TRANSIENT_CODES.has(err.code));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const safely = fn => {
    try {
        fn();
    } catch {
        /* canal já fechado, a mensagem volta a ser entregue */
    }
};

// opts: name, queue, prefetch, handlers por tipo de evento, afterCommit (opcional)
function createConsumer({ name, queue, prefetch, handlers, afterCommit }) {
    const stats = { processed: 0, duplicates: 0, dead_lettered: 0, retries: 0, in_flight: 0, last_event_id: null, last_at: null };
    const inFlight = new Set();
    const unknownTypes = new Set();
    let current = null; // { ch, tag }
    let stopping = false;

    function processOnce(env) {
        return db.tx(async c => {
            const fresh = await c.query(
                'insert into processed_event (pev_consumer, pev_evt_id) values ($1, $2) on conflict do nothing',
                [name, env.id],
            );
            if (!fresh.rowCount) return { duplicate: true };
            // só os handlers próprios (um tipo como "constructor" não pode chegar ao protótipo)
            const handler = Object.hasOwn(handlers, env.type) ? handlers[env.type] : null;
            if (!handler) {
                if (!unknownTypes.has(env.type)) log.warn(`${name}: tipo de evento sem handler (${env.type}); ignorado`);
                unknownTypes.add(env.type);
                return { duplicate: false, result: null };
            }
            return { duplicate: false, result: await handler(c, env.data, env) };
        });
    }

    async function onMessage(ch, msg) {
        let env = null;
        try {
            env = JSON.parse(msg.content.toString('utf8'));
        } catch {
            /* fica null */
        }
        if (!isEnvelope(env)) {
            stats.dead_lettered++;
            log.error(`${name}: mensagem inválida (${msg.properties.messageId || 'sem id'}); enviada para a DLQ`);
            safely(() => ch.nack(msg, false, false));
            return;
        }
        for (let attempt = 1; ; attempt++) {
            try {
                const out = await processOnce(env);
                safely(() => ch.ack(msg));
                stats.last_event_id = env.id;
                stats.last_at = new Date().toISOString();
                if (out.duplicate) stats.duplicates++;
                else {
                    stats.processed++;
                    if (afterCommit && out.result) afterCommit(out.result, env);
                }
                return;
            } catch (err) {
                if (isTransient(err)) {
                    if (stopping) {
                        safely(() => ch.nack(msg, false, true)); // a terminar: outro worker trata dela
                        return;
                    }
                    stats.retries++;
                    if (attempt === 1 || attempt % 20 === 0) {
                        log.warn(`${name}: evento ${env.id} à espera da BD (${err.message}); tentativa ${attempt}`);
                    }
                    await sleep(Math.min(5000, 250 * 2 ** Math.min(attempt - 1, 5)));
                    continue;
                }
                stats.dead_lettered++;
                log.error(`${name}: evento ${env.id} (${env.type}) falhou e foi para a DLQ: ${err.message}`);
                safely(() => ch.nack(msg, false, false));
                return;
            }
        }
    }

    function track(promise) {
        stats.in_flight++;
        inFlight.add(promise);
        promise
            .catch(err => log.error(`${name}: erro inesperado: ${err.stack || err}`))
            .finally(() => {
                inFlight.delete(promise);
                stats.in_flight--;
            });
    }

    // Corre a cada (re)ligação ao RabbitMQ (ver messaging/rabbit.js)
    async function setup(ch) {
        await ch.prefetch(prefetch);
        const { consumerTag } = await ch.consume(
            queue,
            msg => {
                if (msg === null) {
                    // o broker cancelou a subscrição: fecha o canal para voltar a ligar
                    log.warn(`${name}: subscrição de ${queue} cancelada pelo broker`);
                    ch.close().catch(() => {});
                    return;
                }
                track(onMessage(ch, msg));
            },
            { noAck: false },
        );
        current = { ch, tag: consumerTag };
        log.info(`${name}: a consumir a fila ${queue} (prefetch ${prefetch})`);
    }

    // para de receber e espera pelas mensagens a meio
    async function stop() {
        stopping = true;
        if (current) await current.ch.cancel(current.tag).catch(() => {});
        await Promise.allSettled([...inFlight]);
    }

    return { setup, stop, stats: () => ({ ...stats }) };
}

module.exports = { createConsumer, isTransient };
