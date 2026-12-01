'use strict';
const L = require('./_lib');
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['GET', 'POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    if (req.method === 'GET') {
      const r = await L.sb('/rest/v1/pedidos?select=id,nome_junior,email_junior,mensagem,estado,criado_em&estado=neq.removido&order=criado_em.desc&limit=100', { token: s.token });
      if (!r.ok) return L.send(res, 500, { erro: L.ERRO });
      // O e-mail do/a júnior só é enviado para o navegador depois de o pedido ser aceite.
      return L.send(res, 200, { pedidos: r.data.map(x => (x.estado === 'aceite' ? x : { ...x, email_junior: null })) });
    }
    const b = L.body(req);
    if (!L.UUID.test(String(b.id || '')) || !['aceite', 'recusado', 'removido'].includes(b.estado)) return L.send(res, 400, { erro: 'Dados inválidos.' });
    const r = await L.sb('/rest/v1/pedidos?id=eq.' + b.id, { method: 'PATCH', token: s.token, json: { estado: b.estado }, headers: { Prefer: 'return=representation' } });
    if (!r.ok || !Array.isArray(r.data) || !r.data[0]) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
