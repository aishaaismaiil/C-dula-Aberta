'use strict';
const routes = {
  login: require('../server/handlers/login'),
  registo: require('../server/handlers/registo'),
  logout: require('../server/handlers/logout'),
  recuperar: require('../server/handlers/recuperar'),
  'nova-password': require('../server/handlers/nova-password'),
  eu: require('../server/handlers/eu')
};
module.exports = async (req, res) => {
  const action = String((req.query && req.query.action) || '');
  const handler = routes[action];
  if (!handler) return res.status(404).json({ erro: 'Rota não encontrada.' });
  return handler(req, res);
};
