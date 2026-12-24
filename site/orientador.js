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
async function sair(){await api('logout','POST',{});perfil=null;icones(false);entrar()}
$('#perfilbtn').addEventListener('click',e=>{if(perfil)menuPerfil(e.currentTarget)});
function icones(on){['#msgbtn','#notbtn','#perfilbtn'].forEach(i=>{$(i).hidden=!on});if(on)badges()}
function notificacoes(){
  const n=[],pend=precisamAtencao();
  if(pend)n.push({t:pend===1?'Tens 1 pedido por responder.':'Tens '+pend+' pedidos por responder.',b:'Ver pedidos',f:()=>abrirMensagens()});
  if(perfil&&perfil.aberto==null)n.push({t:'Ainda não indicaste se tens vaga. Neste momento a tua ficha aparece como “A confirmar”.',b:'Atualizar estado',f:()=>{tab='estado';vista()}});
  return n;
}
// Pedidos novos, ou conversas que chegaram ao limite e esperam a tua decisão sobre o e-mail.
const precisamAtencao=()=>pedidos.filter(p=>p.estado==='pendente'||(p.estado==='aceite'&&p.contacto_pedido&&p.email_partilhado==null)).length;
async function recarregarPedidos(){const a=await api('pedidos');if(a.ok)pedidos=a.d.pedidos}
function abrirConversa(p,depois){
  const chat=window.RJChat.montar({modo:'orientador',aviso:toast,
    carregar:()=>api('pedidos?id='+p.id),enviar:t=>api('pedidos','POST',{id:p.id,texto:t}),partilhar:v=>api('pedidos','POST',{id:p.id,partilhar:v}),aceitar:()=>api('pedidos','POST',{id:p.id,aceitar:true})});
  const d=el('dialog',{'aria-labelledby':'dcv',style:'max-width:560px'},el('h2',{id:'dcv',style:'margin-top:0'},'Conversa com '+p.nome_junior),chat.raiz,
    el('div',{class:'actions',style:'margin-top:12px'},el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Fechar')));
  document.body.append(d);d.showModal();
  d.addEventListener('close',async()=>{chat.destruir();d.remove();await recarregarPedidos();badges();if(depois)depois()});
  chat.atualizar();
}
function badges(){
  const pend=precisamAtencao(),nn=notificacoes().length;
  const set1=(id,n)=>{const d=$(id+' .dot');d.hidden=!n;d.textContent=String(n)};
  set1('#msgbtn',pend);set1('#notbtn',nn);
}
function abrirMensagens(){
  if(!perfil)return;
  const old=document.getElementById('dmsg');if(old)old.remove();
  const d=el('dialog',{id:'dmsg','aria-label':'Mensagens'},painelPedidos(()=>{d.close();vista();abrirMensagens()}),
    el('div',{class:'actions',style:'margin-top:16px'},el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Fechar')));
  document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());
}
$('#msgbtn').addEventListener('click',abrirMensagens);
$('#notbtn').addEventListener('click',()=>{
  if(!perfil)return;
  const n=notificacoes();
  const d=el('dialog',{'aria-labelledby':'dnt'},el('h2',{id:'dnt',style:'margin-top:0'},'Notificações'),
    ...(n.length?n.map(x=>el('div',{style:'padding:12px 0;border-top:1px solid var(--line)'},el('p',{style:'margin:0 0 8px'},x.t),el('button',{class:'btn',type:'button',style:'min-height:40px',onclick:()=>{d.close();x.f()}},x.b))):[el('p',{class:'hint'},'Sem notificações novas.')]),
    el('div',{class:'actions',style:'margin-top:16px'},el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Fechar')));
  document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());
});
const AREAS_SUG=['Psicologia Clínica e da Saúde','Psicoterapia','Psicologia Educacional','Psicologia do Trabalho e das Organizações','Psicologia Social e Comunitária','Psicologia Forense','Neuropsicologia','Psicologia do Desenvolvimento','Psicologia do Desporto','Psicologia da Família e Casal'];
// Várias áreas: escolhe das sugestões ou escreve a tua. Guarda-se como texto separado por "; ".
function seletorAreas(atual){
  const sel=[];
  const norm=t=>t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  String(atual||'').split(';').map(t=>t.trim()).filter(t=>t&&t!=='A confirmar').forEach(t=>sel.push(t));
  const chosen=el('div',{style:'display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px'});
  const campo=el('input',{type:'text',id:'fa',maxlength:'80',autocomplete:'off',placeholder:'Escolhe ou escreve a tua área',style:'margin-bottom:0'});
  const lista=el('div',{role:'listbox','aria-label':'Sugestões de áreas'});
  const caixa=caixaCombo(campo,lista);
  const juntar=t=>{t=t.trim();if(t&&!sel.some(x=>norm(x)===norm(t)))sel.push(t);campo.value='';pintar();caixa.fechar()};
  const item=(txt,cor,f)=>{const b=el('button',{type:'button',role:'option',class:'cbi',style:cor?'color:'+cor+';font-weight:600':''},txt);b.addEventListener('click',f);return b};
  function pintar(){
    chosen.replaceChildren(...sel.map(n=>{const c=el('button',{type:'button',class:'chip','aria-pressed':'true','aria-label':'Remover '+n},n+' ×');c.addEventListener('click',()=>{sel.splice(sel.indexOf(n),1);pintar()});return c}));
    const q=norm(campo.value.trim());
    const itens=AREAS_SUG.filter(a=>!sel.some(x=>norm(x)===norm(a))&&(!q||norm(a).includes(q))).map(a=>item(a,'',()=>juntar(a)));
    const livre=campo.value.trim();
    if(livre&&!AREAS_SUG.some(a=>norm(a)===q))itens.push(item('Adicionar “'+livre+'”','var(--cta)',()=>juntar(livre)));
    if(!itens.length)itens.push(el('p',{class:'hint',style:'padding:10px 14px;margin:0'},'Já escolheste todas as sugestões. Escreve outra área.'));
    lista.replaceChildren(...itens);
  }
  campo.addEventListener('input',pintar);
  campo.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(campo.value.trim())juntar(campo.value)}});
  pintar();
  return {valor:()=>{if(campo.value.trim())juntar(campo.value);return sel.join('; ')},nodes:()=>[el('label',{for:'fa'},'Áreas (podes juntar várias)'),chosen,caixa,el('div',{style:'height:14px'})]};
}
const LOCAL_OPC=[['sim','Sim, posso acolher o/a júnior no meu local de trabalho'],['combinar','Depende: combino com cada júnior'],['nao','Não, só ofereço orientação']];
function controloLocal(atual,nome){
  let v=atual||null;nome=nome||'loc';
  const g=el('fieldset',{style:'border:0;padding:0;margin:14px 0 0'},el('legend',{style:'font-weight:600;margin-bottom:6px;padding:0'},'A tua orientação pode incluir estágio no teu local de trabalho? (obrigatório)'),
    ...LOCAL_OPC.map(([k,t])=>el('label',{class:'check',style:'margin:0 0 6px'},el('input',{type:'radio',name:nome,value:k,checked:v===k,onchange:()=>{v=k}}),el('span',{},t))));
  return {nodes:[g],valor:()=>v};
}
function painelLocal(){
  const CL=controloLocal(null,'locp');
  const b=el('button',{class:'btn',type:'button',style:'margin-top:12px'},'Guardar resposta');
  b.addEventListener('click',()=>once(b,async()=>{if(!CL.valor())return toast('Escolhe uma das opções.');if(await guardar({local_estagio:CL.valor()}))vista()}));
  return el('div',{class:'panel',style:'margin-bottom:16px'},el('h2',{style:'margin:0 0 6px'},'Tarefa pendente: responde a esta pergunta'),
    el('p',{class:'hint',style:'margin:0'},'Muitos júniores só procuram orientador depois de terem local de estágio. Diz-lhes se podes acolhê-los no teu local de trabalho. A resposta é obrigatória para abrires vaga e fica visível no teu perfil público.'),...CL.nodes,b);
}
function abrirEditar(){
  const SL=seletorLocais(perfil.cidade);
  const nome=el('input',{type:'text',id:'en',value:perfil.nome||'',maxlength:'80',autocomplete:'name'});
  const SA=seletorAreas(perfil.area);
  const dr={on:perfil.aberto===true,vagas:perfil.vagas>=1?perfil.vagas:1};
  const CV=controloVagas(dr);
  const CL=controloLocal(perfil.local_estagio,'locE');
  const ced=el('input',{type:'text',id:'ec',maxlength:'30',autocomplete:'off',placeholder:perfil.cedula_estado==='enviada'?'Já enviada':'Ex.: 12345'});
  const mostrar=el('input',{type:'checkbox',id:'em'});mostrar.checked=!!perfil.mostrar_email;
  const d=el('dialog',{'aria-labelledby':'dep',style:'max-width:560px;max-height:90vh;overflow:auto'},el('h2',{id:'dep',style:'margin-top:0'},'Editar perfil'),
    el('label',{for:'en'},'Nome'),nome,
    el('p',{style:'margin:14px 0 8px;font-weight:600'},'Onde orientas?'),SL.dbox,
    el('label',{for:'fl',style:'margin-top:14px'},'Localidades'),SL.caixa,SL.chosen,
    ...SA.nodes(),
    el('p',{style:'margin:0 0 8px;font-weight:600'},'Vaga'),CV.sw,CV.num,...CL.nodes,
    ...(perfil.cedula_estado==='verificada'?[el('p',{class:'hint',style:'margin:14px 0 0'},'Cédula profissional: verificada. Obrigada!')]:[
      el('label',{for:'ec',style:'margin-top:14px'},'Número da cédula profissional'),ced,
      el('p',{class:'hint',style:'margin:-6px 0 0'},(perfil.cedula_estado==='enviada'?'Já recebemos o teu número. Só precisas de escrever se quiseres corrigi-lo. ':'Ainda não temos o teu número. ')+'Não fica visível para ninguém. Serve só para confirmarmos a tua inscrição na Ordem dos Psicólogos, e apagamos o número depois de confirmado.')]),
    el('label',{class:'check',style:'margin-top:14px'},mostrar,el('span',{},'Mostrar o meu e-mail no meu perfil público')),
    el('div',{class:'actions',style:'margin-top:16px'},el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Cancelar'),el('button',{class:'btn',type:'button',id:'eg'},'Guardar')));
  document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());SL.lista();
  d.querySelector('#eg').addEventListener('click',e=>once(e.currentTarget,async()=>{
    const n=nome.value.trim();if(n.length<2)return toast('Escreve o teu nome.');
    if(!SL.dsel.size&&!SL.lsel.length)return toast('Escolhe pelo menos um distrito ou localidade.');
    const cidade=[...SL.dsel,...SL.lsel].join(', ');
    if(cidade.length>120)return toast('Demasiadas localidades. Escolhe as principais ou só os distritos.');
    const z=zonasDe(SL.DIST,SL.dsel,SL.lsel);
    const ar=SA.valor();if(ar.length>200)return toast('Demasiadas áreas. Escolhe as principais.');
    if(!CL.valor())return toast('Responde se a tua orientação pode incluir estágio no teu local de trabalho.');
    const cv=ced.value.trim();if(cv&&(cv.length<3||!/\d{3,}/.test(cv)))return toast('Confirma o número da cédula.');
    if(await guardar({...(cv?{cedula:cv}:{}),...(dr.on||perfil.aberto!=null?{aberto:dr.on}:{}),...(dr.on?{vagas:dr.vagas,sem_numero_fixo:false}:{}),nome:n,area:ar,cidade,zonas:z.length?z:(perfil.zonas||[]),mostrar_email:mostrar.checked,...(CL.valor()?{local_estagio:CL.valor()}:{})})){d.close();vista()}}));
}
function abrirDefinicoes(){
  // Rascunho: só se grava em “Guardar alterações”.
  const avisos=el('input',{type:'checkbox',id:'eav'});avisos.checked=perfil.avisos_email===true;
  const mail=el('input',{type:'checkbox',id:'emp'});mail.checked=!!perfil.mostrar_email;
  const gd=el('button',{class:'btn',type:'button'},'Guardar alterações');
  gd.addEventListener('click',()=>once(gd,async()=>{if(await guardar({avisos_email:avisos.checked,mostrar_email:mail.checked})){d.close()}}));
  const pw=el('button',{class:'btn ghost',type:'button'},'Mudar a palavra-passe');
  pw.addEventListener('click',()=>once(pw,async()=>{
    const r=await api('recuperar','POST',{email:perfil.email});
    toast(r.ok?'Enviámos para o teu e-mail uma ligação para escolheres uma nova palavra-passe.':(r.d.erro||'Não foi possível enviar.'))}));
  const sec=(t)=>el('p',{style:'margin:20px 0 8px;font-weight:600'},t);
  const d=el('dialog',{'aria-labelledby':'ddf'},el('h2',{id:'ddf',style:'margin-top:0'},'Definições'),
    sec('Notificações'),
    el('label',{class:'check'},avisos,el('span',{},'Avisar-me por e-mail quando recebo um pedido')),
    sec('Privacidade'),
    el('label',{class:'check'},mail,el('span',{},'Mostrar o meu e-mail no meu perfil público')),
    el('p',{class:'hint',style:'margin:6px 0 0'},'Por defeito o e-mail não aparece. Só os pedidos feitos pelo Rumo Júnior chegam até ti.'),
    sec('Conta'),
    el('p',{class:'hint',style:'margin:0 0 10px'},'E-mail de acesso: '+(perfil.email||'')),pw,
    sec('Ajuda e dados'),
    el('p',{class:'hint',style:'margin:0 0 6px'},'Dúvidas, corrigir dados ou receber uma cópia dos teus dados: ',el('a',{href:'mailto:rumojunior.pt@gmail.com?subject=Rumo%20J%C3%BAnior'},'rumojunior.pt@gmail.com'),'.'),
    el('p',{class:'hint',style:'margin:0 0 6px'},'Para apagar o teu perfil e a tua conta: ',el('a',{href:'mailto:rumojunior.pt@gmail.com?subject=Apagar%20o%20meu%20perfil'},'pede-nos por e-mail'),'. Apagamos tudo.'),
    el('p',{class:'hint',style:'margin:0'},el('a',{href:'privacidade.html'},'Política de privacidade'),' · ',el('a',{href:'termos.html'},'Termos de utilização')),
    el('div',{class:'actions',style:'margin-top:20px'},gd,el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Fechar')));
  document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());
}
function menuPerfil(btn){
  const velho=document.getElementById('rj-menu');if(velho){velho.remove();return}
  const fecha=()=>{m.remove();document.removeEventListener('click',fora,true);document.removeEventListener('keydown',tecla)};
  const fora=e=>{if(!m.contains(e.target)&&!btn.contains(e.target))fecha()};
  const tecla=e=>{if(e.key==='Escape'){fecha();btn.focus()}};
  const it=(t,f,cls)=>el('button',{type:'button',role:'menuitem',class:'mitem'+(cls?' '+cls:''),onclick:()=>{fecha();f()}},t);
  const lk=(t,h)=>el('a',{role:'menuitem',class:'mitem',href:h},t);
  const m=el('div',{id:'rj-menu',class:'menu',role:'menu','aria-label':'O meu perfil'},
    el('div',{class:'mhead'},el('b',{},perfil.nome),el('span',{},perfil.email||'')),
    it('Editar perfil',abrirEditar),it('Ver o meu perfil público',abrirPerfil),lk('Pagamentos de orientação','pagamentos-orientacao.html'),it('Definições',abrirDefinicoes),
    el('hr'),lk('Privacidade','privacidade.html'),lk('Termos de utilização','termos.html'),
    el('hr'),it('Sair',sair,'sair'));
  const rc=btn.getBoundingClientRect();m.style.top=(rc.bottom+8)+'px';m.style.right=Math.max(8,innerWidth-rc.right)+'px';
  document.body.append(m);setTimeout(()=>{document.addEventListener('click',fora,true);document.addEventListener('keydown',tecla)});
  m.querySelector('.mitem').focus();
}
function abrirPerfil(){
  const d=el('dialog',{'aria-labelledby':'dpf'},el('h2',{id:'dpf',style:'margin-top:0'},'O meu perfil'),previewPerfil(),
    el('div',{class:'actions',style:'margin-top:16px'},
      el('button',{class:'btn',type:'button',id:'ed'},'Editar perfil'),
      el('button',{class:'btn ghost',type:'button',id:'df'},'Definições'),
      el('button',{class:'btn ghost',type:'button',id:'fch'},'Fechar'),
      el('button',{class:'btn ghost',type:'button',id:'sr'},'Sair')));
  document.body.append(d);d.showModal();
  d.querySelector('#fch').addEventListener('click',()=>d.close());
  d.querySelector('#ed').addEventListener('click',()=>{d.close();abrirEditar()});
  d.querySelector('#df').addEventListener('click',()=>{d.close();abrirDefinicoes()});
  d.querySelector('#sr').addEventListener('click',e=>once(e.currentTarget,async()=>{d.close();await sair()}));
  d.addEventListener('close',()=>d.remove());
}

/* ---------- Entrar / criar conta / recuperar ---------- */
function entrar(msg){
  icones(false);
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
      el('p',{},'Primeira vez? ',el('button',{class:'linkbtn',type:'button',onclick:registo},'Criar conta')),
      el('p',{class:'hint'},'És psicólogo/a júnior? ',el('a',{href:'junior.html'},'Entra na área do júnior.'))));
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

// Caixa com seta: a lista abre ao clicar na caixa, na seta ou ao escrever, e filtra à medida que se escreve.
function caixaCombo(input,lista){
  const w=el('div',{class:'cb'});
  const seta=el('button',{type:'button',class:'cbarrow','aria-label':'Ver opções','aria-expanded':'false'});
  seta.innerHTML='<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  lista.classList.add('cbl');lista.hidden=true;
  const abre=()=>{lista.hidden=false;seta.setAttribute('aria-expanded','true')};
  const fecha=()=>{lista.hidden=true;seta.setAttribute('aria-expanded','false')};
  input.addEventListener('focus',abre);input.addEventListener('click',abre);input.addEventListener('input',abre);
  seta.addEventListener('click',()=>{lista.hidden?(abre(),input.focus()):fecha()});
  input.addEventListener('keydown',e=>{if(e.key==='Escape')fecha()});
  document.addEventListener('click',e=>{if(!w.isConnected)return;if(!w.contains(e.target))fecha()});
  w.fechar=fecha;w.append(input,seta,lista);return w;
}
function seletorLocais(cidadeAtual){
  const DIST=Object.keys(LOCAIS);
  const dsel=new Set(),lsel=[];
  // Distritos: botões que se ligam/desligam
  const dbox=el('div',{role:'group','aria-label':'Distritos onde orientas',style:'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px'});
  DIST.forEach(d=>{const b=el('button',{type:'button',class:'chip','aria-pressed':'false'},d);
    b.addEventListener('click',()=>{dsel.has(d)?dsel.delete(d):dsel.add(d);b.setAttribute('aria-pressed',String(dsel.has(d)));lista()});dbox.append(b)});
  // Localidades: pesquisa dentro das opções + texto livre
  const busca=el('input',{type:'text',id:'fl',placeholder:'Pesquisa ou escreve a localidade',autocomplete:'off',maxlength:'60',style:'margin-bottom:0'});
  const res=el('div',{role:'listbox','aria-label':'Localidades'});
  const caixa=caixaCombo(busca,res);
  const chosen=el('div',{style:'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px'});
  const norm=t=>t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const pintar=()=>{chosen.replaceChildren(...lsel.map(n=>{const c=el('button',{type:'button',class:'chip','aria-pressed':'true','aria-label':'Remover '+n},n+' ×');c.addEventListener('click',()=>{lsel.splice(lsel.indexOf(n),1);pintar();lista()});return c}))};
  const juntar=n=>{n=n.trim();if(n&&!lsel.some(x=>norm(x)===norm(n))){lsel.push(n);pintar()}busca.value='';lista();caixa.fechar()};
  function lista(){
    const q=norm(busca.value.trim());
    const ds=dsel.size?[...dsel]:DIST;
    const itens=[];ds.forEach(d=>LOCAIS[d].forEach(n=>{if(!lsel.includes(n)&&(!q||norm(n).includes(q)))itens.push([n,d])}));
    const rows=itens.slice(0,60).map(([n,d])=>{const b=el('button',{type:'button',role:'option',style:'display:flex;justify-content:space-between;width:100%;min-height:44px;padding:0 14px;border:0;border-bottom:1px solid var(--line);background:#fff;color:var(--ink);text-align:left;align-items:center'},el('span',{},n),el('span',{class:'meta'},d));b.addEventListener('click',()=>juntar(n));return b});
    const livre=busca.value.trim();
    if(livre&&!itens.some(([n])=>norm(n)===q)){const b=el('button',{type:'button',style:'display:block;width:100%;min-height:44px;padding:0 14px;border:0;background:#fff;color:var(--cta);font-weight:600;text-align:left'},'Adicionar “'+livre+'”');b.addEventListener('click',()=>juntar(livre));rows.push(b)}
    if(!rows.length)rows.push(el('p',{class:'hint',style:'padding:10px 14px;margin:0'},'Sem resultados. Escreve o nome e adiciona.'));
    res.replaceChildren(...rows);
  }
  busca.addEventListener('input',lista);
  busca.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(busca.value.trim())juntar(busca.value)}});
  if(cidadeAtual)String(cidadeAtual).split(',').map(t=>t.trim()).filter(Boolean).forEach(t=>{if(DIST.includes(t))dsel.add(t);else if(!lsel.includes(t))lsel.push(t)});
  pintar();
  [...dbox.children].forEach(b=>b.setAttribute('aria-pressed',String(dsel.has(b.textContent))));
  return {DIST,dsel,lsel,dbox,busca,res,caixa,chosen,lista};
}
function zonasDe(DIST,dsel,lsel){return [...new Set([...dsel,...lsel.map(l=>DIST.find(d=>LOCAIS[d].includes(l)))].filter(Boolean).map(d=>ZONA_DE[d]).filter(Boolean))]}

/* ---------- Área pessoal ---------- */
function fichaForm(){
  const {DIST,dsel,lsel,dbox,caixa,chosen,lista}=seletorLocais();
  const hint=(t)=>el('p',{class:'hint',style:'margin:-6px 0 14px'},t);
  // Vagas: interruptor; só mostra o número quando está ligado
  let vagas=1;
  const sw=el('button',{class:'switch',type:'button',role:'switch','aria-checked':'false','aria-label':'Vaga'});
  const out=el('output',{'aria-live':'polite'},'1');
  const menos=el('button',{type:'button','aria-label':'Menos uma vaga'},'−'),mais=el('button',{type:'button','aria-label':'Mais uma vaga'},'+');
  const upd=()=>{out.textContent=String(vagas);menos.disabled=false;mais.disabled=vagas>=20};
  const desligar=()=>{sw.setAttribute('aria-checked','false');num.hidden=true;vagas=1;upd()};
  menos.addEventListener('click',()=>{if(vagas>1){vagas--;upd()}else desligar()});mais.addEventListener('click',()=>{if(vagas<20){vagas++;upd()}});
  const num=el('div',{style:'margin-top:10px'},el('p',{style:'margin:0;font-weight:600'},'Quantas vagas? (uma estimativa; ao chegar a 0 o interruptor desliga)'),
    el('div',{class:'stepper',id:'stp'},menos,out,mais));
  num.hidden=true;
  sw.addEventListener('click',()=>{const on=sw.getAttribute('aria-checked')!=='true';sw.setAttribute('aria-checked',String(on));num.hidden=!on});
  upd();
  const mostrar=el('input',{type:'checkbox',id:'fme'}),ok=el('input',{type:'checkbox',id:'fc'});
  const SA=seletorAreas('');
  const CL=controloLocal(null,'locN');
  const f=el('form',{novalidate:true,style:'max-width:620px'},
    el('label',{for:'fn'},'Nome'),el('input',{type:'text',id:'fn',maxlength:'120',autocomplete:'name',required:true}),
    el('p',{style:'margin:6px 0 8px;font-weight:600'},'Onde orientas?'),hint('Escolhe um ou mais distritos. Depois afina por localidade, se quiseres.'),dbox,
    el('label',{for:'fl',style:'margin-top:14px'},'Localidades'),caixa,chosen,
    el('label',{for:'fc2'},'Número da cédula profissional'),el('input',{type:'text',id:'fc2',maxlength:'30',inputmode:'text',autocomplete:'off',required:true,placeholder:'Ex.: 12345'}),hint('Não fica visível para ninguém. Serve só para confirmarmos que estás inscrito/a na Ordem dos Psicólogos, e apagamos o número depois de confirmado.'),
    ...SA.nodes(),
    el('p',{style:'margin:14px 0 8px;font-weight:600'},'Vaga'),sw,num,...CL.nodes,
    el('label',{class:'check',style:'margin-top:22px'},mostrar,' Mostrar o meu e-mail no perfil público'),
    el('label',{class:'check'},ok,' Aceito que o meu nome, localidades, área e vagas apareçam no diretório público.'),
    el('button',{class:'btn',type:'submit',style:'margin-top:6px'},'Criar o meu perfil'));
  f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button[type=submit]'),async()=>{
    const nome=f.fn.value.trim();
    if(nome.length<2)return toast('Escreve o teu nome.');
    const cedula=f.fc2.value.trim();
    if(cedula.length<3||!/\d{3,}/.test(cedula))return toast('Escreve o número da tua cédula profissional.');
    if(!dsel.size&&!lsel.length)return toast('Escolhe pelo menos um distrito ou localidade.');
    if(!ok.checked)return toast('Precisamos da tua autorização para criar o perfil.');
    const area=SA.valor();if(area.length>200)return toast('Demasiadas áreas. Escolhe as principais.');
    const cidade=(lsel.length?lsel:[...dsel]).join(', ');
    if(cidade.length>120)return toast('Demasiadas localidades. Escolhe as principais ou só os distritos.');
    const zonas=zonasDe(DIST,dsel,lsel);
    const aberto=sw.getAttribute('aria-checked')==='true';
    if(!CL.valor())return toast('Responde se a tua orientação pode incluir estágio no teu local de trabalho.');
    const r=await api('criar-ficha','POST',{nome,cidade,zonas,area,aberto,vagas:aberto?vagas:null,sem_numero_fixo:false,mostrar_email:mostrar.checked,cedula,local_estagio:CL.valor(),consentimento:true});
    if(!r.ok)return toast(r.d.erro||'Não foi possível criar o perfil.');
    toast('Perfil criado.');carregar()})});
  lista();
  set(el('h1',{},'Cria o teu perfil'),el('p',{class:'sub'},'É isto que os psicólogos juniores vão ver. Podes mudar tudo depois.'),el('div',{class:'panel'},f,el('p',{class:'hint'},'Mais informação na ',el('a',{href:'privacidade.html'},'política de privacidade'),'.')));
}
async function carregar(){
  const r=await api('eu');
  if(r.status===401)return entrar();
  if(!r.ok)return set(el('p',{class:'notice'},r.d.erro||'Não foi possível carregar. Tenta de novo.'));
  perfil=r.d.perfil;if(perfil){const b=$('#perfilbtn');b.textContent=perfil.nome.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');icones(true)}
  if(!perfil&&r.d.junior){location.replace('junior.html');return}
  if(!perfil)return fichaForm();
  if(perfil.atualizacao_orientador_concluida === true){
    const [a,b]=await Promise.all([api('pedidos'),api('juniores')]);
    pedidos=a.ok?a.d.pedidos:[];juniores=b.ok?b.d.juniores:[];
  } else { pedidos=[];juniores=[]; }
  const ir=new URLSearchParams(location.search).get('ir');
  vista();
  if(ir==='pedidos')abrirMensagens();
  if(ir==='notificacoes')$('#notbtn').click();
  if(ir==='perfil')abrirPerfil();
  if(ir==='editar')abrirEditar();
  if(ir==='definicoes')abrirDefinicoes();
  if(ir)history.replaceState(null,'',location.pathname);
}

function painelAtualizacao(){
  const box=el('div',{class:'panel',style:'max-width:680px;margin:0 auto'});
  const descricao=el('p',{class:'hint'},'Só precisamos de confirmar a modalidade e os preços. Os dados que já estão no teu perfil serão mantidos.');
  const free=el('input',{type:'radio',name:'rj-modalidade',value:'gratuita',checked:perfil.orientacao_modalidade==='gratuita'});
  const paid=el('input',{type:'radio',name:'rj-modalidade',value:'remunerada',checked:perfil.orientacao_modalidade==='remunerada'});
  const unidades=[['sessao','Por sessão'],['hora','Por hora'],['dia','Por dia'],['semana','Por semana'],['mes','Por mês'],['pacote','Por pacote']];
  function precoField(tipo,titulo,valor,un,opcional){
    const p=el('input',{type:'number',min:'1',max:'50000',step:'0.01',inputmode:'decimal',required:!opcional,placeholder:'Ex.: 45',value:valor!=null?String(valor):''});
    const u=el('select',{required:!opcional},el('option',{value:''},'Seleciona a unidade'),...unidades.map(([v,t])=>el('option',{value:v,selected:un===v},t)));
    const ep=el('p',{class:'hint',role:'alert',hidden:true,style:'color:#b42318;margin:4px 0 10px'});
    const eu=el('p',{class:'hint',role:'alert',hidden:true,style:'color:#b42318;margin:4px 0 10px'});
    p.addEventListener('input',()=>{ep.hidden=true;p.removeAttribute('aria-invalid')});
    u.addEventListener('change',()=>{eu.hidden=true;u.removeAttribute('aria-invalid')});
    return {p,u,ep,eu,nodes:[el('h4',{style:'margin:12px 0 6px'},titulo),el('label',{},'Valor cobrado (€) — '+(opcional?'opcional':'obrigatório')),p,ep,el('label',{},'Unidade de cobrança — '+(opcional?'opcional':'obrigatória')),u,eu]};
  }
  const ind=precoField('individual','Sessão individual',perfil.orientacao_preco,perfil.orientacao_unidade);
  const grp=precoField('grupo','Sessão de grupo (só se fizeres)',perfil.orientacao_preco_grupo,perfil.orientacao_unidade_grupo,true);
  const paidFields=el('div',{hidden:!paid.checked},...ind.nodes,...grp.nodes);
  const modality=()=>paid.checked?'remunerada':free.checked?'gratuita':null;
  const refresh=()=>{paidFields.hidden=!paid.checked;[ind,grp].forEach(x=>{x.p.required=paid.checked&&x===ind;x.u.required=paid.checked&&x===ind;if(!paid.checked){x.ep.hidden=true;x.eu.hidden=true;x.p.removeAttribute('aria-invalid');x.u.removeAttribute('aria-invalid')}})};
  free.addEventListener('change',refresh);paid.addEventListener('change',refresh);
  const profileOk=el('input',{type:'checkbox'}),termsOk=el('input',{type:'checkbox'});
  const priceInfo=el('p',{class:'hint'},'Na modalidade remunerada, a comissão de 10% e as taxas Stripe só serão aplicadas quando os pagamentos através da plataforma estiverem operacionais. Não existe cobrança nem pagamento ativo nesta fase.');
  const terms=el('p',{class:'hint'},'A orientação é um serviço opcional e separado da remuneração do Ano Profissional Júnior. A Rumo Júnior facilita a ligação entre as partes; o processo formal do APJ continua a ser da responsabilidade da OPP.');
  const warn=el('p',{class:'hint',role:'alert',hidden:true});
  const status=el('p',{class:'hint',role:'status',hidden:true,style:'margin-top:12px'});
  const btn=el('button',{class:'btn',type:'button',style:'margin-top:16px'},'Confirmar atualização e aceitar os termos');
  btn.addEventListener('click',()=>once(btn,async()=>{
    warn.hidden=true;status.hidden=false;status.textContent='A guardar a tua atualização…';btn.textContent='A guardar…';
    const reset=()=>{status.hidden=true;btn.textContent='Confirmar atualização e aceitar os termos'};
    if(!modality()){reset();warn.textContent='Escolhe se a orientação é gratuita ou remunerada.';warn.hidden=false;return}
    if(paid.checked){
      for(const [x,nome] of [[ind,'individual'],[grp,'grupo']]){
        if(x===grp&&x.p.value.trim()===''&&!x.u.value&&!x.p.validity.badInput)continue;
        const v=x.p.value.trim()===''?NaN:Number(x.p.value);
        if(!Number.isFinite(v)||v<1||v>50000){reset();x.ep.textContent=x.p.value.trim()===''?'Indica o valor da sessão '+nome+'.':'O valor mínimo é 1 € e o máximo é 50 000 €.';x.ep.hidden=false;x.p.setAttribute('aria-invalid','true');x.p.focus();return}
        if(!x.u.value){reset();x.eu.textContent='Seleciona a unidade de cobrança para a sessão '+nome+'.';x.eu.hidden=false;x.u.setAttribute('aria-invalid','true');x.u.focus();return}
      }
    }
    if(!profileOk.checked||!termsOk.checked){reset();warn.textContent='Confirma que os dados existentes estão corretos e aceita os termos.';warn.hidden=false;return}
    const r=await api('perfil','POST',{acao:'aceitar_atualizacao',modalidade:modality(),preco:paid.checked?Number(ind.p.value):null,unidade:paid.checked?ind.u.value:null,preco_grupo:paid.checked&&grp.p.value.trim()?Number(grp.p.value):null,unidade_grupo:paid.checked?grp.u.value||null:null,perfil_confirmado:profileOk.checked,aceitar_termos:termsOk.checked});
    if(!r.ok){reset();warn.textContent=r.d.erro||'Não foi possível concluir a atualização.';warn.hidden=false;return}
    try{sessionStorage.removeItem(chave)}catch(_){}
    Object.assign(perfil,r.d.perfil||{});perfil.atualizacao_orientador_concluida=true;pedidos=[];juniores=[];
    const continuar=el('button',{class:'btn',type:'button',style:'margin-top:18px'},'Ir para o Rumo Júnior');
    continuar.addEventListener('click',()=>once(continuar,async()=>{status.textContent='A abrir a tua área de orientador/a…';const [a,b]=await Promise.all([api('pedidos'),api('juniores')]);pedidos=a.ok?a.d.pedidos:[];juniores=b.ok?b.d.juniores:[];vista()}));
    set(el('div',{class:'panel',style:'max-width:680px;margin:48px auto;text-align:center'},el('div',{style:'font-size:42px;line-height:1.2;margin-bottom:12px','aria-hidden':'true'},'✓'),el('h1',{style:'margin:0 0 10px'},'Informações atualizadas com sucesso'),el('p',{class:'hint'},'A tua atualização foi guardada. Já podes continuar para a tua área de orientador/a no Rumo Júnior.'),continuar));
  }));
  // Voltar atrás não apaga o que foi escrito. As caixas de consentimento ficam sempre por marcar.
  const chave='rj-atualizacao-'+perfil.id,campos={ind:ind.p,indU:ind.u,grp:grp.p,grpU:grp.u};
  try{const g=JSON.parse(sessionStorage.getItem(chave)||'null');if(g){for(const k in campos)if(g[k])campos[k].value=g[k];if(g.m==='gratuita')free.checked=true;if(g.m==='remunerada')paid.checked=true;refresh()}}catch(_){}
  const rascunho=()=>{try{const g={m:modality()};for(const k in campos)g[k]=campos[k].value;sessionStorage.setItem(chave,JSON.stringify(g))}catch(_){}};
  box.addEventListener('input',rascunho);box.addEventListener('change',rascunho);
  box.append(el('h1',{style:'margin-top:0'},'Atualização do perfil'),descricao,el('h3',{},'Como disponibilizas orientação?'),el('label',{class:'check'},free,el('span',{},'Orientação gratuita')),el('label',{class:'check'},paid,el('span',{},'Orientação remunerada')),paidFields,priceInfo,terms,el('label',{class:'check',style:'margin-top:12px'},profileOk,el('span',{},'Confirmo que os dados que já constam no meu perfil estão corretos.')),el('label',{class:'check'},termsOk,el('span',{},'Li e aceito expressamente os termos de utilização e as condições aplicáveis.')),warn,status,btn);
  return box;
}
function vista(){
  if(perfil.atualizacao_orientador_concluida !== true){ set(el('h1',{},'Olá, '+perfil.nome.split(' ')[0]),painelAtualizacao()); return; }
  const pend=precisamAtencao();
  badges();
  const mk=(id,lab,n)=>el('button',{class:'tab',type:'button',role:'tab','aria-selected':String(tab===id),onclick:()=>{tab=id;vista()}},lab,n?el('span',{class:'num'},String(n)):null);
  set(el('h1',{},'Olá, '+perfil.nome.split(' ')[0]),
    el('div',{class:'tabs',role:'tablist'},mk('estado','O meu estado'),mk('pedidos','Pedidos',pend),mk('juniores','À procura de orientador')),
    tab==='estado'&&!perfil.local_estagio?painelLocal():null,
    tab==='estado'?painelEstado():tab==='pedidos'?painelPedidos():painelJuniores());
}
async function guardar(campos){
  const r=await api('perfil','POST',campos);
  if(!r.ok){toast(r.d.erro||'Não foi possível guardar.');return false}
  Object.assign(perfil,r.d.perfil);const pv=document.getElementById('prev');if(pv)pv.replaceWith(previewPerfil());toast('Guardado.');return true;
}
function stepper(valor,onSave,onZero){
  let v=valor==null?1:valor;
  const out=el('output',{'aria-live':'polite'},String(v));
  const mais=el('button',{type:'button','aria-label':'Mais uma vaga'},'+'),menos=el('button',{type:'button','aria-label':'Menos uma vaga'},'−');
  const upd=()=>{out.textContent=String(v);menos.disabled=onZero?v<1:v<=1;mais.disabled=v>=20};
  mais.addEventListener('click',()=>once(mais,async()=>{if(v<20){v++;upd();await onSave(v)}}));
  menos.addEventListener('click',()=>once(menos,async()=>{if(v>1){v--;upd();await onSave(v)}else if(onZero)await onZero()}));
  upd();return el('div',{class:'stepper',role:'group','aria-label':'Número de vagas'},menos,out,mais);
}
function previewPerfil(){
  const o=perfil,[txt,cls]=o.aberto===true?['Com vaga','b-on']:o.aberto===false?['Sem vaga','b-off']:['A confirmar','b-q'];
  const vagas=o.aberto===true?(o.sem_numero_fixo||o.vagas==null?'Aberto a novos pedidos':o.vagas+' disponível(is)'):o.aberto===false?'Sem vaga neste momento':'A confirmar com o/a orientador/a';
  const ini=o.nome.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
  return el('aside',{class:'panel preview',id:'prev','aria-label':'Pré-visualização do teu perfil público'},
    el('h2',{style:'margin:0 0 4px'},'Assim te veem os juniores'),
    el('p',{class:'hint',style:'margin:0 0 16px'},'Atualiza sempre que guardas uma alteração.'),
    el('div',{style:'border:1px solid var(--line);border-radius:12px;padding:16px'},
      el('div',{style:'display:flex;gap:12px;align-items:center;margin-bottom:12px'},el('span',{class:'av','aria-hidden':'true'},ini),el('b',{},o.nome),el('span',{class:'badge '+cls,style:'margin-left:auto;white-space:nowrap;flex:none'},txt)),
      el('p',{style:'margin:0 0 6px'},el('b',{},'Zona: '),o.cidade||'A confirmar'),
      el('p',{style:'margin:0 0 6px'},el('b',{},'Área: '),o.area||'A confirmar'),
      el('p',{style:'margin:0 0 6px'},el('b',{},'Vagas: '),vagas),
      el('p',{style:'margin:0;color:var(--ink2)'},'E-mail: ',o.mostrar_email?el('b',{},o.email||''):'não aparece (só os pedidos chegam até ti)')));
}
// Interruptor “Vaga” + número de vagas, sobre um rascunho dr={on,vagas}. Só se grava com “Guardar alterações”.
function controloVagas(dr){
  const sw=el('button',{class:'switch',type:'button',role:'switch','aria-checked':String(dr.on),'aria-label':'Vaga'});
  const num=el('div',{},el('p',{style:'margin:18px 0 0;font-weight:600'},'Quantas vagas? (uma estimativa; ao chegar a 0 o interruptor desliga)'),
    stepper(dr.vagas,v=>{dr.vagas=v},()=>{dr.on=false;mostra()}));
  const mostra=()=>{sw.setAttribute('aria-checked',String(dr.on));num.hidden=!dr.on};
  sw.addEventListener('click',()=>{dr.on=!dr.on;if(dr.on&&dr.vagas<1)dr.vagas=1;mostra()});
  mostra();return {sw,num};
}
function painelEstado(){
  // Tudo é rascunho até carregar em “Guardar alterações”.
  const dr={on:perfil.aberto===true,vagas:perfil.vagas>=1?perfil.vagas:1,email:!!perfil.mostrar_email};
  const {sw,num}=controloVagas(dr);
  const em=el('input',{type:'checkbox'});em.checked=dr.email;em.addEventListener('change',()=>{dr.email=em.checked});
  const gb=el('button',{class:'btn',type:'button',style:'margin-top:18px'},'Guardar alterações');
  gb.addEventListener('click',()=>once(gb,async()=>{
    const c={aberto:dr.on,mostrar_email:dr.email};if(dr.on){c.vagas=dr.vagas;c.sem_numero_fixo=false}
    if(await guardar(c)){await depoisDeAtualizar();vista()}}));
  const p=el('div',{class:'panel'},
    el('div',{class:'status'},el('div',{},el('h2',{style:'margin:0'},'Vaga'),el('p',{class:'meta',style:'margin:4px 0 0'},perfil.aberto==null?'Liga o interruptor se tens vaga. Neste momento aparece “A confirmar”.':'Liga se tens vaga, desliga se não tens. Só conta depois de guardares.')),sw),num);
  p.append(el('details',{open:true},el('summary',{},'Mais opções'),
    el('label',{class:'check'},em,el('span',{},'Mostrar o meu e-mail no meu perfil público')),
    el('p',{class:'hint'},'Por defeito o e-mail não aparece. Só os pedidos feitos pelo Rumo Júnior chegam até ti.')),gb);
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
    let v=perfil.vagas>=1?perfil.vagas:1,off=false;
    const fim=()=>{d.close();d.remove();res()};
    const g=el('button',{class:'btn',type:'button'},'Guardar alterações');
    g.addEventListener('click',()=>once(g,async()=>{const c=off?{aberto:false}:{vagas:v};if(perfil.aberto===true&&await guardar(c))fim()}));
    const d=el('dialog',{'aria-labelledby':'dv'},el('h2',{id:'dv',style:'margin-top:0'},'Atualizar as tuas vagas?'),
      perfil.aberto===true?stepper(v,n=>{v=n},()=>{off=true;g.textContent='Guardar: sem vaga'}):el('p',{},'Se alguma coisa mudou, atualiza o teu estado em “O meu estado”.'),
      el('div',{class:'actions'},perfil.aberto===true?g:'',el('button',{class:'btn ghost',type:'button',id:'nd'},perfil.aberto===true?'Agora não':'Fechar')));
    document.body.append(d);d.showModal();
    d.querySelector('#nd').addEventListener('click',fim);
  });
}
function painelPedidos(onDone){
  const lista=pedidos.filter(p=>p.estado!=='recusado');
  const box=el('div',{class:'panel'},el('h2',{style:'margin-top:0'},'Pedidos'),
    el('p',{class:'hint'},'Os pedidos estão separados pela data de início. Os contactos anteriores a 22/12/2026 mantêm as condições históricas; os posteriores seguem as novas condições aceites.'));
  if(!lista.length){box.append(el('p',{},'Ainda não há pedidos.'));return box}
  const grupos=[
    {id:'anterior_atualizacao',titulo:'Contactos anteriores a 22/12/2026',nota:'Regime histórico — não se aplicam novas condições retroativamente.'},
    {id:'novo_regime',titulo:'Contactos a partir de 22/12/2026',nota:'Novo regime — confirmar aceitação dos termos e condições antes de qualquer pagamento ou partilha de contacto externo.'}
  ];
  for(const grupo of grupos){
    const itens=lista.filter(p=>(p.regime_comercial||'anterior_atualizacao')===grupo.id);
    if(!itens.length)continue;
    box.append(el('h3',{style:'margin:22px 0 4px'},grupo.titulo),el('p',{class:'hint'},grupo.nota));
    itens.forEach(p=>{
      const acao=async(estado)=>{
        const r=await api('pedidos','POST',{id:p.id,estado});
        if(!r.ok)return toast(r.d.erro||'Não foi possível guardar.');
        p.estado=estado;
        if(estado==='aceite'||estado==='removido'){await perguntaVagas();pedidos=pedidos.filter(x=>x.estado!=='removido')}
        (onDone||vista)()};
      const mk=(lab,est,cls)=>{const b=el('button',{class:'btn '+(cls||''),type:'button'},lab);b.addEventListener('click',()=>once(b,()=>acao(est)));return b};
      const abrir=el('button',{class:'btn',type:'button'},'Abrir conversa');
      abrir.addEventListener('click',()=>abrirConversa(p,onDone||vista));
      const decide=p.estado==='aceite'&&p.contacto_pedido&&p.email_partilhado==null;
      box.append(el('div',{class:'item'},el('h3',{},p.nome_junior),
        el('p',{class:'meta'},new Date(p.criado_em).toLocaleDateString('pt-PT')),
        p.mensagem?el('p',{},p.mensagem):null,
        p.estado==='pendente'?el('span',{class:'tag',style:'background:#FBEFD0;color:#4A3300'},'Nova'):decide?el('span',{class:'tag',style:'background:#FBEFD0;color:#4A3300'},'Decide o e-mail'):el('span',{class:'tag'},'Em conversa'),
        el('div',{class:'actions',style:'margin-top:8px'},abrir,
          p.estado==='pendente'?mk('Recusar','recusado','ghost'):mk('Remover','removido','ghost'))));
    });
  }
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
      if(!r.ok)return toast(j.conta?'Este/a júnior não deixou e-mail de contacto.':(r.d.erro||'Não foi possível obter o contacto.'));
      out.replaceChildren(el('p',{},'E-mail: ',el('a',{href:'mailto:'+r.d.email},r.d.email)));b.hidden=true}));
    box.append(el('div',{class:'item'},el('h3',{},j.nome),
      el('p',{class:'meta'},[j.cidade,(j.zonas||[]).join(', '),j.area].filter(Boolean).join(' · ')),
      j.formacao?el('p',{style:'margin:0'},el('b',{},'Formação: '),j.formacao):null,j.interesses?el('p',{style:'margin:0'},el('b',{},'Interesses: '),j.interesses):null,j.onde?el('p',{style:'margin:0'},el('b',{},'Onde quer fazer o estágio: '),j.onde):null,j.local?el('p',{style:'margin:0'},el('b',{},'Procura: '),({local:'orientação e local de estágio com o mesmo orientador',so_orientacao:'só orientação',indiferente:'tanto faz'})[j.local]||''):null,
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
