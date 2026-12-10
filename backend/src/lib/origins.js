// Que sites podem usar a API e o WebSocket (CORS).
// O próprio site é sempre aceite; outros só se estiverem em CORS_ORIGINS.

const config = require('../config');

function hostname(value) {
    try {
        return new URL(value).hostname;
    } catch {
        return null;
    }
}

// origin: cabeçalho Origin do browser; host: cabeçalho Host que o Nginx passa
function isAllowedOrigin(origin, host) {
    if (!origin) return true; // pedido sem Origin (curl, scripts, mesmo site em GET)
    if (config.corsOrigins.includes(origin)) return true;
    const h = hostname(origin);
    return !!h && !!host && h === String(host).split(':')[0];
}

module.exports = { isAllowedOrigin };
