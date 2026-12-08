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
  // Cartões do topo: entram em sequência, depois flutuam e seguem o rato com profundidades diferentes.
  function topo(){
    var box=document.getElementById('vis');if(!box)return;
    var cs=gsap.utils.toArray('#vis .c');if(!cs.length)return;
    gsap.fromTo(cs,{autoAlpha:0,y:34},{autoAlpha:1,y:0,duration:.8,ease:'power3.out',stagger:.14,delay:.15,onComplete:function(){
      cs.forEach(function(c,i){gsap.to(c,{y:-8-i*2,duration:3.2+i*.7,ease:'sine.inOut',yoyo:true,repeat:-1,delay:i*.35})});
    }});
    if(window.matchMedia('(hover:hover) and (pointer:fine)').matches){
      var qx=cs.map(function(c){return gsap.quickTo(c,'x',{duration:.9,ease:'power3.out'})});
      var prof=[14,24,34];
      box.parentNode.addEventListener('pointermove',function(e){
        var r=box.getBoundingClientRect(),nx=((e.clientX-r.left)/r.width-.5)*2;
        qx.forEach(function(f,i){f(-nx*prof[i%3])})});
      box.parentNode.addEventListener('pointerleave',function(){qx.forEach(function(f){f(0)})});
    }
  }
  var feitoDados=false;
  function dados(){
    if(feitoDados||!window.__rjDados)return;feitoDados=true;
    contar(document.getElementById('count'),window.__rjDados.vaga);
    contar(document.getElementById('total'),window.__rjDados.total);
    topo();
  }
  if(window.__rjDados)dados();else document.addEventListener('rj:dados',dados);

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
