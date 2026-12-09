// Todas as rotas da API. As rotas validam o pedido e chamam os services, onde está o SQL.

const express = require('express');

function routes() {
    const api = express.Router();
    api.use('/', require('./health')); //            /api/health, /api/cluster
    api.use('/auth', require('./auth')); //          registo, login, logout
    api.use('/auctions', require('./auctions')); //  leilões
    api.use('/bids', require('./bids')); //          lances
    api.use('/user', require('./users')); //         perfil, fotografia, notificações
    api.use('/transactions', require('./transactions')); // carteira
    api.use('/categories', require('./categories'));
    api.use('/stats', require('./stats'));
    api.use('/favorites', require('./favorites'));
    api.use('/reviews', require('./reviews'));
    api.use('/chat', require('./chat'));
    api.use('/admin', require('./admin'));
    api.use((req, res) => res.status(404).json({ status: 'error', message: 'Endpoint não encontrado.' }));
    return api;
}

module.exports = routes;
