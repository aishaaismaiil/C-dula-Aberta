'use strict';
const L = require('../lib/_lib');
const { avisarJunior } = require('../lib/_aviso');
const { argsSessao, erroSessao, SEM_CONTACTOS, ERROS } = require('../lib/_sessoes');
module.exports = async (req, res) => {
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
      const id = new URL(req.url, 'http://x').searchParams.get('id');
      if (id) {
        if (!L.UUID.test(id)) return L.send(res, 400, { erro: 'Dados inválidos.' });
        const c = await L.sb('/rest/v1/rpc/chat_orientador_ver', { method: 'POST', token: s.token, json: { p_pedido: id } });
        if (!c.ok || !c.data) return L.send(res, 404, { erro: 'Conversa não encontrada.' });
        return L.send(res, 200, { conversa: c.data });
      }
      const r = await L.sb('/rest/v1/pedidos?select=id,nome_junior,mensagem,estado,criado_em,contacto_pedido,email_partilhado,regime_comercial&estado=neq.removido&order=criado_em.desc&limit=100', { token: s.token });
      if (!r.ok) return L.send(res, 500, { erro: L.ERRO });
      // Os e-mails vêm de uma função da base de dados que só os devolve depois do acordo.
      const e = await L.sb('/rest/v1/rpc/emails_dos_pedidos', { method: 'POST', token: s.token, json: {} });
      const emails = (e.ok && e.data) || {};
      return L.send(res, 200, { pedidos: r.data.map(x => ({ ...x, email_junior: emails[x.id] || null })) });
    }
    const b = L.body(req);
    if (L.UUID.test(String(b.id || '')) && b.aceitar === true) {
      const c = await L.sb('/rest/v1/rpc/chat_orientador_aceitar', { method: 'POST', token: s.token, json: { p_pedido: b.id } });
      if (!c.ok || !c.data) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
      return L.send(res, 200, { conversa: c.data });
    }
    if (L.UUID.test(String(b.id || '')) && b.sessao) {
      const a = argsSessao(b.sessao);
      if (!a) return L.send(res, 400, { erro: ERROS.dados });
      const c = await L.sb('/rest/v1/rpc/sessao_orientador', { method: 'POST', token: s.token, json: { p_pedido: b.id, ...a } });
      if (!c.ok || !c.data) return L.send(res, 400, { erro: erroSessao(c) });
      return L.send(res, 200, { conversa: c.data });
    }
    if (L.UUID.test(String(b.id || '')) && ('texto' in b || 'partilhar' in b)) {
      const c = 'texto' in b
        ? await L.sb('/rest/v1/rpc/chat_orientador_enviar', { method: 'POST', token: s.token, json: { p_pedido: b.id, p_texto: String(b.texto || '') } })
        : typeof b.partilhar === 'boolean' ? await L.sb('/rest/v1/rpc/chat_orientador_partilhar', { method: 'POST', token: s.token, json: { p_pedido: b.id, p_sim: b.partilhar } }) : null;
      if (!c) return L.send(res, 400, { erro: 'Dados inválidos.' });
      const m = String((c.data && c.data.message) || '').trim();
      if (!c.ok || !c.data) return L.send(res, 400, { erro: m === 'limite' ? 'Já usaste todas as mensagens desta conversa.' : m === 'fechado' ? 'Esta conversa foi fechada.' : m === 'texto' ? 'Escreve uma mensagem (até 500 letras).' : m === 'contacto' ? SEM_CONTACTOS : 'Não foi possível enviar.' });
      return L.send(res, 200, { conversa: c.data });
    }
    if (!L.UUID.test(String(b.id || '')) || !['aceite', 'recusado', 'removido'].includes(b.estado)) return L.send(res, 400, { erro: 'Dados inválidos.' });
    const r = await L.sb('/rest/v1/pedidos?select=id,estado,nome_junior&id=eq.' + b.id, { method: 'PATCH', token: s.token, json: { estado: b.estado }, headers: { Prefer: 'return=representation' } });
    if (r.data && r.data.message === 'sessoes') return L.send(res, 400, { erro: 'Há horas registadas com este/a júnior, por isso o contacto fica guardado.' });
    if (!r.ok || !Array.isArray(r.data) || !r.data[0]) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
    const p = r.data[0];
    const servico = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (servico && ['aceite', 'recusado'].includes(b.estado)) {
      const e = await L.sb('/rest/v1/rpc/email_para_aviso', { method: 'POST', token: servico, json: { p_pedido: b.id, p_user_id: s.uid } });
      if (e.ok && typeof e.data === 'string' && e.data) await avisarJunior({ para: e.data, nomeJunior: p.nome_junior, nomeOrientador: perfil.nome || 'Um/a orientador/a', estado: b.estado });
    }
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
