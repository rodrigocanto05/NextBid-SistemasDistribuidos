// Leilões.

const db = require('../db/pool');
const { fail, fmtCr } = require('../lib/http');
const { chatSystem, MAIN_IMAGE, CURRENT_BID, BID_COUNT } = require('./common');
const realtime = require('../realtime/socket');
const outbox = require('../messaging/outbox');
const events = require('../messaging/events');
const log = require('../lib/log');

async function getActive(lat = null, lng = null, radius = 50, type = null) {
    const geo = lat !== null && lng !== null;
    const distance = geo
        ? `, (6371 * acos(least(1, greatest(-1,
                cos(radians($1)) * cos(radians(p.prd_latitude)) * cos(radians(p.prd_longitude) - radians($2))
              + sin(radians($1)) * sin(radians(p.prd_latitude)))))) as distance`
        : '';
    const sql = `
        select * from (
            select p.*, c.cat_name,
                   ${MAIN_IMAGE} as main_image,
                   ${CURRENT_BID} as current_bid,
                   ${BID_COUNT} as bid_count
                   ${distance}
              from product p join category c on p.prd_cat_id = c.cat_id
             where p.prd_status = 'active'
        ) t
        where true
        ${geo ? 'and t.distance <= $3' : ''}
        ${type ? `and t.prd_type = $${geo ? 4 : 1}` : ''}
        order by t.prd_id desc`;
    const params = geo ? [lat, lng, radius] : [];
    if (type) params.push(type);
    const { rows } = await db.read(sql, params);
    return rows;
}

async function getById(productId) {
    const { rows } = await db.read(
        `select p.*, c.cat_name,
                u.usr_name as seller_name, u.usr_photo as seller_photo, u.usr_id as seller_id,
                (select avg(rev_rating) from review where rev_reviewed_usr_id = u.usr_id) as seller_rating,
                (select count(*)::int from review where rev_reviewed_usr_id = u.usr_id) as seller_reviews,
                ${CURRENT_BID} as current_bid,
                ${BID_COUNT} as bid_count
           from product p
           join category c on p.prd_cat_id = c.cat_id
           join users u on p.prd_usr_id = u.usr_id
          where p.prd_id = $1`,
        [productId],
    );
    if (!rows[0]) return null;
    const product = rows[0];
    const [images, attributes] = await Promise.all([
        db.read(
            `select img_id, img_path, img_is_primary from product_image
              where img_prd_id = $1 order by img_is_primary desc, img_id asc`,
            [productId],
        ),
        db.read(
            'select atr_id, atr_name, atr_value from product_attribute where atr_prd_id = $1 order by atr_name',
            [productId],
        ),
    ]);
    product.images = images.rows;
    product.attributes = attributes.rows;
    return product;
}

async function getBySeller(sellerId, status = null) {
    const params = [sellerId];
    let sql = `select p.*, c.cat_name, ${MAIN_IMAGE} as main_image, ${CURRENT_BID} as current_bid
                 from product p join category c on p.prd_cat_id = c.cat_id
                where p.prd_usr_id = $1`;
    if (status !== null) {
        sql += ' and p.prd_status = $2';
        params.push(status);
    }
    sql += ' order by p.prd_created_at desc';
    return (await db.read(sql, params)).rows;
}

async function getByWinner(winnerId) {
    const { rows } = await db.read(
        `select p.*, c.cat_name, u.usr_name as seller_name,
                ${MAIN_IMAGE} as main_image, ${CURRENT_BID} as final_price
           from product p
           join category c on p.prd_cat_id = c.cat_id
           join users u on p.prd_usr_id = u.usr_id
          where p.prd_winner_usr_id = $1
          order by p.prd_ends_at desc`,
        [winnerId],
    );
    return rows;
}

// cria o leilão com as imagens e a mensagem inicial no chat (uma transação)
async function create(data) {
    return db.tx(async c => {
        let location = data.location;
        if (!location) {
            const r = await c.query('select usr_location from users where usr_id = $1', [data.userId]);
            location = (r.rows[0] && r.rows[0].usr_location ? r.rows[0].usr_location : '').trim();
        }

        let ends;
        try {
            ends = (
                await c.query(
                    `select $1::timestamptz as ends_at, $1::timestamptz < now() + interval '58 minutes' as too_soon`,
                    [data.endsAt],
                )
            ).rows[0];
        } catch {
            throw fail('Data de fim inválida.');
        }
        if (ends.too_soon) throw fail('O leilão tem de durar pelo menos 1 hora.');

        const cat = (await c.query('select cat_type from category where cat_id = $1', [data.categoryId])).rows[0];
        if (!cat) throw fail('Categoria inválida.');
        if (cat.cat_type !== data.type) {
            throw fail(data.type === 'service' ? 'Escolhe uma categoria de serviços.' : 'Escolhe uma categoria de produtos.');
        }

        const productId = (
            await c.query(
                `insert into product (prd_name, prd_description, prd_cat_id, prd_type, prd_condition, prd_start_price,
                                      prd_location, prd_latitude, prd_longitude, prd_ends_at, prd_usr_id)
                 values ($1, $2, $3, $11, $4, $5, $6, $7, $8, $9, $10) returning prd_id`,
                [
                    data.name,
                    data.description,
                    data.categoryId,
                    data.condition,
                    data.price,
                    location,
                    data.lat,
                    data.lng,
                    ends.ends_at,
                    data.userId,
                    data.type,
                ],
            )
        ).rows[0].prd_id;

        // todas as fotos num só INSERT (antes era uma ida à BD por foto, até 15)
        if (data.imagePaths.length) {
            await c.query(
                `insert into product_image (img_path, img_prd_id, img_is_primary)
                 select path, $2, ord = 1 from unnest($1::text[]) with ordinality as t(path, ord) order by ord`,
                [data.imagePaths, productId],
            );
        }

        await chatSystem(c, productId, `🎬 O leilão começou! Preço inicial: ${fmtCr(data.price)}`);
        return productId;
    });
}

// cancelar: o lock no produto impede que entre um lance ao mesmo tempo
async function cancel(productId, userId) {
    return db.tx(async c => {
        const p = (await c.query('select prd_usr_id, prd_status from product where prd_id = $1 for no key update', [productId]))
            .rows[0];
        if (!p) throw fail('Leilão não encontrado.');
        if (p.prd_usr_id !== userId) throw fail('Sem permissão.');
        if (p.prd_status !== 'active') throw fail('Leilão não está ativo.');

        const n = (await c.query('select count(*)::int as n from bid where bid_prd_id = $1', [productId])).rows[0].n;
        if (n > 0) throw fail('Não podes cancelar com licitações.');

        await c.query(`update product set prd_status = 'expired' where prd_id = $1`, [productId]);
        return { status: 'success', message: 'Leilão cancelado.' };
    });
}

// Fecho de leilões: estado, pagamento ao vendedor e evento na mesma transação.
// Os avisos e o chat são feitos depois pelo worker.

async function closeExpired() {
    const due = (
        await db.read(
            `select prd_id from product where prd_status = 'active' and prd_ends_at < now() order by prd_ends_at limit 50`,
        )
    ).rows;

    let closed = 0;
    for (const { prd_id: id } of due) {
        try {
            const ev = await closeOne(id);
            if (ev) {
                closed++;
                realtime.toAuction(id, 'auction:closed', ev);
            }
        } catch (err) {
            log.error(`erro ao fechar leilão ${id}: ${err.message}`);
        }
    }
    return closed;
}

function closeOne(id) {
    return db.tx(async c => {
        const p = (
            await c.query(
                `select prd_id, prd_name, prd_usr_id from product
                  where prd_id = $1 and prd_status = 'active' and prd_ends_at < now()
                  for no key update skip locked`,
                [id],
            )
        ).rows[0];
        if (!p) return null; // já foi fechado

        const winner = (
            await c.query(
                `select b.bid_usr_id, b.bid_amount, u.usr_name from bid b join users u on u.usr_id = b.bid_usr_id
                  where b.bid_prd_id = $1 order by b.bid_amount desc, b.bid_id desc limit 1`,
                [id],
            )
        ).rows[0];

        const closed = {
            product_id: id,
            product_name: p.prd_name,
            seller_id: p.prd_usr_id,
            status: winner ? 'sold' : 'expired',
            winner_id: winner ? winner.bid_usr_id : null,
            winner_name: winner ? winner.usr_name : null,
            amount: winner ? Number(winner.bid_amount) : null,
        };

        if (!winner) {
            await c.query(`update product set prd_status = 'expired' where prd_id = $1`, [id]);
        } else {
            await c.query(`update product set prd_status = 'sold', prd_winner_usr_id = $1 where prd_id = $2`, [closed.winner_id, id]);
            // o valor do vencedor já estava retido desde o lance, só se paga ao vendedor
            await c.query('update users set usr_balance = usr_balance + $1 where usr_id = $2', [closed.amount, p.prd_usr_id]);
            await c.query(`insert into transactions (tra_usr_id, tra_type, tra_amount, tra_description) values ($1, 'deposit', $2, $3)`, [
                p.prd_usr_id,
                closed.amount,
                `Venda do leilão #${id} - ${p.prd_name}`,
            ]);
        }
        await outbox.enqueue(c, events.auctionClosed(closed));

        // Evento de tempo real (emitido depois do commit, em closeExpired)
        return { product_id: id, status: closed.status, winner_id: closed.winner_id, amount: closed.amount };
    });
}

// avisa quem tem o leilão nos favoritos na última hora
// Um só INSERT ... SELECT para todos os favoritos (antes eram 2 idas à BD por favorito).
// A própria mensagem serve para não repetir o aviso em 24 h, como no notifyOnce.
async function notifyFavoritesEnding() {
    const { rowCount } = await db.write(
        `insert into notifications (not_usr_id, not_message, not_type)
         select f.fav_usr_id, m.msg, 'favorite_ending'
           from product_favorite f
           join product p on f.fav_prd_id = p.prd_id
          cross join lateral (select format('O leilão favorito ''%s'' termina em menos de 1 hora!', p.prd_name) as msg) m
          where p.prd_status = 'active' and p.prd_ends_at between now() and now() + interval '1 hour'
            and not exists (
                select 1 from notifications n
                 where n.not_usr_id = f.fav_usr_id and n.not_type = 'favorite_ending'
                   and n.not_message = m.msg and n.not_created_at >= now() - interval '24 hours')`,
    );
    return rowCount;
}

module.exports = { getActive, getById, getBySeller, getByWinner, create, cancel, closeExpired, notifyFavoritesEnding };
