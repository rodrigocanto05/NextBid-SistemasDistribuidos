// Coisas comuns à API e ao worker.

const log = require('./log');

// uma promessa rejeitada não deita a instância abaixo (regista no máximo 1 vez por minuto)
function ignoreUnhandledRejections() {
    let last = 0;
    process.on('unhandledRejection', err => {
        if (Date.now() - last > 60000) {
            last = Date.now();
            log.warn(`promessa rejeitada sem tratamento (ignorada): ${err && err.message ? err.message : err}`);
        }
    });
}

// docker stop: fecha tudo com calma e sai (no máximo 8 s)
function onShutdown(stop) {
    let stopping = false;
    const handler = async signal => {
        if (stopping) return;
        stopping = true;
        log.info(`${signal} recebido; a terminar`);
        setTimeout(() => process.exit(1), 8000).unref();
        try {
            await stop();
        } catch (err) {
            log.warn(`erro ao terminar: ${err.message}`);
        }
        process.exit(0);
    };
    process.on('SIGTERM', () => handler('SIGTERM'));
    process.on('SIGINT', () => handler('SIGINT'));
}

module.exports = { ignoreUnhandledRejections, onShutdown };
