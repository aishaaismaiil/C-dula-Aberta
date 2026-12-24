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
    aceitar:email=>api({acao:'aceitar',token,email}),
    sessao:x=>api({acao:'sessao',token,sessao:x})});
  const copiar=el('button',{class:'btn ghost',type:'button'},'Copiar a ligação desta conversa');
  copiar.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);toast('Ligação copiada.')}catch(_){toast('Guarda o endereço desta página para voltares.')}});
  document.title='Conversa com '+c.orientador+' — Rumo Júnior';
  app.replaceChildren(el('h1',{},'Conversa com '+c.orientador),
    el('p',{class:'sub'},'Podes enviar até 5 mensagens e '+c.orientador+' também (30 cada depois do acordo). Guarda esta página: é a única forma de voltares a esta conversa.'),
    el('div',{class:'panel'},chat.raiz),el('p',{class:'pnote',id:'pnote',style:'margin-top:12px'},'Queres falar com mais orientadores? O Premium permite contactar até 10. ',el('a',{href:'junior.html?plano=1'},'Ver Premium')),el('div',{class:'actions',style:'margin-top:14px'},copiar));
  fetch('/api/junior',{headers:{'X-RJ':'1'},credentials:'same-origin'}).then(x=>x.ok?x.json():null).then(async d=>{
    if(d&&d.perfil&&(d.perfil.plano==='premium'||d.perfil.plano==='plus')){const n=document.getElementById('pnote');if(n)n.remove()}
    if(!d||!d.perfil||!c.acordo||!c.pedido)return;
    if(c.sem_conta){const l=await api({acao:'ligar',token});if(!l.ok)return;await chat.atualizar()}
    const q=await fetch('/api/pagamentos-orientacao?pedido_id='+encodeURIComponent(c.pedido),{headers:{'X-RJ':'1'},credentials:'same-origin'}).then(x=>x.ok?x.json():null).catch(()=>null);
    if(!q||!q.cotacao||q.cotacao.modalidade!=='remunerada')return;
    const v=q.cotacao,fmt=(n,u)=>n==null?'':Number(n).toLocaleString('pt-PT',{style:'currency',currency:'EUR'})+' / '+({sessao:'sessão',hora:'hora',dia:'dia',semana:'semana',mes:'mês',pacote:'pacote'}[u]||'');
    const box=el('section',{class:'panel',style:'margin-top:16px'},el('h2',{style:'margin:0 0 8px'},'Pagamento da orientação'),
      el('p',{class:'hint'},'Acordo confirmado com '+v.orientador+'. Consulta o valor antes de avançar.'));
    const opts=[];
    if(v.preco_individual!=null)opts.push(['individual','Individual',fmt(v.preco_individual,v.unidade_individual)]);
    if(v.preco_grupo!=null)opts.push(['grupo','Grupo',fmt(v.preco_grupo,v.unidade_grupo)]);
    if(!opts.length)return;
    let tipo=opts[0][0];
    const radios=el('div',{style:'display:grid;gap:8px'});
    opts.forEach(([key,label,price],i)=>{
      const inp=el('input',{type:'radio',name:'rj-tipo-pagamento',value:key,checked:i===0});
      inp.addEventListener('change',()=>{tipo=key});
      radios.append(el('label',{class:'check'},inp,el('span',{},label+': '+price)));
    });
    box.append(radios);
    if(v.elegivel){
      const aceite=el('input',{type:'checkbox'});
      const go=el('button',{class:'btn',type:'button',disabled:true},'Pagar a primeira sessão');
      aceite.addEventListener('change',()=>{go.disabled=!aceite.checked});
      const pagos=q.pagos||[];
      let confirmado=!pagos.length;
      if(pagos.length){
        const u=pagos[0];
        box.append(el('p',{class:'notice',role:'status',style:'margin-top:10px'},'Já pagaste '+Number(u.valor).toLocaleString('pt-PT',{style:'currency',currency:'EUR'})+' a '+new Date(u.data).toLocaleDateString('pt-PT')+' nesta orientação'+(pagos.length>1?' ('+pagos.length+' pagamentos no total)':'')+'. Só pagas outra vez se for por outra sessão ou período.'));
        go.textContent='Pagar outra sessão';
      }
      go.addEventListener('click',async()=>{
        if(!confirmado){confirmado=true;go.textContent='Sim, quero pagar outra vez';toast('Já há um pagamento feito. Carrega outra vez para confirmar.');return}
        go.disabled=true;
        const r=await fetch('/api/pagamentos-orientacao',{method:'POST',credentials:'same-origin',headers:{'X-RJ':'1','Content-Type':'application/json'},body:JSON.stringify({acao:'checkout',pedido_id:c.pedido,tipo,aceitar_termos:aceite.checked})});
        const z=await r.json().catch(()=>({}));
        if(!r.ok){toast(z.erro||'Não foi possível iniciar o pagamento.');go.disabled=false;return}
        location.href=z.url;
      });
      box.append(el('p',{class:'hint',style:'margin-top:10px'},'A Rumo Júnior cobra 10% de comissão sobre o valor bruto; a taxa de processamento Stripe é deduzida ao valor a liquidar ao/à orientador/a.'),el('label',{class:'check'},aceite,el('span',{},'Li e aceito as condições de pagamento em ',el('a',{href:'termos.html#pagamentos',target:'_blank',rel:'noopener'},'Termos de utilização'),'. Peço que a orientação possa começar antes de passarem 14 dias e sei que uma sessão já realizada não é reembolsada.')),go);
    }else{
      box.append(el('p',{class:'notice',style:'margin-top:12px'},'Os pagamentos ainda não estão ativos para este acordo. Não será feita qualquer cobrança. O pagamento só ficará disponível depois de a plataforma e o/a orientador/a concluírem a configuração e aceitarem os termos definitivos.'));
    }
    app.append(box);
  }).catch(()=>{});
  await chat.atualizar();
})();
})();
