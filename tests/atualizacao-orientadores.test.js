'use strict';
// Testes locais da atualização obrigatória de orientadores, das rotas e do webhook.
// Não usam rede, Supabase nem Stripe reais: o fetch é simulado. Executar: node tests/atualizacao-orientadores.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');

const raiz = path.join(__dirname, '..');
const calls = [];
let handler = () => ({ ok: true, status: 200, body: 'null' });
global.fetch = async (url, o) => { calls.push({ url, o }); const r = handler(url, o); return { ok: r.ok, status: r.status, text: async () => r.body }; };
const ok = (b) => ({ ok: true, status: 200, body: JSON.stringify(b) });
const falha = (status, body = '{}') => ({ ok: false, status, body });
const jwt = (exp, sub = 'u1') => 'x.' + Buffer.from(JSON.stringify({ sub, exp })).toString('base64url') + '.y';
const C = { cookie: 'rj_at=' + encodeURIComponent(jwt(9e9)) };

function mk(method, body, headers = {}) {
  const req = { method, body, url: '/', headers: { host: 'site.pt', 'x-rj': '1', 'content-type': 'application/json', ...headers } };
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b ? JSON.parse(b) : null; },
    // ajudantes que a Vercel acrescenta ao objeto de resposta (usados pelos routers)
    status(c) { this.statusCode = c; return this; }, json(o) { this.statusCode = this.statusCode || 200; this.body = o; return this; } };
  return [req, res];
}
const run = async (mod, ...a) => { const [q, s] = mk(...a); await require('../server/handlers/' + mod)(q, s); return s; };
const runRouter = async (router, action, ...a) => { const [q, s] = mk(...a); q.query = { action }; await require('../api/' + router)(q, s); return s; };
const BASE = { acao: 'aceitar_atualizacao', modalidade: 'gratuita', perfil_confirmado: true, aceitar_termos: true };
const rpcAceitar = () => calls.filter((c) => c.url.includes('aceitar_atualizacao_orientador'));

(async () => {
  // ---------- 1. Configuração: vercel.json, routers e limite de funções ----------
  const vercel = JSON.parse(fs.readFileSync(path.join(raiz, 'vercel.json'), 'utf8'));
  const funcoes = fs.readdirSync(path.join(raiz, 'api')).filter((f) => f.endsWith('.js'));
  assert(funcoes.length <= 12, 'limite de 12 funções do plano Hobby da Vercel (' + funcoes.length + ')');
  assert.deepEqual(funcoes.sort(), ['admin.js', 'checkout.js', 'conta.js', 'cv.js', 'junior.js', 'vagas.js'], 'seis funções serverless');
  assert(!funcoes.some((f) => f.startsWith('_')), 'nenhum ficheiro auxiliar fica em api/ (contaria como função)');
  funcoes.forEach((f) => assert.equal(typeof require('../api/' + f), 'function', 'api/' + f + ' exporta uma função'));

  for (const r of vercel.rewrites) {
    const m = r.destination.match(/^\/api\/([a-z-]+)\?action=([a-z0-9-]+)$/);
    assert(m, 'destino bem formado: ' + r.destination);
    assert(funcoes.includes(m[1] + '.js'), 'rewrite aponta para função existente: ' + r.destination);
    const src = fs.readFileSync(path.join(raiz, 'api', m[1] + '.js'), 'utf8');
    assert(new RegExp("['\"]?" + m[2] + "['\"]?\\s*:\\s*require").test(src), 'ação existe no router: ' + r.destination);
    assert(fs.existsSync(path.join(raiz, 'server/handlers', m[2] + '.js')), 'handler existe: ' + m[2]);
  }
  const cron = vercel.crons.map((c) => c.path);
  assert(cron.includes('/api/junior?cron=1'), 'cron diário mantém-se');
  const hdr = vercel.headers[0].headers.map((h) => h.key);
  ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options'].forEach((k) => assert(hdr.includes(k), 'cabeçalho de segurança ' + k));
  // Todas as chamadas /api/<x> do front-end têm rota (rewrite ou função).
  const rotas = new Set(vercel.rewrites.map((r) => r.source.replace('/api/', '')).concat(funcoes.map((f) => f.replace('.js', ''))));
  for (const f of fs.readdirSync(path.join(raiz, 'site')).filter((x) => x.endsWith('.js'))) {
    const t = fs.readFileSync(path.join(raiz, 'site', f), 'utf8');
    for (const m of t.matchAll(/['"`]\/api\/([a-z-]+)['"`]/g)) assert(rotas.has(m[1]), f + ' chama /api/' + m[1] + ' sem rota');
  }

  // routers: ação desconhecida ou em falta → 404 sem erro técnico
  for (const r of ['conta', 'vagas']) {
    let s = await runRouter(r, 'nao-existe', 'GET'); assert.equal(s.statusCode, 404, r + ': ação desconhecida');
    assert(!/Error|stack|undefined/.test(JSON.stringify(s.body)), r + ': sem erro técnico');
    const [q, res] = mk('GET'); await require('../api/' + r)(q, res); assert.equal(res.statusCode, 404, r + ': sem ação');
  }

  // ---------- 2. Aceitação obrigatória: autenticação e chave de serviço ----------
  const chaveAntiga = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  calls.length = 0; handler = () => ok(true);
  let s = await run('perfil', 'POST', BASE, C);
  assert.equal(s.statusCode, 503, 'sem chave de serviço no servidor, a aceitação fica indisponível');
  assert.equal(rpcAceitar().length, 0, 'sem chave não há chamada à RPC');

  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-test-only';
  calls.length = 0;
  s = await run('perfil', 'POST', BASE); assert.equal(s.statusCode, 401, 'sem cookie de sessão');
  assert.equal(rpcAceitar().length, 0, 'sem sessão não chega à RPC');
  s = await run('perfil', 'POST', BASE, { cookie: 'rj_at=' + encodeURIComponent(jwt(1)) });
  assert.equal(s.statusCode, 401, 'token expirado');
  assert.equal(rpcAceitar().length, 0, 'token expirado não chega à RPC');

  // a chave de serviço só vai à RPC (nunca ao Auth) e nunca na resposta
  calls.length = 0;
  handler = (u) => u.includes('/auth/v1/user') ? ok({ id: 'uid-do-auth' }) : u.includes('aceitar_atualizacao_orientador') ? ok(true) :
    u.includes('meu_perfil') ? ok([{ orientacao_modalidade: 'gratuita', atualizacao_orientador_concluida: true }]) : ok(null);
  s = await run('perfil', 'POST', { ...BASE, p_user_id: 'outro-uid' }, C);
  assert.equal(s.statusCode, 200);
  assert(!JSON.stringify(s.body).includes('service-role-test-only'), 'chave de serviço nunca vai para o browser');
  const auth = calls.find((c) => c.url.includes('/auth/v1/user'));
  assert(!JSON.stringify(auth.o.headers).includes('service-role-test-only'), 'chave de serviço não é enviada ao Auth');
  assert.equal(JSON.parse(rpcAceitar()[0].o.body).p_user_id, 'uid-do-auth', 'o UID vem do Auth e não do pedido do cliente');
  assert.equal(rpcAceitar()[0].o.headers.apikey, 'service-role-test-only', 'RPC chamada com a chave de serviço do servidor');
  assert.equal(s.body.perfil.atualizacao_orientador_concluida, true);
  assert.equal(s.body.perfil.orientacao_modalidade, 'gratuita', 'a resposta reflete os dados aceites pela RPC');
  assert.equal(calls.some((c) => c.url.includes('meu_perfil')), false, 'não faz uma segunda leitura que possa falhar depois da gravação');

  // Auth sem id devolvido
  calls.length = 0; handler = (u) => u.includes('/auth/v1/user') ? ok({}) : ok(true);
  s = await run('perfil', 'POST', BASE, C); assert.equal(s.statusCode, 401, 'Auth sem utilizador');
  assert.equal(rpcAceitar().length, 0);

  // ---------- 3. Aceitação: o que o servidor envia e como traduz as recusas da RPC ----------
  const recusa = (msg) => (u) => u.includes('/auth/v1/user') ? ok({ id: 'u1' }) : u.includes('aceitar_atualizacao_orientador') ? falha(400, JSON.stringify({ message: msg })) : ok(null);
  const casos = [
    ['consentimento', /aceitar expressamente/], ['preco', /valor/], ['unidade', /valor/], ['sessao', /Não foi possível registar/]
  ];
  for (const [codigo, re] of casos) {
    handler = recusa(codigo);
    s = await run('perfil', 'POST', BASE, C);
    assert.equal(s.statusCode, 400, 'recusa ' + codigo);
    assert(re.test(s.body.erro), 'mensagem humana para ' + codigo + ': ' + s.body.erro);
    assert(!/exception|plpgsql|PGRST|42|stack/i.test(s.body.erro), 'sem erro técnico em ' + codigo);
  }
  handler = (u) => u.includes('/auth/v1/user') ? ok({ id: 'u1' }) : u.includes('aceitar_atualizacao_orientador') ? falha(500, '') : ok(null);
  s = await run('perfil', 'POST', BASE, C); assert.equal(s.statusCode, 400, 'falha de rede da RPC é tratada');
  handler = (u) => u.includes('/auth/v1/user') ? ok({ id: 'u1' }) : u.includes('aceitar_atualizacao_orientador') ? { ok: true, status: 200, body: 'false' } : ok(null);
  s = await run('perfil', 'POST', BASE, C); assert.equal(s.statusCode, 400, 'RPC que não devolve true nunca conta como aceitação');

  // consentimento: só o booleano true conta; texto/1 não valem
  handler = (u) => u.includes('/auth/v1/user') ? ok({ id: 'u1' }) : u.includes('aceitar_atualizacao_orientador') ? ok(true) : ok([{ atualizacao_orientador_concluida: true }]);
  for (const mau of ['true', 1, 'sim', null]) {
    calls.length = 0;
    await run('perfil', 'POST', { ...BASE, aceitar_termos: mau }, C);
    assert.equal(JSON.parse(rpcAceitar()[0].o.body).p_aceitar_termos, false, 'aceitar_termos=' + JSON.stringify(mau) + ' não é aceitação');
    calls.length = 0;
    await run('perfil', 'POST', { ...BASE, perfil_confirmado: mau }, C);
    assert.equal(JSON.parse(rpcAceitar()[0].o.body).p_perfil_confirmado, false, 'perfil_confirmado=' + JSON.stringify(mau) + ' não é confirmação');
  }
  // preço: remunerada envia número; vazio vira null
  calls.length = 0;
  await run('perfil', 'POST', { ...BASE, modalidade: 'remunerada', preco: '45.5', unidade: 'sessao' }, C);
  let env = JSON.parse(rpcAceitar()[0].o.body);
  assert.equal(env.p_preco, 45.5); assert.equal(env.p_unidade, 'sessao'); assert.equal(env.p_condicoes, null);
  calls.length = 0; await run('perfil', 'POST', { ...BASE, preco: '' }, C);
  assert.strictEqual(JSON.parse(rpcAceitar()[0].o.body).p_preco, null, 'preço vazio vira null');
  // a modalidade nunca é inventada pelo servidor
  calls.length = 0; await run('perfil', 'POST', { acao: 'aceitar_atualizacao', perfil_confirmado: true, aceitar_termos: true }, C);
  env = JSON.parse(rpcAceitar()[0].o.body || '{}');
  assert(env.p_modalidade === undefined || env.p_modalidade === null, 'sem modalidade escolhida não há valor por defeito');

  if (chaveAntiga === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = chaveAntiga;

  // ---------- 4. Permissões: bloqueio até concluir a atualização ----------
  const pendente = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: false }]) : ok([]);
  for (const [mod, metodo, corpo] of [
    ['pedidos', 'GET'], ['pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', aceitar: true }],
    ['juniores', 'GET'], ['juniores', 'POST', { id: '11111111-1111-1111-1111-111111111111' }]
  ]) {
    calls.length = 0; handler = pendente;
    s = await run(mod, metodo, corpo || null, C);
    assert.equal(s.statusCode, 428, mod + ' ' + metodo + ' bloqueado com atualização pendente');
    assert.equal(s.body.atualizacao_pendente, true);
    assert(!calls.some((c) => /chat_orientador_aceitar|email_do_junior|juniores_para_orientador|\/pedidos\?/.test(c.url)), mod + ' ' + metodo + ' não lê nem escreve dados enquanto pendente');
  }
  // flag ausente, null ou texto também bloqueia (só true desbloqueia)
  for (const valor of [undefined, null, 'true', 1]) {
    handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: valor }]) : ok([]);
    s = await run('pedidos', 'GET', null, C); assert.equal(s.statusCode, 428, 'flag=' + JSON.stringify(valor) + ' continua bloqueado');
  }
  // perfil inexistente (júnior ou conta sem ficha) → 403
  handler = (u) => u.includes('meu_perfil') ? ok([]) : ok([]);
  s = await run('pedidos', 'GET', null, C); assert.equal(s.statusCode, 403, 'sem ficha de orientador');
  s = await run('juniores', 'GET', null, C); assert.equal(s.statusCode, 403, 'sem ficha de orientador (juniores)');
  // sem sessão
  s = await run('pedidos', 'GET'); assert.equal(s.statusCode, 401);
  s = await run('juniores', 'GET'); assert.equal(s.statusCode, 401);
  // depois de concluir, o acesso abre e o e-mail do júnior só aparece em pedidos aceites
  handler = (u) => u.includes('meu_perfil') ? ok([{ atualizacao_orientador_concluida: true }]) :
    u.includes('/rest/v1/pedidos') ? ok([{ id: 'a', estado: 'pendente', email_junior: 'x@y.pt' }, { id: 'b', estado: 'aceite', email_junior: 'z@y.pt' }]) : ok([]);
  s = await run('pedidos', 'GET', null, C); assert.equal(s.statusCode, 200);
  assert.strictEqual(s.body.pedidos[0].email_junior, null, 'e-mail escondido em pedidos não aceites');
  assert.equal(s.body.pedidos[1].email_junior, 'z@y.pt');

  // ---------- 5. Webhook Stripe: casos que faltavam ----------
  const segredoAntigo = process.env.STRIPE_WEBHOOK_SECRET;
  const webhook = async (evento, { segredo = 'whsec_teste', idade = 0, sigErrada = false } = {}) => {
    const cru = typeof evento === 'string' ? evento : JSON.stringify(evento);
    const t = Math.floor(Date.now() / 1000) - idade;
    const sig = crypto.createHmac('sha256', sigErrada ? 'outro' : segredo).update(t + '.' + cru).digest('hex');
    const q = new EventEmitter(); q.method = 'POST'; q.headers = { host: 'site.pt', 'stripe-signature': 't=' + t + ',v1=' + sig };
    const r = { headers: {}, setHeader() {}, end(b) { this.body = b ? JSON.parse(b) : null; } };
    const p = require('../api/checkout')(q, r); q.emit('data', Buffer.from(cru)); q.emit('end'); await p; return r;
  };
  const pago = (extra = {}, tipo = 'checkout.session.completed', live = true) => ({ type: tipo, livemode: live, data: { object: { id: 'cs_1', payment_status: 'paid', client_reference_id: '11111111-1111-1111-1111-111111111111', customer: 'cus_1', ...extra } } });
  const ativacoes = () => calls.filter((c) => c.url.includes('ativar_plano'));
  handler = (u) => u.includes('ativar_plano') ? ok(true) : ok(null);

  delete process.env.STRIPE_WEBHOOK_SECRET;
  calls.length = 0; let r = await webhook(pago()); assert.equal(r.statusCode, 503, 'sem STRIPE_WEBHOOK_SECRET o webhook recusa'); assert.equal(ativacoes().length, 0);
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_teste';
  calls.length = 0; r = await webhook(pago(), { sigErrada: true }); assert.equal(r.statusCode, 400, 'HMAC errado'); assert.equal(ativacoes().length, 0);
  r = await webhook(pago(), { idade: 3600 }); assert.equal(r.statusCode, 400, 'assinatura antiga (replay) recusada'); assert.equal(ativacoes().length, 0);
  r = await webhook('não é json'); assert.equal(r.statusCode, 400, 'corpo inválido com assinatura correta'); assert.equal(ativacoes().length, 0);
  r = await webhook(pago({ payment_status: 'unpaid' })); assert.equal(r.statusCode, 200); assert.equal(ativacoes().length, 0, 'não pago não ativa');
  r = await webhook(pago({ client_reference_id: 'não-é-uuid' })); assert.equal(r.statusCode, 200); assert.equal(ativacoes().length, 0, 'referência inválida não ativa');
  r = await webhook(pago({}, 'invoice.paid')); assert.equal(r.statusCode, 200); assert.equal(ativacoes().length, 0, 'outros eventos são ignorados');
  r = await webhook(pago({ metadata: { plano: 'plus' } }), {}); assert.equal(r.statusCode, 200);
  assert.equal(JSON.parse(ativacoes()[0].o.body).p_plano, 'plus', 'plano plus lido dos metadados');
  calls.length = 0; r = await webhook(pago({ metadata: { plano: 'qualquer' } }, 'checkout.session.async_payment_succeeded'));
  assert.equal(JSON.parse(ativacoes()[0].o.body).p_plano, 'premium', 'plano desconhecido cai no premium (nunca em plus)');
  calls.length = 0; handler = (u) => u.includes('ativar_plano') ? falha(500, '') : ok(null);
  r = await webhook(pago()); assert.equal(r.statusCode, 500, 'falha na ativação responde 500 para o Stripe repetir');
  assert(!/PGRST|rpc/.test(JSON.stringify(r.body)), 'sem erro técnico');
  // pagamentos de teste só passam com STRIPE_ACEITAR_TESTE=1
  handler = (u) => u.includes('ativar_plano') ? ok(true) : ok(null);
  calls.length = 0; process.env.STRIPE_ACEITAR_TESTE = '1';
  r = await webhook(pago({}, 'checkout.session.completed', false)); assert.equal(ativacoes().length, 1, 'com STRIPE_ACEITAR_TESTE=1 aceita pagamentos de teste');
  delete process.env.STRIPE_ACEITAR_TESTE;
  calls.length = 0; r = await webhook(pago({}, 'checkout.session.completed', false)); assert.equal(ativacoes().length, 0, 'por defeito ignora pagamentos de teste');
  // o webhook responde pelas duas rotas antigas
  const [q2, r2] = mk('POST', {}, { 'stripe-signature': 't=1,v1=abc' });
  await require('../api/junior')(q2, r2); assert.equal(r2.statusCode, 400, 'api/junior também trata o webhook');
  if (segredoAntigo === undefined) delete process.env.STRIPE_WEBHOOK_SECRET; else process.env.STRIPE_WEBHOOK_SECRET = segredoAntigo;

  // ---------- 6. Higiene: nenhum segredo no código nem no que o browser carrega ----------
  const sensiveis = /(sk|rk)_live_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}|service_role[^'"\n]{0,40}eyJ|BEGIN (RSA |EC )?PRIVATE KEY/;
  const percorrer = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? (['node_modules', '.git'].includes(d.name) ? [] : percorrer(path.join(dir, d.name))) : [path.join(dir, d.name)]);
  for (const f of percorrer(raiz).filter((x) => /\.(js|html|json|md|sql|yml)$/.test(x) && !x.endsWith('atualizacao-orientadores.test.js'))) {
    assert(!sensiveis.test(fs.readFileSync(f, 'utf8')), 'possível segredo em ' + path.relative(raiz, f));
  }
  for (const f of percorrer(path.join(raiz, 'site')).filter((x) => /\.(js|html)$/.test(x))) {
    assert(!/SERVICE_ROLE|service_role/.test(fs.readFileSync(f, 'utf8')), 'a chave de serviço não pode aparecer em site/: ' + path.relative(raiz, f));
  }

  // ---------- 7. Migrações 0026/0027: histórico, classificação e segurança ----------
  const mig = fs.readFileSync(path.join(raiz, 'supabase/migrations/0026_atualizacao_orientadores.sql'), 'utf8');
  const mig27 = fs.readFileSync(path.join(raiz, 'supabase/migrations/0027_precos_individual_grupo.sql'), 'utf8');
  assert(/alter table public\.orientadores[\s\S]*add column if not exists atualizacao_orientador_concluida/.test(mig), 'flag da atualização criada');
  assert(/id uuid primary key default gen_random_uuid\(\)/.test(mig), 'cada aceitação tem ID próprio');
  assert(!/orientador_id uuid primary key/.test(mig), 'histórico não é sobrescrito por orientador');
  assert(/alter table public\.orientador_aceitacoes enable row level security/.test(mig), 'tabela de aceitações com RLS');
  const dropPolitica = mig.indexOf('drop policy if exists "Orientadores consultam a sua própria aceitação"');
  const criarPolitica = mig.indexOf('create policy "Orientadores consultam a sua própria aceitação"');
  assert(dropPolitica >= 0 && criarPolitica > dropPolitica, 'a política é removida antes de ser recriada');
  const blocoPolitica = mig.slice(criarPolitica, mig.indexOf(';', criarPolitica) + 1);
  assert(/using\s*\(\s*orientador_id\s*=\s*\(select public\.meu_orientador_id\(\)\)\s*\)/.test(blocoPolitica), 'RLS limita a leitura à ficha autenticada');
  assert(/create or replace function public\.meu_orientador_id\(\)/.test(fs.readFileSync(path.join(raiz, 'supabase/migrations/0009_politicas_sem_user_id.sql'), 'utf8')), 'a função de identidade existe');
  assert(/revoke all on public\.orientador_aceitacoes from anon, authenticated/.test(mig), 'sem acesso público à prova');
  assert(!/grant select \([^)]*prova[^)]*\)/.test(mig), 'prova do consentimento nunca é exposta');
  assert(/set search_path = ''/.test(mig27), 'RPC SECURITY DEFINER com search_path vazio');
  assert(/aceite_termos boolean not null check \(aceite_termos = true\)/.test(mig), 'não existe registo sem aceitação expressa');
  assert(/grant execute on function public\.aceitar_atualizacao_orientador_v2\([\s\S]*?\) to service_role/.test(mig27), 'RPC só para service_role');
  assert(/revoke all on function public\.aceitar_atualizacao_orientador_v2\([\s\S]*?\) from public, anon, authenticated/.test(mig27), 'RPC fechada aos clientes');
  assert(/orientacao_preco_grupo/.test(mig27) && /preco_grupo/.test(mig27), 'preço de grupo guardado separadamente');
  assert(!/on conflict \(orientador_id\)/i.test(mig27), 'cada aceitação é acrescentada ao histórico');
  assert(/regime_comercial = 'anterior_atualizacao'/.test(mig), 'conversas antigas preservam o regime anterior');
  assert(/set default 'novo_regime'/.test(mig), 'conversas novas usam o regime novo');
  assert(!/drop (table|column)|delete from|truncate/i.test(mig + mig27), 'migrações não apagam dados');

  console.log('todos os testes de atualização/rotas/webhook passaram');
})().catch((e) => { console.error('FALHOU:', e.stack.split('\n').slice(0, 4).join(' | ')); process.exit(1); });
