// Ligação ao RabbitMQ para publicar. Todas as APIs ligam, mas só a líder publica.

const config = require('../config');
const { RabbitClient } = require('./rabbit');
const { assertTopology } = require('./topology');

module.exports = new RabbitClient({
    urls: config.rabbitmq.urls,
    name: config.instanceId,
    confirm: true,
    topology: assertTopology,
});
