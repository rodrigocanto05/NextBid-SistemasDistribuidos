// Configuração lida das variáveis de ambiente (docker-compose.yml e .env).

function required(name) {
    const v = process.env[name];
    if (!v) throw new Error(`Variável de ambiente em falta: ${name}`);
    return v;
}

// segredo do JWT: com menos de 32 caracteres pode ser adivinhado por força bruta
function jwtSecret() {
    if (process.env.NODE_ENV === 'test') return 'test-secret';
    const s = required('JWT_SECRET');
    if (s.length < 32) throw new Error('JWT_SECRET tem de ter pelo menos 32 caracteres (gerar com: openssl rand -hex 32)');
    // o valor do .env.example está no GitHub: com ele qualquer pessoa assinava tokens válidos
    if (s.startsWith('muda-')) throw new Error('JWT_SECRET ainda tem o valor do .env.example (gerar com: openssl rand -hex 32)');
    return s;
}

function list(value) {
    return String(value || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
}

const num = (name, def) => Number(process.env[name] || def);

// nós do cluster RabbitMQ: RABBITMQ_HOSTS=rabbitmq1,rabbitmq2,rabbitmq3 (RABBITMQ_HOST ainda funciona)
const rabbitHosts = list(process.env.RABBITMQ_HOSTS || process.env.RABBITMQ_HOST || '');
const rabbitUser = process.env.RABBITMQ_USER || 'nextbid';
const rabbitPass = process.env.RABBITMQ_PASSWORD || '';
const enc = encodeURIComponent;

module.exports = {
    instanceId: process.env.INSTANCE_ID || require('os').hostname(),
    port: num('PORT', 3000),

    // origens extra que podem usar a API a partir de outro site (o próprio site já é aceite)
    corsOrigins: list(process.env.CORS_ORIGINS || ''),

    db: {
        // os 3 nós do PostgreSQL
        hosts: list(process.env.DB_HOSTS || 'localhost:5432'),
        name: process.env.DB_NAME || 'nextbid',
        user: process.env.DB_USER || 'nextbid',
        password: process.env.DB_PASSWORD || '',
        timezone: process.env.APP_TZ || 'Europe/Lisbon',
        poolSize: num('DB_POOL_SIZE', 10),
    },

    // RabbitMQ (cluster de 3 nós): eventos dos lances e tempo real entre as APIs
    rabbitmq: {
        enabled: rabbitHosts.length > 0,
        hosts: rabbitHosts,
        // um URL por nó; o cliente passa ao seguinte quando um falha
        // (encode por causa de caracteres especiais na password)
        urls: rabbitHosts.map(h => `amqp://${enc(rabbitUser)}:${enc(rabbitPass)}@${h}:${num('RABBITMQ_PORT', 5672)}?heartbeat=10`),
        // API de gestão de cada nó (estado do cluster e das filas na página /estado)
        managementUrls: rabbitHosts.map(h => `http://${h}:${num('RABBITMQ_MGMT_PORT', 15672)}`),
        user: rabbitUser,
        password: rabbitPass,
        // mensagens por worker de cada vez
        prefetch: num('RABBITMQ_PREFETCH', 10),
    },

    jwt: {
        secret: jwtSecret(),
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    },

    uploadDir: process.env.UPLOAD_DIR || '/data/uploads',

    jobs: {
        // Verificação da liderança (advisory lock) entre as 2 APIs
        leaderCheckMs: num('LEADER_CHECK_MS', 1000),
        // Fecho de leilões (substitui o executarLazyCron do PHP)
        closeIntervalMs: num('JOB_INTERVAL_MS', 5000),
        // de quanto em quanto tempo o relay vê o outbox
        outboxIntervalMs: num('OUTBOX_INTERVAL_MS', 200),
        outboxBatchSize: num('OUTBOX_BATCH_SIZE', 200),
        // limpeza de outbox, eventos processados e tokens revogados
        cleanupIntervalMs: num('CLEANUP_INTERVAL_MS', 10 * 60 * 1000),
        retentionDays: num('EVENT_RETENTION_DAYS', 3),
    },
};
