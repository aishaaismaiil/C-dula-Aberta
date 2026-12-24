(function(){
'use strict';
// Área do júnior: conta (e-mail + palavra-passe), perfil, estado e conversas.
const $=s=>document.querySelector(s),app=$('#app');
const ZONAS=[['N','Norte'],['C','Centro'],['L','Lisboa'],['S','Sul']];
let recToken=null,dados=null,querPagar=false,querPlano=false,querCv=false;
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}kids.flat().forEach(c=>{if(c!=null&&c!==false)e.append(c)});return e}
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
const regresso=new URLSearchParams(location.search).get('pagamento');
if(regresso==='concluido')toast('Pagamento enviado. A confirmação pode demorar alguns minutos.');
if(regresso==='cancelado')toast('Pagamento cancelado. Não foi feita nenhuma cobrança.');
async function api(path,method,body){
  try{const r=await fetch('/api/'+path,{method:method||'GET',headers:{'X-RJ':'1','Content-Type':'application/json'},credentials:'same-origin',body:body?JSON.stringify(body):undefined});
    let d={};try{d=await r.json()}catch(_){}
    return {ok:r.ok,status:r.status,d}}
  catch(_){return {ok:false,status:0,d:{erro:'Sem ligação. Verifica a internet e tenta de novo.'}}}
}
document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea,select'))setTimeout(()=>e.target.scrollIntoView({block:'center',behavior:'smooth'}),250)});
async function once(btn,fn){if(btn.disabled)return;btn.disabled=true;try{await fn()}finally{btn.disabled=false}}
const set=(...n)=>{app.replaceChildren(...n.flat().filter(Boolean));if(!app.querySelector('.shell'))document.querySelectorAll('.tabbar,.maissheet').forEach(x=>x.remove())};
$('#sair').addEventListener('click',async()=>{await api('logout','POST',{});dados=null;entrar()});

/* ---------- Entrar / criar conta (cartão simples ao lado de uma explicação) ---------- */
function authLayout(titulo,sub,...corpo){
  $('#sair').hidden=true;
  set(el('div',{class:'auth'},
    el('aside',{class:'auth-info'},el('h2',{},'A tua área de júnior'),
      el('ul',{class:'ticks'},...['Perfil que os orientadores veem','Estado da procura: à procura, em conversa, já com orientador','Todas as conversas num só sítio','Opcional: Premium para falar com até 10 orientadores']
        .map(t=>el('li',{},el('span',{class:'ic','aria-hidden':'true'},'✓'),t)))),
    el('div',{class:'auth-card'},el('h1',{},titulo),sub&&el('p',{class:'sub',style:'margin:6px 0 18px'},sub),...corpo)));
}
function entrar(msg){
  const f=el('form',{novalidate:true},
    el('label',{for:'em'},'E-mail'),el('input',{id:'em',type:'email',autocomplete:'username',maxlength:'254',required:true}),
    el('label',{for:'pw'},'Palavra-passe'),el('input',{id:'pw',type:'password',autocomplete:'current-password',maxlength:'200',required:true}),
    el('button',{class:'btn block',type:'submit'},'Entrar'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const email=f.em.value.trim(),password=f.pw.value;
    if(!/^\S+@\S+\.\S+$/.test(email)||!password)return toast('Confirma o e-mail e a palavra-passe.');
    const r=await api('login','POST',{email,password});
    if(!r.ok)return toast(r.d.erro||'Não foi possível entrar.');
    carregar()})});
  authLayout('Entrar',null,msg&&el('p',{class:'notice',role:'status',style:'margin-bottom:14px'},msg),f,
    el('p',{style:'margin:14px 0 0'},el('button',{class:'linkbtn',type:'button',onclick:recuperar},'Esqueci-me da palavra-passe')),
    el('hr',{class:'sep'}),el('p',{style:'margin:0'},'Ainda não tens conta? ',el('button',{class:'linkbtn',type:'button',onclick:registo},'Criar conta')),
    el('p',{class:'hint',style:'margin:12px 0 0'},'És orientador/a? ',el('a',{href:'orientadores.html'},'Entra aqui.')));
}
function registo(){
  const f=el('form',{novalidate:true},
    el('label',{for:'em'},'E-mail'),el('input',{id:'em',type:'email',autocomplete:'username',maxlength:'254',required:true}),
    el('label',{for:'pw'},'Palavra-passe'),el('input',{id:'pw',type:'password',autocomplete:'new-password',maxlength:'72',required:true}),
    el('p',{class:'hint',style:'margin:-6px 0 14px'},'Pelo menos 10 caracteres, com letras e números.'),
    el('label',{class:'check'},el('input',{id:'ac',type:'checkbox',required:true}),el('span',{},'Li e aceito a ',el('a',{href:'privacidade.html',target:'_blank',rel:'noopener'},'política de privacidade'),' e os ',el('a',{href:'termos.html',target:'_blank',rel:'noopener'},'termos'),'.')),
    el('button',{class:'btn block',type:'submit'},'Criar conta'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const email=f.em.value.trim(),password=f.pw.value;
    if(!/^\S+@\S+\.\S+$/.test(email))return toast('Confirma o e-mail.');
    if(password.length<10||!/[A-Za-z]/.test(password)||!/\d/.test(password))return toast('A palavra-passe precisa de pelo menos 10 caracteres, com letras e números.');
    if(!f.ac.checked)return toast('Para criar conta, aceita a política de privacidade e os termos.');
    const r=await api('registo','POST',{email,password,tipo:'junior'});
    if(!r.ok)return toast(r.d.erro||'Não foi possível criar a conta.');
    entrar(r.d.mensagem)})});
  authLayout('Criar conta','Demora um minuto. Depois preenches o perfil.',f,
    el('p',{class:'hint',style:'margin:14px 0 0'},'Vamos enviar-te um e-mail para confirmares a conta (vê também o spam).'),
    el('hr',{class:'sep'}),el('p',{style:'margin:0'},'Já tens conta? ',el('button',{class:'linkbtn',type:'button',onclick:()=>entrar()},'Entrar')));
}
function recuperar(){
  const f=el('form',{novalidate:true},el('label',{for:'em'},'E-mail'),el('input',{id:'em',type:'email',autocomplete:'username',maxlength:'254',required:true}),el('button',{class:'btn',type:'submit'},'Enviar ligação'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const email=f.em.value.trim();if(!/^\S+@\S+\.\S+$/.test(email))return toast('Confirma o e-mail.');
    const r=await api('recuperar','POST',{email});if(!r.ok)return toast(r.d.erro||'Não foi possível enviar.');entrar(r.d.mensagem)})});
  authLayout('Nova palavra-passe','Enviamos-te uma ligação para a definires.',f,el('p',{style:'margin:14px 0 0'},el('button',{class:'linkbtn',type:'button',onclick:()=>entrar()},'Voltar')));
}
function novaPassword(){
  const f=el('form',{novalidate:true},el('label',{for:'pw'},'Nova palavra-passe'),el('input',{id:'pw',type:'password',autocomplete:'new-password',maxlength:'72',required:true}),el('p',{class:'hint'},'Pelo menos 10 caracteres, com letras e números.'),el('button',{class:'btn',type:'submit',style:'margin-top:14px'},'Guardar'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
    const r=await api('nova-password','POST',{token:recToken,password:f.pw.value});
    if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');recToken=null;entrar('Palavra-passe guardada. Já podes entrar.')})});
  authLayout('Define a nova palavra-passe',null,f);
}


/* ---------- Estrutura da área (barra lateral + conteúdo) ---------- */
let aba='resumo';
const abasVisiveis=()=>{const a=ABAS.slice();if(dados&&dados.plusAtivo){const i=a.findIndex(x=>x[0]==='cv');a.splice(i,0,['radar','Radar'],['candidaturas','Candidaturas'])}return a};
const ABAS=[['resumo','Resumo'],['conversas','Conversas'],['favoritos','Favoritos'],['cv','CV'],['perfil','Perfil'],['plano','Plano'],['definicoes','Definições']];
function topo(){
  const nav=document.querySelector('header nav');if(!nav)return;
  nav.querySelectorAll('.jtop').forEach(x=>x.remove());
  const p=dados&&dados.perfil;if(!p)return;
  const ini=(p.nome||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0].toUpperCase()).join('');
  const av=el('button',{class:'avatarbtn jtop',type:'button','aria-label':'O meu perfil',onclick:()=>ir('perfil')},ini);
  nav.insertBefore(av,$('#sair'));
}
const ICONES={
resumo:'<path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
conversas:'<path d="M4 5h16v11H9l-5 4z"/>',
favoritos:'<path d="m12 20-7-7a4.5 4.5 0 0 1 7-5.6A4.5 4.5 0 0 1 19 13z"/>',
cv:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
radar:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 12 18 6"/>',
candidaturas:'<rect x="4" y="4" width="5" height="16" rx="1"/><rect x="11" y="4" width="5" height="10" rx="1"/><path d="M18 4v6"/>',
perfil:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
plano:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>',
definicoes:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
mais:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'};
const icone=k=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('width','24');s.setAttribute('height','24');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');s.innerHTML=ICONES[k]||'';return s};
function barraBaixo(){
  document.querySelectorAll('.tabbar,.maissheet').forEach(x=>x.remove());
  const todas=abasVisiveis(),fixas=['resumo','conversas','favoritos','cv'],lab=Object.fromEntries(todas);
  const item=(k,t,fn,on)=>el('button',{type:'button',class:'tb'+(on?' on':''),'aria-current':on?'page':false,onclick:fn},icone(k),el('span',{},t));
  const resto=todas.filter(([k])=>!fixas.includes(k));
  const maisOn=resto.some(([k])=>k===aba);
  const sheet=el('div',{class:'maissheet',hidden:true,role:'menu'},...resto.map(([k,t])=>el('button',{type:'button',role:'menuitem',class:k===aba?'on':'',onclick:()=>{sheet.hidden=true;ir(k)}},icone(k),el('span',{},t))));
  const bar=el('nav',{class:'tabbar','aria-label':'Navegação da área do júnior'},
    ...fixas.map(k=>item(k,lab[k],()=>ir(k),k===aba)),
    item('mais','Mais',()=>{sheet.hidden=!sheet.hidden},maisOn));
  document.body.append(sheet,bar);
}
function shell(...conteudo){
  $('#sair').hidden=false;topo();
  const nav=el('nav',{class:'side','aria-label':'Área do júnior'},...abasVisiveis().map(([k,t])=>el('button',{type:'button',class:k===aba?'on':'','aria-current':k===aba?'page':false,onclick:()=>ir(k)},t)),el('a',{href:'index.html#lista',class:'lnk'},'Lista de orientadores'));
  set(el('div',{class:'shell'},nav,el('div',{class:'main'},barra(),...conteudo)));barraBaixo();
}
function ir(k){aba=k;({resumo:painel,conversas:conversas,favoritos:favoritos,cv:cvAba,radar:radarAba,candidaturas:candidaturasAba,perfil:()=>perfilForm(dados.perfil),plano:planos,definicoes:definicoes})[k]()}
/* ---------- Perfil ---------- */
function perfilForm(p){
  const novo=!p;p=p||{zonas:[],visivel:true};
  const zs=el('div',{class:'filters',role:'group','aria-label':'Zonas onde procuras'},...ZONAS.map(([k,l])=>el('label',{class:'check',style:'margin:0'},el('input',{type:'checkbox',value:k,checked:(p.zonas||[]).includes(k)}),el('span',{},l))));
  const f=el('form',{novalidate:true},
    el('label',{for:'jn'},'O teu nome'),el('input',{id:'jn',type:'text',autocomplete:'name',maxlength:'80',required:true,value:p.nome||''}),
    el('label',{for:'jc'},'Cidade onde vives'),el('input',{id:'jc',type:'text',autocomplete:'address-level2',maxlength:'120',value:p.cidade||''}),
    el('label',{for:'jo'},'Onde queres fazer o estágio'),el('input',{id:'jo',type:'text',maxlength:'200',placeholder:'Ex.: Lisboa e Setúbal, também aceito online',value:p.onde||''}),
    el('p',{style:'font-weight:600;margin:0 0 6px'},'Zonas do país'),zs,
    el('fieldset',{style:'border:0;padding:0;margin:0 0 14px'},el('legend',{style:'font-weight:600;margin-bottom:6px;padding:0'},'O que procuras? (obrigatório)'),
      ...[['local','Orientação e local de estágio, com o mesmo orientador'],['so_orientacao','Só orientação (já tenho ou arranjo o local)'],['indiferente','Tanto faz']].map(([k,t])=>el('label',{class:'check',style:'margin:0 0 6px'},el('input',{type:'radio',name:'jloc',value:k,checked:p.local===k}),el('span',{},t)))),
    el('label',{for:'jf'},'Formação'),el('input',{id:'jf',type:'text',maxlength:'150',placeholder:'Ex.: Mestrado em Psicologia Clínica, Universidade de Lisboa',value:p.formacao||''}),
    el('label',{for:'ji'},'Interesses'),el('input',{id:'ji',type:'text',maxlength:'200',placeholder:'Ex.: crianças e famílias, neuropsicologia',value:p.interesses||''}),
    el('label',{for:'jt'},'Notas para o orientador'),el('textarea',{id:'jt',rows:'4',maxlength:'600',placeholder:'O que procuras num orientador, disponibilidade, línguas…'}),
    el('label',{for:'je'},'E-mail de contacto (opcional)'),el('input',{id:'je',type:'email',autocomplete:'email',maxlength:'254',value:p.email_contacto||''}),
    el('p',{class:'hint',style:'margin:-6px 0 14px'},'Só orientadores registados o veem. Se o deixares em branco, só te contactam pelo chat.'),
    el('label',{class:'check'},el('input',{id:'jv',type:'checkbox',checked:p.visivel!==false}),el('span',{},'Mostrar o meu perfil a orientadores registados')),
    el('p',{id:'jvaviso',class:'notice',role:'status',hidden:p.visivel!==false?true:false,style:'margin:-4px 0 14px'},'Com o perfil escondido, nenhum/a orientador/a te encontra: só podes contactar tu os orientadores da lista.'),
    novo&&el('label',{class:'check'},el('input',{id:'jk',type:'checkbox',required:true,'aria-required':'true'}),el('span',{},'(Obrigatório) Aceito que o Rumo Júnior guarde estes dados e os mostre a orientadores registados, enquanto a conta existir. Podes apagá-los quando quiseres. ',el('a',{href:'privacidade.html'},'Política de privacidade'))),
    el('button',{class:'btn',type:'submit'},novo?'Guardar perfil':'Guardar alterações'),
    !novo&&el('button',{class:'btn ghost',type:'button',style:'margin-left:10px',onclick:()=>painel()},'Cancelar'));
  f.jt.value=p.notas||'';
  const av=f.querySelector('#jvaviso');f.jv.addEventListener('change',()=>{av.hidden=f.jv.checked});
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button[type=submit]'),async()=>{
    if(f.jn.value.trim().length<2)return toast('Escreve o teu nome.');
    if(novo&&!f.jk.checked){f.jk.focus();return toast('Para criar o perfil, tens de aceitar o tratamento dos dados (caixa obrigatória).')}
    if(!f.querySelector('input[name=jloc]:checked'))return toast('Diz-nos o que procuras: orientação com local de estágio, só orientação, ou tanto faz.');
    const em=f.je.value.trim();if(em&&!/^\S+@\S+\.\S+$/.test(em))return toast('Confirma o e-mail de contacto ou deixa-o em branco.');
    const r=await api('junior','POST',{acao:'guardar',nome:f.jn.value,cidade:f.jc.value,onde:f.jo.value,formacao:f.jf.value,interesses:f.ji.value,notas:f.jt.value,email_contacto:em,
      zonas:[...zs.querySelectorAll('input:checked')].map(i=>i.value),visivel:f.jv.checked,local:(f.querySelector('input[name=jloc]:checked')||{}).value||null,consentimento:novo?f.jk.checked:true});
    if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');
    dados=r.d;toast('Guardado.');novo?planos():painel()})});
  const conteudo=[el('h1',{},novo?'Cria o teu perfil':'Editar perfil'),el('p',{class:'sub'},'É isto que os orientadores veem. Podes mudar tudo depois.'),el('div',{class:'panel'},f)];
  if(novo){$('#sair').hidden=false;set(el('div',{class:'onboard'},...conteudo))}else{aba='perfil';shell(...conteudo)}
}


/* ---------- CV (avaliação escrita no Premium; versão melhorada no Plus) ---------- */
const pago=p=>!!p&&(p.plano==='premium'||p.plano==='plus');
function lerPdf(f){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no(new Error('ler'));r.readAsDataURL(f)})}
async function cvAba(){
  aba='cv';const p=dados&&dados.perfil;
  const pP=euros(dados.preco||500),pX=euros(dados.precoPlus||1200),dif=euros(Math.max(100,(dados.precoPlus||1200)-(dados.preco||500)));
  if(!pago(p)){
    return shell(el('h1',{},'O teu CV'),el('div',{class:'panel'},
      el('h2',{style:'margin-top:0'},'Faz parte dos planos pagos'),
      el('p',{},'Com o Premium, envias o teu CV em PDF e recebes uma avaliação escrita, com comentários concretos para o melhorares.'),
      dados.plusAtivo?el('p',{},'Com o Plus, recebes também uma versão melhorada do teu CV.'):null,
      el('p',{class:'hint'},'Feedback de uma psicóloga em formação, não é consultoria de carreira. Pagamento único, 12 meses, sem renovação automática.'),
      el('div',{class:'actions'},
        el('button',{class:'btn',type:'button',onclick:e=>pagar(e.currentTarget,'premium')},'Passar a Premium por '+pP),
        dados.plusAtivo?el('button',{class:'btn ghost',type:'button',onclick:e=>pagar(e.currentTarget,'plus')},'Passar a Plus por '+pX):null,
        el('button',{class:'linkbtn',type:'button',onclick:()=>ir('plano')},'Ver os planos'))));
  }
  shell(el('h1',{},'O teu CV'),el('p',{class:'sub'},'A carregar…'));
  const r=await api('cv','GET');
  const lista=r.ok&&Array.isArray(r.d.pedidos)?r.d.pedidos:[];
  const plus=p.plano==='plus';
  const pendente=lista.some(x=>x.estado==='pendente');
  const usou=t=>lista.some(x=>x.tipo===t);
  const tipos=[['avaliacao','Avaliação escrita do CV']].concat(plus?[['melhoria','Avaliação e versão melhorada']]:[]).filter(([k])=>!usou(k));
  const corpo=[el('h1',{},'O teu CV'),el('p',{class:'sub'},plus?'Recebes uma avaliação escrita e uma versão melhorada do teu CV.':'Recebes uma avaliação escrita, com comentários concretos para melhorares o CV.')];
  if(!pendente&&tipos.length){
    const f=el('form',{novalidate:true},
      tipos.length>1?el('label',{for:'cvt'},'O que queres receber'):null,
      tipos.length>1?el('select',{id:'cvt'},...tipos.map(([k,t])=>el('option',{value:k},t))):null,
      el('label',{for:'cvf'},'O teu CV (PDF, até 2 MB)'),el('input',{id:'cvf',type:'file',accept:'application/pdf,.pdf'}),
      el('label',{for:'cvn'},'Queres que repare em algo? (opcional)'),el('textarea',{id:'cvn',rows:'3',maxlength:'600',placeholder:'Ex.: vou candidatar-me a vagas em psicologia clínica com crianças'}),
      el('label',{class:'check'},el('input',{id:'cvk',type:'checkbox',required:true,'aria-required':'true'}),el('span',{},'(Obrigatório) Aceito que a pessoa que gere o Rumo Júnior leia o meu CV para o avaliar. O ficheiro fica privado, é apagado 30 dias depois da resposta e posso apagá-lo antes, aqui.')),
      el('button',{class:'btn',type:'submit'},'Enviar CV'));
    f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button[type=submit]'),async()=>{
      const fi=f.cvf.files[0];
      if(!fi)return toast('Escolhe o ficheiro do teu CV, em PDF.');
      if(!/\.pdf$/i.test(fi.name)&&fi.type!=='application/pdf')return toast('O CV tem de ser um ficheiro PDF.');
      if(fi.size>1900000)return toast('O ficheiro é grande demais. Usa um PDF com menos de 2 MB.');
      if(!f.cvk.checked){f.cvk.focus();return toast('Para enviar, tens de aceitar a caixa obrigatória.')}
      let dadosPdf;try{dadosPdf=await lerPdf(fi)}catch(_){return toast('Não foi possível ler o ficheiro. Tenta outro PDF.')}
      const x=await api('cv','POST',{acao:'enviar',tipo:f.cvt?f.cvt.value:tipos[0][0],nota:f.cvn.value,dados:dadosPdf});
      if(!x.ok)return toast(x.d.erro||'Não foi possível enviar o CV.');
      toast('CV enviado. Vais receber um e-mail quando a avaliação estiver pronta.');cvAba()})});
    corpo.push(el('div',{class:'panel'},f));
  }else if(pendente){
    corpo.push(el('p',{class:'notice',role:'status'},'O teu CV está por avaliar. Recebes um e-mail quando estiver pronto.'));
  }
  lista.forEach(x=>{
    const nome=x.tipo==='melhoria'?'Avaliação e versão melhorada':'Avaliação escrita';
    const quando=new Date(x.criado_em).toLocaleDateString('pt-PT');
    const c=el('div',{class:'panel',style:'margin-top:14px'},el('h2',{style:'font-size:1.05rem;margin:0 0 4px'},nome),
      el('p',{class:'hint',style:'margin:0 0 10px'},'Enviado a '+quando+' · '+(x.apagado?'CV apagado':x.estado==='pendente'?'Por avaliar':'Respondido')));
    if(x.avaliacao)c.append(el('p',{style:'white-space:pre-wrap;margin:0 0 12px'},x.avaliacao));
    if(x.tem_resposta&&!x.apagado)c.append(el('button',{class:'btn',type:'button',style:'margin-right:10px',onclick:ev=>once(ev.currentTarget,async()=>{const v=await api('cv','POST',{acao:'ver_resposta',id:x.id});if(!v.ok||!v.d.url)return toast(v.d.erro||'Não foi possível abrir o ficheiro.');window.open(v.d.url,'_blank','noopener')})},'Abrir a versão melhorada'));
    if(!x.apagado)c.append(el('button',{class:'btn ghost',type:'button',onclick:ev=>{const b=ev.currentTarget;if(b.dataset.sim!=='1'){b.dataset.sim='1';b.textContent='Confirmar: apagar o CV';return}
      once(b,async()=>{const v=await api('cv','POST',{acao:'apagar',id:x.id});if(!v.ok)return toast(v.d.erro||'Não foi possível apagar.');toast('CV apagado.');cvAba()})}},'Apagar o meu CV'));
    corpo.push(c);
  });
  if(!r.ok)corpo.push(el('p',{class:'notice',role:'alert'},r.d.erro||'Não foi possível carregar os teus pedidos.'));
  if(p.plano==='premium'&&dados.plusAtivo)corpo.push(el('div',{class:'panel',style:'margin-top:16px'},el('h2',{style:'margin-top:0;font-size:1.05rem'},'Queres também a versão melhorada do CV?'),
    el('p',{},'Faz parte do plano Plus. Se atualizares, recebes a versão melhorada do teu CV, além de radar de vagas e painel de candidaturas. Como já tens o Premium, pagas só a diferença: '+dif+'.'),
    el('button',{class:'btn',type:'button',onclick:e=>pagar(e.currentTarget,'plus')},'Passar a Plus por '+dif)));
  shell(...corpo);
}

/* ---------- Radar e candidaturas (Plus) ---------- */
function soPlus(titulo,texto){return shell(el('h1',{},titulo),el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'Faz parte do Plus'),el('p',{},texto),el('button',{class:'btn',type:'button',onclick:()=>ir('plano')},'Ver plano Plus')))}
function radarAba(){
  aba='radar';const p=dados.perfil;
  if(p.plano!=='plus')return soPlus('Radar de vagas','Diz-nos a zona e a área que procuras e avisamos-te por e-mail quando abrir vaga em qualquer orientador que corresponda, mesmo que não o tenhas guardado nos favoritos.');
  const rd=dados.radar||{};
  const zs=el('div',{class:'filters',role:'group','aria-label':'Zonas do radar'},...ZONAS.map(([k,l])=>el('label',{class:'check',style:'margin:0'},el('input',{type:'checkbox',value:k,checked:(rd.zonas||[]).includes(k)}),el('span',{},l))));
  const f=el('form',{novalidate:true},el('p',{style:'font-weight:600;margin:0 0 6px'},'Zonas'),zs,
    el('p',{class:'hint',style:'margin:6px 0 12px'},'Sem nenhuma zona escolhida, avisamos para o país todo.'),
    el('label',{for:'ra'},'Área (opcional)'),el('input',{id:'ra',type:'text',maxlength:'80',placeholder:'Ex.: clínica',value:rd.area||''}),
    el('label',{class:'check'},el('input',{id:'ral',type:'checkbox',checked:p.alertas!==false,onchange:e=>once(e.target,async()=>{const r=await api('junior','POST',{acao:'alertas',sim:e.target.checked});if(r.ok){dados=r.d;toast(e.target.checked?'Alertas ligados.':'Alertas desligados.')}else toast(r.d.erro||'Não foi possível guardar.')})}),el('span',{},'Receber alertas de vaga por e-mail')),
    el('button',{class:'btn',type:'submit'},'Guardar radar'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button[type=submit]'),async()=>{
    const r=await api('junior','POST',{acao:'radar',zonas:[...zs.querySelectorAll('input:checked')].map(i=>i.value),area:f.ra.value});
    if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');dados=r.d;toast('Radar guardado.');radarAba()})});
  shell(el('h1',{},'Radar de vagas'),el('p',{class:'sub'},'Avisamos-te por e-mail quando abrir vaga num orientador da tua zona e área.'),el('div',{class:'panel'},f));
}
const ETAPAS=[['a_contactar','A contactar'],['enviado','Pedido enviado'],['aguardar','À espera de resposta'],['respondeu','Respondeu'],['entrevista','Entrevista'],['recusado','Recusado'],['aceite','Aceite']];
function candidaturasAba(){
  aba='candidaturas';const p=dados.perfil;
  if(p.plano!=='plus')return soPlus('Candidaturas','Acompanha cada orientador que contactas: em que etapa está e a data para voltares a insistir.');
  const cs=dados.candidaturas||[],hoje=new Date().toISOString().slice(0,10);
  const sel=el('select',{id:'cd-sel','aria-label':'Escolher orientador'},el('option',{value:''},'A carregar…'));
  const add=el('button',{class:'btn',type:'button'},'Acrescentar');
  carregarOrientadores().then(o=>{const ja=new Set(cs.map(c=>c.orientador));sel.replaceChildren(el('option',{value:''},'Escolhe um/a orientador/a…'),...o.filter(x=>!ja.has(x.id)).map(x=>el('option',{value:x.id},x.nome+(x.cidade?' ('+x.cidade+')':'')+(x.aberto?' · com vaga':''))))});
  add.addEventListener('click',()=>once(add,async()=>{if(!sel.value)return toast('Escolhe primeiro um/a orientador/a.');const r=await api('junior','POST',{acao:'candidatura',orientador:sel.value,etapa:'a_contactar'});if(r.ok){dados=r.d;candidaturasAba()}else toast(r.d.erro||'Não foi possível guardar.')}));
  const cartao=c=>{
    const e=el('select',{'aria-label':'Etapa'},...ETAPAS.map(([k,t])=>el('option',{value:k,selected:k===c.etapa},t)));
    const d=el('input',{type:'date','aria-label':'Data para insistir',value:c.insistir_em||''});
    const n=el('input',{type:'text',maxlength:'300','aria-label':'Nota',placeholder:'Nota (opcional)',value:c.nota||''});
    const gr=el('button',{class:'btn ghost',type:'button'},'Guardar');
    gr.addEventListener('click',()=>once(gr,async()=>{const r=await api('junior','POST',{acao:'candidatura',orientador:c.orientador,etapa:e.value,nota:n.value,insistir_em:d.value});if(r.ok){dados=r.d;toast('Guardado.');candidaturasAba()}else toast(r.d.erro||'Não foi possível guardar.')}));
    const rm=el('button',{class:'linkbtn',type:'button',onclick:ev=>once(ev.currentTarget,async()=>{const r=await api('junior','POST',{acao:'candidatura_remover',orientador:c.orientador});if(r.ok){dados=r.d;candidaturasAba()}else toast(r.d.erro||'Não foi possível remover.')})},'Remover');
    const insistir=c.insistir_em&&c.insistir_em<=hoje&&!['aceite','recusado'].includes(c.etapa);
    return el('div',{class:'panel',style:'margin-top:12px'},el('div',{class:'row',style:'justify-content:space-between'},el('span',{},el('b',{},c.nome),c.cidade?' · '+c.cidade:''),el('span',{class:'tg'+(c.aberto?' ok':'')},c.aberto?'Com vaga':'Sem vaga')),
      insistir?el('p',{class:'notice',role:'status',style:'margin:10px 0'},'Já podes insistir com este orientador.'):null,
      el('div',{class:'row',style:'margin-top:10px'},e,d),el('div',{style:'margin-top:8px'},n),el('div',{class:'row',style:'margin-top:10px'},gr,rm));
  };
  shell(el('h1',{},'Candidaturas'),el('p',{class:'sub'},'Etapa de cada contacto e a data para voltares a insistir.'),
    el('div',{class:'panel'},el('div',{class:'row'},sel,add)),
    ...(cs.length?cs.map(cartao):[el('p',{class:'hint',style:'margin-top:12px'},'Ainda não acompanhas nenhum orientador. Escolhe um acima para começar.')]));
}

/* ---------- Plano ---------- */
const euros=c=>(c/100).toLocaleString('pt-PT',{minimumFractionDigits:c%100?2:0})+' €';
function barra(){
  const p=dados.perfil,prem=pago(p);
  return el('div',{class:'planobar',role:'status'},
    el('span',{class:'tg'+(prem?' ok':'')},prem?(p.plano==='plus'?'Conta Plus':'Conta Premium'):'Conta grátis'),
    el('span',{class:'hint',style:'margin:0'},prem?'Contactas até '+p.limite+' orientadores.':'Falaste com '+p.contactados+' de '+p.limite+' orientadores.'),
    null);
}
function linha(ok,t){return el('li',{class:ok?'sim':'nao'},el('span',{class:'ic','aria-hidden':'true'},ok?'✓':'✕'),el('span',{},t),el('span',{class:'sr'},ok?' (incluído)':' (não incluído)'))}
async function pagar(btn,plano){
  await once(btn,async()=>{const r=await api('junior','POST',{acao:'checkout',plano:plano||'premium'});if(r.ok&&r.d.url)location.href=r.d.url;else toast(r.d.erro||'Não foi possível abrir o pagamento.')});
}
function planos(){
  aba='plano';
  const p=dados.perfil,prem=pago(p),eplus=p.plano==='plus',preco=euros(dados.preco||500);
  const gratis=el('section',{class:'plano'},el('h2',{},'Grátis'),el('p',{class:'preco'},'0 €'),
    el('ul',{class:'feat'},linha(true,'Perfil visível a orientadores'),linha(true,'Falar com até 2 orientadores'),linha(true,'Chat com cada orientador'),linha(false,'Falar com até 10 orientadores'),linha(false,'Alertas de vaga por e-mail'),linha(false,'Guardar favoritos'),linha(false,'Avaliação escrita do teu CV')),
    el('button',{class:'btn ghost',type:'button',onclick:()=>painel()},prem?'Voltar':'Continuar com o plano grátis'));
  const premium=el('section',{class:'plano destaque'},el('h2',{},'Premium'),
    el('p',{class:'preco'},el('small',{},'Apenas '),el('b',{},preco),el('small',{},' únicos')),
    el('p',{class:'hint',style:'margin:-6px 0 12px'},'Um só pagamento, 12 meses, sem renovação automática. Pagamento não reembolsável.'),
    el('ul',{class:'feat'},linha(true,'Tudo do plano grátis'),linha(true,'Falar com até 10 orientadores'),linha(true,'Alertas de vaga por e-mail'),linha(true,'Guardar favoritos'),linha(true,'Avaliação escrita do teu CV')),
    prem?el('p',{class:'notice'},eplus?'Tens o Plus, que inclui o Premium.':'Já tens o Premium.'):el('button',{class:'btn',type:'button',onclick:e=>pagar(e.currentTarget,'premium')},'Passar a Premium por '+preco+' únicos'));
  const precoPlus=euros(dados.precoPlus||1200),difPlus=euros(Math.max(100,(dados.precoPlus||1200)-(dados.preco||500)));
  const plus=dados.plusAtivo?el('section',{class:'plano'},el('h2',{},'Plus'),
    el('p',{class:'preco'},el('small',{},'Apenas '),el('b',{},precoPlus),el('small',{},' únicos')),
    el('p',{class:'hint',style:'margin:-6px 0 12px'},'Um só pagamento, 12 meses, sem renovação automática. Pagamento não reembolsável.'+(p.plano==='premium'?' Como já tens o Premium, pagas só a diferença: '+difPlus+'.':'')),
    el('ul',{class:'feat'},linha(true,'Tudo do Premium'),linha(true,'Radar de vagas: aviso quando abre vaga na tua zona e área'),linha(true,'Painel de candidaturas, com a data para insistir'),linha(true,'Avaliação escrita do CV e versão melhorada')),
    eplus?el('p',{class:'notice'},'Já tens o Plus.'):el('button',{class:'btn',type:'button',onclick:e=>pagar(e.currentTarget,'plus')},p.plano==='premium'?'Passar a Plus por '+difPlus:'Passar a Plus por '+precoPlus+' únicos')):null;
  shell(el('h1',{},'Escolhe o teu plano'),el('p',{class:'sub'},'Podes começar grátis e passar a um plano pago quando quiseres.'),el('div',{class:'planos'},gratis,premium,plus));
}


/* ---------- Os meus pagamentos (só aparece quando há algum) ---------- */
const eur=v=>v.toLocaleString('pt-PT',{style:'currency',currency:'EUR'});
const estadoPag=p=>p.estado==='reembolsado'?'Reembolsado':p.reembolsado>0?'Reembolsado em parte ('+eur(p.reembolsado)+')':'Pago';
async function verRecibo(btn,id){
  const w=window.open('','_blank');
  await once(btn,async()=>{
    const r=await api('pagamentos-orientacao?recibo='+encodeURIComponent(id));
    if(r.ok&&/^https:\/\/[a-z]+\.stripe\.com\//.test(r.d.url||'')){if(w){w.opener=null;w.location.replace(r.d.url)}else location.assign(r.d.url)}
    else{if(w)w.close();toast(r.d.erro||'Não foi possível abrir o recibo.')}
  });
}
async function meusPagamentos(caixa){
  const r=await api('pagamentos-orientacao?historico=junior');
  const l=r.ok&&r.d.pagamentos;if(!l||!l.length)return;
  caixa.append(el('div',{class:'panel',style:'margin-top:16px'},el('h2',{style:'margin-top:0'},'Os meus pagamentos'),
    el('ul',{class:'convs'},...l.map(p=>el('li',{},el('span',{},el('b',{},p.com),' · '+new Date(p.data).toLocaleDateString('pt-PT')+' · '+eur(p.valor)),
      el('span',{class:'row'},el('span',{class:'tg'+(p.estado==='pago'?' ok':'')},estadoPag(p)),
        el('button',{class:'linkbtn',type:'button',onclick:e=>verRecibo(e.currentTarget,p.id)},'Ver recibo'))))),
    el('p',{class:'hint'},'O recibo da Stripe comprova o pagamento. Não substitui a fatura, que é passada pelo/a orientador/a.')));
}

/* ---------- Painel ---------- */
const ESTADOS=[['procura','À procura','Ainda estás a ver orientadores.'],['conversa','Em conversa','Já falaste com um/a orientador/a.'],['encontrou','Já com orientador','Combinaste com um/a orientador/a.']];
function painel(){
  aba='resumo';
  const p=dados.perfil;
  const mudar=async(btn,k)=>{if(k===p.estado)return;await once(btn,async()=>{const r=await api('junior','POST',{acao:'estado',estado:k});if(r.ok){dados=r.d;toast(k==='encontrou'?'Estado guardado. O teu perfil deixou de aparecer na lista dos orientadores.':'Estado guardado.');painel()}else toast(r.d.erro||'Não foi possível guardar o estado.')})};
  const passos=el('div',{class:'passos',role:'group','aria-label':'Estado da procura'},...ESTADOS.map(([k,t,d])=>el('button',{type:'button',class:'passo'+(k===p.estado?' on':''),'aria-pressed':String(k===p.estado),onclick:e=>mudar(e.currentTarget,k)},el('b',{},t),el('small',{},d))));
  const acoes=[el('button',{class:'btn ghost',type:'button',onclick:()=>ir('perfil')},'Editar perfil')];
  if(p.estado==='encontrou')acoes.unshift(el('button',{class:'btn',type:'button',onclick:e=>once(e.currentTarget,async()=>{const r=await api('junior','POST',{acao:'voltar'});if(r.ok){dados=r.d;painel()}else toast(r.d.erro||'Não foi possível guardar.')})},'Voltar a procurar'));
  else acoes.unshift(el('a',{class:'btn',href:'index.html#lista'},'Ver orientadores'));
  const pags=el('div',{});meusPagamentos(pags);
  shell(el('h1',{},'Olá, '+p.nome.split(/\s+/)[0]),
    p.estado==='encontrou'&&p.orientador&&el('p',{class:'notice',role:'status'},'Já estás com '+p.orientador+'. O teu perfil deixou de aparecer na lista dos orientadores.'),
    p.pagamento_pendente&&el('div',{class:'notice',role:'status'},el('b',{},'Pagamento pendente: '),'obrigada por aderires ao Premium. As funcionalidades Premium ficam disponíveis assim que pagares; a tua conta continua ativa entretanto. ',el('button',{class:'btn',type:'button',style:'margin-top:8px',onclick:e=>pagar(e.currentTarget)},'Pagar Premium por '+euros(dados.preco||300))),
    !p.local&&el('div',{class:'notice',role:'status'},el('b',{},'Tarefa pendente: '),'diz-nos se procuras orientação com local de estágio, só orientação, ou tanto faz. ',el('button',{class:'btn',type:'button',style:'margin-top:8px',onclick:()=>ir('perfil')},'Responder')),
    el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'O teu estado'),passos,el('div',{class:'actions',style:'margin-top:14px'},...acoes)),
    pags,
    el('p',{class:'hint'},p.visivel?'O teu perfil está visível para orientadores registados.':'O teu perfil está escondido dos orientadores.'));
}
function conversas(){
  aba='conversas';
  const cs=dados.conversas||[];
  const lista=cs.length?el('ul',{class:'convs'},...cs.map(c=>el('li',{},el('a',{href:'conversa.html#'+c.token},'Conversa com '+c.orientador),
    el('span',{class:'tg'+(c.acordo?' ok':'')},c.acordo?'Acordo fechado':c.aceite_junior?'À espera do/a orientador/a':c.aceite_orientador?'O/A orientador/a aceitou':'Em conversa')))):el('p',{class:'hint'},'Ainda não falaste com nenhum/a orientador/a. ',el('a',{href:'index.html#lista'},'Ver orientadores'));
  shell(el('h1',{},'Conversas'),el('div',{class:'panel'},lista));
}
let todos=null;
async function carregarOrientadores(){
  if(todos)return todos;
  try{const C=window.CEDULA;const r=await fetch(C.url+'/rest/v1/orientadores?select=id,nome,cidade,aberto&order=nome',{headers:{apikey:C.key,Authorization:'Bearer '+C.key}});todos=r.ok?await r.json():[]}catch(_){todos=[]}
  return todos;
}
function favoritos(){
  aba='favoritos';
  const p=dados.perfil,prem=pago(p),fs=dados.favoritos||[];
  if(!prem){
    return shell(el('h1',{},'Favoritos'),el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'Faz parte do Premium'),
      el('p',{},'Guarda os orientadores que te interessam e recebe um e-mail quando um deles abrir uma vaga.'),
      el('button',{class:'btn',type:'button',onclick:planos},'Ver plano Premium')));
  }
  const sel=el('select',{id:'fav-sel','aria-label':'Escolher orientador'},el('option',{value:''},'A carregar…'));
  const add=el('button',{class:'btn',type:'button'},'Guardar');
  carregarOrientadores().then(o=>{const ja=new Set(fs.map(f=>f.id));sel.replaceChildren(el('option',{value:''},'Escolhe um/a orientador/a…'),...o.filter(x=>!ja.has(x.id)).map(x=>el('option',{value:x.id},x.nome+(x.cidade?' ('+x.cidade+')':'')+(x.aberto?' · com vaga':''))))});
  add.addEventListener('click',()=>once(add,async()=>{if(!sel.value)return toast('Escolhe primeiro um/a orientador/a.');const r=await api('junior','POST',{acao:'favorito',orientador:sel.value});if(r.ok){dados=r.d;favoritos()}else toast(r.d.erro||'Não foi possível guardar.')}));
  const lista=fs.length?el('ul',{class:'convs'},...fs.map(f=>el('li',{},el('span',{},el('b',{},f.nome),f.cidade?' · '+f.cidade:''),
    el('span',{class:'row'},el('span',{class:'tg'+(f.aberto?' ok':'')},f.aberto?'Com vaga':'Sem vaga'),
      el('button',{class:'linkbtn',type:'button',onclick:e=>once(e.currentTarget,async()=>{const r=await api('junior','POST',{acao:'favorito',orientador:f.id});if(r.ok){dados=r.d;favoritos()}else toast(r.d.erro||'Não foi possível guardar.')})},'Remover'))))):el('p',{class:'hint'},'Ainda não tens favoritos.');
  const al=el('label',{class:'check'},el('input',{type:'checkbox',checked:p.alertas!==false,onchange:e=>once(e.target,async()=>{const r=await api('junior','POST',{acao:'alertas',sim:e.target.checked});if(r.ok){dados=r.d;toast(e.target.checked?'Alertas ligados.':'Alertas desligados.')}else toast(r.d.erro||'Não foi possível guardar.')})}),el('span',{},'Avisar-me por e-mail quando um favorito abrir uma vaga'));
  shell(el('h1',{},'Favoritos'),el('div',{class:'panel'},el('div',{class:'row'},sel,add),el('div',{style:'margin-top:14px'},al)),el('div',{class:'panel'},lista));
}
function definicoes(){
  aba='definicoes';
  shell(el('h1',{},'Definições'),
    el('div',{class:'panel'},el('h3',{style:'margin:0 0 8px'},'Os teus dados'),el('p',{},'Guardamos só o necessário: o e-mail de acesso, o perfil que preencheste, o estado da procura, as conversas e o plano. Ficam enquanto a conta existir. Podes apagá-los quando quiseres.'),
      el('p',{style:'margin:0'},el('a',{href:'privacidade.html'},'Política de privacidade'),' · ',el('a',{href:'termos.html'},'Termos de utilização'))),
    el('div',{class:'panel',style:'margin-top:16px'},el('h3',{style:'margin:0 0 8px'},'Apagar o meu perfil'),el('p',{},'O perfil deixa de existir e sai da lista dos orientadores. Não dá para desfazer.'),
      el('button',{class:'btn ghost',type:'button',onclick:apagar},'Apagar o meu perfil')))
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
  if(querPlano){querPlano=false;planos()}else if(querCv){querCv=false;cvAba()}else painel();
  if(querPagar&&!pago(dados.perfil)){
    querPagar=false;toast('A abrir o pagamento…');
    const c=await api('junior','POST',{acao:'checkout'});
    if(c.ok&&c.d.url)location.href=c.d.url;else toast(c.d.erro||'Não foi possível abrir o pagamento.');
  }
}
(function(){
  const h=new URLSearchParams(location.hash.replace(/^#/,''));
  const tipo=h.get('type'),token=h.get('access_token'),err=h.get('error_description');
  if(location.hash)history.replaceState(null,'',location.pathname);
  if(tipo==='recovery'&&token){recToken=token;return novaPassword()}
  if(err)return entrar('A ligação expirou ou já foi usada. Pede uma nova.');
  if(new URLSearchParams(location.search).get('plano')==='1'){querPlano=true;history.replaceState(null,'',location.pathname)}
  if(new URLSearchParams(location.search).get('cv')==='1'){querCv=true;history.replaceState(null,'',location.pathname)}
  if(new URLSearchParams(location.search).get('pagar')==='1'){querPagar=true;history.replaceState(null,'',location.pathname)}
  const q=new URLSearchParams(location.search).get('premium');
  if(q){history.replaceState(null,'',location.pathname);if(q==='ok')setTimeout(()=>toast('Pagamento recebido. O Premium fica ativo em poucos segundos.'),600);else setTimeout(()=>toast('Pagamento cancelado. Não foi cobrado nada.'),600)}
  if(tipo==='signup'||tipo==='email'||tipo==='magiclink')return entrar('E-mail confirmado. Já podes entrar.');
  carregar();
})();
})();
