// Eventos que vão para o outbox e depois para o RabbitMQ.

const V = 1;

const EventType = Object.freeze({
    BID_PLACED: 'bid.placed',
    AUCTION_CLOSED: 'auction.closed',
});

// lance aceite: product_id, product_name, bid_id, amount, bidder_id, bidder_name, previous_bidder_id
function bidPlaced(d) {
    return { type: EventType.BID_PLACED, aggregateId: d.product_id, data: d };
}

// leilão fechado: product_id, product_name, seller_id, status, winner_id, winner_name, amount
function auctionClosed(d) {
    return { type: EventType.AUCTION_CLOSED, aggregateId: d.product_id, data: d };
}

// mensagem enviada para o RabbitMQ (id = evt_id do outbox, usado para ignorar repetidos)
function envelope(row) {
    return {
        id: Number(row.evt_id),
        v: V,
        type: row.evt_type,
        occurred_at: row.evt_created_at,
        data: row.evt_payload,
    };
}

function isEnvelope(e) {
    return !!e && Number.isInteger(e.id) && e.id > 0 && typeof e.type === 'string' && e.data && typeof e.data === 'object';
}

module.exports = { V, EventType, bidPlaced, auctionClosed, envelope, isEnvelope };
