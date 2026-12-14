(function(){
'use strict';
// Telemóvel da abertura: lista de conversas, toque simulado, conversa aberta e mensagens ao vivo. Se a pessoa preferir menos movimento, mostra só a conversa já completa.
const phone=document.getElementById('pv-chat');if(!phone)return;
if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
const lista=document.getElementById('pv-list'),th=document.getElementById('hero-chat-thread'),typ=document.getElementById('hero-typ'),first=document.getElementById('pl-first');
const msgs=[...th.querySelectorAll('.m.hb')];
let t=[];const w=(f,ms)=>{t.push(setTimeout(f,ms))};
function reset(){t.forEach(clearTimeout);t=[];msgs.forEach(m=>{m.style.display='none'});typ.hidden=true;first.classList.remove('tap');phone.hidden=true;lista.hidden=false}
function correr(){
  reset();
  w(()=>first.classList.add('tap'),1500);
  w(()=>{lista.hidden=true;phone.hidden=false},2100);
  let at=2700;
  msgs.forEach((m,i)=>{
    const dela=i%2===1;
    if(dela){w(()=>{typ.hidden=false;th.append(typ)},at);at+=1100}
    w(()=>{typ.hidden=true;m.style.display='';},at);at+=1500;
  });
  w(correr,at+6000);
}
if(document.visibilityState!=='hidden')correr();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')correr();else{t.forEach(clearTimeout);t=[]}});
})();
