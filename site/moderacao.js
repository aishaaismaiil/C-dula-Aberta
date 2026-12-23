(function(){
'use strict';
const $=s=>document.querySelector(s),fila=$('#fila'),status=$('#status');
function el(tag,attrs,...kids){const n=document.createElement(tag);for(const k in attrs||{}){if(k==='class')n.className=attrs[k];else if(k.startsWith('on'))n.addEventListener(k.slice(2),attrs[k]);else n.setAttribute(k,attrs[k])}kids.flat().forEach(x=>{if(x!=null)n.append(x)});return n}
function aviso(t){status.textContent=t}
async function api(method,body){const r=await fetch('/api/moderacao',{method,credentials:'same-origin',headers:{'X-RJ':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));return{ok:r.ok,status:r.status,d}}
function data(t){try{return new Date(t).toLocaleString('pt-PT')}catch(_){return t||''}}
function render(items){
 fila.replaceChildren();
 if(!items.length){fila.append(el('div',{class:'mod-empty'},'Não há denúncias pendentes.'));return}
 items.forEach(x=>{
  const card=el('article',{class:'mod-item'});
  card.append(el('p',{class:'mod-meta'},'Denúncia · '+data(x.criada_em)+' · '+(x.denunciante_tipo==='junior'?'Júnior':'Orientador')),
    el('p',{class:'mod-meta'},'Orientador: '+(x.orientador||'—')+' · Júnior: '+(x.junior||'—')),
    el('p',{class:'mod-meta'},'Autor da mensagem: '+(x.autor||'—')+' · '+data(x.mensagem_em)),
    el('p',{style:'margin:0 0 6px;font-weight:600'},'Mensagem'),
    el('div',{class:'mod-msg'},x.mensagem||'[sem conteúdo]'),
    el('p',{style:'margin:12px 0 0'},el('b',{},'Motivo da denúncia: '),x.motivo||'—'));
  const note=el('textarea',{rows:'2',maxlength:'1000',placeholder:'Nota interna opcional (máx. 1000 caracteres)'});
  const hide=el('button',{class:'btn',type:'button'},'Ocultar mensagem');
  const archive=el('button',{class:'btn ghost',type:'button'},'Arquivar denúncia');
  const decide=async(acao,btn)=>{
    if(btn.disabled)return;btn.disabled=true;
    const r=await api('POST',{acao:'decidir',denuncia_id:x.denuncia_id,decisao:acao,nota:note.value.trim()});
    if(!r.ok){aviso(r.d.erro||'Não foi possível guardar a decisão.');btn.disabled=false;return}
    aviso(acao==='ocultar'?'Mensagem ocultada; o registo original foi preservado.':'Denúncia arquivada.');
    await carregar();
  };
  hide.addEventListener('click',()=>decide('ocultar',hide));
  archive.addEventListener('click',()=>decide('arquivar',archive));
  card.append(note,el('div',{class:'mod-actions'},hide,archive));
  fila.append(card);
 });
}
async function carregar(){
 aviso('A carregar a fila…');fila.replaceChildren();
 try{
  const r=await api('GET');
  if(!r.ok){aviso(r.status===401?'Inicia sessão na área do orientador e volta a esta página.':r.status===403?'A conta atual não tem permissões de administração.':'Não foi possível carregar a fila.');return}
  aviso('Denúncias pendentes: '+r.d.denuncias.length);
  render(r.d.denuncias);
 }catch(_){aviso('Sem ligação. Tenta novamente.')}
}
$('#refresh').addEventListener('click',carregar);
carregar();
})();