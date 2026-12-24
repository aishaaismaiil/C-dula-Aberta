'use strict';
const L = require('../lib/_lib');
// Em Preview, o regresso da Stripe tem de voltar ao próprio Preview e não à produção.
const SITE = process.env.SITE_URL || (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'https://rumojunior.com');
const chave = () => process.env.STRIPE_SECRET_KEY || '';
function stripeAtivo() {
  const k = chave();
  // Produção só pode usar chaves live; Preview/desenvolvimento só pode usar chaves test.
  if (process.env.VERCEL_ENV === 'production') return /^sk_live_/.test(k);
  return /^sk_test_/.test(k) && process.env.STRIPE_ACEITAR_TESTE === '1' && L.baseIsolada();
}
async function stripe(path, method, form, account, idem) {
  const headers = { Authorization: 'Bearer ' + chave() };
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (account) headers['Stripe-Account'] = account;
  if (idem) headers['Idempotency-Key'] = idem;
  const r = await fetch('https://api.stripe.com/v1/' + path, { method: method || 'GET', headers, body: form || undefined });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data: d };
}
async function rpc(s, name, json) {
  return L.sb('/rest/v1/rpc/' + name, { method: 'POST', token: s.token, json: json || {} });
}
async function onboarding(s, res) {
  if (!stripeAtivo()) return L.send(res, 503, { erro: 'Stripe Connect ainda não está configurado.' });
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!service) return L.send(res, 503, { erro: 'Configuração segura do servidor incompleta.' });
  const got = await rpc(s, 'obter_conta_stripe_orientador');
  if (!got.ok || !got.data) return L.send(res, 403, { erro: 'Esta área está disponível apenas para orientadores com perfil ativo.' });
  let account = got.data.account_id;
  let d;
  if (account) {
    const current = await stripe('accounts/' + encodeURIComponent(account), 'GET');
    if (!current.ok) return L.send(res, 502, { erro: 'Não foi possível consultar a conta Stripe. Contacta o suporte.' });
    d = current.data;
  } else {
    const u = await L.sb('/auth/v1/user', { token: s.token });
    const email = u.ok && u.data && u.data.email ? String(u.data.email) : '';
    if (!L.EMAIL.test(email)) return L.send(res, 400, { erro: 'A conta precisa de ter um e-mail válido.' });
    const f = new URLSearchParams({
      type: 'express', country: 'PT', business_type: 'individual', email,
      'capabilities[card_payments][requested]': 'true',
      'capabilities[transfers][requested]': 'true',
      'business_profile[url]': SITE,
      'business_profile[product_description]': 'Serviços de orientação profissional para psicólogos em Ano Profissional Júnior.'
    });
    const created = await stripe('accounts', 'POST', f, null, 'rj-connect-account-' + s.uid);
    if (!created.ok || !created.data.id) return L.send(res, 502, { erro: 'Não foi possível iniciar a configuração Stripe Connect.' });
    d = created.data; account = d.id;
  }
  // Só o servidor, após confirmar a conta através da API Stripe, pode associá-la ao orientador.
  const saved = await L.sb('/rest/v1/rpc/guardar_conta_stripe_orientador_seguro', {
    method: 'POST', token: service, json: {
      p_user_id: s.uid, p_account_id: account,
      p_charges_enabled: d.charges_enabled === true,
      p_payouts_enabled: d.payouts_enabled === true,
      p_details_submitted: d.details_submitted === true
    }
  });
  if (!saved.ok || saved.data !== true) return L.send(res, 502, { erro: 'A conta Stripe foi criada, mas não foi possível guardar a ligação. Contacta o suporte antes de repetir.' });
  const link = await stripe('account_links', 'POST', new URLSearchParams({
    account, type: 'account_onboarding',
    return_url: SITE + '/pagamentos-orientacao.html?stripe=regresso',
    refresh_url: SITE + '/pagamentos-orientacao.html?stripe=retomar'
  }));
  if (!link.ok || !link.data.url) return L.send(res, 502, { erro: 'A conta foi criada, mas não foi possível abrir o formulário Stripe.' });
  return L.send(res, 200, { url: link.data.url, charges_enabled: d.charges_enabled === true, payouts_enabled: d.payouts_enabled === true, details_submitted: d.details_submitted === true });
}
async function checkout(s, res, b) {
  if (process.env.ORIENTACAO_PAGAMENTOS_ATIVOS !== '1' || !stripeAtivo()) return L.send(res, 503, { erro: 'Os pagamentos de orientação ainda não estão ativos.' });
  if (!L.UUID.test(String(b.pedido_id || '')) || !['individual','grupo'].includes(b.tipo)) return L.send(res, 400, { erro: 'Pedido ou modalidade inválidos.' });
  if (!(await L.allow('orientacao-checkout:' + s.uid))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Tenta mais tarde.' });
  const p = await rpc(s, 'preparar_pagamento_orientacao', {
    p_pedido: b.pedido_id, p_tipo: b.tipo, p_aceitar_termos: b.aceitar_termos === true
  });
  if (!p.ok || !p.data || !p.data.pagamento_id) {
    const m = String((p.data && p.data.message) || '');
    const msg = m.includes('indisponivel') ? 'Os pagamentos ainda não estão ativos.' :
      m.includes('termos_orientador') ? 'O/a orientador/a ainda não aceitou os termos de pagamento.' :
      m.includes('orientador') ? 'O/a orientador/a ainda não tem a conta Stripe pronta.' :
      m.includes('pedido') ? 'Só podes pagar uma orientação acordada e elegível.' :
      m.includes('preco') ? 'O preço desta modalidade ainda não está definido.' :
      m.includes('consentimento') ? 'Tens de aceitar as condições do pagamento.' : 'Não foi possível preparar o pagamento.';
    return L.send(res, 400, { erro: msg });
  }
  const x = p.data;
  const f = new URLSearchParams({
    mode: 'payment',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(x.preco_centimos),
    'line_items[0][price_data][product_data][name]': 'Orientação profissional — ' + b.tipo,
    'payment_intent_data[application_fee_amount]': String(x.comissao_centimos),
    'payment_intent_data[metadata][rj_pagamento_id]': x.pagamento_id,
    'metadata[pagamento_id]': x.pagamento_id,
    client_reference_id: x.pagamento_id,
    'success_url': SITE + '/junior.html?pagamento=concluido',
    'cancel_url': SITE + '/junior.html?pagamento=cancelado',
    'locale': 'pt'
  });
  const session = await stripe('checkout/sessions', 'POST', f, x.stripe_account_id, 'rj-orientacao-' + x.pagamento_id);
  if (!session.ok || !session.data.id || !session.data.url) return L.send(res, 502, { erro: 'Não foi possível abrir o checkout Stripe.' });
  const saved = await rpc(s, 'registar_checkout_orientacao', { p_pagamento_id: x.pagamento_id, p_checkout_session: session.data.id });
  if (!saved.ok || saved.data !== true) {
    await stripe('checkout/sessions/' + encodeURIComponent(session.data.id) + '/expire', 'POST', new URLSearchParams(), x.stripe_account_id).catch(() => {});
    return L.send(res, 502, { erro: 'O checkout foi criado mas não ficou registado. Não concluas o pagamento; contacta o suporte.' });
  }
  return L.send(res, 200, { url: session.data.url });
}
// Histórico: cada pessoa só vê os pagamentos em que é júnior ou orientador/a.
const servico = path => L.sb(path, { token: process.env.SUPABASE_SERVICE_ROLE_KEY });
async function historico(s, res, papel) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !L.UUID.test(String(s.uid || ''))) return L.send(res, 503, { erro: 'Histórico indisponível.' });
  let filtro = 'junior_user_id=eq.' + s.uid;
  if (papel === 'orientador') {
    const o = await rpc(s, 'meu_orientador_id');
    if (!o.ok) return L.send(res, 502, { erro: 'Não foi possível carregar o histórico.' });
    if (!L.UUID.test(String(o.data || ''))) return L.send(res, 200, { pagamentos: [] });
    filtro = 'orientador_id=eq.' + o.data;
  }
  const r = await servico('/rest/v1/orientacao_pagamentos?select=id,pedido_id,orientador_id,criado_em,tipo,preco_bruto,comissao_plataforma,valor_reembolsado,estado' +
    '&estado=in.(pago,reembolsado)&order=criado_em.desc&limit=100&' + filtro);
  if (!r.ok || !Array.isArray(r.data)) return L.send(res, 502, { erro: 'Não foi possível carregar o histórico.' });
  // Os nomes são lidos com as permissões normais: o júnior vê o nome público, o/a orientador/a vê os seus pedidos.
  const nomes = {};
  if (r.data.length) {
    const chaveId = papel === 'orientador' ? 'pedido_id' : 'orientador_id';
    const ids = [...new Set(r.data.map(p => p[chaveId]).filter(x => L.UUID.test(String(x))))];
    const n = papel === 'orientador'
      ? await L.sb('/rest/v1/pedidos?select=id,nome:nome_junior&id=in.(' + ids.join(',') + ')', { token: s.token })
      : await L.sb('/rest/v1/orientadores?select=id,nome&id=in.(' + ids.join(',') + ')');
    if (n.ok && Array.isArray(n.data)) n.data.forEach(x => { nomes[x.id] = x.nome; });
  }
  return L.send(res, 200, { pagamentos: r.data.map(p => {
    const linha = { id: p.id, data: p.criado_em, tipo: p.tipo, valor: Number(p.preco_bruto), reembolsado: Number(p.valor_reembolsado || 0), estado: p.estado };
    if (papel === 'orientador') { linha.com = nomes[p.pedido_id] || 'Júnior'; linha.comissao = Number(p.comissao_plataforma); }
    else linha.com = nomes[p.orientador_id] || 'Orientador/a';
    return linha;
  }) });
}
// Recibo da Stripe: só para o/a júnior que fez o pagamento.
async function recibo(s, res, id) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !L.UUID.test(id) || !L.UUID.test(String(s.uid || ''))) return L.send(res, 400, { erro: 'Pagamento inválido.' });
  const r = await servico('/rest/v1/orientacao_pagamentos?select=stripe_account_id,stripe_payment_intent&estado=in.(pago,reembolsado)&id=eq.' + id + '&junior_user_id=eq.' + s.uid);
  const p = r.ok && Array.isArray(r.data) && r.data[0];
  if (!p || !p.stripe_payment_intent) return L.send(res, 404, { erro: 'Recibo não encontrado.' });
  const pi = await stripe('payment_intents/' + encodeURIComponent(p.stripe_payment_intent) + '?expand%5B%5D=latest_charge', 'GET', null, p.stripe_account_id);
  const url = pi.ok && pi.data.latest_charge && pi.data.latest_charge.receipt_url;
  if (!url) return L.send(res, 502, { erro: 'Não foi possível obter o recibo. Tenta mais tarde.' });
  return L.send(res, 200, { url });
}
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['GET','POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    if (req.method === 'GET') {
      const q0 = new URL(req.url, 'http://x').searchParams;
      const papel = q0.get('historico');
      if (papel === 'junior' || papel === 'orientador') return historico(s, res, papel);
      if (q0.get('recibo')) return recibo(s, res, q0.get('recibo'));
      const pedidoId = q0.get('pedido_id');
      if (pedidoId) {
        if (!L.UUID.test(pedidoId)) return L.send(res, 400, { erro: 'Pedido inválido.' });
        const q = await rpc(s, 'cotacao_pagamento_orientacao', { p_pedido: pedidoId });
        if (!q.ok || !q.data) return L.send(res, 403, { erro: 'Não tens acesso a este pedido ou ainda não existe um acordo elegível.' });
        // Para avisar antes de um segundo pagamento na mesma orientação.
        let pagos = [];
        if (process.env.SUPABASE_SERVICE_ROLE_KEY && L.UUID.test(String(s.uid || ''))) {
          const g = await servico('/rest/v1/orientacao_pagamentos?select=preco_bruto,criado_em,tipo&estado=eq.pago&order=criado_em.desc&limit=20&pedido_id=eq.' + pedidoId + '&junior_user_id=eq.' + s.uid);
          if (g.ok && Array.isArray(g.data)) pagos = g.data.map(x => ({ valor: Number(x.preco_bruto), data: x.criado_em, tipo: x.tipo }));
        }
        return L.send(res, 200, { cotacao: q.data, pagos });
      }
      const r = await rpc(s, 'estado_pagamentos_orientador');
      if (!r.ok || !r.data) return L.send(res, 403, { erro: 'Esta área está disponível apenas para orientadores.' });
      return L.send(res, 200, { estado: r.data });
    }
    const b = L.body(req);
    if (b.acao === 'onboarding') return onboarding(s, res);
    if (b.acao === 'aceitar_termos') {
      const v = String(b.versao || '').trim();
      if (!v || v.length > 120) return L.send(res, 400, { erro: 'Versão dos termos inválida.' });
      const r = await rpc(s, 'aceitar_termos_pagamentos_orientador', { p_versao: v });
      return r.ok && r.data === true ? L.send(res, 200, { ok: true }) : L.send(res, 400, { erro: 'Os termos de pagamento ainda não estão disponíveis para aceitação.' });
    }
    if (b.acao === 'checkout') return checkout(s, res, b);
    return L.send(res, 400, { erro: 'Ação inválida.' });
  } catch (_) { return L.send(res, 500, { erro: L.ERRO }); }
};
