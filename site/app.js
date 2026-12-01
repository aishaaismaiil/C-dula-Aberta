(function(){
const C=window.CEDULA,H={apikey:C.key,Authorization:'Bearer '+C.key,'Content-Type':'application/json'};
const $=s=>document.querySelector(s);
const ZONAS=[['N','Norte'],['C','Centro'],['L','Lisboa'],['S','Sul']];
let all=[],zona=null,soVaga=false,aberto=null;
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){if(k==='class')e.className=attrs[k];else if(k.startsWith('on'))e.addEventListener(k.slice(2),attrs[k]);else e.setAttribute(k,attrs[k])}kids.flat().forEach(c=>e.append(c));return e}
function ini(n){const p=n.replace(/\b(de|da|do|dos|das|e)\b/gi,'').trim().split(/\s+/);return((p[0]||'')[0]+(p.length>1?p[p.length-1][0]:'')).toUpperCase()}
function estado(o){return o.aberto===true?['Com vaga','b-on']:o.aberto===false?['Sem vaga','b-off']:['A confirmar','b-q']}
async function load(){
  try{const r=await fetch(C.url+'/rest/v1/orientadores?select=id,nome,cidade,zonas,area,aberto,vagas,sem_numero_fixo,foto_url&order=nome',{headers:H});
    if(!r.ok)throw new Error(r.status);all=await r.json();render()}
  catch(e){$('#rows').replaceChildren(el('p',{class:'notice'},'Não conseguimos carregar a lista agora. Tenta de novo daqui a pouco.'))}
}
function render(){
  const list=all.filter(o=>(!zona||(o.zonas||[]).includes(zona))&&(!soVaga||o.aberto===true));
  $('#count').textContent=all.filter(o=>o.aberto===true).length;
  const rows=$('#rows');rows.replaceChildren();
  if(!list.length){rows.append(el('div',{class:'row'},'Nenhum resultado com estes filtros. Tira um para ver mais.'));return}
  list.forEach(o=>{const [txt,cls]=estado(o);const isOpen=aberto===o.id;
    const av=el('span',{class:'av','aria-hidden':'true'},o.foto_url?el('img',{src:o.foto_url,alt:''}):ini(o.nome));
    const nm=el('button',{class:'name',type:'button','aria-expanded':String(isOpen),onclick:()=>{aberto=isOpen?null:o.id;render()}},o.nome);
    const row=el('div',{class:'row'},el('span',{class:'who'},av,nm),el('span',{},o.cidade||'A confirmar'),el('span',{},o.area||'A confirmar'),el('span',{class:'badge '+cls},txt),
      el('button',{class:'btn ghost',type:'button',onclick:()=>{aberto=isOpen?null:o.id;render()}},isOpen?'Fechar':'Ver detalhe'));
    rows.append(row);if(isOpen)rows.append(detail(o))})
}
function detail(o){
  const mail=el('span',{style:'font-weight:600'},'—');
  fetch(C.url+'/rest/v1/rpc/email_do_orientador',{method:'POST',headers:H,body:JSON.stringify({p_id:o.id})}).then(r=>r.json()).then(v=>{if(typeof v==='string'&&v){mail.replaceChildren(el('a',{href:'mailto:'+v},v))}else mail.textContent='Contacta através da Cédula Aberta'}).catch(()=>{mail.textContent='Contacta através da Cédula Aberta'});
  const vagas=o.aberto===true?(o.sem_numero_fixo?'Aberto a novos pedidos':(o.vagas!=null?o.vagas+' disponível(is)':'Aberto a novos pedidos')):o.aberto===false?'Sem vaga neste momento':'A confirmar com o/a orientador/a';
  const left=el('div',{},el('h3',{},'Sobre '+o.nome),el('p',{},el('b',{},'Zona: '),o.cidade||'A confirmar'),el('p',{},el('b',{},'Área: '),o.area||'A confirmar'),el('p',{},el('b',{},'Vagas: '),vagas),el('p',{style:'margin-top:14px;color:var(--ink2)'},'E-mail: ',mail));
  const right=el('div',{});
  if(C.pedidosAtivos)right.append(pedidoForm(o));
  else right.append(el('h3',{},'Enviar mensagem'),el('p',{class:'notice',role:'status'},'Os pedidos abrem assim que os orientadores confirmarem o perfil. Deixa o teu e-mail em baixo, em “Avisar-me”, e dizemos-te.'));
  return el('div',{class:'detail'},left,right)
}
function pedidoForm(o){
  const f=el('form',{novalidate:''},el('h3',{},'Pedir orientação a '+o.nome),
    el('label',{for:'pn'},'O teu nome'),el('input',{id:'pn',type:'text',autocomplete:'name',maxlength:'120',required:''}),
    el('label',{for:'pe'},'O teu e-mail'),el('input',{id:'pe',type:'email',autocomplete:'email',maxlength:'254',required:''}),
    el('label',{for:'pm'},'Mensagem (opcional)'),el('textarea',{id:'pm',rows:'4',maxlength:'1000'}),
    el('label',{class:'check'},el('input',{id:'pc',type:'checkbox'}),el('span',{},'Aceito que a Cédula Aberta envie estes dados a '+o.nome+' e os guarde até 12 meses. ',el('a',{href:'privacidade.html'},'Política de privacidade'))),
    el('button',{class:'btn',type:'submit'},'Enviar pedido'));
  f.addEventListener('submit',async ev=>{ev.preventDefault();const b=f.querySelector('button');if(b.disabled)return;
    const n=f.pn.value.trim(),e=f.pe.value.trim();
    if(n.length<2||!/^\S+@\S+\.\S+$/.test(e))return toast('Confirma o nome e o e-mail.');
    if(!f.pc.checked)return toast('Para enviar, aceita o tratamento dos dados.');
    b.disabled=true;
    try{const r=await fetch(C.url+'/rest/v1/pedidos',{method:'POST',headers:{...H,Prefer:'return=minimal'},body:JSON.stringify({orientador_id:o.id,nome_junior:n,email_junior:e,mensagem:f.pm.value.trim()||null})});
      if(!r.ok)throw 0;f.replaceChildren(el('p',{role:'status',style:'font-weight:600'},'Pedido enviado. '+o.nome+' responde-te por e-mail.'))}
    catch(_){toast('Não foi possível enviar agora. Tenta de novo.');b.disabled=false}});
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
function filters(){const z=$('#zonas');
  const mk=(lab,on,fn)=>{const b=el('button',{type:'button',class:'chip','aria-pressed':String(on)},lab);b.addEventListener('click',()=>{fn();filters();render()});return b};
  z.replaceChildren(mk('Todas',!zona,()=>zona=null),...ZONAS.map(([k,l])=>mk(l,zona===k,()=>zona=zona===k?null:k)),mk('Só com vaga',soVaga,()=>soVaga=!soVaga))}
filters();avisoForm();load();
})();
