// Códigos TOTP (RFC 6238), os de 6 dígitos que mudam a cada 30 s nas apps de autenticação
// (Google Authenticator, Microsoft Authenticator, Authy, ...). Sem dependências: só o crypto do Node.
//
// Como funciona:
//   1. A API gera um segredo aleatório e mostra-o ao utilizador num código QR (otpauth://...).
//   2. A app guarda o segredo. A partir daí, API e app calculam o mesmo código, sem comunicarem:
//        step   = floor(segundos desde 1970 / 30)
//        código = HMAC-SHA1(segredo, step) -> 6 dígitos (RFC 4226, "dynamic truncation")
//   3. No login, a API calcula o código esperado e compara com o que o utilizador escreveu.
//
// Aceita o step atual e o anterior/seguinte (±30 s) para tolerar relógios ligeiramente
// desacertados e o tempo que a pessoa demora a escrever.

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

// Segredo novo: 20 bytes aleatórios (160 bits, o tamanho recomendado para HMAC-SHA1)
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

// Devolve o step do código se for válido e ainda não tiver sido usado (step > lastStep);
// caso contrário devolve null. A comparação demora sempre o mesmo tempo (timingSafeEqual),
// para não revelar quantos dígitos estão certos.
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

// Endereço que o código QR contém; as apps leem-no e ficam configuradas
function otpauthUrl(secret, accountName, issuer = 'NextBid') {
    const label = encodeURIComponent(`${issuer}:${accountName}`);
    const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: String(DIGITS), period: String(STEP_SECONDS) });
    return `otpauth://totp/${label}?${params}`;
}

module.exports = { generateSecret, verify, otpauthUrl, codeAt, currentStep, base32Encode, base32Decode };
