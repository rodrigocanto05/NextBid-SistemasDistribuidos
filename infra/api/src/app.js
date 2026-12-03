// App Express: middlewares e rotas.

const express = require('express');
const config = require('./config');
const log = require('./lib/log');
const { errorHandler } = require('./lib/http');
const routes = require('./routes');

function createApp() {
    const app = express();
    app.disable('x-powered-by');
    app.set('trust proxy', true);

    // 1. aceita os URLs antigos (/backend/api/...php)
    app.use((req, res, next) => {
        const m = /^\/backend(\/api\/[^?]*?)\.php(\?.*)?$/.exec(req.url);
        if (m) req.url = m[1] + (m[2] || '');
        next();
    });

    // 2. diz que instância respondeu
    app.use((req, res, next) => {
        res.set('X-Instance', config.instanceId);
        next();
    });

    // 3. CORS
    app.use((req, res, next) => {
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
        res.set('Access-Control-Max-Age', '86400');
        if (req.method === 'OPTIONS') return res.sendStatus(204);
        next();
    });

    // 4. Corpo dos pedidos
    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: false, limit: '1mb' }));

    // 5. rotas e erros
    app.use('/api', routes());
    app.use(errorHandler(log));
    return app;
}

module.exports = { createApp };
