'use strict';
// Conta de júnior: perfil, estado e conversas (sessão por cookie, o mesmo login dos orientadores).
const crypto = require('crypto');
const L = require('../lib/_lib');
const { avisarVaga, avisarLocalEstagio, avisarPagamentoPendente } = require('../lib/_aviso');
const SITE = process.env.SITE_URL || 'https://rumojunior.com';
const ZONAS = ['N', 'C', 'L', 'S'];
const txt = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const ERROS = {
  email_por_confirmar: 'Confirma primeiro o e-mail da conta (vê a tua caixa de entrada e o spam).',
  consentimento: 'Precisamos da tua autorização para criar o perfil.'
};
const precoPremium = () => Math.max(100, Math.min(2000, parseInt(process.env.PREMIUM_CENTS || '500', 10) || 500));
const precoPlus = () => Math.max(100, Math.min(5000, parseInt(process.env.PLUS_CENTS || '1200', 10) || 1200));
async function estadoCompleto(s) {
  const p = await L.sb('/rest/v1/rpc/meu_perfil_junior', { method: 'POST', token: s.token, json: {} });
  const perfil = p.ok && p.data && typeof p.data === 'object' ? p.data : null;
  let conversas = [];
  if (perfil) {
    const c = await L.sb('/rest/v1/rpc/minhas_conversas_junior', { method: 'POST', token: s.token, json: {} });
    if (c.ok && Array.isArray(c.data)) conversas = c.data;
  }
  let favoritos = [];
  if (perfil) { const f = await L.sb('/rest/v1/rpc/meus_favoritos', { method: 'POST', token: s.token, json: {} }); if (f.ok && Array.isArray(f.data)) favoritos = f.data; }
  let radar = {}, candidaturas = [];
  if (perfil && perfil.plano === 'plus') {
    const r = await L.sb('/rest/v1/rpc/meu_radar', { method: 'POST', token: s.token, json: {} }); if (r.ok && r.data && typeof r.data === 'object') radar = r.data;
    const c = await L.sb('/rest/v1/rpc/minhas_candidaturas', { method: 'POST', token: s.token, json: {} }); if (c.ok && Array.isArray(c.data)) candidaturas = c.data;
  }
  return { perfil, conversas, favoritos, radar, candidaturas, preco: precoPremium(), precoPlus: precoPlus(), plusAtivo: process.env.PLUS_ATIVO === '1' };
}
function lerCru(req) {
  return new Promise((ok, falha) => {
    const partes = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > 200000) { falha(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}
// Webhook do Stripe: assinatura verificada com STRIPE_WEBHOOK_SECRET; só então o plano é ativado.
async function webhookOrientacao(ev, res) {
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!service) return L.send(res, 503, { erro: 'Webhook Connect sem credenciais de serviço configuradas.' });
  if (process.env.VERCEL_ENV !== 'production' && !L.baseIsolada()) return L.send(res, 200, { ok: true, teste_ignorado: true });
  const base = L.SB_URL;
  const admin = async (path, method, json, extra) => {
    const r = await fetch(base + path, {
      method: method || 'GET',
      headers: { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json', ...(extra || {}) },
      body: json === undefined ? undefined : JSON.stringify(json)
    });
    const raw = await r.text(); let data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (_) { data = raw; } }
    return { ok: r.ok, status: r.status, data };
  };
  if (ev.type === 'account.updated') {
    const a = ev.data && ev.data.object;
    if (!a || !String(a.id || '').startsWith('acct_')) return L.send(res, 400, { erro: 'Conta Connect inválida.' });
    const r = await admin('/rest/v1/orientadores?stripe_account_id=eq.' + encodeURIComponent(a.id), 'PATCH', {
      stripe_charges_enabled: a.charges_enabled === true,
      stripe_payouts_enabled: a.payouts_enabled === true,
      stripe_details_submitted: a.details_submitted === true,
      atualizado_em: new Date().toISOString()
    }, { Prefer: 'return=minimal' });
    return r.ok ? L.send(res, 200, { ok: true }) : L.send(res, 500, { erro: L.ERRO });
  }
  const x = ev.data && ev.data.object;
  const tipos = ['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired','charge.refunded'];
  if (!tipos.includes(ev.type) || !x) return L.send(res, 200, { ok: true, ignorado: true });
  let paymentId = String((x.metadata && (x.metadata.pagamento_id || x.metadata.rj_pagamento_id)) || x.client_reference_id || '');
  let filter = L.UUID.test(paymentId) ? 'id=eq.' + paymentId : '';
  if (!filter && x.payment_intent && String(x.payment_intent).startsWith('pi_')) filter = 'stripe_payment_intent=eq.' + encodeURIComponent(x.payment_intent);
  if (!filter) return L.send(res, 200, { ok: true, ignorado: true });
  const found = await admin('/rest/v1/orientacao_pagamentos?select=id,preco_bruto,comissao_plataforma,stripe_account_id,stripe_payment_intent&' + filter, 'GET');
  const payment = found.ok && Array.isArray(found.data) ? found.data[0] : null;
  if (!payment || payment.stripe_account_id !== ev.account) return L.send(res, 400, { erro: 'Pagamento ou conta Connect não correspondem.' });
  paymentId = payment.id;
  // A Stripe repete e reordena eventos: um evento já tratado não volta a alterar o pagamento.
  const visto = await admin('/rest/v1/orientacao_pagamentos_eventos?select=stripe_event_id&stripe_event_id=eq.' + encodeURIComponent(ev.id), 'GET');
  if (!visto.ok) return L.send(res, 500, { erro: L.ERRO });
  if (Array.isArray(visto.data) && visto.data.length) return L.send(res, 200, { ok: true, duplicado: true });

  let estado = 'pendente', intent = null, fee = null, net = null, reembolsado = null, refundId = null;
  if (ev.type === 'checkout.session.async_payment_failed') estado = 'falhado';
  else if (ev.type === 'checkout.session.expired') estado = 'cancelado';
  else if (ev.type === 'charge.refunded') {
    reembolsado = Number(x.amount_refunded || 0) / 100;
    const total = Number(x.amount || 0) / 100;
    estado = reembolsado >= total && total > 0 ? 'reembolsado' : 'pago';
    const refunds = x.refunds && Array.isArray(x.refunds.data) ? x.refunds.data : [];
    refundId = refunds.length ? String(refunds[refunds.length - 1].id || '') : null;
  }
  else if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
    if (x.payment_status !== 'paid') return L.send(res, 200, { ok: true, pendente: true });
    intent = String(x.payment_intent || '');
    if (!intent.startsWith('pi_')) return L.send(res, 500, { erro: 'PaymentIntent ainda não disponível.' });
    const secret = process.env.STRIPE_SECRET_KEY || '';
    if (!/^sk_(live|test)_/.test(secret)) return L.send(res, 503, { erro: 'Stripe Connect sem chave configurada.' });
    const pi = await fetch('https://api.stripe.com/v1/payment_intents/' + encodeURIComponent(intent) + '?expand[]=latest_charge.balance_transaction', {
      headers: { Authorization: 'Bearer ' + secret, 'Stripe-Account': ev.account }
    });
    const pd = await pi.json().catch(() => ({}));
    if (!pi.ok) return L.send(res, 500, { erro: 'Não foi possível confirmar a taxa Stripe.' });
    const charge = pd.latest_charge && typeof pd.latest_charge === 'object' ? pd.latest_charge : null;
    const balance = charge && charge.balance_transaction && typeof charge.balance_transaction === 'object' ? charge.balance_transaction : null;
    if (!balance || !Number.isFinite(Number(balance.fee))) return L.send(res, 500, { erro: 'A taxa Stripe ainda não está disponível; o evento será repetido.' });
    fee = Number(balance.fee) / 100;
    net = Number(payment.preco_bruto) - Number(payment.comissao_plataforma) - fee;
    if (net < 0) return L.send(res, 500, { erro: 'Cálculo do valor líquido inválido.' });
    estado = 'pago';
  }

  const upd = {
    estado,
    atualizado_em: new Date().toISOString(),
    ...(intent ? { stripe_payment_intent: intent } : {}),
    ...(fee !== null ? { taxa_stripe: fee, valor_liquido_orientador: net } : {}),
    ...(reembolsado !== null ? { valor_reembolsado: reembolsado, stripe_refund_id: refundId } : {})
  };
  // Nunca andar para trás: "reembolsado" é final; "pago" não passa a falhado/cancelado.
  const protege = ev.type === 'charge.refunded' ? '' : estado === 'pago' ? '&estado=neq.reembolsado' : '&estado=not.in.(pago,reembolsado)';
  const saved = await admin('/rest/v1/orientacao_pagamentos?id=eq.' + paymentId + '&stripe_account_id=eq.' + encodeURIComponent(ev.account) + protege, 'PATCH', upd, { Prefer: 'return=minimal' });
  if (!saved.ok) return L.send(res, 500, { erro: L.ERRO });
  const ins = await admin('/rest/v1/orientacao_pagamentos_eventos', 'POST', {
    stripe_event_id: ev.id, pagamento_id: paymentId, tipo_evento: ev.type
  }, { Prefer: 'resolution=ignore-duplicates,return=representation' });
  if (!ins.ok) return L.send(res, 500, { erro: L.ERRO });
  return L.send(res, 200, { ok: true, duplicado: Array.isArray(ins.data) && ins.data.length === 0 });
}
async function webhook(req, res, cru) {
  let ev;
  try { ev = JSON.parse(cru.toString('utf8')); } catch (_) { return L.send(res, 400, { erro: 'Dados inválidos.' }); }
  const connect = typeof ev.account === 'string' && ev.account.startsWith('acct_');
  const seg = connect ? process.env.STRIPE_CONNECT_WEBHOOK_SECRET : process.env.STRIPE_WEBHOOK_SECRET;
  if (!seg) return L.send(res, 503, { erro: connect ? 'Webhook Stripe Connect por configurar.' : 'Pagamentos por configurar.' });
  const partes = Object.fromEntries(String(req.headers['stripe-signature'] || '').split(',').map((x) => x.split('=')).filter((x) => x.length === 2));
  const t = Number(partes.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return L.send(res, 400, { erro: 'Assinatura inválida.' });
  const esperado = crypto.createHmac('sha256', seg).update(t + '.' + cru.toString('utf8')).digest('hex');
  const a = Buffer.from(esperado), b = Buffer.from(String(partes.v1 || ''));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return L.send(res, 400, { erro: 'Assinatura inválida.' });
  const emProducao = process.env.VERCEL_ENV === 'production';
  // Isolamento estrito aplica-se ao Connect; o webhook legado de subscrições mantém a regra existente.
  const real = connect
    ? (emProducao ? ev.livemode === true : ev.livemode === false && process.env.STRIPE_ACEITAR_TESTE === '1')
    : (ev.livemode === true || process.env.STRIPE_ACEITAR_TESTE === '1');
  if (!real) return L.send(res, 200, { ok: true, teste_ignorado: true });
  if (connect) return webhookOrientacao(ev, res);
  if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
    const x = ev.data && ev.data.object;
    if (x && x.payment_status === 'paid' && L.UUID.test(String(x.client_reference_id || ''))) {
      const plano = x.metadata && x.metadata.plano === 'plus' ? 'plus' : 'premium';
      const r = await L.sb('/rest/v1/rpc/ativar_plano', { method: 'POST', json: { p_user: x.client_reference_id, p_sessao: String(x.id), p_cliente: String(x.customer || ''), p_segredo: process.env.PREMIUM_DB_SECRET || '', p_plano: plano } });
      if (!r.ok) return L.send(res, 500, { erro: L.ERRO });
    }
  }
  L.send(res, 200, { ok: true });
}
async function checkout(s, res, pedido) {
  const plano = pedido === 'plus' ? 'plus' : 'premium';
  const chave = process.env.STRIPE_SECRET_KEY;
  if (!chave || (!/^(sk|rk)_live_/.test(chave) && process.env.STRIPE_ACEITAR_TESTE !== '1')) return L.send(res, 503, { erro: 'O pagamento ainda não está disponível.' });
  if (plano === 'plus' && process.env.PLUS_ATIVO !== '1') return L.send(res, 503, { erro: 'O plano Plus ainda não está disponível.' });
  if (!(await L.allow('jpay:' + s.uid))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
  const e = await estadoCompleto(s);
  if (!e.perfil) return L.send(res, 400, { erro: 'Cria primeiro o teu perfil.' });
  if (e.perfil.plano === 'plus' || (plano === 'premium' && e.perfil.plano === 'premium')) return L.send(res, 400, { erro: 'Já tens este plano ou um superior.' });
  const melhoria = plano === 'plus' && e.perfil.plano === 'premium';
  const cents = plano === 'plus' ? (melhoria ? Math.max(100, precoPlus() - precoPremium()) : precoPlus()) : precoPremium();
  const nomeProduto = plano === 'plus' ? (melhoria ? 'Rumo Júnior Plus: passagem do Premium (12 meses)' : 'Rumo Júnior Plus (12 meses)') : 'Rumo Júnior Premium (12 meses)';
  const f = new URLSearchParams({ mode: 'payment', 'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(cents), 'line_items[0][price_data][product_data][name]': nomeProduto, 'metadata[plano]': plano,
    'custom_text[submit][message]': 'Ao pagar, aceitas que o plano é ativado de imediato e que o pagamento não é reembolsável, exceto quando a lei o exigir. Termos em rumojunior.com/termos.html',
    client_reference_id: s.uid, success_url: SITE + '/junior.html?premium=ok', cancel_url: SITE + '/junior.html?premium=cancelado', locale: 'pt' });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.url) {
    const m = d && d.error ? [d.error.type, d.error.code, d.error.message].filter(Boolean).join(' | ') : 'sem resposta';
    console.error('stripe_checkout', r.status, m);
    return L.send(res, 502, { erro: 'Não foi possível abrir o pagamento. Tenta de novo.' });
  }
  L.send(res, 200, { url: d.url });
}
// Envio diário dos alertas de vaga (tarefa agendada do Vercel). Só envia o que está na fila e marca-o como enviado.
async function alertas(res) {
  const segredo = process.env.PREMIUM_DB_SECRET || '';
  if (!segredo) return L.send(res, 200, { enviados: 0 });
  const r = await L.sb('/rest/v1/rpc/alertas_pendentes', { method: 'POST', json: { p_segredo: segredo } });
  const lista = r.ok && Array.isArray(r.data) ? r.data : [];
  const feitos = [];
  for (const a of lista) { if (await avisarVaga({ para: a.email, nomeJunior: a.nome, orientador: a.orientador, cidade: a.cidade })) feitos.push(a.id); }
  if (feitos.length || lista.length) await L.sb('/rest/v1/rpc/alertas_marcar', { method: 'POST', json: { p_segredo: segredo, p_ids: feitos } });
  const ro = await L.sb('/rest/v1/rpc/avisos_orientadores_pendentes', { method: 'POST', json: { p_segredo: segredo } });
  const lo = ro.ok && Array.isArray(ro.data) ? ro.data : [];
  const fo = [];
  for (const a of lo) { if (await avisarLocalEstagio({ para: a.email, nome: a.nome })) fo.push(a.id); }
  if (fo.length) await L.sb('/rest/v1/rpc/avisos_orientadores_marcar', { method: 'POST', json: { p_segredo: segredo, p_ids: fo } });
  const rp = await L.sb('/rest/v1/rpc/pagamento_pendente_envios', { method: 'POST', json: { p_segredo: segredo } });
  const lp = rp.ok && Array.isArray(rp.data) ? rp.data : [];
  const fp = [];
  for (const a of lp) { if (await avisarPagamentoPendente({ para: a.email, nome: a.nome })) fp.push(a.id); }
  if (fp.length) await L.sb('/rest/v1/rpc/pagamento_pendente_marcar', { method: 'POST', json: { p_segredo: segredo, p_ids: fp } });
  L.send(res, 200, { enviados: feitos.length, orientadores: fo.length, pagamentos: fp.length });
}
module.exports = async (req, res) => {
  if (req.method === 'GET' && req.query && req.query.cron === '1') { try { return await alertas(res); } catch (_) { return L.send(res, 500, { erro: L.ERRO }); } }
  let cru = Buffer.alloc(0);
  try { if (req.method === 'POST' && typeof req.on === 'function') cru = await lerCru(req); } catch (_) { return L.send(res, 413, { erro: 'Pedido inválido.' }); }
  if (req.headers['stripe-signature']) { try { return await webhook(req, res, cru); } catch (_) { return L.send(res, 500, { erro: L.ERRO }); } }
  if (cru.length) { try { req.body = JSON.parse(cru.toString('utf8')); } catch (_) { req.body = {}; } }
  if (!L.guard(req, res, ['GET', 'POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    if (req.method === 'GET') return L.send(res, 200, await estadoCompleto(s));
    const b = L.body(req);
    if (b.acao === 'guardar') {
      const nome = txt(b.nome, 80);
      if (nome.length < 2) return L.send(res, 400, { erro: 'Escreve o teu nome.' });
      const email = txt(b.email_contacto, 254).toLowerCase();
      if (email && !L.EMAIL.test(email)) return L.send(res, 400, { erro: 'Confirma o e-mail de contacto ou deixa-o em branco.' });
      if (!['local', 'so_orientacao', 'indiferente'].includes(b.local)) return L.send(res, 400, { erro: 'Diz-nos o que procuras: orientação com local de estágio, só orientação, ou tanto faz.' });
      if (!(await L.allow('jperfil:' + s.uid))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
      const zonas = Array.isArray(b.zonas) ? b.zonas.filter((z) => ZONAS.includes(z)) : [];
      const r = await L.sb('/rest/v1/rpc/guardar_perfil_junior', { method: 'POST', token: s.token, json: {
        p_nome: nome, p_cidade: txt(b.cidade, 120), p_zonas: zonas, p_formacao: txt(b.formacao, 150), p_interesses: txt(b.interesses, 200),
        p_onde: txt(b.onde, 200), p_notas: txt(b.notas, 600), p_email_contacto: email, p_visivel: b.visivel !== false, p_consentimento: b.consentimento === true, p_local: ['local', 'so_orientacao', 'indiferente'].includes(b.local) ? b.local : null } });
      if (!r.ok || r.data !== true) return L.send(res, 400, { erro: ERROS[String((r.data && r.data.message) || '').trim()] || 'Não foi possível guardar.' });
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'checkout') return checkout(s, res, b.plano);
    if (b.acao === 'radar') {
      const zonas = Array.isArray(b.zonas) ? b.zonas.filter((z) => ZONAS.includes(z)) : [];
      const r = await L.sb('/rest/v1/rpc/definir_radar', { method: 'POST', token: s.token, json: { p_zonas: zonas, p_area: txt(b.area, 80) } });
      if (!r.ok) return L.send(res, 400, { erro: /plus/.test(String((r.data && r.data.message) || '')) ? 'O radar faz parte do plano Plus.' : 'Não foi possível guardar.' });
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'candidatura' && L.UUID.test(String(b.orientador || ''))) {
      const etapa = txt(b.etapa, 20);
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(b.insistir_em || '')) ? b.insistir_em : null;
      const r = await L.sb('/rest/v1/rpc/guardar_candidatura', { method: 'POST', token: s.token, json: { p_orientador: b.orientador, p_etapa: etapa, p_nota: txt(b.nota, 300), p_insistir: dia } });
      if (!r.ok) { const m = String((r.data && r.data.message) || ''); return L.send(res, 400, { erro: /plus/.test(m) ? 'O painel de candidaturas faz parte do plano Plus.' : /limite/.test(m) ? 'Chegaste ao máximo de 50 candidaturas.' : 'Não foi possível guardar.' }); }
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'candidatura_remover' && L.UUID.test(String(b.orientador || ''))) {
      await L.sb('/rest/v1/rpc/remover_candidatura', { method: 'POST', token: s.token, json: { p_orientador: b.orientador } });
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'favorito' && L.UUID.test(String(b.orientador || ''))) {
      const r = await L.sb('/rest/v1/rpc/alternar_favorito', { method: 'POST', token: s.token, json: { p_orientador: b.orientador } });
      if (!r.ok) {
        const m = String((r.data && r.data.message) || '');
        return L.send(res, 400, { erro: /premium/.test(m) ? 'Os favoritos fazem parte do plano Premium.' : /limite/.test(m) ? 'Chegaste ao máximo de 50 favoritos.' : 'Não foi possível guardar.' });
      }
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'alertas') {
      await L.sb('/rest/v1/rpc/definir_alertas', { method: 'POST', token: s.token, json: { p_sim: b.sim !== false } });
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'estado' && ['procura', 'conversa', 'encontrou'].includes(b.estado)) {
      const r = await L.sb('/rest/v1/rpc/definir_estado_junior', { method: 'POST', token: s.token, json: { p_estado: b.estado } });
      if (!r.ok) return L.send(res, 400, { erro: 'Não foi possível guardar o estado.' });
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'voltar') {
      await L.sb('/rest/v1/rpc/junior_voltar_a_procurar', { method: 'POST', token: s.token, json: {} });
      return L.send(res, 200, await estadoCompleto(s));
    }
    if (b.acao === 'apagar') {
      await L.sb('/rest/v1/rpc/apagar_perfil_junior_conta', { method: 'POST', token: s.token, json: {} });
      return L.send(res, 200, { perfil: null, conversas: [] });
    }
    L.send(res, 400, { erro: 'Dados inválidos.' });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};

module.exports.config = { api: { bodyParser: false } };
