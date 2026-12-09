// Estado do RabbitMQ para a página /estado (API de gestão, porta 15672).
// Pergunta aos nós do cluster por ordem: responde o primeiro que estiver vivo.

const config = require('../config');

const AUTH = 'Basic ' + Buffer.from(`${config.rabbitmq.user}:${config.rabbitmq.password}`).toString('base64');

// último nó que respondeu: é o primeiro a ser perguntado da próxima vez
let preferred = 0;

async function mgmtOn(base, path) {
    const res = await fetch(`${base}${path}`, {
        headers: { Authorization: AUTH },
        signal: AbortSignal.timeout(1000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// faz os pedidos todos ao mesmo nó; se esse falhar, passa ao seguinte
async function fromAnyNode(paths) {
    const bases = config.rabbitmq.managementUrls;
    let lastErr = new Error('sem nós');
    for (let i = 0; i < bases.length; i++) {
        const idx = (preferred + i) % bases.length;
        try {
            const out = await Promise.all(paths.map(p => mgmtOn(bases[idx], p)));
            preferred = idx;
            return out;
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr;
}

const rate = (stats, key) => (stats && stats[key] ? Math.round(stats[key].rate * 10) / 10 : 0);
// rabbit@rabbitmq2 -> rabbitmq2
const shortNode = n => String(n || '').replace(/^rabbit@/, '');

async function brokerStatus() {
    if (!config.rabbitmq.enabled) return { up: false, reason: 'RABBITMQ_HOSTS vazio' };
    try {
        const [overview, nodes, queues, connections] = await fromAnyNode([
            '/api/overview?columns=rabbitmq_version,node',
            '/api/nodes?columns=name,running,partitions',
            '/api/queues/%2F?columns=name,type,messages_ready,messages_unacknowledged,consumers,message_stats,leader,members,online',
            '/api/connections?columns=name,client_properties,state,node',
        ]);
        // nós configurados que ainda não entraram no cluster também aparecem (como em baixo)
        const known = new Map(nodes.map(n => [shortNode(n.name), n]));
        for (const h of config.rabbitmq.hosts) if (!known.has(h)) known.set(h, { name: `rabbit@${h}`, running: false });
        return {
            up: true,
            version: overview.rabbitmq_version,
            node: shortNode(overview.node),
            nodes: [...known.values()]
                .map(n => ({
                    name: shortNode(n.name),
                    running: !!n.running,
                    partitions: (n.partitions || []).map(shortNode),
                    connections: connections.filter(c => c.node === n.name).length,
                }))
                .sort((a, b) => a.name.localeCompare(b.name)),
            queues: queues
                .filter(q => !q.name.startsWith('amq.gen-')) // filas temporárias do tempo real
                .map(q => ({
                    name: q.name,
                    type: q.type,
                    ready: q.messages_ready || 0,
                    unacked: q.messages_unacknowledged || 0,
                    consumers: q.consumers || 0,
                    in_rate: rate(q.message_stats, 'publish_details'),
                    out_rate: rate(q.message_stats, 'ack_details'),
                    // quorum: nó líder e réplicas online / total
                    leader: shortNode(q.leader),
                    replicas: q.members ? `${(q.online || []).length}/${q.members.length}` : null,
                }))
                .sort((a, b) => a.name.localeCompare(b.name)),
            // Nomes dados por cada processo à sua ligação (api1, api1-realtime, worker1...)
            connections: connections
                .map(c => (c.client_properties && c.client_properties.connection_name) || c.name)
                .sort(),
        };
    } catch (err) {
        return { up: false, reason: err.message };
    }
}

module.exports = { brokerStatus };
