(function(){
'use strict';
// Ícones da conta (mensagens, notificações, perfil): aparecem em todas as páginas enquanto a sessão está iniciada.
const nav=document.querySelector('header nav');if(!nav)return;
const ICON={
 msg:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7.5 12 13l8.5-5.5"/></svg>',
 not:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17h12l-1.6-2.2V10a4.4 4.4 0 0 0-8.8 0v4.8L6 17Z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>'};
async function get(p){try{const r=await fetch('/api/'+p,{headers:{'X-RJ':'1'},credentials:'same-origin'});if(!r.ok)return null;return await r.json()}catch(_){return null}}
async function post(p,b){try{const r=await fetch('/api/'+p,{method:'POST',headers:{'X-RJ':'1','Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(b||{})});let d={};try{d=await r.json()}catch(_){}return{ok:r.ok,d}}catch(_){return{ok:false,d:{erro:'Sem ligação. Verifica a internet e tenta de novo.'}}}}
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}kids.flat().forEach(c=>{if(c!=null&&c!==false)e.append(c)});return e}
// Evita ação repetida por toque duplo.
async function once(btn,fn){if(btn.disabled)return;btn.disabled=true;try{await fn()}finally{btn.disabled=false}}
let eu=null,pedidos=[];
const pend=()=>pedidos.filter(p=>p.estado==='pendente'||(p.estado==='aceite'&&p.contacto_pedido&&p.email_partilhado==null)).length;
function abrirConversa(p){
  const chat=window.RJChat.montar({modo:'orientador',aviso:m=>erro('rj-dmsg',m),
    carregar:()=>get('pedidos?id='+p.id).then(d=>d?{ok:true,d}:{ok:false,d:{}}),enviar:t=>post('pedidos',{id:p.id,texto:t}),partilhar:v=>post('pedidos',{id:p.id,partilhar:v})});
  const d=el('dialog',{'aria-labelledby':'dcv',style:'max-width:560px'},el('h2',{id:'dcv',style:'margin-top:0'},'Conversa com '+p.nome_junior),chat.raiz,
    el('div',{class:'actions',style:'margin-top:12px'},el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Fechar')));
  document.body.append(d);d.showModal();
  d.addEventListener('close',async()=>{chat.destruir();d.remove();const a=await get('pedidos');if(a&&a.pedidos)pedidos=a.pedidos;badges()});
  chat.atualizar();
}
const nots=()=>{const n=[];const k=pend();
  if(eu.perfil.atualizacao_orientador_concluida !== true)return n;
  if(k)n.push({t:k===1?'Tens 1 pedido por responder.':'Tens '+k+' pedidos por responder.',b:'Ver pedidos',f:abrirMensagens});
  if(eu.perfil.aberto==null)n.push({t:'Ainda não indicaste se tens vaga. Neste momento a tua ficha aparece como “A confirmar”.',b:'Atualizar estado',href:'orientadores.html'});
  if(!eu.perfil.local_estagio)n.push({t:'Diz-nos se a tua orientação pode incluir estágio no teu local de trabalho. Aparece no teu perfil público.',b:'Responder',href:'orientadores.html'});
  return n};
function badges(){
  [['#rj-msg',pend()],['#rj-not',nots().length]].forEach(([id,n])=>{const d=document.querySelector(id+' .dot');if(d){d.hidden=!n;d.textContent=String(n)}});
}
// Janela pequena por cima da página onde a pessoa está. Só vai para outra página quando ela escolhe editar o perfil.
function janela(id,titulo,corpo,extra){
  const old=document.getElementById(id);if(old)old.remove();
  const d=el('dialog',{id,'aria-labelledby':id+'-t'},el('h2',{id:id+'-t',style:'margin-top:0'},titulo),corpo,
    el('p',{class:'hint',id:id+'-e',role:'alert',hidden:true}),
    el('div',{class:'actions',style:'margin-top:16px'},el('button',{class:'btn ghost',type:'button',onclick:()=>d.close()},'Fechar'),extra));
  document.body.append(d);d.showModal();d.addEventListener('close',()=>d.remove());return d;
}
function erro(id,m){const e=document.getElementById(id+'-e');if(e){e.textContent=m;e.hidden=false}}
function abrirMensagens(){
  const lista=pedidos.filter(p=>p.estado!=='recusado');
  const box=el('div',{class:'panel'});
  if(!lista.length)box.append(el('p',{},'Ainda não há pedidos.'));
  lista.forEach(p=>{
    const acao=async(estado)=>{
      const r=await post('pedidos',{id:p.id,estado});
      if(!r.ok)return erro('rj-dmsg',r.d.erro||'Não foi possível guardar.');
      p.estado=estado;if(estado==='removido')pedidos=pedidos.filter(x=>x.estado!=='removido');
      badges();abrirMensagens();
    };
    const mk=(lab,est,cls)=>{const b=el('button',{class:'btn '+(cls||''),type:'button'},lab);b.addEventListener('click',()=>once(b,()=>acao(est)));return b};
    const abrir=el('button',{class:'btn',type:'button'},'Abrir conversa');
    abrir.addEventListener('click',()=>{const d0=document.getElementById('rj-dmsg');if(d0)d0.close();abrirConversa(p)});
    const decide=p.estado==='aceite'&&p.contacto_pedido&&p.email_partilhado==null;
    box.append(el('div',{class:'item'},el('h3',{},p.nome_junior),
      el('p',{class:'meta'},new Date(p.criado_em).toLocaleDateString('pt-PT')),
      p.mensagem?el('p',{},p.mensagem):null,
      p.estado==='pendente'?el('span',{class:'tag',style:'background:#FBEFD0;color:#4A3300'},'Nova'):decide?el('span',{class:'tag',style:'background:#FBEFD0;color:#4A3300'},'Decide o e-mail'):el('span',{class:'tag'},'Em conversa'),
      el('div',{class:'actions',style:'margin-top:8px'},abrir,p.estado==='pendente'?mk('Recusar','recusado','ghost'):mk('Remover','removido','ghost'))));
  });
  janela('rj-dmsg','Pedidos',box);
}
function abrirNotificacoes(){
  const n=nots();let d;
  const corpo=el('div',{},...(n.length?n.map(x=>el('div',{style:'padding:12px 0;border-top:1px solid var(--line)'},el('p',{style:'margin:0 0 8px'},x.t),
    x.href?el('a',{class:'btn',href:x.href,style:'min-height:40px'},x.b):el('button',{class:'btn',type:'button',style:'min-height:40px',onclick:()=>{d.close();x.f()}},x.b))):[el('p',{class:'hint'},'Sem notificações novas.')]));
  d=janela('rj-dnot','Notificações',corpo);
}
function menuPerfil(btn){
  const velho=document.getElementById('rj-menu');if(velho){velho.remove();return}
  const fecha=()=>{m.remove();document.removeEventListener('click',fora,true);document.removeEventListener('keydown',tecla)};
  const fora=e=>{if(!m.contains(e.target)&&!btn.contains(e.target))fecha()};
  const tecla=e=>{if(e.key==='Escape'){fecha();btn.focus()}};
  const lk=(t,h)=>el('a',{role:'menuitem',class:'mitem',href:h},t);
  const sair=el('button',{type:'button',role:'menuitem',class:'mitem sair'},'Sair');
  sair.addEventListener('click',()=>once(sair,async()=>{await post('logout',{});location.reload()}));
  const m=el('div',{id:'rj-menu',class:'menu',role:'menu','aria-label':'O meu perfil'},
    el('div',{class:'mhead'},el('b',{},eu.perfil.nome),el('span',{},eu.perfil.email||'')),
    lk('Editar perfil','orientadores.html?ir=editar'),lk('Ver o meu perfil público','orientadores.html?ir=perfil'),lk('Definições','orientadores.html?ir=definicoes'),
    el('hr'),lk('Privacidade','privacidade.html'),lk('Termos de utilização','termos.html'),
    el('hr'),sair);
  const rc=btn.getBoundingClientRect();m.style.top=(rc.bottom+8)+'px';m.style.right=Math.max(8,innerWidth-rc.right)+'px';
  document.body.append(m);setTimeout(()=>{document.addEventListener('click',fora,true);document.addEventListener('keydown',tecla)});
  m.querySelector('.mitem').focus();
}
function botao(id,cls,label,html,n,fn){
  const b=el('button',{type:'button',id,class:cls,'aria-label':label});b.innerHTML=html;
  const d=el('span',{class:'dot'});d.hidden=!n;d.textContent=String(n||'');b.append(d);
  b.addEventListener('click',fn);return b;
}
(async()=>{
  eu=await get('eu');if(!eu||!eu.perfil)return;
  const confirmado=eu.perfil.atualizacao_orientador_concluida===true;
  const ped=confirmado?await get('pedidos'):null;pedidos=ped&&ped.pedidos?ped.pedidos:[];
  const ini=eu.perfil.nome.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
  const en=document.getElementById('entrar');if(en)en.remove();
  nav.querySelectorAll('a.btn').forEach(a=>{if(/orientadores\.html$/.test(a.getAttribute('href')||''))a.remove()});
  const av=botao('rj-per','avatarbtn','O meu perfil',ini,0,()=>menuPerfil(av));av.querySelector('.dot').remove();
  if(confirmado)nav.append(botao('rj-msg','iconbtn','Mensagens: pedidos de orientação',ICON.msg,pend(),abrirMensagens),botao('rj-not','iconbtn','Notificações',ICON.not,nots().length,abrirNotificacoes));
  nav.append(av);
})();
})();
