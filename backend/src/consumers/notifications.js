// O que o worker faz com cada evento: avisos, XP e mensagens no chat.
// Corre dentro da transação do consumer.js, por isso cada evento só conta uma vez.

const { fmtCr } = require('../lib/http');
const { notify, chatSystem, giveRandomXp } = require('../services/common');
const { EventType } = require('../messaging/events');
const { QUEUES } = require('../messaging/topology');
const realtime = require('../realtime/emitter');
const log = require('../lib/log');

// lance aceite
async function onBidPlaced(c, d) {
    const outbid = d.previous_bidder_id && d.previous_bidder_id !== d.bidder_id ? d.previous_bidder_id : null;
    if (outbid) {
        await notify(
            c,
            outbid,
            `Alguém cobriu a tua oferta em '${d.product_name}'! Nova licitação de ${fmtCr(d.amount)}. O valor foi devolvido ao teu saldo.`,
            'bid_outbid',
        );
    }

    // aviso para quem tem o leilão nos favoritos (um só INSERT)
    await c.query(
        `insert into notifications (not_usr_id, not_message, not_type)
         select fav_usr_id, $2, 'favorite_bid' from product_favorite
          where fav_prd_id = $1 and fav_usr_id <> all($3::int[])`,
        [d.product_id, `Novo lance em '${d.product_name}' — agora em ${fmtCr(d.amount)}.`, [d.bidder_id, outbid || d.bidder_id]],
    );

    const chtId = await chatSystem(c, d.product_id, `💰 ${d.bidder_name} licitou ${fmtCr(d.amount)}`);
    await giveRandomXp(c, d.bidder_id, `Licitação no produto #${d.product_id}`);
    log.info(`evento bid.placed do leilão #${d.product_id} (${fmtCr(d.amount)}): chat, avisos e XP feitos`);
    return { product_id: d.product_id, cht_id: chtId };
}

// leilão fechado
async function onAuctionClosed(c, d) {
    let text = '🏁 Leilão terminado sem licitações.';
    if (d.status === 'sold') {
        await notify(c, d.winner_id, `Parabéns! Ganhaste o leilão de ${d.product_name} por ${fmtCr(d.amount)}!`, 'auction_won');
        await notify(c, d.seller_id, `O teu leilão de ${d.product_name} foi vendido por ${fmtCr(d.amount)}!`, 'auction_sold');
        text = `🏁 Leilão terminado! Vencedor: ${d.winner_name || 'Vencedor'} por ${fmtCr(d.amount)}`;
    }
    const chtId = await chatSystem(c, d.product_id, text);
    if (d.status === 'sold') await giveRandomXp(c, d.winner_id, `Vitória no leilão #${d.product_id}`);
    return { product_id: d.product_id, cht_id: chtId };
}

// depois do commit avisa a página do leilão que há mensagem nova no chat
function afterCommit(result) {
    if (result && result.cht_id) realtime.toAuction(result.product_id, 'chat:new', result);
}

module.exports = {
    name: 'notifications',
    queue: QUEUES.notifications.name,
    handlers: {
        [EventType.BID_PLACED]: onBidPlaced,
        [EventType.AUCTION_CLOSED]: onAuctionClosed,
    },
    afterCommit,
};
