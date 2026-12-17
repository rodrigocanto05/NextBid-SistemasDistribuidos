// /api/health e /api/cluster (healthcheck do Docker e página /estado)
const express = require('express');
const db = require('../db/pool');
const realtime = require('../realtime/socket');
const jobs = require('../jobs');
const publisher = require('../messaging/publisher');
const outbox = require('../messaging/outbox');
const { brokerStatus } = require('../messaging/status');
const config = require('../config');
const { requireAuth } = require('../lib/auth');
const { HttpError, int } = require('../lib/http');
const audit = require('../lib/audit');

const router = express.Router();

// estado desta instância: 200 se consegue ler da BD, 503 se não
router.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    let dbState = 'down';
    try {
        await db.read('select 1', [], { primaryOnly: true });
        dbState = 'up';
    } catch {
        try {
            await db.readFromReplica('select 1', []);
            dbState = 'read-only';
        } catch {
            dbState = 'down';
        }
    }
    const dbOk = dbState !== 'down';
    const primary = db.status();
    res.status(dbOk ? 200 : 503).json({
        status: dbOk ? 'success' : 'error',
        instance: config.instanceId,
        role: 'api',
        db: dbState,
        db_primary: primary ? `${primary.host}:${primary.port}` : null,
        db_timeline: primary ? primary.timeline : null,
        rabbitmq: publisher.isReady() ? 'up' : 'down',
        rabbitmq_node: publisher.node,
        // eventos entre as APIs (exchange nextbid.realtime)
        realtime: realtime.isReady() ? 'up' : 'down',
        job_leader: jobs.isLeader(),
        uptime_s: Math.round(process.uptime()),
    });
});

// só administradores: mostra a topologia interna (nós da BD, filas, ligações)
const requireAdmin = (req, res, next) =>
    next(req.user && req.user.role === 'admin' ? undefined : new HttpError(403, 'Apenas administradores.'));

// estado do sistema para a página /estado (BD, RabbitMQ, outbox)
router.get('/cluster', requireAuth, requireAdmin, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const [nodes, broker, pending] = await Promise.all([db.cluster(), brokerStatus(), outbox.stats().catch(() => null)]);
    res.json({
        status: 'success',
        instance: config.instanceId,
        api_primary: db.status(),
        nodes,
        rabbitmq: broker,
        outbox: pending,
    });
});

// registo de auditoria para a página /estado (só administradores)
// ?after=<id>: só os eventos novos desde a última vez
router.get('/cluster/events', requireAuth, requireAdmin, async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    try {
        const after = Math.max(int(req.query.after, 0), 0);
        const { eventos, porGravar } = await audit.listar(after, after ? 500 : 200);
        res.json({ status: 'success', instance: config.instanceId, events: eventos, pending: porGravar });
    } catch (err) {
        // sem BD nenhuma: mostra só o que esta instância ainda tem por gravar
        if (err instanceof HttpError) {
            return res.json({ status: 'success', instance: config.instanceId, events: [], pending: audit.porGravar(), db: 'down' });
        }
        next(err);
    }
});

module.exports = router;
