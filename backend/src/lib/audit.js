// Registo de auditoria para a página /estado (só administradores).
// Cada processo guarda os eventos numa fila em memória e grava-os na tabela audit_log.
// Se a BD estiver em baixo (ex.: durante o failover) fica tudo na fila e é gravado
// quando houver de novo um principal, com a hora original. O uid evita duplicados.

const crypto = require('crypto');
const config = require('../config');

const MAX_PENDENTES = 500; // sem BD durante muito tempo: perdem-se os mais antigos
const FLUSH_MS = 2000;

const pendentes = [];
let aGravar = false;
let timer = null;
let avisado = false;
let ultimaFalha = 0; // depois de uma falha espera pelo timer (não insiste a cada evento)

// sem quebras de linha nem textos enormes (não deixa falsificar o registo)
const limpo = (v, max = 300) =>
    v == null ? null : String(v).replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, max);

// categoria: seguranca | lance | leilao | carteira | conta | sistema
// nivel: info | aviso | erro
function registar(categoria, texto, { nivel = 'info', ator = null, ip = null } = {}) {
    pendentes.push({
        uid: crypto.randomUUID(),
        at: new Date(),
        instance: config.instanceId,
        categoria,
        nivel,
        ator: limpo(ator, 120),
        ip: limpo(ip, 64),
        texto: limpo(texto, 400),
    });
    if (pendentes.length > MAX_PENDENTES) pendentes.splice(0, pendentes.length - MAX_PENDENTES);
    if (!timer) {
        timer = setInterval(gravar, FLUSH_MS);
        timer.unref();
    }
    if (Date.now() - ultimaFalha > FLUSH_MS) setImmediate(gravar);
}

async function gravar() {
    if (aGravar || pendentes.length === 0) return;
    aGravar = true;
    const lote = pendentes.slice(0, 100);
    try {
        const db = require('../db/pool'); // aqui e não no topo: o pool também regista eventos
        const cols = ['uid', 'at', 'instance', 'categoria', 'nivel', 'ator', 'ip', 'texto'];
        const arr = c => lote.map(e => e[c]);
        await db.write(
            `insert into audit_log (aud_uid, aud_at, aud_instance, aud_category, aud_level, aud_actor, aud_ip, aud_text)
             select * from unnest($1::uuid[], $2::timestamptz[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[])
             on conflict (aud_uid) do nothing`,
            cols.map(arr),
        );
        pendentes.splice(0, lote.length);
        avisado = false;
        ultimaFalha = 0;
    } catch (err) {
        ultimaFalha = Date.now();
        // BD sem principal ou migração 004 por aplicar: tenta outra vez mais tarde
        if (!avisado && err.code === '42P01') {
            require('./log').warn('auditoria: falta a tabela audit_log (corre o migrate.sh)');
            avisado = true;
        }
    } finally {
        aGravar = false;
    }
}

// Últimos eventos (depois do id `depois`), do mais antigo para o mais recente.
async function listar(depois = 0, limite = 200) {
    const db = require('../db/pool');
    const { rows } = await db.read(
        `select * from (
            select aud_id as id, aud_uid as uid, aud_at as at, aud_instance as instance, aud_category as categoria,
                   aud_level as nivel, aud_actor as ator, aud_ip as ip, aud_text as texto
              from audit_log where aud_id > $1 order by aud_id desc limit $2
         ) t order by id`,
        [depois, limite],
    );
    return { eventos: rows, porGravar: porGravar() };
}

// eventos deste processo que ainda não chegaram à BD (ex.: durante o failover)
const porGravar = () => pendentes.map(e => ({ id: null, ...e }));

// Middleware: regista no fim de cada pedido as ações importantes e os acessos negados.
function middleware() {
    return (req, res, next) => {
        // montado em /api: req.url aqui é /auth/login, /bids/place... (sem a query)
        const caminho = req.url.split('?')[0];
        const json = res.json.bind(res);
        res.json = body => {
            res.locals.corpo = body;
            return json(body);
        };
        res.on('finish', () => {
            try {
                descreverPedido(req, res, caminho);
            } catch {
                // a auditoria nunca pode partir um pedido
            }
        });
        next();
    };
}

const vistos = new Map();
function repetido(chave, janelaMs = 60000) {
    const agora = Date.now();
    if (vistos.size > 1000) for (const [k, t] of vistos) if (agora - t > janelaMs) vistos.delete(k);
    if (agora - (vistos.get(chave) || 0) < janelaMs) return true;
    vistos.set(chave, agora);
    return false;
}

const euros = v => `${Math.round(Number(v) || 0)} €`;

function descreverPedido(req, res, caminho) {
    if (caminho === '/health' || caminho.startsWith('/cluster')) return;

    const b = req.body || {};
    const corpo = res.locals.corpo || {};
    const ok = res.statusCode < 400 && corpo.status !== 'error';
    const motivo = corpo.message ? `: ${corpo.message}` : '';
    const u = req.user;
    const quem = u ? `${u.name} (#${u.id}${u.role === 'admin' ? ', admin' : ''})` : null;
    const ip = req.ip;
    const r = (cat, texto, nivel = 'info', ator = quem) => registar(cat, texto, { nivel, ator, ip });

    switch (caminho) {
        case '/auth/login': {
            const email = String(b.email || '').trim();
            if (corpo.status === '2fa_required') return r('seguranca', 'login: password certa, à espera do código 2FA', 'info', email);
            if (ok) {
                const admin = corpo.user && corpo.user.role === 'admin';
                return r('seguranca', admin ? 'login de ADMINISTRADOR' : 'login', admin ? 'aviso' : 'info', email);
            }
            return r('seguranca', `login falhado${motivo}`, 'aviso', email);
        }
        case '/auth/login_2fa':
            return ok
                ? r('seguranca', 'login concluído com 2FA', 'info', corpo.user && corpo.user.email)
                : r('seguranca', `código 2FA recusado${motivo}`, 'aviso');
        case '/auth/register':
            return ok
                ? r('conta', 'conta nova criada', 'info', String(b.email || '').trim())
                : r('conta', `registo recusado${motivo}`, 'info', String(b.email || '').trim());
        case '/auth/logout':
            return ok && r('seguranca', 'logout (token revogado)');
        case '/auth/logout_all':
            return ok && r('seguranca', 'terminou TODAS as sessões', 'aviso');
        case '/bids/place':
            if (ok && corpo.duplicate) return r('lance', `lance repetido ignorado (idempotência) no leilão #${b.product_id}`);
            return ok
                ? r('lance', `lance de ${euros(b.amount)} aceite no leilão #${b.product_id}`)
                : r('lance', `lance de ${euros(b.amount)} RECUSADO no leilão #${b.product_id}${motivo}`, 'aviso');
        case '/auctions/create':
            return ok
                ? r('leilao', `leilão #${corpo.id} criado (${corpo.images} imagens)`)
                : r('leilao', `criação de leilão recusada${motivo}`, 'aviso');
        case '/auctions/cancel':
            return r('leilao', `cancelamento do leilão #${b.product_id}${ok ? '' : ' RECUSADO'}${ok ? '' : motivo}`, ok ? 'info' : 'aviso');
        case '/transactions/deposit':
            return ok
                ? r('carteira', `depósito de ${euros(b.amount)}`)
                : r('carteira', `depósito recusado${motivo}`, 'aviso');
        case '/user/twofa_enable':
            return r('seguranca', ok ? '2FA ativada' : `ativação da 2FA falhou${motivo}`, ok ? 'info' : 'aviso');
        case '/user/twofa_disable':
            return r('seguranca', ok ? '2FA DESATIVADA' : `desativação da 2FA recusada${motivo}`, 'aviso');
        case '/user/update_profile':
            if (!b.password) return ok && r('conta', 'perfil alterado');
            return ok
                ? r('seguranca', 'PASSWORD alterada (as outras sessões foram terminadas)', 'aviso')
                : r('seguranca', `mudança de password recusada${motivo}`, 'aviso');
        case '/reviews/create':
            return ok && r('conta', `avaliação ao leilão #${b.product_id} (${b.rating} estrelas)`);
        case '/chat/send':
            return ok && r('leilao', `mensagem no chat do leilão #${b.product_id}`);
        default:
            break;
    }

    if (caminho.startsWith('/admin/')) {
        return r('seguranca', `ação de administrador ${req.method} ${caminho}${ok ? '' : ` RECUSADA${motivo}`}`, 'aviso');
    }
    // acessos sem permissão em qualquer rota (o mesmo, do mesmo IP, só 1 vez por minuto:
    // uma página com o token expirado a fazer polling não enche o registo)
    if (res.statusCode === 401 || res.statusCode === 403) {
        const texto = `acesso negado (${res.statusCode}) a ${req.method} ${caminho}${motivo}`;
        if (repetido(`${ip}|${texto}`)) return;
        return r('seguranca', texto, 'aviso');
    }
    if (res.statusCode >= 500) {
        return r('sistema', `erro interno em ${req.method} ${caminho}`, 'erro');
    }
}

module.exports = { registar, listar, porGravar, middleware, gravar };
