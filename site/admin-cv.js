(function(){
'use strict';
// Página só da administradora. A permissão é verificada no servidor em cada pedido; esta página não decide nada.
const app=document.getElementById('app');
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}for(const c of kids.flat())if(c!=null&&c!==false)e.append(c.nodeType?c:document.createTextNode(c));return e}
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',5000)}
async function api(body){
  try{const r=await fetch('/api/cv',{method:'POST',headers:{'X-RJ':'1','Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(body)});
    let d={};try{d=await r.json()}catch(_){}return {ok:r.ok,status:r.status,d}}
  catch(_){return {ok:false,status:0,d:{erro:'Sem ligação.'}}}
}
async function once(btn,fn){if(btn.disabled)return;btn.disabled=true;try{await fn()}finally{btn.disabled=false}}
const lerPdf=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no();r.readAsDataURL(f)});
async function carregar(){
  const r=await api({acao:'admin_lista'});
  if(r.status===401)return app.replaceChildren(el('p',{class:'sub'},'Entra primeiro na tua conta em ',el('a',{href:'orientadores.html'},'Entrar'),' e volta a esta página.'));
  if(!r.ok)return app.replaceChildren(el('p',{class:'sub'},'Sem permissão para ver esta página.'));
  const ps=r.d.pedidos||[],pend=ps.filter(p=>p.estado==='pendente'&&!p.apagado);
  const lim=el('button',{class:'btn ghost',type:'button',onclick:ev=>once(ev.currentTarget,async()=>{const x=await api({acao:'admin_apagar_antigos'});toast(x.ok?x.d.apagados+' CV(s) apagado(s).':(x.d.erro||'Erro.'));carregar()})},'Apagar CVs respondidos há mais de 30 dias');
  const cartoes=ps.map(p=>{
    const c=el('div',{class:'panel',style:'margin-top:14px'},
      el('h2',{style:'font-size:1.05rem;margin:0 0 4px'},(p.nome||'Sem nome')+' · '+(p.tipo==='melhoria'?'avaliação e versão melhorada':'avaliação escrita')+' · plano '+(p.plano||'?')),
      el('p',{class:'hint',style:'margin:0 0 10px'},new Date(p.criado_em).toLocaleDateString('pt-PT')+' · '+(p.apagado?'CV apagado':p.estado==='pendente'?'Por avaliar':'Respondido')));
    if(p.nota)c.append(el('p',{},'Nota: '+p.nota));
    if(p.apagado)return c;
    c.append(el('button',{class:'btn ghost',type:'button',style:'margin-bottom:12px',onclick:ev=>once(ev.currentTarget,async()=>{const x=await api({acao:'admin_ver',id:p.id});if(!x.ok||!x.d.url)return toast(x.d.erro||'Não foi possível abrir.');window.open(x.d.url,'_blank','noopener')})},'Abrir o CV'));
    if(p.estado==='pendente'){
      const f=el('form',{novalidate:true},el('label',{},'A tua avaliação'),el('textarea',{rows:'8',maxlength:'8000',placeholder:'Pontos fortes, o que mudar e porquê…'}),
        p.tipo==='melhoria'?el('label',{},'Versão melhorada (PDF, até 2 MB)'):null,p.tipo==='melhoria'?el('input',{type:'file',accept:'application/pdf,.pdf'}):null,
        el('button',{class:'btn',type:'submit'},'Enviar resposta'));
      f.addEventListener('submit',ev=>{ev.preventDefault();once(f.querySelector('button'),async()=>{
        const ta=f.querySelector('textarea'),fi=f.querySelector('input[type=file]');
        if(ta.value.trim().length<20)return toast('Escreve uma avaliação um pouco mais completa.');
        if(p.tipo==='melhoria'&&!(fi&&fi.files[0]))return toast('Anexa a versão melhorada em PDF.');
        const dados=fi&&fi.files[0]?await lerPdf(fi.files[0]):undefined;
        const x=await api({acao:'admin_responder',id:p.id,avaliacao:ta.value,dados});
        if(!x.ok)return toast(x.d.erro||'Não foi possível enviar.');
        toast('Resposta enviada. A pessoa recebeu um e-mail.');carregar()})});
      c.append(f);
    }else if(p.avaliacao)c.append(el('p',{style:'white-space:pre-wrap'},p.avaliacao));
    return c;
  });
  app.replaceChildren(el('h1',{},'CVs por avaliar'),el('p',{class:'sub'},pend.length+' por avaliar'),lim,...cartoes);
}
carregar();
})();
