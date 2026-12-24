'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');

const root = path.join(__dirname, '..');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/0033_proteger_associacao_stripe.sql'), 'utf8');
const handlerFile = fs.readFileSync(path.join(root, 'server/handlers/pagamentos-orientacao.js'), 'utf8');
const juniorHandler = fs.readFileSync(path.join(root, 'server/handlers/junior.js'), 'utf8');

assert(/revoke all on function public\.guardar_conta_stripe_orientador\([\s\S]*?from public, anon, authenticated/i.test(migration),
  'a RPC antiga deixa de estar acessível a utilizadores autenticados');
assert(/grant execute on function public\.guardar_conta_stripe_orientador\([\s\S]*?to service_role/i.test(migration),
  'a RPC antiga fica reservada ao service_role');
assert(/auth\.role\(\) <> 'service_role'/.test(migration),
  'a nova RPC valida explicitamente o papel service_role');
assert(/stripe_account_id is null or stripe_account_id = p_account_id/.test(migration),
  'a associação não pode substituir uma conta Stripe já ligada por outra');
assert(/guardar_conta_stripe_orientador_seguro/.test(handlerFile) && /token: service/.test(handlerFile),
  'o onboarding usa a credencial de servidor para associar a conta validada');
assert(/VERCEL_ENV === 'production'/.test(handlerFile) && /sk_live_/.test(handlerFile),
  'produção só aceita a chave Stripe live');
assert(/ev\.livemode === false && process\.env\.STRIPE_ACEITAR_TESTE === '1'/.test(juniorHandler),
  'Preview só processa eventos Stripe de teste com flag explícita');

const originalFetch = global.fetch;
const originalEnv = {};
for (const k of ['SUPABASE_URL','STRIPE_CONNECT_WEBHOOK_SECRET','SUPABASE_SERVICE_ROLE_KEY','STRIPE_ACEITAR_TESTE','VERCEL_ENV']) originalEnv[k] = process.env[k];
const calls = [];
process.env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_connect_test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service_role_mock';
process.env.STRIPE_ACEITAR_TESTE = '1';
process.env.SUPABASE_URL = 'https://base-de-teste.example';
global.fetch = async (url, options) => {
  calls.push({ url: String(url), options });
  return { ok: true, status: 204, text: async () => '' };
};

function response() {
  return { headers: {}, setHeader(k,v){this.headers[k]=v;}, end(body){this.body=body?JSON.parse(body):null;} };
}
async function sendEvent(event, secret='whsec_connect_test') {
  const raw = JSON.stringify(event);
  const t = Math.floor(Date.now()/1000);
  const signature = crypto.createHmac('sha256', secret).update(t+'.'+raw).digest('hex');
  const req = new EventEmitter();
  req.method = 'POST';
  req.url = '/api/junior';
  req.headers = { host:'preview.example', 'stripe-signature': 't='+t+',v1='+signature };
  const res = response();
  const promise = require('../api/junior')(req,res);
  req.emit('data',Buffer.from(raw));
  req.emit('end');
  await promise;
  return res;
}

(async()=>{
  try {
    const event = {
      id:'evt_connect_account_updated_test',
      type:'account.updated',
      account:'acct_test_account_123',
      livemode:false,
      data:{object:{
        id:'acct_test_account_123',
        charges_enabled:true,
        payouts_enabled:true,
        details_submitted:true
      }}
    };
    calls.length=0;
    const good = await sendEvent(event);
    assert.strictEqual(good.statusCode,200,'evento Connect com assinatura válida é aceite');
    assert.strictEqual(calls.length,1,'o evento atualiza a conta ligada uma vez');
    assert(calls[0].url.includes('/rest/v1/orientadores?stripe_account_id=eq.acct_test_account_123'),
      'a atualização filtra pela conta Stripe exata');
    assert.strictEqual(calls[0].options.headers.Authorization,'Bearer service_role_mock',
      'a atualização usa credencial de servidor, nunca o token do cliente');
    const body = JSON.parse(calls[0].options.body);
    assert.strictEqual(body.stripe_charges_enabled,true);
    assert.strictEqual(body.stripe_payouts_enabled,true);
    assert.strictEqual(body.stripe_details_submitted,true);

    calls.length=0;
    process.env.VERCEL_ENV='production';
    const testInProduction = await sendEvent(event);
    assert.strictEqual(testInProduction.statusCode,200,'evento de teste é ignorado em produção');
    assert.strictEqual(calls.length,0,'evento de teste nunca altera a base de dados de produção');
    process.env.VERCEL_ENV='preview';
    const liveInPreview = await sendEvent({...event,livemode:true});
    assert.strictEqual(liveInPreview.statusCode,200,'evento live é ignorado em Preview');
    assert.strictEqual(calls.length,0,'evento live nunca altera a base de dados a partir do Preview');
    process.env.VERCEL_ENV='preview';
    const bad = await sendEvent(event,'whsec_wrong');
    assert.strictEqual(bad.statusCode,400,'assinatura inválida é recusada');
    assert.strictEqual(calls.length,0,'assinatura inválida não altera a base de dados');

    // Reembolso repetido ou evento fora de ordem não podem alterar o estado.
    process.env.VERCEL_ENV='preview';
    const id='11111111-1111-4111-8111-111111111111';
    let visto=[];
    global.fetch = async (url, options) => {
      calls.push({ url: String(url), options });
      const u=String(url), m=options.method||'GET';
      const data = m!=='GET' ? [] : u.includes('_eventos') ? visto : [{id,stripe_account_id:event.account}];
      return { ok:true, status:200, text: async () => JSON.stringify(data) };
    };
    const expirado={id:'evt_exp',type:'checkout.session.expired',account:event.account,livemode:false,data:{object:{metadata:{pagamento_id:id}}}};
    calls.length=0; await sendEvent(expirado);
    const patch=calls.find(c=>c.options.method==='PATCH');
    assert(patch.url.includes('estado=not.in.(pago,reembolsado)'),'um checkout expirado não anula um pagamento pago');
    visto=[{stripe_event_id:'evt_exp'}]; calls.length=0;
    const repetido=await sendEvent(expirado);
    assert.strictEqual(repetido.body.duplicado,true);
    assert(!calls.some(c=>c.options.method==='PATCH'),'um evento repetido não volta a escrever');

    console.log('testes Stripe Connect: associação protegida e assinatura do webhook passaram');
  } finally {
    global.fetch=originalFetch;
    for (const k of Object.keys(originalEnv)) {
      if (originalEnv[k]===undefined) delete process.env[k]; else process.env[k]=originalEnv[k];
    }
  }
})().catch(e=>{console.error(e.stack);process.exit(1);});
