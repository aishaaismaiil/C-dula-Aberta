(function(){
'use strict';
// Conversa do/a júnior: a ligação privada fica no endereço (#). Não precisa de conta.
const app=document.getElementById('app'),{el,montar}=window.RJChat;
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
const token=location.hash.replace(/^#/,'');
async function api(b){
  try{const r=await fetch('/api/conversa',{method:'POST',headers:{'X-RJ':'1','Content-Type':'application/json'},body:JSON.stringify(b)});let d={};try{d=await r.json()}catch(_){}return{ok:r.ok,status:r.status,d}}
  catch(_){return{ok:false,status:0,d:{erro:'Sem ligação. Verifica a internet e tenta de novo.'}}}
}
(async()=>{
  if(!/^[0-9a-f-]{36}$/i.test(token)){app.replaceChildren(el('h1',{},'Conversa'),el('p',{},'Esta ligação não é válida. Volta à lista e escolhe um/a orientador/a.'),el('a',{class:'btn',href:'index.html'},'Ver a lista'));return}
  const r=await api({acao:'ver',token});
  if(!r.ok){app.replaceChildren(el('h1',{},'Conversa'),el('p',{},r.status===404?'Não encontrámos esta conversa. Pode ter sido apagada ao fim de 12 meses.':(r.d.erro||'Não foi possível abrir agora.')),el('a',{class:'btn',href:'index.html'},'Ver a lista'));return}
  const c=r.d.conversa;
  const chat=montar({modo:'junior',aviso:toast,
    carregar:()=>api({acao:'ver',token}),
    enviar:t=>api({acao:'enviar',token,texto:t}),
    denunciar:(mensagem_id,motivo)=>fetch('/api/moderacao',{method:'POST',headers:{'X-RJ':'1','Content-Type':'application/json'},body:JSON.stringify({acao:'denunciar',token,mensagem_id,motivo})}).then(async r=>({ok:r.ok,d:await r.json().catch(()=>({}))})),
    aceitar:()=>api({acao:'aceitar',token})});
  const copiar=el('button',{class:'btn ghost',type:'button'},'Copiar a ligação desta conversa');
  copiar.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);toast('Ligação copiada.')}catch(_){toast('Guarda o endereço desta página para voltares.')}});
  document.title='Conversa com '+c.orientador+' — Rumo Júnior';
  app.replaceChildren(el('h1',{},'Conversa com '+c.orientador),
    el('p',{class:'sub'},'Podes enviar até 5 mensagens e '+c.orientador+' também. Guarda esta página: é a única forma de voltares a esta conversa.'),
    el('div',{class:'panel'},chat.raiz),el('p',{class:'pnote',id:'pnote',style:'margin-top:12px'},'Queres falar com mais orientadores? O Premium permite contactar até 10. ',el('a',{href:'junior.html?plano=1'},'Ver Premium')),el('div',{class:'actions',style:'margin-top:14px'},copiar));
  fetch('/api/junior',{headers:{'X-RJ':'1'},credentials:'same-origin'}).then(x=>x.ok?x.json():null).then(d=>{if(d&&d.perfil&&d.perfil.plano==='premium'){const n=document.getElementById('pnote');if(n)n.remove()}}).catch(()=>{});
  await chat.atualizar();
})();
})();
