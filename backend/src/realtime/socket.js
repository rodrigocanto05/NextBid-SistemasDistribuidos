// Tempo real com Socket.IO. Os eventos passam entre as 2 APIs pelo RabbitMQ
// (exchange fanout nextbid.realtime, ver bus.js): cada API entrega aos seus clientes.
// Sala por leilão: auction:<id>. Eventos: bid:new, auction:closed, chat:new.

const { Server } = require('socket.io');
const config = require('../config');
const log = require('../lib/log');
const bus = require('./bus');
const { isAllowedOrigin } = require('../lib/origins');

let io = null;
let client = null;
let degraded = false;

function emitLocal(rooms, event, payload) {
    if (!io) return;
    try {
        // .to() com várias salas: cada cliente recebe o evento uma só vez
        io.to(rooms).emit(event, payload);
    } catch (err) {
        log.warn(`falha a emitir ${event}: ${err.message}`);
    }
}

function init(httpServer) {
    io = new Server(httpServer, {
        // só o próprio site abre o WebSocket (antes era '*')
        allowRequest: (req, cb) => cb(null, isAllowedOrigin(req.headers.origin, req.headers.host)),
        // o frontend só usa WebSocket: o Nginx pode repartir sem sessões fixas
        transports: ['websocket', 'polling'],
    });

    // tudo o que chega do RabbitMQ (desta API, da outra e dos workers) vai para os clientes daqui
    client = bus.start({
        name: `${config.instanceId}-realtime`,
        onMessage: m => emitLocal(m.rooms, m.event, m.payload),
    });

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
    const rooms = [`auction:${productId}`, 'dashboard'];
    const data = { ...payload, instance: config.instanceId };
    // com o RabbitMQ: a mensagem volta a esta API pela sua fila e chega a todos uma só vez
    if (bus.publish(client, rooms, event, data)) {
        if (degraded) log.info('tempo real de novo pelo RabbitMQ');
        degraded = false;
        return;
    }
    // sem RabbitMQ: só os clientes desta API recebem; os outros apanham no polling
    if (!degraded) log.warn('RabbitMQ indisponível: tempo real só para os clientes desta instância');
    degraded = true;
    emitLocal(rooms, event, data);
}

const isReady = () => !!client && client.isReady();

async function close() {
    if (io) await new Promise(resolve => io.close(() => resolve()));
    if (client) await client.close();
}

module.exports = { init, toAuction, isReady, close };
