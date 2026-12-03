// Códigos TOTP de 6 dígitos (RFC 6238), os das apps de autenticação.
// código = HMAC-SHA1(segredo, segundos / 30). Aceita ±30 s de diferença.

const crypto = require('crypto');

const STEP_SECONDS = 30;
const DIGITS = 6;
const WINDOW = 1; // steps aceites antes/depois do atual
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // base32 (RFC 4648), o formato das apps

function base32Encode(buf) {
    let bits = 0;
    let value = 0;
    let out = '';
    for (const byte of buf) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
    return out;
}

function base32Decode(str) {
    const clean = String(str).toUpperCase().replace(/[\s=]/g, '');
    let bits = 0;
    let value = 0;
    const bytes = [];
    for (const ch of clean) {
        const idx = ALPHABET.indexOf(ch);
        if (idx < 0) throw new Error('Segredo base32 inválido');
        value = (value << 5) | idx;
        bits += 5;
        if (bits >= 8) {
            bytes.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(bytes);
}

// segredo novo de 20 bytes
function generateSecret() {
    return base32Encode(crypto.randomBytes(20));
}

function currentStep(nowMs = Date.now()) {
    return Math.floor(nowMs / 1000 / STEP_SECONDS);
}

// Código de 6 dígitos de um step (RFC 4226)
function codeAt(secret, step) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const bin = hmac.readUInt32BE(offset) & 0x7fffffff;
    return String(bin % 10 ** DIGITS).padStart(DIGITS, '0');
}

// devolve o step se o código for válido e ainda não tiver sido usado, senão null
function verify(secret, code, lastStep = 0, nowMs = Date.now()) {
    const given = String(code || '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(given)) return null;
    const now = currentStep(nowMs);
    let matched = null;
    for (let s = now - WINDOW; s <= now + WINDOW; s++) {
        const expected = codeAt(secret, s);
        if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given)) && s > Number(lastStep)) {
            matched = s;
        }
    }
    return matched;
}

// endereço que vai no código QR
function otpauthUrl(secret, accountName, issuer = 'NextBid') {
    const label = encodeURIComponent(`${issuer}:${accountName}`);
    const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(STEP_SECONDS) });
    return `otpauth://totp/${label}?${params}`;
}

module.exports = { generateSecret, verify, otpauthUrl, codeAt, currentStep, base32Encode, base32Decode };
