// Terminar sessões:
// - logout: o jti do token vai para revoked_token
// - logout de todas: sobe usr_token_version

const db = require('../db/pool');

async function revoke(jti, expiresAtUnix) {
    await db.write(
        'insert into revoked_token (rvk_jti, rvk_expires_at) values ($1, to_timestamp($2)) on conflict (rvk_jti) do nothing',
        [jti, expiresAtUnix],
    );
}

async function revokeAll(userId) {
    await db.write('update users set usr_token_version = usr_token_version + 1 where usr_id = $1', [userId]);
}

module.exports = { revoke, revokeAll };
