(function(){
'use strict';
const $=s=>document.querySelector(s),app=$('#app');
let perfil=null,tab='estado',pedidos=[],juniores=[],recToken=null,primeiraAlteracao=false;
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}kids.flat().forEach(c=>{if(c!=null&&c!==false)e.append(c)});return e}
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
async function api(path,method,body){
  try{const r=await fetch('/api/'+path,{method:method||'GET',headers:{'X-RJ':'1','Content-Type':'application/json'},credentials:'same-origin',body:body?JSON.stringify(body):undefined});
    let d={};try{d=await r.json()}catch(_){}
    return {ok:r.ok,status:r.status,d}}
  catch(_){return {ok:false,status:0,d:{erro:'Sem ligação. Verifica a internet e tenta de novo.'}}}
}
// O teclado do telemóvel não pode tapar o campo em que se escreve.
document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea,select'))setTimeout(()=>e.target.scrollIntoView({block:'center',behavior:'smooth'}),250)});
// Evita ação repetida por toque duplo: corre a função com o botão desativado.
async function once(btn,fn){if(btn.disabled)return;btn.disabled=true;try{await fn()}finally{btn.disabled=false}}
const set=(...n)=>{app.replaceChildren(...n.flat().filter(Boolean))};
$('#sair').addEventListener('click',e=>once(e.currentTarget,async()=>{await api('logout','POST',{});perfil=null;$('#sair').hidden=true;entrar()}));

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
  set(el('h1',{},'Área do orientador'),
    msg&&el('p',{class:'notice',role:'status'},msg),
    el('div',{class:'panel'},f,
      el('p',{},el('button',{class:'linkbtn',type:'button',onclick:recuperar},'Esqueci-me da palavra-passe')),
      el('p',{},'Primeira vez? ',el('button',{class:'linkbtn',type:'button',onclick:registo},'Criar conta'))));
}
function registo(){
  set(el('h1',{},'Antes de começar'),
    el('p',{class:'sub'},'Para teres conta e apareceres no Rumo Júnior, precisamos da tua autorização para tratar estes dados.'),
    el('div',{class:'panel'},
      el('ul',{class:'hint',style:'margin:0 0 14px;padding-left:20px;line-height:1.5'},
        el('li',{},'Dados: nome, e-mail, cidade, zonas, área e se tens vagas.'),
        el('li',{},'Quem vê: nome, cidade, zonas, área e vagas ficam públicos. O e-mail só aparece se o escolheres.'),
        el('li',{},'Para quê: ligar psicólogos juniores a orientadores. Não vendemos dados nem há anúncios.'),
        el('li',{},'Quanto tempo: enquanto tiveres perfil. Podes apagar tudo quando quiseres.')),
      el('p',{class:'hint'},'Podes ler a ',el('a',{href:'privacidade.html'},'política de privacidade'),' completa. Se não aceitares, não guardamos nada.'),
      el('button',{class:'btn',type:'button',style:'width:100%;margin-top:6px;text-align:center;justify-content:center',onclick:registoForm},'Aceito'),
      el('button',{class:'btn ghost',type:'button',style:'width:100%;margin-top:10px;text-align:center;justify-content:center',onclick:()=>{entrar();toast('Sem problema. Não guardámos nada. Se mudares de ideias, podes voltar aqui.')}},'Não aceito')));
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
    const r=await api('registo','POST',{email,password});
    if(!r.ok)return toast(r.d.erro||'Não foi possível criar a conta.');
    entrar(r.d.mensagem)})});
  set(el('h1',{},'Criar conta'),el('p',{class:'sub'},'Para psicólogos/as que orientam estagiários. Usa o teu e-mail profissional.'),el('p',{class:'hint'},'Vamos enviar-te um e-mail de ola@rumojunior.com. Se não o vires em poucos minutos, procura no spam e marca "Não é spam".'),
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

/* ---------- Área pessoal ---------- */
function fichaForm(){
  const ZN=[['N','Norte'],['C','Centro'],['L','Lisboa'],['S','Sul']];
  const zs=el('div',{role:'group','aria-label':'Zonas onde orientas'},...ZN.map(([k,l])=>el('label',{class:'check',style:'margin:0 14px 0 0'},el('input',{type:'checkbox',value:k}),' '+l)));
  const ok=el('input',{id:'fc',type:'checkbox'});
  const f=el('form',{novalidate:true},
    el('label',{for:'fn'},'Nome'),el('input',{id:'fn',maxlength:'120',autocomplete:'name',required:true}),
    el('label',{for:'fcid'},'Cidade'),el('input',{id:'fcid',maxlength:'120',autocomplete:'address-level2'}),
    el('p',{style:'margin:14px 0 6px;font-weight:600'},'Zonas onde orientas'),zs,
    el('label',{for:'fa'},'Área (opcional)'),el('input',{id:'fa',maxlength:'80',placeholder:'Ex.: Clínica, Escolar, Organizacional'}),
    el('label',{class:'check',style:'margin-top:14px'},ok,' Aceito que o meu nome, cidade, zonas, área e vagas apareçam no diretório público. O e-mail só aparece se o escolheres.'),
    el('button',{class:'btn',type:'submit',style:'margin-top:14px'},'Criar o meu perfil'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button[type=submit]'),async()=>{
    const nome=f.fn.value.trim();
    if(nome.length<2)return toast('Escreve o teu nome.');
    if(!ok.checked)return toast('Precisamos da tua autorização para criar o perfil.');
    const r=await api('criar-ficha','POST',{nome,cidade:f.fcid.value.trim(),area:f.fa.value.trim(),zonas:[...zs.querySelectorAll('input:checked')].map(i=>i.value),consentimento:true});
    if(!r.ok)return toast(r.d.erro||'Não foi possível criar o perfil.');
    toast('Perfil criado.');carregar()})});
  set(el('h1',{},'Cria o teu perfil'),el('p',{class:'sub'},'É isto que os psicólogos juniores vão ver. Podes mudar tudo depois.'),el('div',{class:'panel'},f,el('p',{class:'hint'},'Mais informação na ',el('a',{href:'privacidade.html'},'política de privacidade'),'.')));
}
async function carregar(){
  const r=await api('eu');
  if(r.status===401)return entrar();
  if(!r.ok)return set(el('p',{class:'notice'},r.d.erro||'Não foi possível carregar. Tenta de novo.'));
  perfil=r.d.perfil;$('#sair').hidden=false;
  if(!perfil)return fichaForm();
  const [a,b]=await Promise.all([api('pedidos'),api('juniores')]);
  pedidos=a.ok?a.d.pedidos:[];juniores=b.ok?b.d.juniores:[];
  vista();
}
function vista(){
  const pend=pedidos.filter(p=>p.estado==='pendente').length;
  const mk=(id,lab,n)=>el('button',{class:'tab',type:'button',role:'tab','aria-selected':String(tab===id),onclick:()=>{tab=id;vista()}},lab,n?el('span',{class:'num'},String(n)):null);
  set(el('h1',{},'Olá, '+perfil.nome.split(' ')[0]),
    el('div',{class:'tabs',role:'tablist'},mk('estado','O meu estado'),mk('pedidos','Pedidos',pend),mk('juniores','À procura de orientador')),
    tab==='estado'?painelEstado():tab==='pedidos'?painelPedidos():painelJuniores());
}
async function guardar(campos){
  const r=await api('perfil','POST',campos);
  if(!r.ok){toast(r.d.erro||'Não foi possível guardar.');return false}
  Object.assign(perfil,r.d.perfil);toast('Guardado.');return true;
}
function stepper(valor,onSave){
  let v=valor==null?1:valor;
  const out=el('output',{'aria-live':'polite'},String(v));
  const mais=el('button',{type:'button','aria-label':'Mais uma vaga'},'+'),menos=el('button',{type:'button','aria-label':'Menos uma vaga'},'−');
  const upd=()=>{out.textContent=String(v);menos.disabled=v<=0;mais.disabled=v>=20};
  mais.addEventListener('click',()=>once(mais,async()=>{if(v<20){v++;upd();await onSave(v)}}));
  menos.addEventListener('click',()=>once(menos,async()=>{if(v>0){v--;upd();await onSave(v)}}));
  upd();return el('div',{class:'stepper',role:'group','aria-label':'Número de vagas'},menos,out,mais);
}
function painelEstado(){
  const on=perfil.aberto===true;
  const sw=el('button',{class:'switch',type:'button',role:'switch','aria-checked':String(on)},on?'Com vaga':'Sem vaga');
  sw.addEventListener('click',()=>once(sw,async()=>{
    if(await guardar({aberto:!on})){await depoisDeAtualizar();vista()}}));
  const p=el('div',{class:'panel'},
    el('div',{class:'status'},el('div',{},el('h2',{style:'margin:0'},'Tens vaga agora?'),el('p',{class:'meta',style:'margin:4px 0 0'},perfil.aberto==null?'Neste momento aparece “A confirmar”.':'É isto que os juniores veem.')),sw));
  if(on){
    const num=el('div',{},
      el('p',{style:'margin:18px 0 0;font-weight:600'},'Quantas vagas?'),
      perfil.sem_numero_fixo?null:stepper(perfil.vagas,async v=>{if(await guardar({vagas:v}))await depoisDeAtualizar()}),
      el('label',{class:'check'},(()=>{const c=el('input',{type:'checkbox'});c.checked=!!perfil.sem_numero_fixo;c.addEventListener('change',()=>once(c,async()=>{if(await guardar({sem_numero_fixo:c.checked})){vista()}else c.checked=!c.checked}));return c})(),el('span',{},'Sem número fixo: aceito pedidos enquanto fizer sentido')));
    p.append(num);
  }
  p.append(el('details',{},el('summary',{},'Mais opções'),
    el('label',{class:'check'},(()=>{const c=el('input',{type:'checkbox'});c.checked=!!perfil.mostrar_email;c.addEventListener('change',()=>once(c,async()=>{if(!(await guardar({mostrar_email:c.checked})))c.checked=!c.checked}));return c})(),
      el('span',{},'Mostrar o meu e-mail no meu perfil público')),
    el('p',{class:'hint'},'Por defeito o e-mail não aparece. Só os pedidos feitos pelo Rumo Júnior chegam até ti.')));
  return p;
}
// Pergunta sobre avisos só depois de a pessoa ter atualizado o estado pela primeira vez.
async function depoisDeAtualizar(){
  if(perfil.avisos_email!==null&&perfil.avisos_email!==undefined)return;
  await new Promise(res=>{
    const d=el('dialog',{'aria-labelledby':'dt'},el('h2',{id:'dt',style:'margin-top:0'},'Queres ser avisado/a de novos pedidos?'),
      el('p',{},'Quando houver pedidos novos, podes receber um e-mail. Ainda estamos a preparar esses e-mails: guardamos já a tua escolha e avisamos-te quando estiverem ativos.'),
      el('div',{class:'actions'},
        el('button',{class:'btn',type:'button',id:'s'},'Sim, avisem-me'),
        el('button',{class:'btn ghost',type:'button',id:'n'},'Agora não')));
    document.body.append(d);d.showModal();
    const fim=async v=>{if(d.dataset.fim)return;d.dataset.fim='1';d.querySelectorAll('button').forEach(b=>b.disabled=true);if(v!==null)await guardar({avisos_email:v});d.close();d.remove();res()};
    d.querySelector('#s').addEventListener('click',()=>fim(true));
    d.querySelector('#n').addEventListener('click',()=>fim(false));
    d.addEventListener('cancel',()=>{});
  });
}
function perguntaVagas(){
  return new Promise(res=>{
    let v=perfil.vagas==null?1:perfil.vagas;
    const d=el('dialog',{'aria-labelledby':'dv'},el('h2',{id:'dv',style:'margin-top:0'},'Atualizar as tuas vagas?'),
      perfil.aberto===true&&!perfil.sem_numero_fixo?stepper(perfil.vagas,async n=>{v=n;await guardar({vagas:n})}):el('p',{},'Se alguma coisa mudou, atualiza o teu estado em “O meu estado”.'),
      el('div',{class:'actions'},el('button',{class:'btn',type:'button'},'Feito')));
    document.body.append(d);d.showModal();
    d.querySelector('.actions button').addEventListener('click',()=>{d.close();d.remove();res()});
  });
}
function painelPedidos(){
  const lista=pedidos.filter(p=>p.estado!=='recusado');
  const box=el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'Pedidos'));
  if(!lista.length){box.append(el('p',{},'Ainda não há pedidos.'));return box}
  lista.forEach(p=>{
    const acao=async(estado)=>{
      const r=await api('pedidos','POST',{id:p.id,estado});
      if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');
      p.estado=estado;
      if(estado==='aceite'||estado==='removido'){await perguntaVagas();pedidos=pedidos.filter(x=>x.estado!=='removido')}
      vista()};
    const mk=(lab,est,cls)=>{const b=el('button',{class:'btn '+(cls||''),type:'button'},lab);b.addEventListener('click',()=>once(b,()=>acao(est)));return b};
    box.append(el('div',{class:'item'},el('h3',{},p.nome_junior),
      el('p',{class:'meta'},new Date(p.criado_em).toLocaleDateString('pt-PT')),
      p.mensagem?el('p',{},p.mensagem):null,
      p.estado==='pendente'?el('div',{class:'actions'},mk('Aceitar','aceite'),mk('Recusar','recusado','ghost')):
      el('div',{},el('span',{class:'tag'},'Aceite'),el('p',{style:'margin-top:8px'},'Contacto: ',el('a',{href:'mailto:'+p.email_junior},p.email_junior)),el('div',{class:'actions'},mk('Remover','removido','ghost')))));
  });
  return box;
}
function painelJuniores(){
  const box=el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'Psicólogos júnior à procura de orientador'),
    el('p',{class:'hint'},'Deixaram o perfil para serem contactados por orientadores. Só tu e os outros orientadores registados os veem.'));
  if(!juniores.length){box.append(el('p',{},'Ainda não há perfis.'));return box}
  juniores.forEach(j=>{
    const out=el('div',{});
    const b=el('button',{class:'btn ghost',type:'button'},'Ver contacto');
    b.addEventListener('click',()=>once(b,async()=>{
      const r=await api('juniores','POST',{id:j.id});
      if(!r.ok)return toast(r.d.erro||'Não foi possível obter o contacto.');
      out.replaceChildren(el('p',{},'E-mail: ',el('a',{href:'mailto:'+r.d.email},r.d.email)));b.hidden=true}));
    box.append(el('div',{class:'item'},el('h3',{},j.nome),
      el('p',{class:'meta'},[j.cidade,(j.zonas||[]).join(', '),j.area].filter(Boolean).join(' · ')),
      j.mensagem?el('p',{},j.mensagem):null,out,el('div',{class:'actions'},b)));
  });
  return box;
}

/* ---------- Arranque ---------- */
(function(){
  const h=new URLSearchParams(location.hash.replace(/^#/,''));
  const tipo=h.get('type'),token=h.get('access_token'),err=h.get('error_description');
  if(location.hash)history.replaceState(null,'',location.pathname);
  if(tipo==='recovery'&&token){recToken=token;return novaPassword()}
  if(err)return entrar('A ligação expirou ou já foi usada. Pede uma nova.');
  if(tipo==='signup'||tipo==='email'||tipo==='magiclink')return entrar('E-mail confirmado. Já podes entrar.');
  carregar();
})();
})();
