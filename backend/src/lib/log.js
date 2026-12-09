// Logs com o nome da instância.
const { instanceId } = require('../config');

const stamp = () => new Date().toISOString();
const line = (lvl, msg) => `${stamp()} [${instanceId}] ${lvl} ${msg}`;

module.exports = {
    info: msg => console.log(line('INFO ', msg)),
    warn: msg => console.warn(line('WARN ', msg)),
    error: msg => console.error(line('ERROR', msg)),
};
