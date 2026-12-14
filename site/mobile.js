(function(){
'use strict';
// Telemóvel: o menu do cabeçalho fica atrás de um botão (hambúrguer); o plano atual e "Atualizar plano" ficam sempre à vista.
const wrap=document.querySelector('header .wrap'),nav=document.querySelector('header nav');
if(!wrap||!nav)return;
const q=document.createElement('div');q.id='hquick';
const b=document.createElement('button');b.type='button';b.id='hmenu';b.className='hmenu';b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','hnav');b.setAttribute('aria-label','Abrir o menu');
b.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
nav.id='hnav';
wrap.insertBefore(q,nav);wrap.append(b);
function fechar(){nav.classList.remove('open');b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','Abrir o menu')}
b.addEventListener('click',()=>{const a=!nav.classList.contains('open');nav.classList.toggle('open',a);b.setAttribute('aria-expanded',String(a));b.setAttribute('aria-label',a?'Fechar o menu':'Abrir o menu')});
nav.addEventListener('click',e=>{if(e.target.closest('a,button'))setTimeout(fechar,0)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')fechar()});
document.addEventListener('click',e=>{if(nav.classList.contains('open')&&!e.target.closest('header'))fechar()});
})();
