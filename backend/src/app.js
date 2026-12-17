// App Express: middlewares e rotas.

const express = require('express');
const config = require('./config');
const log = require('./lib/log');
const { errorHandler } = require('./lib/http');
const routes = require('./routes');
const { isAllowedOrigin } = require('./lib/origins');
const audit = require('./lib/audit');

function createApp() {
    const app = express();
    app.disable('x-powered-by');
    // req.ip = IP do cliente segundo o Nginx (1 salto). Antes era 'true': a API acreditava
    // em qualquer X-Forwarded-For que o cliente inventasse.
    app.set('trust proxy', 1);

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

    // 3. CORS: só o próprio site (e as origens de CORS_ORIGINS); antes era '*'
    app.use((req, res, next) => {
        const origin = req.get('Origin');
        res.vary('Origin');
        if (origin && !isAllowedOrigin(origin, req.get('Host'))) {
            // sem cabeçalhos CORS: o browser bloqueia a resposta a esse site
            if (req.method === 'OPTIONS') return res.sendStatus(403);
            return next();
        }
        if (origin) res.set('Access-Control-Allow-Origin', origin);
        res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
        res.set('Access-Control-Max-Age', '86400');
        if (req.method === 'OPTIONS') return res.sendStatus(204);
        next();
    });

    // 4. Corpo dos pedidos
    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: false, limit: '1mb' }));

    // 5. auditoria (logins, lances, acessos negados...: página /estado)
    app.use('/api', audit.middleware());

    // 6. rotas e erros
    app.use('/api', routes());
    app.use(errorHandler(log));
    return app;
}

module.exports = { createApp };
