'use strict';
const L = require('../lib/_lib');
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['GET', 'POST'])) return;
  try {
    const s = await L.session(req, res).catch(() => null);
    if (req.method === 'GET') {
      if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
      const r = await L.sb('/rest/v1/rpc/moderacao_fila', { method: 'POST', token: s.token, json: {} });
      if (!r.ok || !Array.isArray(r.data)) return L.send(res, 403, { erro: 'Sem permissão para consultar a fila.' });
      return L.send(res, 200, { denuncias: r.data });
    }

    const b = L.body(req);
    if (b.acao === 'decidir') {
      if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
      if (!L.UUID.test(String(b.denuncia_id || '')) || !['ocultar', 'arquivar', 'restaurar'].includes(b.decisao)) {
        return L.send(res, 400, { erro: 'Decisão inválida.' });
      }
      const nota = String(b.nota || '').trim();
      if (nota.length > 1000) return L.send(res, 400, { erro: 'A nota é demasiado longa.' });
      const r = await L.sb('/rest/v1/rpc/moderacao_decidir', {
        method: 'POST', token: s.token,
        json: { p_denuncia: b.denuncia_id, p_acao: b.decisao, p_nota: nota || null }
      });
      if (!r.ok || r.data !== true) return L.send(res, 403, { erro: 'Não foi possível aplicar a decisão. Confirma as permissões e atualiza a fila.' });
      return L.send(res, 200, { ok: true });
    }

    if (b.acao !== 'denunciar') return L.send(res, 400, { erro: 'Ação inválida.' });
    if (!L.UUID.test(String(b.mensagem_id || ''))) return L.send(res, 400, { erro: 'Mensagem inválida.' });
    const motivo = String(b.motivo || '').trim();
    if (motivo.length < 5 || motivo.length > 500) return L.send(res, 400, { erro: 'Explica o motivo da denúncia (5 a 500 caracteres).' });
    const token = L.UUID.test(String(b.token || '')) ? b.token : null;
    if (!token && !s) return L.send(res, 401, { erro: 'Sessão ou ligação privada inválida.' });
    const key = 'mod:' + L.hash((token || s.uid) + ':' + b.mensagem_id);
    if (!(await L.allow(key))) return L.send(res, 429, { erro: 'Já enviaste demasiadas denúncias. Tenta mais tarde.' });
    const r = await L.sb('/rest/v1/rpc/denunciar_mensagem', {
      method: 'POST', token: s ? s.token : undefined,
      json: { p_mensagem: b.mensagem_id, p_token: token, p_motivo: motivo }
    });
    if (!r.ok || r.data !== true) {
      const m = String((r.data && r.data.message) || '');
      return L.send(res, 400, { erro: m.includes('sem_permissao') ? 'Não tens permissão para denunciar esta mensagem.' : 'Não foi possível registar a denúncia.' });
    }
    return L.send(res, 200, { ok: true });
  } catch (_) { return L.send(res, 500, { erro: L.ERRO }); }
};
