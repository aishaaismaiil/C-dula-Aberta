(function(){
const C=window.CEDULA,H={apikey:C.key,Authorization:'Bearer '+C.key,'Content-Type':'application/json'};
const $=s=>document.querySelector(s);
const ZONAS=[['N','Norte'],['C','Centro'],['L','Lisboa'],['S','Sul']];
let all=[],zona=null,soVaga=false,aberto=null,busca='',area='',local='';
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){if(k==='class')e.className=attrs[k];else if(k.startsWith('on'))e.addEventListener(k.slice(2),attrs[k]);else e.setAttribute(k,attrs[k])}kids.flat().forEach(c=>{if(c!=null&&c!==false)e.append(c)});return e}
function ini(n){const p=n.replace(/^(dra?|prof)\.?\s+/i,'').replace(/\b(de|da|do|dos|das|e)\b/gi,'').trim().split(/\s+/);return((p[0]||'')[0]+(p.length>1?p[p.length-1][0]:'')).toUpperCase()}
const LOCAL={sim:'Estágio no local de trabalho',combinar:'Local de estágio a combinar',nao:'Só orientação'};
function nvagas(o){return o.aberto===true&&!o.sem_numero_fixo&&o.vagas>0?o.vagas:null}
function estado(o){return o.aberto===true?[nvagas(o)?'Com vaga · '+nvagas(o):'Com vaga','b-on']:o.aberto===false?['Sem vaga','b-off']:['Por confirmar','b-q']}
function rank(o){return o.aberto===true?0:o.aberto===false?1:2}
function ordenar(a,b){return rank(a)-rank(b)||(nvagas(b)||0)-(nvagas(a)||0)||a.nome.localeCompare(b.nome,'pt')}
async function load(){
  const rows=$('#rows');
  rows.replaceChildren(el('p',{class:'notice',style:'grid-column:1/-1'},'A carregar orientadores…'));
  try{
    const r=await fetch(C.url+'/rest/v1/orientadores?select=id,nome,cidade,zonas,area,aberto,vagas,sem_numero_fixo,foto_url,tem_conta,local_estagio,modalidade_atendimento,orientacao_modalidade,orientacao_preco,orientacao_unidade,orientacao_preco_grupo,orientacao_unidade_grupo,orientacao_condicoes&order=nome',{headers:H,cache:'no-store'});
    if(!r.ok){const detail=await r.text().catch(()=>String(r.status));throw new Error('HTTP '+r.status+' '+detail.slice(0,240))}
    const data=await r.json();
    if(!Array.isArray(data))throw new Error('Resposta inválida da lista.');
    all=data;areaOpcoes();heroLista();render();window.__rjDados={vaga:all.filter(o=>o.aberto===true).length,total:all.length};document.dispatchEvent(new CustomEvent('rj:dados'));
  }catch(e){
    console.error('rj_lista_orientadores',e);
    const retry=el('button',{class:'btn ghost',type:'button',onclick:()=>load()},'Tentar novamente');
    rows.replaceChildren(el('div',{class:'notice',style:'grid-column:1/-1'},el('p',{},'Não foi possível carregar a lista de orientadores. Verifica a ligação e tenta novamente.'),retry));
  }
}
function zonasTxt(o){return(o.zonas||[]).map(k=>(ZONAS.find(z=>z[0]===k)||[])[1]).filter(Boolean)}
function sem(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function rodape(o){
  if(o.aberto===true){const n=nvagas(o);return n?(n===1?'1 vaga disponível':n+' vagas disponíveis'):'Aberto a novos pedidos'}
  if(o.aberto===false)return'Responde se puder';
  return o.tem_conta===false?'Perfil ainda por ativar':'Estado por confirmar'}
function cartao(o,isOpen){
  const [txt,cls]=estado(o);const tag=cls==='b-on'?'ok':cls==='b-q'?'q':'';
  const av=el('span',{class:'av','aria-hidden':'true'},o.foto_url?el('img',{src:o.foto_url,alt:''}):ini(o.nome));
  const abrir=()=>{aberto=isOpen?null:o.id;render()};
  const nm=el('button',{class:'nm',type:'button','aria-expanded':String(isOpen),onclick:abrir},o.nome);
  const acao=o.tem_conta===false?'Avisem-me':(isOpen?'Fechar':'Falar');
  return el('article',{class:'card'+(o.aberto==null?' mut':'')},
    el('div',{class:'top'},el('div',{class:'who'},av,el('div',{},nm,el('small',{},o.area||'Área a confirmar'))),el('span',{class:'tg '+tag},txt)),
    el('div',{class:'tags'},o.cidade?el('span',{class:'tg'},o.cidade):null,...zonasTxt(o).map(z=>el('span',{class:'tg'},'Zona '+z)),o.local_estagio&&LOCAL[o.local_estagio]?el('span',{class:'tg loc'},LOCAL[o.local_estagio]):null),
    el('div',{class:'ft'},el('span',{},rodape(o)),el('button',{class:'link',type:'button',onclick:abrir},isOpen&&o.tem_conta!==false?'Fechar':acao)))
}
const areasDe=o=>String(o.area||'').split(';').map(x=>x.trim()).filter(x=>x&&sem(x)!=='a confirmar');
function filtrar(){
  const q=sem(busca);
  return all.filter(o=>(!zona||(o.zonas||[]).includes(zona))&&(!soVaga||o.aberto===true)&&(!area||areasDe(o).includes(area))&&(!local||o.local_estagio===local)&&(!q||sem(o.nome+' '+(o.area||'')+' '+(o.cidade||'')).includes(q)));
}
function estadoFiltros(n){
  const act=[];
  if(soVaga)act.push(['Só com vaga',()=>{soVaga=false;$('#f-vaga').checked=false}]);
  if(zona)act.push([(ZONAS.find(z=>z[0]===zona)||[])[1],()=>{zona=null;zonaChips()}]);
  if(area)act.push([area,()=>{area='';$('#f-area').value=''}]);
  if(local)act.push([({sim:'Estágio no local de trabalho',combinar:'Local a combinar',nao:'Só orientação'})[local],()=>{local='';$('#f-local').value=''}]);
  if(busca.trim())act.push(['“'+busca.trim()+'”',()=>{busca='';$('#f-q').value=''}]);
  $('#f-n').textContent=n===1?'1 orientador':n+' orientadores';
  const box=$('#f-act');box.replaceChildren(...act.map(([t,fn])=>el('button',{type:'button',class:'fchip','aria-label':'Remover filtro '+t,onclick:()=>{fn();render()}},t,el('span',{'aria-hidden':'true'},' ×'))));
  $('#f-clear').hidden=!act.length;
}
function zonaChips(){
  const box=$('#f-zonas');box.replaceChildren(...[['','Todo o país'],...ZONAS].map(([k,l])=>el('button',{type:'button',class:'chipz','aria-pressed':String((zona||'')===k),onclick:()=>{zona=k||null;zonaChips();render()}},l)));
}
function heroLista(){
  const ul=$('#hero-lista');if(!ul)return;
  const v=all.filter(o=>o.aberto===true).sort(ordenar).slice(0,3);
  ul.replaceChildren(...(v.length?v.map(o=>el('li',{},el('span',{class:'av','aria-hidden':'true'},o.foto_url?el('img',{src:o.foto_url,alt:''}):ini(o.nome)),el('div',{},el('b',{},o.nome),el('small',{},[areasDe(o)[0],o.cidade].filter(Boolean).join(' · ')||'Área a confirmar')),el('span',{class:'tg ok'},nvagas(o)?(nvagas(o)===1?'1 vaga':nvagas(o)+' vagas'):'Com vaga'))):[el('li',{class:'mini-v'},'Neste momento ninguém indicou vaga. Volta em breve.')]));
}
function render(){
  const list=filtrar().sort(ordenar);
  estadoFiltros(list.length);
  const cv=all.filter(o=>o.aberto===true).length;
  $('#count').textContent=cv;$('#total').textContent=all.length;
  const rows=$('#rows');rows.replaceChildren();
  if(!list.length){rows.append(el('div',{class:'empty'},'Nenhum orientador corresponde a todos estes filtros. Remove um filtro para ver mais resultados.'));return}
  [['Com vaga',0],['Sem vaga de momento',1],['Por confirmar',2]].forEach(([t,r])=>{
    const g=list.filter(o=>rank(o)===r);if(!g.length)return;
    rows.append(el('h3',{class:'gt'},t+' · '+g.length));
    g.forEach(o=>{const isOpen=aberto===o.id;rows.append(cartao(o,isOpen));if(isOpen)rows.append(detail(o))})})
}
function detail(o){
  const mail=el('span',{style:'font-weight:600'},'—');
  fetch(C.url+'/rest/v1/rpc/email_do_orientador',{method:'POST',headers:H,body:JSON.stringify({p_id:o.id})}).then(r=>r.json()).then(v=>{if(typeof v==='string'&&v){mail.replaceChildren(el('a',{href:'mailto:'+v},v))}else mail.textContent='Contacta através do Rumo Júnior'}).catch(()=>{mail.textContent='Contacta através do Rumo Júnior'});
  const vagas=o.aberto===true?(o.sem_numero_fixo?'Aberto a novos pedidos':(o.vagas!=null?o.vagas+(o.vagas===1?' disponível':' disponíveis'):'Aberto a novos pedidos')):o.aberto===false?'Sem vaga neste momento':'A confirmar com o/a orientador/a';
  const modo=o.orientacao_modalidade==='gratuita'?'Gratuita':o.orientacao_modalidade==='remunerada'?'Remunerada':'A confirmar';
  const fmtPreco=(v,u)=>v==null?'':('€'+Number(v).toLocaleString('pt-PT',{minimumFractionDigits:2})+' / '+({sessao:'sessão',hora:'hora',dia:'dia',semana:'semana',mes:'mês',pacote:'pacote'}[u]||''));
  const pagamento=o.orientacao_modalidade==='remunerada'
    ?[o.orientacao_preco!=null?'Individual: '+fmtPreco(o.orientacao_preco,o.orientacao_unidade):'',o.orientacao_preco_grupo!=null?'Grupo: '+fmtPreco(o.orientacao_preco_grupo,o.orientacao_unidade_grupo):''].filter(Boolean).join(' · ')
    :o.orientacao_modalidade==='gratuita'?'Sem custos para o/a júnior':'A confirmar com o/a orientador/a';
  const atendimento=({presencial:'Presencial',online:'Online',ambas:'Presencial e online'})[o.modalidade_atendimento]||'A confirmar';
  const left=el('div',{},el('h3',{},'Sobre '+o.nome),el('p',{},el('b',{},'Zona: '),o.cidade||'A confirmar'),el('p',{},el('b',{},'Área: '),o.area||'A confirmar'),el('p',{},el('b',{},'Vagas: '),vagas),el('p',{},el('b',{},'Orientação: '),modo),el('p',{},el('b',{},'Valor: '),pagamento),o.orientacao_modalidade==='remunerada'&&o.orientacao_condicoes?el('p',{},el('b',{},'Condições: '),o.orientacao_condicoes):null,el('p',{},el('b',{},'Atendimento: '),atendimento),el('p',{},el('b',{},'Estágio no local de trabalho: '),o.local_estagio==='sim'?'Sim, pode acolher-te no local onde trabalha.':o.local_estagio==='combinar'?'Depende de cada caso. Combinam na conversa.':o.local_estagio==='nao'?'Não, só oferece orientação.':'Ainda não indicou.'),el('p',{style:'margin-top:14px;color:var(--ink2)'},'E-mail: ',mail));
  const right=el('div',{});
  if(o.tem_conta===false)right.append(ativarForm(o));
  else if(C.pedidosAtivos)right.append(pedidoForm(o));
  else right.append(el('h3',{},'Enviar mensagem'),el('p',{class:'notice',role:'status'},'As mensagens abrem em breve. Deixa o teu e-mail em baixo, em “Avisem-me”, e dizemos-te.'));
  return el('div',{class:'detail'},left,right)
}
function ativarForm(o){
  const f=el('form',{novalidate:''},el('h3',{},o.nome+' ainda não ativou o perfil'),
    el('p',{class:'notice',role:'status',style:'margin:0 0 12px'},'Não sabemos se tem vaga e ainda não é possível enviar-lhe mensagem aqui. Deixa o teu e-mail e avisamos-te quando o perfil estiver ativo.'),
    el('label',{for:'ae2'},'O teu e-mail'),el('input',{id:'ae2',name:'ae2',type:'email',autocomplete:'email',maxlength:'254',required:''}),
    el('label',{class:'check'},el('input',{name:'ac2',type:'checkbox'}),el('span',{},'Aceito que o Rumo Júnior guarde este e-mail para me avisar, até 12 meses. ',el('a',{href:'privacidade.html'},'Política de privacidade'))),
    el('button',{class:'btn',type:'submit'},'Avisem-me'));
  f.addEventListener('submit',async ev=>{ev.preventDefault();const b=f.querySelector('button');if(b.disabled)return;
    const e=f.ae2.value.trim();if(!/^\S+@\S+\.\S+$/.test(e))return toast('Confirma o e-mail.');
    if(!f.ac2.checked)return toast('Para enviar, aceita o tratamento do e-mail.');
    b.disabled=true;
    try{const r=await fetch(C.url+'/rest/v1/avisos',{method:'POST',headers:{...H,Prefer:'return=minimal'},body:JSON.stringify({orientador_id:o.id,email:e})});
      if(!r.ok&&r.status!==409)throw 0;f.replaceChildren(el('p',{role:'status',style:'font-weight:600;font-size:18px'},'Feito. Avisamos-te quando '+o.nome+' ativar o perfil.'))}
    catch(_){toast('Não foi possível guardar agora. Tenta de novo.');b.disabled=false}});
  return f
}
function pedidoForm(o){
  const f=el('form',{novalidate:''},el('h3',{},'Falar com '+o.nome),
    o.aberto!==true?el('p',{class:'notice',role:'status',style:'margin:0 0 12px'},o.aberto===false?o.nome+' indicou que não tem vaga neste momento. Podes escrever na mesma; responde se puder.':'Ainda não sabemos se '+o.nome+' tem vaga. Podes escrever na mesma.'):null,
    el('p',{class:'hint',style:'margin:0 0 12px'},'Abres uma conversa: podes enviar até 5 mensagens e '+o.nome+' também. Depois, '+o.nome+' decide se partilha o e-mail para continuarem por lá.'),
    el('label',{for:'pn'},'O teu nome'),el('input',{id:'pn',type:'text',autocomplete:'name',maxlength:'120',required:''}),
    el('label',{for:'pm'},'A tua primeira mensagem'),el('textarea',{id:'pm',rows:'4',maxlength:'500',required:'',placeholder:'Apresenta-te e diz o que procuras.'}),
    el('p',{class:'hint',style:'margin:-6px 0 14px'},'Podes escrever já, sem conta: no fim recebes uma ligação privada para voltar à conversa (se a perderes, perdes a conversa). ',el('a',{href:'junior.html'},'Com conta'),', as conversas ficam guardadas. Falas com até 2 orientadores no plano grátis.'),
    el('label',{class:'check'},el('input',{id:'pc',type:'checkbox'}),el('span',{},'Aceito que o Rumo Júnior guarde esta conversa e a mostre a '+o.nome+', até 12 meses. ',el('a',{href:'privacidade.html'},'Política de privacidade'))),
    el('button',{class:'btn',type:'submit'},'Iniciar conversa'));
  f.addEventListener('submit',async ev=>{ev.preventDefault();const b=f.querySelector('button');if(b.disabled)return;
    const n=f.pn.value.trim(),e='',m=f.pm.value.trim();
    if(n.length<2)return toast('Escreve o teu nome.');
    if(!m)return toast('Escreve a primeira mensagem.');
    if(!f.pc.checked)return toast('Para enviar, aceita o tratamento dos dados.');
    b.disabled=true;
    try{const r=await fetch('/api/conversa',{method:'POST',headers:{'X-RJ':'1','Content-Type':'application/json'},body:JSON.stringify({acao:'iniciar',orientador_id:o.id,nome:n,email:e||null,texto:m})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok||!d.token){toast(d.erro||'Não foi possível enviar agora. Tenta de novo.');b.disabled=false;return}
      location.href='conversa.html#'+d.token}
    catch(_){toast('Sem ligação. Verifica a internet e tenta de novo.');b.disabled=false}});
  return f
}
function avisoForm(){
  const f=$('#aviso-form');f.addEventListener('submit',async ev=>{ev.preventDefault();const b=f.querySelector('button');if(b.disabled)return;
    const e=f.ae.value.trim();if(!/^\S+@\S+\.\S+$/.test(e))return toast('Confirma o e-mail.');
    if(!f.ac.checked)return toast('Para enviar, aceita o tratamento do e-mail.');
    b.disabled=true;
    try{const r=await fetch(C.url+'/rest/v1/interessados',{method:'POST',headers:{...H,Prefer:'return=minimal'},body:JSON.stringify({email:e,perfil:f.ap.value})});
      if(!r.ok&&r.status!==409)throw 0;f.replaceChildren(el('p',{role:'status',style:'font-weight:600;font-size:18px'},'Feito. Avisamos-te quando houver novidades.'))}
    catch(_){toast('Não foi possível guardar agora. Tenta de novo.');b.disabled=false}})
}
function areaOpcoes(){
  const cont={};all.forEach(o=>areasDe(o).forEach(a=>{cont[a]=(cont[a]||0)+1}));
  const sel=$('#f-area');sel.replaceChildren(el('option',{value:''},'Todas as áreas'),...Object.keys(cont).sort((a,b)=>cont[b]-cont[a]||a.localeCompare(b,'pt')).map(a=>el('option',{value:a},a+' ('+cont[a]+')')));
  sel.value=area;
}
function filters(){
  zonaChips();
  $('#f-vaga').addEventListener('change',e=>{soVaga=e.target.checked;render()});
  $('#f-q').addEventListener('input',e=>{busca=e.target.value;render()});
  $('#f-area').addEventListener('change',e=>{area=e.target.value;render()});
  $('#f-local').addEventListener('change',e=>{local=e.target.value;render()});
  $('#f-clear').addEventListener('click',()=>{zona=null;soVaga=false;area='';local='';busca='';$('#f-vaga').checked=false;$('#f-q').value='';$('#f-area').value='';$('#f-local').value='';zonaChips();render()});
  const mais=$('#f-mais'),box=$('#f-more');
  const abrir=v=>{box.hidden=!v;mais.setAttribute('aria-expanded',String(v))};
  abrir(window.matchMedia('(min-width:901px)').matches);
  mais.addEventListener('click',()=>abrir(box.hidden));
}
function juniorForm(){
  const box=$('#procura-box');
  box.append(el('p',{class:'hint',style:'margin:0 0 14px'},'Com conta, guardas o perfil, acompanhas o estado da tua procura e voltas às tuas conversas. Quando combinares com um/a orientador/a, o teu perfil sai da lista.'),
    el('div',{class:'actions'},el('a',{class:'btn',href:'junior.html'},'Criar conta ou entrar')))
}
filters();avisoForm();juniorForm();load();
})();

// Nota discreta para quem tem conta grátis: só aparece com sessão de júnior e plano base.
(async function(){
  try{const r=await fetch('/api/junior',{headers:{'X-RJ':'1'},credentials:'same-origin'});if(!r.ok)return;
    const d=await r.json();const p=d&&d.perfil;const n=document.getElementById('pnote');
    if(p&&p.plano!=='premium'&&p.plano!=='plus'&&n)n.hidden=false}catch(_){}
})();
