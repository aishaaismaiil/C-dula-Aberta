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
const run = async (mod, ...a) => { const [q, s] = mk(...a); await require('../api/' + mod)(q, s); return s; };
const ok = (b) => ({ ok: true, status: 200, body: JSON.stringify(b) });

(async () => {
  let s = await run('login', 'POST', { email: 'a@b.pt', password: 'x' }, { 'x-rj': '' });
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

  // registo: resposta igual com e sem permissão; signup só se pode_registar
  for (const pode of [true, false]) {
    calls.length = 0;
    handler = (u) => u.includes('registar_tentativa') ? ok(true) : u.includes('pode_registar') ? ok(pode) : ok({});
    s = await run('registo', 'POST', { email: 'a@b.pt', password: 'Palavra123456' });
    assert.equal(s.statusCode, 200);
    assert.equal(calls.some(c => c.url.includes('/auth/v1/signup')), pode, 'signup só para orientadores');
  }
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
  s = await run('perfil', 'POST', { nome: 'Outro' }, C); assert.equal(s.statusCode, 400, 'campos não permitidos');
  calls.length = 0; handler = () => ok([{ aberto: true, vagas: 2 }]);
  s = await run('perfil', 'POST', { aberto: true, vagas: 2 }, C);
  assert.equal(s.statusCode, 200); assert(calls[0].url.endsWith('user_id=eq.u1'));

  // pedidos
  s = await run('pedidos', 'POST', { id: 'x', estado: 'aceite' }, C); assert.equal(s.statusCode, 400);
  s = await run('pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', estado: 'pendente' }, C); assert.equal(s.statusCode, 400);
  handler = () => ok([{ id: 'a' }]);
  s = await run('pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', estado: 'aceite' }, C); assert.equal(s.statusCode, 200);
  handler = () => ok([]);
  s = await run('pedidos', 'POST', { id: '11111111-1111-1111-1111-111111111111', estado: 'aceite' }, C); assert.equal(s.statusCode, 400, 'pedido de outro orientador');

  // juniores: e-mail só com limite
  handler = (u) => u.includes('registar_tentativa') ? ok(true) : ok('j@x.pt');
  s = await run('juniores', 'POST', { id: '11111111-1111-1111-1111-111111111111' }, C); assert.equal(s.body.email, 'j@x.pt');
  handler = (u) => u.includes('registar_tentativa') ? ok(false) : ok('j@x.pt');
  s = await run('juniores', 'POST', { id: '11111111-1111-1111-1111-111111111111' }, C); assert.equal(s.statusCode, 429);

  // logout limpa cookies
  s = await run('logout', 'POST', {}, C); assert(/Max-Age=0/.test(s.headers['Set-Cookie'][0]));
  console.log('todos os testes passaram');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
