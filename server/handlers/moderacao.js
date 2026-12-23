'use strict';
const L = require('../lib/_lib');
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const b = L.body(req);
    if (!L.UUID.test(String(b.mensagem_id || ''))) return L.send(res, 400, { erro: 'Mensagem inválida.' });
    const motivo = String(b.motivo || '').trim();
    if (motivo.length < 5 || motivo.length > 500) return L.send(res, 400, { erro: 'Explica o motivo da denúncia (5 a 500 caracteres).' });
    const token = L.UUID.test(String(b.token || '')) ? b.token : null;
    const s = await L.session(req, res).catch(() => null);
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
