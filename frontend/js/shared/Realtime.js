// Tempo real com Socket.IO: entra na sala do leilão aberto.
// Se não estiver disponível a página continua com o polling.
window.NB = window.NB || {};

NB.Realtime = (function () {
    let socket = null;

    function connect() {
        if (socket) return socket;
        if (typeof window.io !== 'function') return null;
        // só WebSocket
        socket = window.io({ transports: ['websocket'] });
        socket.on('hello', h => console.debug('[NextBid] tempo real ligado à instância', h.instance));
        socket.on('connect_error', () => console.debug('[NextBid] tempo real indisponível; a tentar de novo'));
        return socket;
    }

    function watchAuction(productId, handlers = {}) {
        const s = connect();
        if (!s) return;
        const id = Number(productId);
        const join = () => s.emit('auction:join', id);
        // ao voltar a ligar entra outra vez na sala
        s.on('connect', join);
        if (s.connected) join();

        s.on('bid:new', e => { if (Number(e.product_id) === id) handlers.onBid?.(e); });
        s.on('chat:new', e => { if (Number(e.product_id) === id) handlers.onChat?.(e); });
        s.on('auction:closed', e => { if (Number(e.product_id) === id) handlers.onClosed?.(e); });
    }

    return { watchAuction };
})();
