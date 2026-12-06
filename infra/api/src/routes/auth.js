// /api/auth/*  (register.php, login.php, login_2fa.php, logout.php, logout_all.php)
const express = require('express');
const users = require('../services/users');
const tokens = require('../services/tokens');
const twofa = require('../services/twofa');
const { signToken, signChallenge, verifyChallenge, requireAuth } = require('../lib/auth');
const { HttpError, fail, str } = require('../lib/http');
const { post } = require('./_util');
const log = require('../lib/log');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

post(router, '/register', async (req, res) => {
    const b = req.body || {};
    const name = str(b.name).trim();
    const email = str(b.email).trim();
    const password = str(b.password);
    const gender = str(b.gender);
    const birthdate = str(b.birthdate);
    const bio = str(b.bio).trim();
    const location = str(b.location).trim();

    if (!name || !EMAIL_RE.test(email) || !password || !gender || !birthdate) {
        throw fail('Todos os campos são obrigatórios.');
    }
    if (name.length < 2 || name.length > 80) throw fail('O nome deve ter entre 2 e 80 caracteres.');
    if (!['M', 'F', 'O'].includes(gender)) throw fail('Género inválido.');

    const birth = new Date(birthdate);
    if (Number.isNaN(birth.getTime())) throw fail('Data de nascimento inválida.');
    if (birth.getTime() > Date.now()) throw fail('Data de nascimento não pode ser no futuro.');
    const age = Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000));
    if (age < 18) throw fail('Tens de ter pelo menos 18 anos para te registares.');
    if (age > 120) throw fail('Data de nascimento inválida.');

    if (password.length < 8) throw fail('A password deve ter no mínimo 8 caracteres.');
    if (Buffer.byteLength(password) > 72) throw fail('A password não pode exceder 72 caracteres.');
    if (bio && (bio.length < 10 || bio.length > 500)) throw fail('A biografia deve ter entre 10 e 500 caracteres.');
    if (location.length > 120) throw fail('Localização demasiado longa (máx 120).');

    const { xp } = await users.register({ name, email, password, gender, birthdate, bio, location });
    res.json({ status: 'success', message: `Bem vindo a NextBid! Ganhaste ${xp} XP de bónus.`, xp });
});

// Resposta de um login bem-sucedido (igual com ou sem 2FA)
function sessionResponse(u) {
    const { token, expiresAt } = signToken(u);
    return {
        status: 'success',
        token,
        expires_at: expiresAt,
        user: {
            id: u.usr_id,
            name: u.usr_name,
            email: u.usr_email,
            role: u.usr_role,
            xp: u.usr_xp,
            photo: u.usr_photo,
            location: u.usr_location,
            wallet: Number(u.usr_balance || 0),
        },
    };
}

// login passo 1: email e password. Com 2FA ativa devolve um desafio em vez da sessão
post(router, '/login', async (req, res) => {
    const email = str(req.body && req.body.email).trim();
    const password = str(req.body && req.body.password);
    if (!email || !password) throw fail('Email e password obrigatórios.');

    const u = await users.verifyCredentials(email, password);
    if (!u) {
        // registo das tentativas falhadas, com o IP real (ataques de força bruta)
        log.warn(`login falhado: ${email.slice(0, 80).replace(/[\x00-\x1f]/g, '?')} (IP ${req.ip})`); // sem quebras de linha (não deixa falsificar o log)
        throw new HttpError(401, 'Credenciais inválidas. Tente novamente.');
    }

    if (u.usr_2fa_enabled) {
        return res.json({
            status: '2fa_required',
            message: 'Introduz o código de 6 dígitos da tua app de autenticação.',
            challenge: signChallenge(u),
        });
    }
    res.json(sessionResponse(u));
});

// login passo 2 (só com 2FA): desafio + código da app
post(router, '/login_2fa', async (req, res) => {
    const { userId, tv } = verifyChallenge(req.body && req.body.challenge);
    const code = str(req.body && req.body.code).trim();
    if (!code) throw fail('Indica o código de 6 dígitos.');

    const u = await users.getById(userId);
    // tv diferente: a password mudou entretanto
    if (!u || !u.usr_2fa_enabled || u.usr_token_version !== tv) {
        throw new HttpError(401, 'O pedido de login expirou. Inicia sessão novamente.');
    }

    const r = await twofa.verifyCode(userId, code);
    if (!r.ok) {
        log.warn(`código 2FA errado: utilizador ${userId} (IP ${req.ip})`);
        throw new HttpError(401, r.message);
    }
    res.json(sessionResponse(u));
});

// logout: o token fica revogado
post(router, '/logout', requireAuth, async (req, res) => {
    await tokens.revoke(req.user.jti, req.user.exp);
    res.json({ status: 'success', message: 'Sessão terminada.' });
});

// logout de todas as sessões
post(router, '/logout_all', requireAuth, async (req, res) => {
    await tokens.revokeAll(req.user.id);
    res.json({ status: 'success', message: 'Todas as sessões terminadas.' });
});

module.exports = router;
