'use strict';
const L = require('./_lib');
module.exports = async (req, res) => {
  // /api/cv é reencaminhado para aqui (o plano gratuito da Vercel limita o número de funções).
  if (req.query && req.query.cv === '1') return require('../server/cv')(req, res);
  if (!L.guard(req, res, ['GET', 'POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    const m = await L.sb('/rest/v1/rpc/meu_perfil', { method: 'POST', token: s.token, json: {} });
    const perfil = m.ok && Array.isArray(m.data) ? m.data[0] : null;
    if (!perfil) return L.send(res, 403, { erro: 'Perfil de orientador não encontrado.' });
    if (perfil.atualizacao_orientador_concluida !== true) {
      return L.send(res, 428, { erro: 'Conclui a atualização obrigatória do teu perfil para acederes a esta funcionalidade.', atualizacao_pendente: true });
    }
    if (req.method === 'GET') {
      const r = await L.sb('/rest/v1/rpc/juniores_para_orientador', { method: 'POST', token: s.token, json: {} });
      if (!r.ok || !Array.isArray(r.data)) return L.send(res, 500, { erro: L.ERRO });
      return L.send(res, 200, { juniores: r.data.slice(0, 200) });
    }
    const b = L.body(req);
    if (!L.UUID.test(String(b.id || ''))) return L.send(res, 400, { erro: 'Dados inválidos.' });
    // Limite para evitar recolha em massa de e-mails.
    if (!(await L.allow('contacto:' + s.uid))) return L.send(res, 429, { erro: 'Muitos contactos seguidos. Tenta mais tarde.' });
    const r = await L.sb('/rest/v1/rpc/email_do_junior', { method: 'POST', token: s.token, json: { p_id: b.id } });
    if (!r.ok || typeof r.data !== 'string' || !r.data) return L.send(res, 404, { erro: 'Este perfil já não está disponível.' });
    L.send(res, 200, { email: r.data });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
