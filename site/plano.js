(function(){
'use strict';
// Plano atual sempre visível no cabeçalho e botão "Atualizar plano" (estilo LinkedIn) com o que cada plano oferece.
const nav=document.querySelector('header nav');if(!nav)return;
const NOMES={base:'Grátis',premium:'Premium',plus:'Plus'};
const euros=c=>(c/100).toLocaleString('pt-PT',{minimumFractionDigits:c%100?2:0})+' €';
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}for(const c of kids.flat())if(c!=null&&c!==false)e.append(c.nodeType?c:document.createTextNode(c));return e}
async function get(p){try{const r=await fetch('/api/'+p,{headers:{'X-RJ':'1'},credentials:'same-origin'});return r.ok?await r.json():null}catch(_){return null}}
async function post(b){try{const r=await fetch('/api/junior',{method:'POST',headers:{'X-RJ':'1','Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(b)});let d={};try{d=await r.json()}catch(_){}return{ok:r.ok,d}}catch(_){return{ok:false,d:{erro:'Sem ligação. Verifica a internet e tenta de novo.'}}}}
const movel=window.matchMedia('(max-width:820px)').matches;
function pos(n){const a=document.getElementById('sair')||document.getElementById('entrar');return a}
function poe(e){const h=document.getElementById('hquick');if(movel&&h){h.append(e);return}const ref=pos();ref?nav.insertBefore(e,ref):nav.append(e)}
function tag(texto,mais){const t=el('span',{class:'tg planotag'+(mais?' ok':''),id:'rj-plano',role:'status'},texto);poe(t);return t}
function abrir(d){
  const atual=d.perfil.plano||'base';
  const feat={
    base:['Perfil visível a orientadores','Falar com até 2 orientadores','Chat com cada orientador'],
    premium:['Tudo do Grátis','Falar com até 10 orientadores','Favoritos e alertas de vaga','Avaliação escrita do teu CV'],
    plus:['Tudo do Premium','Radar de vagas','Painel de candidaturas','Avaliação do CV e versão melhorada']};
  const preco={base:'0 €',premium:euros(d.preco||500),plus:euros(d.precoPlus||1200)};
  const ordem=['base','premium'].concat(d.plusAtivo?['plus']:[]);
  const nivel=k=>ordem.indexOf(k);
  const dlg=el('dialog',{'aria-labelledby':'rj-pl-t',class:'dplanos'},
    el('h2',{id:'rj-pl-t',style:'margin:0 0 4px'},'O que cada plano oferece'),
    el('p',{class:'hint',style:'margin:0 0 16px'},'O teu plano atual: '+NOMES[atual]+'. Pagamento único, 12 meses, sem renovação automática. Não reembolsável, salvo o que a lei exigir.'),
    el('div',{class:'dpg'},...ordem.map(k=>{
      const eAtual=k===atual,sobe=nivel(k)>nivel(atual);
      const dif=atual==='premium'&&k==='plus'?euros(Math.max(100,(d.precoPlus||1200)-(d.preco||500))):null;
      const b=eAtual?el('p',{class:'tg ok',style:'margin:0;align-self:flex-start'},'O teu plano'):sobe?el('button',{class:'btn',type:'button',onclick:async e=>{const x=e.currentTarget;if(x.disabled)return;x.disabled=true;const r=await post({acao:'checkout',plano:k==='plus'?'plus':'premium'});if(r.ok&&r.d.url)location.href=r.d.url;else{x.disabled=false;alert(r.d.erro||'Não foi possível abrir o pagamento.')}}},dif?'Passar a '+NOMES[k]+' por '+dif:'Passar a '+NOMES[k]):null;
      return el('section',{class:'dp'+(eAtual?' on':'')},el('h3',{},NOMES[k]),el('p',{class:'dpr'},preco[k]),el('ul',{},...feat[k].map(t=>el('li',{},t))),b)})),
    el('div',{class:'actions',style:'margin-top:16px'},el('a',{class:'linkbtn',href:'junior.html?plano=1'},'Ver na minha área'),el('button',{class:'btn ghost',type:'button',onclick:()=>dlg.close()},'Fechar')));
  document.body.append(dlg);dlg.showModal();dlg.addEventListener('close',()=>dlg.remove());
}
(async function(){
  const j=await get('junior');
  if(j&&j.perfil){
    const p=j.perfil.plano||'base';
    if(!document.querySelector('a.cvlink')){const a=el('a',{class:'cvlink',href:'junior.html?cv=1'},'O meu CV');const ref=pos();ref?nav.insertBefore(a,ref):nav.append(a)}
    tag('Plano '+NOMES[p],p!=='base');
    if(p!=='plus'){
      const b=el('button',{class:'btn upg',type:'button',onclick:()=>abrir(j)},'Atualizar plano');
      poe(b);
    }else{
      const b=el('button',{class:'linkbtn',type:'button',onclick:()=>abrir(j)},'Ver planos');
      poe(b);
    }
    return;
  }
  const o=await get('eu');
  if(o&&o.perfil)tag('Perfil grátis',false);
})();
})();
