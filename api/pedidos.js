'use strict';
const L = require('./_lib');
const { avisarJunior } = require('./_aviso');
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
    const p = r.data[0];
    if (['aceite', 'recusado'].includes(b.estado) && p.email_junior) {
      const o = await L.sb('/rest/v1/rpc/meu_perfil', { method: 'POST', token: s.token, json: {} });
      await avisarJunior({ para: p.email_junior, nomeJunior: p.nome_junior, nomeOrientador: (o.ok && Array.isArray(o.data) && o.data[0] && o.data[0].nome) || 'Um/a orientador/a', estado: b.estado });
    }
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
