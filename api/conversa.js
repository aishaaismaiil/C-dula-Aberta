'use strict';
// Conversas ao vivo do/a júnior (sem conta): abrir, ver e enviar mensagens com uma ligação privada (token).
const L = require('./_lib');
const TEXTOS = {
  nome: 'Escreve o teu nome.', email: 'Confirma o e-mail ou deixa-o em branco.', texto: 'Escreve uma mensagem (até 500 letras).',
  indisponivel: 'Este/a orientador/a já não está disponível.', ja_encontrou: 'Já indicaste que encontraste orientador/a. Para contactar outro/a, volta a “À procura” na tua área.', fechado: 'Esta conversa foi fechada.', nao_existe: 'Conversa não encontrada.'
};
function erro(r, limite) {
  const m = String((r.data && r.data.message) || '').trim();
  if (m === 'limite') return limite;
  if (m === 'plano') return 'Já contactaste 2 orientadores, o limite do plano base. Para falar com mais, vais poder subscrever um plano em breve.';
  return TEXTOS[m] || L.ERRO;
}
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const b = L.body(req);
    if (b.acao === 'iniciar') {
      if (!L.UUID.test(String(b.orientador_id || ''))) return L.send(res, 400, { erro: 'Dados inválidos.' });
      if (!(await L.allow('convi:' + L.hash(L.ip(req))))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Tenta mais tarde.' });
      const ses = await L.session(req, res).catch(() => null);
      const r = await L.sb('/rest/v1/rpc/iniciar_conversa', { method: 'POST', token: ses ? ses.token : undefined, json: { p_orientador: b.orientador_id, p_nome: String(b.nome || ''), p_email: b.email ? String(b.email) : null, p_texto: String(b.texto || ''), p_origem: L.hash('o:' + L.ip(req)) } });
      if (!r.ok || !L.UUID.test(String(r.data || ''))) return L.send(res, 400, { erro: erro(r, 'Já enviaste vários pedidos. Tenta mais tarde.') });
      return L.send(res, 200, { token: r.data });
    }
    if (!L.UUID.test(String(b.token || ''))) return L.send(res, 400, { erro: 'Ligação inválida.' });
    if (b.acao === 'ver') {
      const r = await L.sb('/rest/v1/rpc/chat_junior_ver', { method: 'POST', json: { p_token: b.token } });
      if (!r.ok || !r.data) return L.send(res, 404, { erro: TEXTOS.nao_existe });
      return L.send(res, 200, { conversa: r.data });
    }
    if (b.acao === 'aceitar') {
      const r = await L.sb('/rest/v1/rpc/chat_junior_aceitar', { method: 'POST', json: { p_token: b.token } });
      if (!r.ok || !r.data) return L.send(res, 400, { erro: L.ERRO });
      return L.send(res, 200, { conversa: r.data });
    }
    if (b.acao === 'enviar') {
      if (!(await L.allow('convm:' + L.hash(b.token)))) return L.send(res, 429, { erro: 'Demasiadas mensagens seguidas. Espera um pouco.' });
      const r = await L.sb('/rest/v1/rpc/chat_junior_enviar', { method: 'POST', json: { p_token: b.token, p_texto: String(b.texto || '') } });
      if (!r.ok || !r.data) return L.send(res, 400, { erro: erro(r, 'Já usaste as tuas 5 mensagens.') });
      return L.send(res, 200, { conversa: r.data });
    }
    L.send(res, 400, { erro: 'Dados inválidos.' });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
