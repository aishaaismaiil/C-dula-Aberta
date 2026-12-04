(function(){
'use strict';
// Ícones da conta (mensagens, notificações, perfil): aparecem em todas as páginas enquanto a sessão está iniciada.
const nav=document.querySelector('header nav');if(!nav)return;
const ICON={
 msg:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7.5 12 13l8.5-5.5"/></svg>',
 not:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17h12l-1.6-2.2V10a4.4 4.4 0 0 0-8.8 0v4.8L6 17Z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>'};
async function get(p){try{const r=await fetch('/api/'+p,{headers:{'X-RJ':'1'},credentials:'same-origin'});if(!r.ok)return null;return await r.json()}catch(_){return null}}
function link(cls,label,ir,html,n){
  const a=document.createElement('a');a.href='orientadores.html?ir='+ir;a.className=cls;a.setAttribute('aria-label',label);a.innerHTML=html;
  if(n){const d=document.createElement('span');d.className='dot';d.textContent=String(n);a.append(d)}
  return a;
}
(async()=>{
  const eu=await get('eu');if(!eu||!eu.perfil)return;
  const ped=await get('pedidos');
  const pend=ped&&ped.pedidos?ped.pedidos.filter(p=>p.estado==='pendente').length:0;
  const nn=pend+(eu.perfil.aberto==null?1:0);
  const ini=eu.perfil.nome.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');
  nav.querySelectorAll('a.btn').forEach(a=>{if(/orientadores\.html$/.test(a.getAttribute('href')||''))a.remove()});
  nav.append(link('iconbtn','Mensagens: pedidos de orientação','pedidos',ICON.msg,pend),link('iconbtn','Notificações','notificacoes',ICON.not,nn),link('avatarbtn','O meu perfil','perfil',ini,0));
})();
})();
