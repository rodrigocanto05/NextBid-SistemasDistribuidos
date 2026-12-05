// Cifra dos dados sensíveis guardados na BD (para já, o segredo do 2FA).
// AES-256-GCM com a chave DATA_ENC_KEY do .env, que nunca vai para a BD.
// Formato guardado: v1:<base64 de iv(12) + tag(16) + texto cifrado>
// O "contexto" (ex.: usr:12) entra na autenticação: um valor copiado para outra linha não decifra.

const crypto = require('crypto');

const PREFIXO = 'v1:';

function lerChave() {
    if (process.env.NODE_ENV === 'test') return Buffer.alloc(32, 7);
    const hex = process.env.DATA_ENC_KEY || '';
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
        throw new Error('DATA_ENC_KEY em falta ou inválida no .env (64 caracteres hex: openssl rand -hex 32)');
    }
    return Buffer.from(hex, 'hex');
}

const CHAVE = lerChave();

function cifrar(texto, contexto) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', CHAVE, iv);
    c.setAAD(Buffer.from(contexto));
    const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
    return PREFIXO + Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64');
}

// lança erro se o valor foi alterado ou se a chave está errada
function decifrar(valor, contexto) {
    const b = Buffer.from(valor.slice(PREFIXO.length), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', CHAVE, b.subarray(0, 12));
    d.setAAD(Buffer.from(contexto));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

function estaCifrado(valor) {
    return typeof valor === 'string' && valor.startsWith(PREFIXO);
}

module.exports = { cifrar, decifrar, estaCifrado };
