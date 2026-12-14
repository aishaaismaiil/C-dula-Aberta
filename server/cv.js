'use strict';
// Avaliação de CV (Premium: avaliação escrita; Plus: também versão melhorada).
// Os ficheiros ficam num bucket privado; o acesso é sempre pela sessão do utilizador (regras RLS) e verificado no servidor.
const crypto = require('crypto');
const L = require('../api/_lib');
const { avisarCV } = require('../api/_aviso');
const MAX = 1900000;
const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const MSG = {
  plano: 'Esta funcionalidade é do plano Premium (a versão melhorada é do Plus).',
  pendente: 'Já tens um CV por avaliar. Espera pela resposta antes de enviares outro.',
  ja_usado: 'Já usaste este pedido. Cada plano inclui um pedido deste tipo.',
  tipo: 'Pedido inválido.', curta: 'Escreve uma avaliação um pouco mais completa.', admin: 'Sem permissão.'
};
const erroDe = (r) => { const m = r && r.data && r.data.message; return MSG[m] || L.ERRO; };

function pdf(b64) {
  if (typeof b64 !== 'string' || b64.length > Math.ceil(MAX * 4 / 3) + 8) return null;
  const buf = Buffer.from(b64.replace(/^data:[^,]*,/, ''), 'base64');
  if (!buf.length || buf.length > MAX || buf.slice(0, 5).toString('latin1') !== '%PDF-') return null;
  return buf;
}
async function guardar(token, path, buf) {
  const r = await fetch(`${L.SB_URL}/storage/v1/object/cvs/${path}`, { method: 'POST', headers: { apikey: L.SB_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/pdf' }, body: buf });
  return r.ok;
}
async function apagarFicheiro(token, path) {
  if (!path) return;
  await fetch(`${L.SB_URL}/storage/v1/object/cvs/${path}`, { method: 'DELETE', headers: { apikey: L.SB_KEY, Authorization: 'Bearer ' + token } }).catch(() => {});
}
async function link(token, path) {
  const r = await fetch(`${L.SB_URL}/storage/v1/object/sign/cvs/${path}`, { method: 'POST', headers: { apikey: L.SB_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }) });
  const d = await r.json().catch(() => ({}));
  return r.ok && d.signedURL ? L.SB_URL + '/storage/v1' + d.signedURL : null;
}
const rpc = (s, nome, json) => L.sb('/rest/v1/rpc/' + nome, { method: 'POST', token: s.token, json: json || {} });

module.exports = async (req, res) => {
  if (!L.guard(req, res, ['GET', 'POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    if (req.method === 'GET') {
      const r = await rpc(s, 'cv_meus');
      return L.send(res, 200, { pedidos: r.ok && Array.isArray(r.data) ? r.data : [] });
    }
    const b = L.body(req);
    const acao = txt(b.acao, 30);

    if (acao === 'enviar') {
      const tipo = b.tipo === 'melhoria' ? 'melhoria' : 'avaliacao';
      const buf = pdf(b.dados);
      if (!buf) return L.send(res, 400, { erro: 'Envia um ficheiro PDF com menos de 2 MB.' });
      if (!(await L.allow('cv:' + s.uid))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
      const id = crypto.randomUUID();
      const path = `${s.uid}/${id}.pdf`;
      if (!(await guardar(s.token, path, buf))) return L.send(res, 403, { erro: MSG.plano });
      const r = await rpc(s, 'cv_criar', { p_id: id, p_tipo: tipo, p_nota: txt(b.nota, 600) });
      if (!r.ok) { await apagarFicheiro(s.token, path); return L.send(res, 400, { erro: erroDe(r) }); }
      return L.send(res, 200, { ok: true });
    }
    if (acao === 'apagar') {
      if (!L.UUID.test(String(b.id || ''))) return L.send(res, 400, { erro: 'Pedido inválido.' });
      const resp = await rpc(s, 'cv_caminho_resposta', { p_id: b.id });
      const r = await rpc(s, 'cv_apagar', { p_id: b.id });
      if (!r.ok) return L.send(res, 500, { erro: L.ERRO });
      await apagarFicheiro(s.token, typeof r.data === 'string' ? r.data : null);
      if (resp.ok && typeof resp.data === 'string') await apagarFicheiro(s.token, resp.data);
      return L.send(res, 200, { ok: true });
    }
    if (acao === 'ver_resposta') {
      if (!L.UUID.test(String(b.id || ''))) return L.send(res, 400, { erro: 'Pedido inválido.' });
      const p = await rpc(s, 'cv_caminho_resposta', { p_id: b.id });
      const u = p.ok && typeof p.data === 'string' ? await link(s.token, p.data) : null;
      return u ? L.send(res, 200, { url: u }) : L.send(res, 404, { erro: 'Ainda não há ficheiro.' });
    }

    // Administração: cada ação confirma no servidor que a sessão é da administradora (função _e_admin na base de dados).
    if (acao.startsWith('admin_')) {
      if (acao === 'admin_lista') {
        const r = await rpc(s, 'cv_admin_lista');
        if (!r.ok) return L.send(res, 403, { erro: MSG.admin });
        return L.send(res, 200, { pedidos: Array.isArray(r.data) ? r.data : [] });
      }
      if (!L.UUID.test(String(b.id || '')) && acao !== 'admin_apagar_antigos') return L.send(res, 400, { erro: 'Pedido inválido.' });
      if (acao === 'admin_ver') {
        const c = await rpc(s, 'cv_admin_caminho', { p_id: b.id });
        if (!c.ok || !c.data || !c.data.ficheiro) return L.send(res, 404, { erro: 'CV não encontrado.' });
        const u = await link(s.token, c.data.ficheiro);
        return u ? L.send(res, 200, { url: u }) : L.send(res, 502, { erro: L.ERRO });
      }
      if (acao === 'admin_responder') {
        const c = await rpc(s, 'cv_admin_caminho', { p_id: b.id });
        if (!c.ok || !c.data) return L.send(res, 403, { erro: MSG.admin });
        let resposta = '';
        if (b.dados) {
          const buf = pdf(b.dados);
          if (!buf) return L.send(res, 400, { erro: 'A versão melhorada tem de ser um PDF com menos de 2 MB.' });
          resposta = `${c.data.user_id}/${b.id}-melhorado.pdf`;
          if (!(await guardar(s.token, resposta, buf))) return L.send(res, 502, { erro: L.ERRO });
        }
        const r = await rpc(s, 'cv_admin_responder', { p_id: b.id, p_avaliacao: txt(b.avaliacao, 8000), p_resposta: resposta });
        if (!r.ok) return L.send(res, 400, { erro: erroDe(r) });
        if (r.data && r.data.email) await avisarCV({ para: r.data.email, nome: r.data.nome, tipo: c.data.tipo });
        return L.send(res, 200, { ok: true });
      }
      if (acao === 'admin_apagar_antigos') {
        const r = await rpc(s, 'cv_admin_antigos');
        if (!r.ok || !Array.isArray(r.data)) return L.send(res, 403, { erro: MSG.admin });
        for (const x of r.data) {
          await apagarFicheiro(s.token, x.ficheiro); await apagarFicheiro(s.token, x.resposta);
          await rpc(s, 'cv_admin_marcar_apagado', { p_id: x.id });
        }
        return L.send(res, 200, { apagados: r.data.length });
      }
    }
    L.send(res, 400, { erro: 'Pedido inválido.' });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
