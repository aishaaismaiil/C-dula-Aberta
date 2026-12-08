(function(){
'use strict';
// Área do júnior: conta (e-mail + palavra-passe), perfil, estado e conversas.
const $=s=>document.querySelector(s),app=$('#app');
const ZONAS=[['N','Norte'],['C','Centro'],['L','Lisboa'],['S','Sul']];
let recToken=null,dados=null;
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}kids.flat().forEach(c=>{if(c!=null&&c!==false)e.append(c)});return e}
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
async function api(path,method,body){
  try{const r=await fetch('/api/'+path,{method:method||'GET',headers:{'X-RJ':'1','Content-Type':'application/json'},credentials:'same-origin',body:body?JSON.stringify(body):undefined});
    let d={};try{d=await r.json()}catch(_){}
    return {ok:r.ok,status:r.status,d}}
  catch(_){return {ok:false,status:0,d:{erro:'Sem ligação. Verifica a internet e tenta de novo.'}}}
}
document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea,select'))setTimeout(()=>e.target.scrollIntoView({block:'center',behavior:'smooth'}),250)});
async function once(btn,fn){if(btn.disabled)return;btn.disabled=true;try{await fn()}finally{btn.disabled=false}}
const set=(...n)=>{app.replaceChildren(...n.flat().filter(Boolean))};
$('#sair').addEventListener('click',async()=>{await api('logout','POST',{});dados=null;entrar()});

/* ---------- Entrar / criar conta / recuperar ---------- */
function entrar(msg){
  $('#sair').hidden=true;
  const f=el('form',{novalidate:true},
    el('label',{for:'em'},'E-mail'),el('input',{id:'em',type:'email',autocomplete:'username',maxlength:'254',required:true}),
    el('label',{for:'pw'},'Palavra-passe'),el('input',{id:'pw',type:'password',autocomplete:'current-password',maxlength:'200',required:true}),
    el('button',{class:'btn',type:'submit'},'Entrar'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const email=f.em.value.trim(),password=f.pw.value;
    if(!/^\S+@\S+\.\S+$/.test(email)||!password)return toast('Confirma o e-mail e a palavra-passe.');
    const r=await api('login','POST',{email,password});
    if(!r.ok)return toast(r.d.erro||'Não foi possível entrar.');
    carregar()})});
  set(el('h1',{},'Área do júnior'),
    el('p',{class:'sub'},'Guarda o teu perfil, vê o estado da tua procura e volta às tuas conversas.'),
    msg&&el('p',{class:'notice',role:'status'},msg),
    el('div',{class:'panel'},f,
      el('p',{},el('button',{class:'linkbtn',type:'button',onclick:recuperar},'Esqueci-me da palavra-passe')),
      el('p',{},'Primeira vez? ',el('button',{class:'linkbtn',type:'button',onclick:registo},'Criar conta'))),
    el('p',{class:'hint'},'És orientador/a? ',el('a',{href:'orientadores.html'},'Entra na área do orientador.')));
}
function registo(){
  set(el('h1',{},'Antes de começar'),
    el('p',{class:'sub'},'Para teres conta, precisamos da tua autorização para tratar estes dados.'),
    el('div',{class:'panel'},
      el('ul',{class:'hint',style:'margin:0 0 14px;padding-left:20px;line-height:1.5'},
        el('li',{},'Dados: nome, e-mail da conta, cidade, zonas, formação, interesses, onde queres fazer o estágio e notas.'),
        el('li',{},'Quem vê: só orientadores registados veem o teu perfil (sem e-mail, a não ser que o escolhas). Podes escondê-lo quando quiseres.'),
        el('li',{},'Para quê: ligar-te a orientadores e acompanhar o estado da tua procura. Não vendemos dados nem há anúncios.'),
        el('li',{},'Quanto tempo: enquanto tiveres conta. Podes apagar o perfil quando quiseres.')),
      el('p',{class:'hint'},'Lê a ',el('a',{href:'privacidade.html'},'política de privacidade'),' completa. Se não aceitares, não guardamos nada.'),
      el('button',{class:'btn',type:'button',style:'width:100%;margin-top:6px',onclick:registoForm},'Aceito'),
      el('button',{class:'btn ghost',type:'button',style:'width:100%;margin-top:10px',onclick:()=>{entrar();toast('Sem problema. Não guardámos nada.')}},'Não aceito')));
}
function registoForm(){
  const f=el('form',{novalidate:true},
    el('label',{for:'em'},'O teu e-mail'),el('input',{id:'em',type:'email',autocomplete:'username',maxlength:'254',required:true}),
    el('label',{for:'pw'},'Escolhe uma palavra-passe'),el('input',{id:'pw',type:'password',autocomplete:'new-password',maxlength:'72',required:true}),
    el('p',{class:'hint'},'Pelo menos 10 caracteres, com letras e números.'),
    el('button',{class:'btn',type:'submit',style:'margin-top:14px'},'Criar conta'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const email=f.em.value.trim(),password=f.pw.value;
    if(!/^\S+@\S+\.\S+$/.test(email))return toast('Confirma o e-mail.');
    if(password.length<10||!/[A-Za-z]/.test(password)||!/\d/.test(password))return toast('A palavra-passe precisa de pelo menos 10 caracteres, com letras e números.');
    const r=await api('registo','POST',{email,password,tipo:'junior'});
    if(!r.ok)return toast(r.d.erro||'Não foi possível criar a conta.');
    entrar(r.d.mensagem)})});
  set(el('h1',{},'Criar conta'),el('p',{class:'hint'},'Vamos enviar-te um e-mail para confirmares a conta. Se não o vires em poucos minutos, procura no spam.'),
    el('div',{class:'panel'},f,el('p',{},el('button',{class:'linkbtn',type:'button',onclick:()=>entrar()},'Já tenho conta'))));
}
function recuperar(){
  const f=el('form',{novalidate:true},el('label',{for:'em'},'E-mail'),el('input',{id:'em',type:'email',autocomplete:'username',maxlength:'254',required:true}),el('button',{class:'btn',type:'submit'},'Enviar ligação'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const email=f.em.value.trim();if(!/^\S+@\S+\.\S+$/.test(email))return toast('Confirma o e-mail.');
    const r=await api('recuperar','POST',{email});if(!r.ok)return toast(r.d.erro||'Não foi possível enviar.');entrar(r.d.mensagem)})});
  set(el('h1',{},'Nova palavra-passe'),el('div',{class:'panel'},f,el('p',{},el('button',{class:'linkbtn',type:'button',onclick:()=>entrar()},'Voltar'))));
}
function novaPassword(){
  const f=el('form',{novalidate:true},el('label',{for:'pw'},'Nova palavra-passe'),el('input',{id:'pw',type:'password',autocomplete:'new-password',maxlength:'72',required:true}),el('p',{class:'hint'},'Pelo menos 10 caracteres, com letras e números.'),el('button',{class:'btn',type:'submit',style:'margin-top:14px'},'Guardar'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const r=await api('nova-password','POST',{token:recToken,password:f.pw.value});
    if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');recToken=null;entrar('Palavra-passe guardada. Já podes entrar.')})});
  set(el('h1',{},'Define a nova palavra-passe'),el('div',{class:'panel'},f));
}

/* ---------- Perfil ---------- */
function perfilForm(p){
  const novo=!p;p=p||{zonas:[],visivel:true};
  const zs=el('div',{class:'filters',role:'group','aria-label':'Zonas onde procuras'},...ZONAS.map(([k,l])=>el('label',{class:'check',style:'margin:0'},el('input',{type:'checkbox',value:k,checked:(p.zonas||[]).includes(k)}),el('span',{},l))));
  const f=el('form',{novalidate:true},
    el('label',{for:'jn'},'O teu nome'),el('input',{id:'jn',type:'text',autocomplete:'name',maxlength:'80',required:true,value:p.nome||''}),
    el('label',{for:'jc'},'Cidade onde vives'),el('input',{id:'jc',type:'text',autocomplete:'address-level2',maxlength:'120',value:p.cidade||''}),
    el('label',{for:'jo'},'Onde queres fazer o estágio'),el('input',{id:'jo',type:'text',maxlength:'200',placeholder:'Ex.: Lisboa e Setúbal, também aceito online',value:p.onde||''}),
    el('p',{style:'font-weight:600;margin:0 0 6px'},'Zonas do país'),zs,
    el('label',{for:'jf'},'Formação'),el('input',{id:'jf',type:'text',maxlength:'150',placeholder:'Ex.: Mestrado em Psicologia Clínica, Universidade de Lisboa',value:p.formacao||''}),
    el('label',{for:'ji'},'Interesses'),el('input',{id:'ji',type:'text',maxlength:'200',placeholder:'Ex.: crianças e famílias, neuropsicologia',value:p.interesses||''}),
    el('label',{for:'jt'},'Notas para o orientador'),el('textarea',{id:'jt',rows:'4',maxlength:'600',placeholder:'O que procuras num orientador, disponibilidade, línguas…'}),
    el('label',{for:'je'},'E-mail de contacto (opcional)'),el('input',{id:'je',type:'email',autocomplete:'email',maxlength:'254',value:p.email_contacto||''}),
    el('p',{class:'hint',style:'margin:-6px 0 14px'},'Só orientadores registados o veem. Se o deixares em branco, só te contactam pelo chat.'),
    el('label',{class:'check'},el('input',{id:'jv',type:'checkbox',checked:p.visivel!==false}),el('span',{},'Mostrar o meu perfil a orientadores registados')),
    el('p',{id:'jvaviso',class:'notice',role:'status',hidden:p.visivel!==false?true:false,style:'margin:-4px 0 14px'},'Com o perfil escondido, nenhum/a orientador/a te encontra: só podes contactar tu os orientadores da lista.'),
    novo&&el('label',{class:'check'},el('input',{id:'jk',type:'checkbox',required:true,'aria-required':'true'}),el('span',{},'(Obrigatório) Aceito que o Rumo Júnior guarde estes dados e os mostre a orientadores registados, até 12 meses depois da última atividade. ',el('a',{href:'privacidade.html'},'Política de privacidade'))),
    el('button',{class:'btn',type:'submit'},novo?'Guardar perfil':'Guardar alterações'),
    !novo&&el('button',{class:'btn ghost',type:'button',style:'margin-left:10px',onclick:()=>painel()},'Cancelar'));
  f.jt.value=p.notas||'';
  const av=f.querySelector('#jvaviso');f.jv.addEventListener('change',()=>{av.hidden=f.jv.checked});
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button[type=submit]'),async()=>{
    if(f.jn.value.trim().length<2)return toast('Escreve o teu nome.');
    if(novo&&!f.jk.checked){f.jk.focus();return toast('Para criar o perfil, tens de aceitar o tratamento dos dados (caixa obrigatória).')}
    const em=f.je.value.trim();if(em&&!/^\S+@\S+\.\S+$/.test(em))return toast('Confirma o e-mail de contacto ou deixa-o em branco.');
    const r=await api('junior','POST',{acao:'guardar',nome:f.jn.value,cidade:f.jc.value,onde:f.jo.value,formacao:f.jf.value,interesses:f.ji.value,notas:f.jt.value,email_contacto:em,
      zonas:[...zs.querySelectorAll('input:checked')].map(i=>i.value),visivel:f.jv.checked,consentimento:novo?f.jk.checked:true});
    if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');
    dados=r.d;toast('Guardado.');novo?planos():painel()})});
  set(!novo&&barra(),el('h1',{},novo?'Cria o teu perfil':'Editar perfil'),el('p',{class:'sub'},'É isto que os orientadores veem. Podes mudar tudo depois.'),el('div',{class:'panel'},f));
}


/* ---------- Plano ---------- */
const euros=c=>(c/100).toLocaleString('pt-PT',{minimumFractionDigits:c%100?2:0})+' €';
function barra(){
  const p=dados.perfil,prem=p.plano==='premium';
  return el('div',{class:'planobar',role:'status'},
    el('span',{class:'tg'+(prem?' ok':'')},prem?'Conta Premium':'Conta grátis'),
    el('span',{class:'hint',style:'margin:0'},prem?'Contactas até '+p.limite+' orientadores.':'Falaste com '+p.contactados+' de '+p.limite+' orientadores.'),
    !prem&&el('button',{class:'btn',type:'button',onclick:planos},'Atualizar para conta Premium'));
}
function linha(ok,t){return el('li',{class:ok?'sim':'nao'},el('span',{class:'ic','aria-hidden':'true'},ok?'✓':'✕'),el('span',{},t),el('span',{class:'sr'},ok?' (incluído)':' (não incluído)'))}
async function pagar(btn){
  await once(btn,async()=>{const r=await api('junior','POST',{acao:'checkout'});if(r.ok&&r.d.url)location.href=r.d.url;else toast(r.d.erro||'Não foi possível abrir o pagamento.')});
}
function planos(){
  const p=dados.perfil,prem=p.plano==='premium',preco=euros(dados.preco||300);
  const gratis=el('section',{class:'plano'},el('h2',{},'Grátis'),el('p',{class:'preco'},'0 €'),
    el('ul',{class:'feat'},linha(true,'Perfil visível a orientadores'),linha(true,'Falar com até 2 orientadores'),linha(true,'Chat com cada orientador'),linha(false,'Falar com até 10 orientadores'),linha(false,'Alertas de vaga por e-mail (em breve)'),linha(false,'Guardar favoritos (em breve)')),
    el('button',{class:'btn ghost',type:'button',onclick:()=>painel()},prem?'Voltar':'Continuar com o plano grátis'));
  const premium=el('section',{class:'plano destaque'},el('h2',{},'Premium'),
    el('p',{class:'preco'},el('small',{},'Apenas '),el('b',{},preco),el('small',{},' únicos')),
    el('p',{class:'hint',style:'margin:-6px 0 12px'},'Um só pagamento, 12 meses, sem renovação automática.'),
    el('ul',{class:'feat'},linha(true,'Tudo do plano grátis'),linha(true,'Falar com até 10 orientadores'),linha(true,'Alertas de vaga por e-mail (em breve, sem custo extra)'),linha(true,'Guardar favoritos (em breve, sem custo extra)')),
    prem?el('p',{class:'notice'},'Já tens o Premium.'):el('button',{class:'btn',type:'button',onclick:e=>pagar(e.currentTarget)},'Passar a Premium por '+preco+' únicos'));
  set(barra(),el('h1',{},'Escolhe o teu plano'),el('p',{class:'sub'},'Podes começar grátis e passar a Premium quando quiseres.'),el('div',{class:'planos'},gratis,premium));
}

/* ---------- Painel ---------- */
const ESTADOS=[['procura','À procura','Ainda estás a ver orientadores.'],['conversa','Em conversa','Já falaste com pelo menos um/a orientador/a.'],['encontrou','Já com orientador','Combinaste com um/a orientador/a.']];
function painel(){
  $('#sair').hidden=false;
  const p=dados.perfil,cs=dados.conversas||[];
  const passos=el('ol',{class:'passos','aria-label':'Estado da procura'},...ESTADOS.map(([k,t,d],i)=>el('li',{class:k===p.estado?'on':'','aria-current':k===p.estado?'step':false},el('b',{},t),el('small',{},d))));
  const acoes=[el('button',{class:'btn ghost',type:'button',onclick:()=>perfilForm(p)},'Editar perfil')];
  if(p.estado==='encontrou')acoes.unshift(el('button',{class:'btn',type:'button',onclick:e=>once(e.currentTarget,async()=>{const r=await api('junior','POST',{acao:'voltar'});if(r.ok){dados=r.d;painel()}else toast(r.d.erro||'Não foi possível guardar.')})},'Voltar a procurar'));
  const lista=cs.length?el('ul',{class:'convs'},...cs.map(c=>el('li',{},el('a',{href:'conversa.html#'+c.token},'Conversa com '+c.orientador),
    el('span',{class:'tg'+(c.acordo?' ok':'')},c.acordo?'Acordo fechado':c.aceite_junior?'À espera do/a orientador/a':c.aceite_orientador?'O/A orientador/a aceitou':'Em conversa')))):el('p',{class:'hint'},'Ainda não falaste com nenhum/a orientador/a. ',el('a',{href:'index.html#lista'},'Ver orientadores'));
  set(barra(),el('h1',{},'Olá, '+p.nome.split(/\s+/)[0]),
    p.estado==='encontrou'&&p.orientador&&el('p',{class:'notice',role:'status'},'Já estás com '+p.orientador+'. O teu perfil deixou de aparecer na lista dos orientadores.'),
    el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'O teu estado'),passos,el('div',{class:'actions',style:'margin-top:14px'},...acoes)),
    el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'As tuas conversas'),lista),
    el('p',{class:'hint'},p.visivel?'O teu perfil está visível para orientadores registados.':'O teu perfil está escondido dos orientadores.'),
    el('p',{},el('button',{class:'linkbtn',type:'button',onclick:apagar},'Apagar o meu perfil')));
}
function apagar(){
  const d=el('dialog',{'aria-labelledby':'dap'},el('h2',{id:'dap',style:'margin-top:0'},'Apagar o perfil?'),el('p',{},'O perfil deixa de existir. As conversas já iniciadas ficam como estão. A conta de e-mail mantém-se.'),
    el('div',{class:'actions'},el('button',{class:'btn',type:'button',onclick:e=>once(e.currentTarget,async()=>{const r=await api('junior','POST',{acao:'apagar'});d.close();if(r.ok){dados=r.d;toast('Perfil apagado.');perfilForm()}else toast(r.d.erro||'Não foi possível apagar.')})},'Apagar'),el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Cancelar')));
  document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());
}
async function carregar(){
  const r=await api('junior');
  if(r.status===401)return entrar();
  if(!r.ok)return set(el('p',{class:'notice'},r.d.erro||'Não foi possível carregar. Tenta de novo.'));
  dados=r.d;
  if(!dados.perfil)return perfilForm();
  painel();
}
(function(){
  const h=new URLSearchParams(location.hash.replace(/^#/,''));
  const tipo=h.get('type'),token=h.get('access_token'),err=h.get('error_description');
  if(location.hash)history.replaceState(null,'',location.pathname);
  if(tipo==='recovery'&&token){recToken=token;return novaPassword()}
  if(err)return entrar('A ligação expirou ou já foi usada. Pede uma nova.');
  const q=new URLSearchParams(location.search).get('premium');
  if(q){history.replaceState(null,'',location.pathname);if(q==='ok')setTimeout(()=>toast('Pagamento recebido. O Premium fica ativo em poucos segundos.'),600);else setTimeout(()=>toast('Pagamento cancelado. Não foi cobrado nada.'),600)}
  if(tipo==='signup'||tipo==='email'||tipo==='magiclink')return entrar('E-mail confirmado. Já podes entrar.');
  carregar();
})();
})();
