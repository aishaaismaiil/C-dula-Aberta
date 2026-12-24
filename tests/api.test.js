'use strict';
// Testes simples com fetch simulado: node tests/api.test.js
const assert = require('assert');
const calls = [];
let handler = () => ({ ok: true, status: 200, body: 'null' });
global.fetch = async (url, o) => { calls.push({ url, o }); const r = handler(url, o); return { ok: r.ok, status: r.status, text: async () => r.body }; };
const jwt = (exp, sub = 'u1') => 'x.' + Buffer.from(JSON.stringify({ sub, exp })).toString('base64url') + '.y';
function mk(method, body, headers = {}) {
  const req = { method, body, headers: { host: 'site.pt', 'x-rj': '1', 'content-type': 'application/json', ...headers } };
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b ? JSON.parse(b) : null; } };
  return [req, res];
}
const handlers = {
  login: require('../server/handlers/login'), registo: require('../server/handlers/registo'),
  logout: require('../server/handlers/logout'), recuperar: require('../server/handlers/recuperar'),
  'nova-password': require('../server/handlers/nova-password'), eu: require('../server/handlers/eu'),
  'criar-ficha': require('../server/handlers/criar-ficha'), perfil: require('../server/handlers/perfil'),
  pedidos: require('../server/handlers/pedidos'), juniores: require('../server/handlers/juniores'),
  conversa: require('../server/handlers/conversa'), moderacao: require('../server/handlers/moderacao'), pagamentos: require('../server/handlers/pagamentos-orientacao'), junior: require('../api/junior')
};
const run = async (mod, ...a) => { const [q, s] = mk(...a); await handlers[mod](q, s); return s; };
const runRouter = async (router, action, ...a) => { const [q, s] = mk(...a); q.query = { action }; await require('../api/' + router)(q, s); return s; };
const ok = (b) => ({ ok: true, status: 200, body: JSON.stringify(b) });

(async () => {
  let s = await runRouter('conta', 'login', 'POST', { email: 'a@b.pt', password: 'x' }, { 'x-rj': '' });
  assert.equal(s.statusCode, 403, 'router conta encaminha para login');
  s = await runRouter('vagas', 'perfil', 'GET');
  assert.equal(s.statusCode, 405, 'router vagas encaminha para perfil');
  s = await run('login', 'POST', { email: 'a@b.pt', password: 'x' }, { 'x-rj': '' });
  assert.equal(s.statusCode, 403, 'sem cabeçalho X-RJ');
  s = await run('login', 'POST', { email: 'a@b.pt', password: 'x' }, { origin: 'https://outro.pt' });
  assert.equal(s.statusCode, 403, 'origem diferente');
  s = await run('login', 'GET'); assert.equal(s.statusCode, 405);

  handler = (u) => u.includes('registar_tentativa') ? ok(true) : u.includes('grant_type=password') ? ok({ access_token: jwt(9e9), refresh_token: 'r', expires_in: 3600 }) : ok(null);
  s = await run('login', 'POST', { email: 'A@b.pt', password: 'Palavra123456' });
  assert.equal(s.statusCode, 200);
  const ck = s.headers['Set-Cookie'].join('|');
  assert(/HttpOnly/.test(ck) && /Secure/.test(ck) && /SameSite=Strict/.test(ck), 'cookies seguros');
  assert(!JSON.stringify(s.body).includes('access_token'), 'token não vai no corpo');

  handler = (u) => u.includes('registar_tentativa') ? ok(false) : ok(null);
  s = await run('login', 'POST', { email: 'a@b.pt', password: 'x' }); assert.equal(s.statusCode, 429, 'limite de tentativas');
  handler = () => ({ ok: false, status: 500, body: '' });
  s = await run('login', 'POST', { email: 'a@b.pt', password: 'x' }); assert.equal(s.statusCode, 429, 'se o limite falhar, bloqueia');

  handler = (u) => u.includes('registar_tentativa') ? ok(true) : u.includes('grant_type=password') ? { ok: false, status: 400, body: '{"msg":"Invalid login credentials"}' } : ok(null);
  s = await run('login', 'POST', { email: 'a@b.pt', password: 'errada' });
  assert.equal(s.statusCode, 401); assert(!/Invalid/.test(JSON.stringify(s.body)), 'sem erros técnicos');

  // registo aberto: qualquer e-mail cria conta; resposta sempre igual; sem limite → 429
  calls.length = 0;
  handler = (u) => u.includes('registar_tentativa') ? ok(true) : ok({});
  s = await run('registo', 'POST', { email: 'novo@b.pt', password: 'Palavra123456' });
  assert.equal(s.statusCode, 200);
  assert(calls.some(c => c.url.includes('/auth/v1/signup')), 'signup aberto');
  handler = (u) => u.includes('registar_tentativa') ? ok(false) : ok({});
  s = await run('registo', 'POST', { email: 'novo@b.pt', password: 'Palavra123456' }); assert.equal(s.statusCode, 429);
  s = await run('registo', 'POST', { email: 'a@b.pt', password: 'curta1' }); assert.equal(s.statusCode, 400);
  s = await run('registo', 'POST', { email: 'a@b.pt', password: 'soletrasaqui' }); assert.equal(s.statusCode, 400);

  // sessão: sem cookie → 401; refresh quando o token expirou
  s = await run('eu', 'GET'); assert.equal(s.statusCode, 401);
  calls.length = 0;
  handler = (u) => u.includes('refresh_token') ? ok({ access_token: jwt(9e9), refresh_token: 'r2', expires_in: 3600 }) : u.includes('meu_perfil') ? ok([{ id: 'i', nome: 'N', user_id: 'u1', email: 'e@x.pt', aberto: null }]) : ok(true);
  s = await run('eu', 'GET', null, { cookie: 'rj_at=' + encodeURIComponent(jwt(1)) + '; rj_rt=r' });
  assert.equal(s.statusCode, 200); assert.equal(s.body.perfil.nome, 'N'); assert(!('user_id' in s.body.perfil));
  assert(s.headers['Set-Cookie'], 'renovou cookies');

  // perfil: validação e filtro por utilizador
  const C = { cookie: 'rj_at=' + encodeURIComponent(jwt(9e9)) };
  s = await run('perfil', 'POST', { vagas: 99 }, C); assert.equal(s.statusCode, 400);
  s = await run('perfil', 'POST', { aberto: 'sim' }, C); assert.equal(s.statusCode, 400);
  s = await run('perfil', 'POST', { aberto: true }, C); assert.equal(s.statusCode, 400, 'com vaga exige número');
  s = await run('perfil', 'POST', { aberto: true, vagas: 0 }, C); assert.equal(s.statusCode, 400, 'mínimo 1');
  s = await run('perfil', 'POST', { sem_numero_fixo: true }, C); assert.equal(s.statusCode, 400, 'sem número fixo já não existe');
  s = await run('perfil', 'POST', { nome: 'Outro' }, C); assert.equal(s.statusCode, 400, 'campos não permitidos');
  s = await run('perfil', 'POST', { cedula: 'abc' }, C); assert.equal(s.statusCode, 400, 'cédula inválida');
  calls.length = 0; handler = (u) => u.includes('guardar_cedula') ? ok(true) : ok([{ id: '11111111-1111-1111-1111-111111111111', cedula: '12345', cedula_verificada: false }]);
  s = await run('perfil', 'POST', { cedula: '12345' }, C);
  assert.equal(s.statusCode, 200); assert.equal(s.body.perfil.cedula_estado, 'enviada'); assert(!('cedula' in s.body.perfil), 'cédula nunca volta ao browser');
  assert(!calls.some(c => c.o && c.o.method === 'PATCH'), 'só a cédula: sem PATCH');
  calls.length = 0; handler = () => ok([{ id: '11111111-1111-1111-1111-111111111111', aberto: true, vagas: 2 }]);
  s = await run('perfil', 'POST', { aberto: true, vagas: 2 }, C);
  assert.equal(s.statusCode, 400, 'abrir vaga exige responder sobre o local de estágio');
  s = await run('perfil', 'POST', { aberto: true, vagas: 2, local_estagio: 'xpto' }, C); assert.equal(s.statusCode, 400, 'valor inválido');
  s = await run('perfil', 'POST', { aberto: true, vagas: 2, local_estagio: 'sim' }, C);
  assert.equal(s.statusCode, 200);
  const patch = calls.find(c => c.o && c.o.method === 'PATCH');
  assert(patch.url.includes('id=eq.11111111-1111-1111-1111-111111111111') && !patch.url.includes('user_id'), 'grava por id, não por user_id');
  assert(patch.url.includes('select=id'), 'só pede colunas legíveis');

  // aceitação obrigatória: a RPC usa auth.uid() a partir do JWT da sessão
  calls.length = 0;
  handler = (u) => u.includes('aceitar_atualizacao_orientador_v3') ? ok(true) : ok(null);
  s = await run('perfil', 'POST', { acao: 'aceitar_atualizacao', modalidade: 'gratuita', atendimento: 'online', local_estagio: 'nao', perfil_confirmado: true, aceitar_termos: true }, C);
  assert.equal(s.statusCode, 200);
  assert(calls.some(c => c.url.includes('aceitar_atualizacao_orientador_v3')), 'aceitação segue para RPC autenticada');
  const aceitou = JSON.parse(calls.find(c => c.url.includes('aceitar_atualizacao_orientador_v3')).o.body);
  assert.equal(aceitou.p_modalidade, 'gratuita');
  assert.equal(aceitou.p_preco_grupo, null);
  assert.equal(aceitou.p_unidade_grupo, null);
  assert.equal(aceitou.p_aceitar_termos, true);
  assert(!('p_user_id' in aceitou), 'UID não é enviado pelo cliente; a base usa auth.uid()');
  assert(!calls.some(c => c.url.includes('/auth/v1/user')), 'não precisa de chave privilegiada nem de segunda validação Auth');
  const tokenSessao = decodeURIComponent(C.cookie.split('rj_at=')[1]);
  assert.equal(calls.find(c => c.url.includes('aceitar_atualizacao_orientador_v3')).o.headers.Authorization, 'Bearer ' + tokenSessao, 'RPC autenticada com token da sessão');

  // pedidos e juniores ficam bloqueados até concluir atualização
  calls.length = 0;
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: false }]) : ok([]);
  s = await run('pedidos', 'GET', null, C);
  assert.equal(s.statusCode, 428, 'pedidos bloqueados enquanto a atualização está pendente');
  assert.equal(s.body.atualizacao_pendente, true);
  s = await run('juniores', 'GET', null, C);
  assert.equal(s.statusCode, 428, 'juniores bloqueados enquanto a atualização está pendente');

  // pedidos
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) : ok([]);
  s = await run('pedidos', 'POST', { id: 'x', estado: 'aceite' }, C); assert.equal(s.statusCode, 400);
  s = await run('pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', estado: 'pendente' }, C); assert.equal(s.statusCode, 400);
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) : ok([{ id: 'a' }]);
  s = await run('pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', estado: 'aceite' }, C); assert.equal(s.statusCode, 200);
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) : ok([]);
  s = await run('pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', estado: 'aceite' }, C); assert.equal(s.statusCode, 400, 'pedido de outro orientador');

  // juniores: convite sem nunca devolver o e-mail, com limite
  const antigo = process.env.SUPABASE_SERVICE_ROLE_KEY; process.env.SUPABASE_SERVICE_ROLE_KEY = 'servico';
  const uuid = '11111111-1111-1111-1111-111111111111';
  const conviteOk = ok({ token: uuid, email: 'j@x.pt', nome: 'J', orientador: 'O' });
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) : u.includes('registar_tentativa') ? ok(true) : conviteOk;
  s = await run('juniores', 'POST', { id: uuid, texto: 'Olá' }, C); assert.equal(s.statusCode, 200);
  assert(!JSON.stringify(s.body).includes('j@x.pt') && !JSON.stringify(s.body).includes(uuid), 'nem e-mail nem ligação privada chegam ao orientador');
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) : u.includes('registar_tentativa') ? ok(false) : conviteOk;
  s = await run('juniores', 'POST', { id: uuid, texto: 'Olá' }, C); assert.equal(s.statusCode, 429);
  process.env.SUPABASE_SERVICE_ROLE_KEY = antigo || '';

  // registo de horas: dados validados antes de chegar à base de dados
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) : ok({ sessoes: [] });
  s = await run('pedidos', 'POST', { id: uuid, sessao: { acao: 'registar', data: '2026-12-20', minutos: 60, modo: 'online' } }, C); assert.equal(s.statusCode, 200);
  s = await run('pedidos', 'POST', { id: uuid, sessao: { acao: 'registar', data: 'ontem', minutos: 60, modo: 'online' } }, C); assert.equal(s.statusCode, 400);
  s = await run('pedidos', 'POST', { id: uuid, sessao: { acao: 'confirmar', id: 'x' } }, C); assert.equal(s.statusCode, 400);

  // criar-ficha: exige sessão e consentimento; envia só zonas válidas
  s = await run('criar-ficha', 'POST', { nome: 'Ana', consentimento: true }); assert.equal(s.statusCode, 401);
  handler = (u) => u.includes('registar_tentativa') ? ok(true) : ok(true);
  s = await run('criar-ficha', 'POST', { nome: 'Ana', zonas: ['L'] }, C); assert.equal(s.statusCode, 400, 'sem consentimento');
  calls.length = 0;
  s = await run('criar-ficha', 'POST', { nome: 'Ana', cidade: 'Porto', zonas: ['N', 'XX'], cedula: '12345', consentimento: true }, C); assert.equal(s.statusCode, 400, 'resposta sobre local de estágio é obrigatória');
  s = await run('criar-ficha', 'POST', { nome: 'Ana', cidade: 'Porto', zonas: ['N', 'XX'], cedula: '12345', local_estagio: 'sim', consentimento: true }, C); assert.equal(s.statusCode, 200);
  const cp = JSON.parse(calls.find(c => c.url.includes('criar_perfil_orientador')).o.body);
  assert.deepEqual(cp.p_zonas, ['N'], 'zonas filtradas'); assert.equal(cp.p_aberto, false); assert.equal(cp.p_vagas, null);
  s = await run('criar-ficha', 'POST', { nome: 'Ana', zonas: ['L'], cedula: '12345', consentimento: true, aberto: true }, C); assert.equal(s.statusCode, 400, 'com vaga exige número');
  s = await run('criar-ficha', 'POST', { nome: 'Ana', zonas: ['L'], consentimento: true }, C); assert.equal(s.statusCode, 400, 'sem cédula');
  s = await run('criar-ficha', 'POST', { nome: 'Ana', zonas: ['L'], cedula: 'abc', consentimento: true }, C); assert.equal(s.statusCode, 400, 'cédula inválida');
  calls.length = 0;
  s = await run('criar-ficha', 'POST', { nome: 'Ana', zonas: ['L'], cedula: '12345', local_estagio: 'combinar', consentimento: true, aberto: true, vagas: 3, mostrar_email: true }, C); assert.equal(s.statusCode, 200);
  const c2 = JSON.parse(calls.find(c => c.url.includes('criar_perfil_orientador')).o.body); assert.equal(c2.p_vagas, 3); assert.equal(c2.p_mostrar_email, true); assert.equal(c2.p_cedula, '12345');

  // moderação: denúncia só com mensagem, motivo e token ou sessão; fila e decisão exigem admin na RPC
  s = await run('moderacao', 'POST', { acao: 'denunciar', mensagem_id: '11111111-1111-1111-1111-111111111111', motivo: 'conteúdo inadequado' });
  assert.equal(s.statusCode, 401, 'denúncia sem token ou sessão');
  calls.length = 0;
  handler = (u) => u.includes('registar_tentativa') ? ok(true) : u.includes('denunciar_mensagem') ? ok(true) : ok(null);
  s = await run('moderacao', 'POST', { acao: 'denunciar', mensagem_id: '11111111-1111-1111-1111-111111111111', token: '22222222-2222-2222-2222-222222222222', motivo: 'conteúdo inadequado' });
  assert.equal(s.statusCode, 200, 'denúncia por ligação privada');
  assert(calls.some(c => c.url.includes('denunciar_mensagem')), 'denúncia segue para RPC que valida pertença à conversa');
  s = await run('moderacao', 'POST', { acao: 'denunciar', mensagem_id: 'invalido', token: '22222222-2222-2222-2222-222222222222', motivo: 'x' });
  assert.equal(s.statusCode, 400, 'valida mensagem e motivo');
  handler = (u) => u.includes('moderacao_fila') ? ok([{ denuncia_id: 'x' }]) : ok(null);
  s = await run('moderacao', 'GET', null, C);
  assert.equal(s.statusCode, 200, 'fila requer sessão e a RPC verifica admin');
  assert.equal(s.body.denuncias.length, 1);
  handler = (u) => u.includes('moderacao_decidir') ? ok(true) : ok(null);
  s = await run('moderacao', 'POST', { acao: 'decidir', denuncia_id: '11111111-1111-1111-1111-111111111111', decisao: 'ocultar' }, C);
  assert.equal(s.statusCode, 200, 'decisão administrativa segue para RPC protegida');
  const dec = JSON.parse(calls.find(c => c.url.includes('moderacao_decidir')).o.body);
  assert.equal(dec.p_acao, 'ocultar');
  s = await run('moderacao', 'POST', { acao: 'decidir', denuncia_id: '11111111-1111-1111-1111-111111111111', decisao: 'restaurar' }, C);
  assert.equal(s.statusCode, 200, 'a administração pode restaurar uma mensagem ocultada');
  const restaura = JSON.parse(calls.filter(c => c.url.includes('moderacao_decidir')).slice(-1)[0].o.body);
  assert.equal(restaura.p_acao, 'restaurar');

  // Stripe Connect: painel protegido e checkout bloqueado por defeito
  handler = (u) => u.includes('estado_pagamentos_orientador') ? ok({ pagamentos_ativos: false, termos_versao: null, account_id: null }) : ok(null);
  s = await run('pagamentos', 'GET', null, C);
  assert.equal(s.statusCode, 200, 'painel Connect autenticado');
  assert.equal(s.body.estado.pagamentos_ativos, false, 'pagamentos desativados por defeito');
  const flagAntes = process.env.ORIENTACAO_PAGAMENTOS_ATIVOS;
  delete process.env.ORIENTACAO_PAGAMENTOS_ATIVOS;
  s = await run('pagamentos', 'POST', { acao: 'checkout', pedido_id: '11111111-1111-1111-1111-111111111111', tipo: 'individual', aceitar_termos: true }, C);
  assert.equal(s.statusCode, 503, 'checkout nunca abre sem ativação explícita e chave Stripe');
  if (flagAntes !== undefined) process.env.ORIENTACAO_PAGAMENTOS_ATIVOS = flagAntes;

  // logout limpa cookies
  s = await run('logout', 'POST', {}, C); assert(/Max-Age=0/.test(s.headers['Set-Cookie'][0]));
    // júnior: sem sessão não entra; webhook rejeita assinatura inválida
  s = await run('junior', 'GET'); assert.equal(s.statusCode, 401, 'junior sem sessão');
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_teste';
  s = await run('junior', 'POST', {}, { 'stripe-signature': 't=1,v1=abc' }); assert.equal(s.statusCode, 400, 'webhook assinatura inválida');
  {
    const crypto = require('crypto'); const t = Math.floor(Date.now() / 1000);
    const cru = JSON.stringify({ type: 'checkout.session.completed', livemode: true, data: { object: { id: 'cs_1', payment_status: 'paid', client_reference_id: '11111111-1111-1111-1111-111111111111', customer: 'cus_1' } } });
    const sig = crypto.createHmac('sha256', 'whsec_teste').update(t + '.' + cru).digest('hex');
    const { EventEmitter } = require('events'); const q = new EventEmitter(); q.method = 'POST'; q.headers = { host: 'site.pt', 'stripe-signature': 't=' + t + ',v1=' + sig };
    const r2 = { headers: {}, setHeader() {}, end(b) { this.body = b ? JSON.parse(b) : null; } };
    handler = (u) => u.includes('ativar_plano') ? ok(true) : ok(null);
    const p = require('../api/junior')(q, r2); q.emit('data', Buffer.from(cru)); q.emit('end'); await p;
    assert.equal(r2.statusCode, 200, 'webhook válido'); assert(calls.some((c) => c.url.includes('ativar_plano')), 'ativa premium');
  }
  {
    // pagamento de teste (livemode=false) não ativa o Premium
    const crypto = require('crypto'); const t = Math.floor(Date.now() / 1000);
    const cru = JSON.stringify({ type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_test_1', payment_status: 'paid', client_reference_id: '22222222-2222-2222-2222-222222222222', customer: 'cus_2' } } });
    const sig = crypto.createHmac('sha256', 'whsec_teste').update(t + '.' + cru).digest('hex');
    const { EventEmitter } = require('events'); const q = new EventEmitter(); q.method = 'POST'; q.headers = { host: 'site.pt', 'stripe-signature': 't=' + t + ',v1=' + sig };
    const r2 = { headers: {}, setHeader() {}, end(b) { this.body = b ? JSON.parse(b) : null; } };
    const antes = calls.filter((c) => c.url.includes('ativar_plano')).length;
    const p = require('../api/junior')(q, r2); q.emit('data', Buffer.from(cru)); q.emit('end'); await p;
    assert.equal(r2.statusCode, 200, 'webhook de teste aceite mas ignorado');
    assert.equal(calls.filter((c) => c.url.includes('ativar_plano')).length, antes, 'pagamento de teste não ativa premium');
  }
  {
    // Stripe Connect: assinatura separada; sem credencial Supabase de serviço não atualiza a base.
    const crypto = require('crypto'); const t = Math.floor(Date.now() / 1000);
    const cru = JSON.stringify({ id: 'evt_connect_1', type: 'account.updated', account: 'acct_teste123', livemode: false, data: { object: { id: 'acct_teste123', charges_enabled: true, payouts_enabled: true, details_submitted: true } } });
    process.env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_connect';
    process.env.STRIPE_ACEITAR_TESTE = '1';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const sig = crypto.createHmac('sha256', 'whsec_connect').update(t + '.' + cru).digest('hex');
    const { EventEmitter } = require('events'); const q = new EventEmitter(); q.method = 'POST'; q.headers = { host: 'site.pt', 'stripe-signature': 't=' + t + ',v1=' + sig };
    const r2 = { headers: {}, setHeader() {}, end(b) { this.body = b ? JSON.parse(b) : null; } };
    const p = require('../api/junior')(q, r2); q.emit('data', Buffer.from(cru)); q.emit('end'); await p;
    assert.equal(r2.statusCode, 503, 'webhook Connect exige credencial Supabase de serviço');
    delete process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
    delete process.env.STRIPE_ACEITAR_TESTE;
  }
console.log('todos os testes passaram');
})().catch(e => { console.error('FALHOU:', e.stack.split('\n').slice(0,3).join(' | ')); process.exit(1); });
