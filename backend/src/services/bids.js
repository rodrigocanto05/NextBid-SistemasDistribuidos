// Lances. Dentro da transação fica só o que tem de ser atómico:
// lock do leilão, validações, saldos, insert do lance e evento no outbox.
// Os avisos, o XP e o chat são feitos depois pelo worker.
// Usamos FOR NO KEY UPDATE em vez de FOR UPDATE porque com o worker a escrever
// ao mesmo tempo o FOR UPDATE dava deadlocks.

const db = require('../db/pool');
const { fail, fmtCr } = require('../lib/http');
const realtime = require('../realtime/socket');
const events = require('../messaging/events');

async function placeBid(userId, productId, amount, requestId = null) {
    let result;
    try {
        result = await placeBidTx(userId, productId, amount, requestId);
    } catch (err) {
        if (err.code === '23505' && err.constraint === 'uq_bid_request') {
            const { rows } = await db.read('select usr_balance from users where usr_id = $1', [userId]);
            return { status: 'success', message: 'Licitação aceite!', new_balance: Number(rows[0].usr_balance), duplicate: true };
        }
        throw err;
    }

    // só depois do commit avisa os browsers
    if (result.realtime) realtime.toAuction(productId, 'bid:new', result.realtime);
    return result.response;
}

// Cada query é uma ida e volta à BD com o lock do leilão preso. Antes eram 11 por lance
// (lock seguro durante 9); agora são 5 (begin, lock, leitura, escrita, commit), com o lock
// seguro durante 3. Mesmas regras e mesma ordem de locks.
function placeBidTx(userId, productId, amount, requestId) {
    return db.tx(async c => {
        // 1. lock do leilão + pedido repetido (Idempotency-Key) na mesma ida à BD.
        // Se um pedido igual fizer commit enquanto esperamos pelo lock, esta leitura não o vê,
        // mas o insert do lance falha no uq_bid_request e o placeBid trata como repetido.
        const p = (
            await c.query(
                `select p.prd_start_price, p.prd_usr_id, p.prd_status, p.prd_name, p.prd_ends_at < now() as has_ended,
                        d.usr_balance as dup_balance
                   from product p
                   left join lateral (
                        select u.usr_balance from bid b join users u on u.usr_id = b.bid_usr_id
                         where b.bid_usr_id = $2 and b.bid_request_id = $3::varchar
                   ) d on $3::varchar is not null
                  where p.prd_id = $1
                    for no key update of p`,
                [productId, userId, requestId],
            )
        ).rows[0];

        // 2. pedido repetido
        if (p && p.dup_balance !== null) {
            return {
                response: { status: 'success', message: 'Licitação aceite!', new_balance: Number(p.dup_balance), duplicate: true },
            };
        }

        // 3. Regras do leilão
        if (!p || p.prd_status !== 'active') throw fail('Este leilão já não está ativo.');
        if (p.has_ended) throw fail('Este leilão já terminou.');
        if (p.prd_usr_id === userId) throw fail('Não podes licitar no teu próprio leilão.');

        // 4. lance mais alto, nº de lances e lock dos saldos (meu e do anterior) numa só query.
        // É uma query nova depois do lock, por isso vê todos os lances já confirmados.
        // Os saldos ficam bloqueados por ordem de usr_id (evita deadlocks), como antes.
        const rows = (
            await c.query(
                `with prev as (
                     select bid_usr_id, bid_amount from bid where bid_prd_id = $1
                      order by bid_amount desc, bid_id desc limit 1
                 )
                 select u.usr_id, u.usr_balance, u.usr_name,
                        (select bid_usr_id from prev) as prev_usr_id,
                        (select bid_amount from prev) as prev_amount,
                        (select count(*)::int from bid where bid_prd_id = $1) as total
                   from users u
                  where u.usr_id = $2 or u.usr_id = (select bid_usr_id from prev)
                  order by u.usr_id
                    for no key update of u`,
                [productId, userId],
            )
        ).rows;
        const me = rows.find(r => r.usr_id === userId);
        const prev = me.prev_usr_id === null ? null : { bid_usr_id: me.prev_usr_id, bid_amount: me.prev_amount, total: me.total };

        const minimum = prev ? Number(prev.bid_amount) : Number(p.prd_start_price);
        if (amount <= minimum) throw fail(`A tua licitação deve ser superior a ${fmtCr(minimum)}`);

        const selfRefund = prev && prev.bid_usr_id === userId ? Number(prev.bid_amount) : 0;
        const effective = Number(me.usr_balance) + selfRefund;
        if (effective < amount) {
            throw fail(`Saldo insuficiente. Tens ${fmtCr(effective)} disponíveis mas a licitação é de ${fmtCr(amount)}.`, {
                code: 'insufficient_funds',
                balance: effective,
                required: amount,
            });
        }

        // 5. Escrita numa só ida à BD: lance, saldos (escrow), transações e evento no outbox.
        // Os saldos vão num único update com a variação de cada um: o Postgres não deixa
        // atualizar a mesma linha duas vezes no mesmo statement (caso de cobrir o próprio lance).
        const deltas = new Map([[userId, -amount]]);
        const ledger = []; // [usr_id, tipo, valor, descrição], pela ordem de antes
        if (prev) {
            const prevId = prev.bid_usr_id;
            const prevAmt = Number(prev.bid_amount);
            deltas.set(prevId, (deltas.get(prevId) || 0) + prevAmt);
            ledger.push([
                prevId,
                'deposit',
                prevAmt,
                prevId === userId ? `Reembolso da licitação anterior no leilão #${productId}` : `Reembolso por ter sido coberto no leilão #${productId}`,
            ]);
        }
        ledger.push([userId, 'debit', amount, `Licitação no leilão #${productId}`]);

        const bidderName = me.usr_name || 'Alguém';
        const evt = events.bidPlaced({
            product_id: productId,
            product_name: p.prd_name,
            bid_id: null, // preenchido no SQL com o id do lance
            amount,
            bidder_id: userId,
            bidder_name: bidderName,
            previous_bidder_id: prev ? prev.bid_usr_id : null,
        });

        const bid = (
            await c.query(
                `with b as (
                     insert into bid (bid_amount, bid_usr_id, bid_prd_id, bid_request_id)
                     values ($1, $2, $3, $4) returning bid_id, bid_created_at
                 ), saldos as (
                     update users u set usr_balance = u.usr_balance + d.delta
                       from unnest($5::int[], $6::numeric[]) as d(usr_id, delta)
                      where u.usr_id = d.usr_id
                     returning u.usr_id, u.usr_balance
                 ), mov as (
                     insert into transactions (tra_usr_id, tra_type, tra_amount, tra_description)
                     select * from unnest($7::int[], $8::text[], $9::numeric[], $10::varchar[])
                 ), evt as (
                     insert into outbox (evt_type, evt_aggregate_id, evt_payload)
                     select $11, $12, $13::jsonb || jsonb_build_object('bid_id', b.bid_id) from b
                 )
                 select b.bid_id, b.bid_created_at, (select usr_balance from saldos where usr_id = $2) as new_balance
                   from b`,
                [
                    amount,
                    userId,
                    productId,
                    requestId,
                    [...deltas.keys()],
                    [...deltas.values()],
                    ledger.map(l => l[0]),
                    ledger.map(l => l[1]),
                    ledger.map(l => l[2]),
                    ledger.map(l => l[3]),
                    evt.type,
                    evt.aggregateId,
                    evt.data,
                ],
            )
        ).rows[0];
        const newBalance = Number(bid.new_balance);

        return {
            response: { status: 'success', message: 'Licitação aceite!', new_balance: newBalance },
            realtime: {
                product_id: productId,
                bid_id: bid.bid_id,
                amount,
                bidder_id: userId,
                bidder_name: bidderName,
                bid_count: (prev ? prev.total : 0) + 1,
                created_at: bid.bid_created_at,
            },
        };
    });
}

async function getByProduct(productId, limit = 20) {
    const { rows } = await db.read(
        `select b.bid_id, b.bid_amount, b.bid_created_at,
                u.usr_id as bidder_id, u.usr_name as bidder_name, u.usr_photo as bidder_photo
           from bid b join users u on b.bid_usr_id = u.usr_id
          where b.bid_prd_id = $1
          order by b.bid_amount desc, b.bid_created_at desc
          limit $2`,
        [productId, limit],
    );
    return rows;
}

async function getByUser(userId, limit = 50) {
    const { rows } = await db.read(
        `select b.bid_id, b.bid_amount, b.bid_created_at,
                p.prd_id, p.prd_name, p.prd_status, p.prd_ends_at,
                (select max(bid_amount) from bid where bid_prd_id = p.prd_id) as current_highest,
                (select img_path from product_image where img_prd_id = p.prd_id
                  order by img_is_primary desc, img_id asc limit 1) as main_image
           from bid b join product p on b.bid_prd_id = p.prd_id
          where b.bid_usr_id = $1
          order by b.bid_created_at desc
          limit $2`,
        [userId, limit],
    );
    return rows.map(r => ({ ...r, is_winning: Number(r.bid_amount) >= Number(r.current_highest) }));
}

module.exports = { placeBid, getByProduct, getByUser };
