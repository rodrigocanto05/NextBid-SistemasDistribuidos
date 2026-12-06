// Autenticação com JWT. As 2 APIs usam o mesmo JWT_SECRET.
// Em cada pedido confirma na BD a versão do token, o logout e o papel do utilizador.

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db/pool');
const { HttpError } = require('./http');

// só aceita tokens assinados com HMAC-SHA256 (o algoritmo com que os emitimos)
const VERIFY_OPTS = { algorithms: ['HS256'] };

function signToken(user) {
    const jti = crypto.randomBytes(16).toString('hex');
    const token = jwt.sign(
        { sub: String(user.usr_id), role: user.usr_role, tv: user.usr_token_version, jti },
        config.jwt.secret,
        { algorithm: 'HS256', expiresIn: config.jwt.expiresIn },
    );
    const { exp } = jwt.decode(token);
    return { token, expiresAt: new Date(exp * 1000) };
}

// Login com 2FA: depois da password dá-se um "desafio" de 5 minutos,
// que só serve para o passo do código (não é uma sessão).
const CHALLENGE_TTL = '5m';

function signChallenge(user) {
    return jwt.sign(
        { sub: String(user.usr_id), tv: user.usr_token_version, typ: '2fa' },
        config.jwt.secret,
        { algorithm: 'HS256', expiresIn: CHALLENGE_TTL },
    );
}

// Devolve { userId, tv } de um desafio válido, ou lança 401.
function verifyChallenge(challenge) {
    try {
        const p = jwt.verify(String(challenge || ''), config.jwt.secret, VERIFY_OPTS);
        if (p.typ !== '2fa') throw new Error('não é um desafio 2FA');
        return { userId: Number(p.sub), tv: p.tv };
    } catch {
        throw new HttpError(401, 'O pedido de login expirou. Inicia sessão novamente.');
    }
}

function bearer(req) {
    const h = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/i.exec(h);
    return m ? m[1].trim() : null;
}

async function authenticate(req) {
    const token = bearer(req);
    if (!token) throw new HttpError(401, 'Token em falta.');

    let payload;
    try {
        payload = jwt.verify(token, config.jwt.secret, VERIFY_OPTS);
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            throw new HttpError(401, 'Sessão expirada. Inicia sessão novamente.');
        }
        throw new HttpError(401, 'Token inválido.');
    }
    // um desafio 2FA não serve como sessão
    if (payload.typ) throw new HttpError(401, 'Token inválido.');

    const { rows } = await db.read(
        `select u.usr_id, u.usr_name, u.usr_email, u.usr_role, u.usr_token_version,
                exists (select 1 from revoked_token r where r.rvk_jti = $2) as revoked
           from users u where u.usr_id = $1`,
        [Number(payload.sub), String(payload.jti || '')],
    );
    const u = rows[0];
    if (!u || u.revoked || u.usr_token_version !== payload.tv) throw new HttpError(401, 'Token inválido.');

    return { id: u.usr_id, name: u.usr_name, email: u.usr_email, role: u.usr_role, jti: payload.jti, exp: payload.exp };
}

// Middleware: req.user fica preenchido ou responde 401.
const requireAuth = (req, res, next) =>
    authenticate(req)
        .then(user => {
            req.user = user;
            next();
        })
        .catch(next);

module.exports = { signToken, signChallenge, verifyChallenge, requireAuth, authenticate };
