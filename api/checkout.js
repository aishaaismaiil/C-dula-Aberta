'use strict';
// Compatível com checkout, webhook Stripe (corpo bruto) e tarefa agendada.
module.exports = require('../server/handlers/junior');
module.exports.config = { api: { bodyParser: false } };
