// Ligação ao RabbitMQ para publicar. Todas as APIs ligam, mas só a líder publica.

const config = require('../config');
const { RabbitClient } = require('./rabbit');
const { assertTopology } = require('./topology');

module.exports = new RabbitClient({
    url: config.rabbitmq.url,
    name: config.instanceId,
    confirm: true,
    topology: assertTopology,
});
