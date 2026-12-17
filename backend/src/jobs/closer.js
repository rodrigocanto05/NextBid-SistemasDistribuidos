// Fecha os leilões que acabaram. Só corre na API líder.
// O "skip locked" garante que o mesmo leilão não é fechado duas vezes.

const auctions = require('../services/auctions');
const log = require('../lib/log');

async function tick() {
    const closed = await auctions.closeExpired();
    if (closed) {
        log.info(`fechei ${closed} leilão(ões)`);
        require('../lib/audit').registar('leilao', `${closed} leilão(ões) fechado(s) pela líder`);
    }
    await auctions.notifyFavoritesEnding();
}

module.exports = { tick };
