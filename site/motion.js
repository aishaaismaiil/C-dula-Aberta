// Movimento contido: scroll suave (Lenis), uma abertura na página inicial, os cartões do topo
// (entram, flutuam devagar e seguem o rato), os números a contar e os cartões da lista a subir ao entrar no ecrã.
// Se as bibliotecas não carregarem, ou se a pessoa pediu menos movimento, o site fica como está.
(function(){
  var calmo=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(calmo||!window.gsap)return;
  var gsap=window.gsap,html=document.documentElement;
  html.classList.add('mv');

  if(window.Lenis){
    var lenis=new window.Lenis({lerp:0.11,wheelMultiplier:0.9,anchors:{offset:-8},
      prevent:function(n){return !!(n.closest&&n.closest('dialog,textarea,select'))}});
    gsap.ticker.add(function(t){lenis.raf(t*1000)});
    gsap.ticker.lagSmoothing(0);
  }

  // Abertura: uma só sequência, ao carregar.
  var h=document.querySelectorAll('.hero .badge-free,.hero h1,.hero .lead,.hero .ct,.hero .stats');
  if(h.length)gsap.fromTo(h,{autoAlpha:0,y:18},{autoAlpha:1,y:0,duration:.8,ease:'power3.out',stagger:.09,clearProps:'transform,opacity,visibility'});

  // Números: contam uma vez quando os dados chegam.
  function contar(el,n){var o={v:0};el.textContent='0';gsap.to(o,{v:n,duration:1.1,ease:'power2.out',onUpdate:function(){el.textContent=Math.round(o.v)},onComplete:function(){el.textContent=n}})}
  // Imagem do topo: a conversa aparece mensagem a mensagem, os pontos "a escrever" saltam,
  // o aviso do e-mail entra no fim; depois a janela flutua e segue o rato de leve.
  function topo(){
    var box=document.getElementById('vis');if(!box)return;
    var cw=box.querySelector('.cw'),msgs=gsap.utils.toArray('#vis .m'),chip=box.querySelector('.chip2'),pontos=gsap.utils.toArray('#vis .typ i');
    if(!cw)return;
    gsap.set(msgs,{autoAlpha:0,y:12});gsap.set(chip,{autoAlpha:0,y:16,scale:.96});
    var tl=gsap.timeline({delay:.2,defaults:{ease:'power3.out'}});
    tl.fromTo(cw,{autoAlpha:0,y:30},{autoAlpha:1,y:0,duration:.8});
    msgs.forEach(function(m,i){tl.to(m,{autoAlpha:1,y:0,duration:.45},i===0?'+=.1':'+=.7')});
    tl.to(chip,{autoAlpha:1,y:0,scale:1,duration:.55,ease:'back.out(1.6)'},'+=.5');
    tl.add(function(){
      gsap.to(pontos,{y:-4,duration:.4,ease:'sine.inOut',yoyo:true,repeat:-1,stagger:.12});
      gsap.to(cw,{y:-7,duration:3.6,ease:'sine.inOut',yoyo:true,repeat:-1});
      gsap.to(chip,{y:-5,duration:2.8,ease:'sine.inOut',yoyo:true,repeat:-1,delay:.4});
    });
    if(window.matchMedia('(hover:hover) and (pointer:fine)').matches){
      var qa=gsap.quickTo(cw,'x',{duration:.9,ease:'power3.out'}),qb=gsap.quickTo(chip,'x',{duration:.9,ease:'power3.out'});
      box.addEventListener('pointermove',function(e){
        var r=box.getBoundingClientRect(),nx=((e.clientX-r.left)/r.width-.5)*2;qa(-nx*12);qb(-nx*26)});
      box.addEventListener('pointerleave',function(){qa(0);qb(0)});
    }
  }
  var feitoDados=false;
  function dados(){
    if(feitoDados||!window.__rjDados)return;feitoDados=true;
    contar(document.getElementById('count'),window.__rjDados.vaga);
    contar(document.getElementById('total'),window.__rjDados.total);
  }
  if(window.__rjDados)dados();else document.addEventListener('rj:dados',dados);
  topo();

  // Cartões da lista: sobem ao entrar no ecrã, só na primeira apresentação (filtros e pesquisa não repetem o efeito).
  var rows=document.getElementById('rows');
  if(rows&&'IntersectionObserver' in window){
    var vistas=new WeakSet(),acabou=false;
    setTimeout(function(){acabou=true},2500);
    var io=new IntersectionObserver(function(es){
      var novas=es.filter(function(e){return e.isIntersecting&&!vistas.has(e.target)}).map(function(e){return e.target});
      novas.forEach(function(n){vistas.add(n);io.unobserve(n)});
      if(novas.length)gsap.fromTo(novas,{autoAlpha:0,y:14},{autoAlpha:1,y:0,duration:.5,ease:'power2.out',stagger:.05,clearProps:'transform,opacity,visibility'});
    },{rootMargin:'0px 0px -6% 0px'});
    var ver=function(){if(acabou)return;rows.querySelectorAll('.card').forEach(function(r){if(!vistas.has(r)&&!r.dataset.mv){r.dataset.mv='1';gsap.set(r,{autoAlpha:0});io.observe(r)}})};
    new MutationObserver(ver).observe(rows,{childList:true});ver();
  }
})();
