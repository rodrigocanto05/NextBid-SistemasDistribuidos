// Transactional outbox: o evento é gravado na mesma transação do lance.
// Depois o relay da API líder publica-o no RabbitMQ e marca-o como publicado.
// Assim não há lances sem evento nem eventos sem lance.

const db = require('../db/pool');
const { EXCHANGE } = require('./topology');
const { envelope } = require('./events');

async function enqueue(c, event) {
    const { rows } = await c.query(
        'insert into outbox (evt_type, evt_aggregate_id, evt_payload) values ($1, $2, $3) returning evt_id',
        [event.type, event.aggregateId, event.data],
    );
    return Number(rows[0].evt_id);
}

function toMessage(row) {
    const env = envelope(row);
    return {
        routingKey: env.type,
        content: Buffer.from(JSON.stringify(env)),
        options: {
            persistent: true, // mensagem guardada em disco
            contentType: 'application/json',
            messageId: String(env.id),
            type: env.type,
            timestamp: Math.floor(new Date(row.evt_created_at).getTime() / 1000),
            appId: 'nextbid-api',
        },
    };
}

// "skip locked" para dois relays nunca apanharem o mesmo evento
async function publishPending(publisher, batchSize) {
    return db.tx(async c => {
        const { rows } = await c.query(
            `select evt_id, evt_type, evt_payload, evt_created_at
               from outbox
              where evt_published_at is null
              order by evt_id
              limit $1
                for update skip locked`,
            [batchSize],
        );
        if (!rows.length) return 0;
        await publisher.publishAll(EXCHANGE, rows.map(toMessage));
        await c.query('update outbox set evt_published_at = now() where evt_id = any($1::bigint[])', [rows.map(r => r.evt_id)]);
        return rows.length;
    });
}

// para a página /estado
async function stats() {
    const { rows } = await db.read(
        `select count(*)::int as pending,
                extract(epoch from now() - min(evt_created_at))::int as oldest_s
           from outbox where evt_published_at is null`,
    );
    return { pending: rows[0].pending, oldest_pending_s: rows[0].oldest_s };
}

module.exports = { enqueue, publishPending, stats };
