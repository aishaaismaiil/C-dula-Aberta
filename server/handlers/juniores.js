'use strict';
const L = require('../lib/_lib');
const { avisarConvite } = require('../lib/_aviso');
const CONVITE = {
  ja_existe: 'Já tens uma conversa com esta pessoa. Vê em Pedidos.',
  limite: 'Já enviaste 10 convites hoje. Tenta amanhã.',
  nao_existe: 'Este perfil já não está disponível.',
  texto: 'Escreve uma mensagem (até 500 letras).',
  contacto: require('../lib/_sessoes').SEM_CONTACTOS
};
module.exports = async (req, res) => {
  // /api/cv é reencaminhado para aqui (o plano gratuito da Vercel limita o número de funções).
  if (req.query && req.query.cv === '1') return require('../cv')(req, res);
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
    // O convite cria a conversa no site; o e-mail do/a júnior nunca é mostrado ao/à orientador/a antes do acordo.
    const servico = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!servico) return L.send(res, 503, { erro: 'Os convites não estão disponíveis agora.' });
    if (!(await L.allow('contacto:' + s.uid))) return L.send(res, 429, { erro: 'Muitos convites seguidos. Tenta mais tarde.' });
    const r = await L.sb('/rest/v1/rpc/convidar_junior', { method: 'POST', token: servico, json: { p_user_id: s.uid, p_junior: b.id, p_texto: String(b.texto || '') } });
    if (!r.ok || !r.data || !r.data.token) return L.send(res, 400, { erro: CONVITE[String((r.data && r.data.message) || '')] || 'Não foi possível enviar o convite.' });
    const avisado = await avisarConvite({ para: r.data.email, nomeJunior: r.data.nome, nomeOrientador: r.data.orientador, token: r.data.token });
    L.send(res, 200, { ok: true, avisado });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
