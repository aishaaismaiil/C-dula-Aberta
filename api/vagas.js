'use strict';
const routes = {
  'criar-ficha': require('../server/handlers/criar-ficha'),
  perfil: require('../server/handlers/perfil'),
  pedidos: require('../server/handlers/pedidos'),
  juniores: require('../server/handlers/juniores'),
  conversa: require('../server/handlers/conversa'),
  moderacao: require('../server/handlers/moderacao'),
  pagamentos: require('../server/handlers/pagamentos-orientacao')
};
module.exports = async (req, res) => {
  const action = String((req.query && req.query.action) || '');
  const handler = routes[action];
  if (!handler) return res.status(404).json({ erro: 'Rota não encontrada.' });
  return handler(req, res);
};
