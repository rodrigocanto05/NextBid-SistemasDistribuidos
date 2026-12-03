// Tempo real com Socket.IO. O adaptador Redis passa os eventos entre as 2 APIs.
// Sala por leilão: auction:<id>. Eventos: bid:new, auction:closed, chat:new.

const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const config = require('../config');
const log = require('../lib/log');
const { makeClient } = require('../lib/redis');

let io = null;

function init(httpServer) {
    io = new Server(httpServer, {
        cors: { origin: '*' },
        transports: ['websocket', 'polling'],
    });

    const pub = makeClient('socket-pub');
    const sub = makeClient('socket-sub', { subscriber: true });
    if (pub && sub) {
        io.adapter(createAdapter(pub, sub));
        log.info('Socket.IO com adaptador Redis');
    } else {
        log.warn('REDIS_URL vazio: Socket.IO só entrega eventos aos clientes desta instância');
    }

    io.on('connection', socket => {
        socket.emit('hello', { instance: config.instanceId });

        socket.on('auction:join', id => {
            const pid = Number.parseInt(id, 10);
            if (pid > 0) socket.join(`auction:${pid}`);
        });
        socket.on('auction:leave', id => {
            const pid = Number.parseInt(id, 10);
            if (pid > 0) socket.leave(`auction:${pid}`);
        });
        // página /estado
        socket.on('dashboard:join', () => socket.join('dashboard'));
    });

    return io;
}

function toAuction(productId, event, payload) {
    if (!io) return;
    try {
        // .to() com duas salas: cada cliente recebe o evento uma só vez
        io.to([`auction:${productId}`, 'dashboard']).emit(event, { ...payload, instance: config.instanceId });
    } catch (err) {
        log.warn(`falha a emitir ${event}: ${err.message}`);
    }
}

async function close() {
    if (io) await new Promise(resolve => io.close(() => resolve()));
}

module.exports = { init, toAuction, close };
