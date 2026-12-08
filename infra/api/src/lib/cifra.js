// Cifra dos dados sensíveis guardados na BD (para já, o segredo do 2FA).
// AES-256-GCM com a chave DATA_ENC_KEY do .env, que nunca vai para a BD.
// Formato guardado: v1:<base64 de iv(12) + tag(16) + texto cifrado>
// O "contexto" (ex.: usr:12) entra na autenticação: um valor copiado para outra linha não decifra.

const crypto = require('crypto');

const PREFIXO = 'v1:';

// Chave que esteve no .env.example (commit fb0471d). Fica no histórico do Git para sempre,
// por isso é pública: a API recusa-a e trata como expostos os segredos cifrados com ela.
const CHAVE_PUBLICADA = Buffer.from('4d7f2a9c0e6b13f58a2d47c9e1b0f6a3c8d25e7b9f04a1c63e8d5b2f7a90c1e4', 'hex');

function lerChave() {
    if (process.env.NODE_ENV === 'test') return Buffer.alloc(32, 7);
    const hex = process.env.DATA_ENC_KEY || '';
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
        throw new Error('DATA_ENC_KEY em falta ou inválida no .env (64 caracteres hex: openssl rand -hex 32)');
    }
    const chave = Buffer.from(hex, 'hex');
    if (chave.equals(CHAVE_PUBLICADA)) {
        throw new Error('DATA_ENC_KEY é a chave que esteve publicada no .env.example; gerar uma nova com: openssl rand -hex 32');
    }
    return chave;
}

const CHAVE = lerChave();

function cifrar(texto, contexto) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', CHAVE, iv);
    c.setAAD(Buffer.from(contexto));
    const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
    return PREFIXO + Buffer.concat([iv, c.getAuthTag(), dados]).toString('base64');
}

function decifrarCom(chave, valor, contexto) {
    const b = Buffer.from(valor.slice(PREFIXO.length), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', chave, b.subarray(0, 12));
    d.setAAD(Buffer.from(contexto));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

// lança erro se o valor foi alterado ou se a chave está errada
function decifrar(valor, contexto) {
    return decifrarCom(CHAVE, valor, contexto);
}

// true se o valor decifra com a chave publicada: quem tiver uma cópia da BD consegue lê-lo.
// O GCM só aceita a chave certa, por isso não há falsos positivos.
function cifradoComChavePublicada(valor, contexto) {
    if (!estaCifrado(valor)) return false;
    try {
        decifrarCom(CHAVE_PUBLICADA, valor, contexto);
        return true;
    } catch {
        return false;
    }
}

function estaCifrado(valor) {
    return typeof valor === 'string' && valor.startsWith(PREFIXO);
}

module.exports = { cifrar, decifrar, estaCifrado, cifradoComChavePublicada };
