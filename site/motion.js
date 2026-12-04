// Movimento contido: scroll suave (Lenis) e duas entradas (cabeçalho da página e linhas da lista).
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
  var h=document.querySelectorAll('.hero .eyebrow,.hero h1,.hero .lead,.hero .cta');
  gsap.fromTo(h,{autoAlpha:0,y:18},{autoAlpha:1,y:0,duration:.8,ease:'power3.out',stagger:.09,clearProps:'transform,opacity,visibility'});

  // Linhas da lista: sobem ligeiramente ao entrar no ecrã, uma vez.
  var rows=document.getElementById('rows');
  if(rows&&'IntersectionObserver' in window){
    var vistas=new WeakSet(),pend=[],t=0;
    var io=new IntersectionObserver(function(es){
      var novas=es.filter(function(e){return e.isIntersecting&&!vistas.has(e.target)}).map(function(e){return e.target});
      novas.forEach(function(n){vistas.add(n);io.unobserve(n)});
      if(novas.length)gsap.fromTo(novas,{autoAlpha:0,y:12},{autoAlpha:1,y:0,duration:.5,ease:'power2.out',stagger:.04,clearProps:'transform,opacity,visibility'});
    },{rootMargin:'0px 0px -6% 0px'});
    var ver=function(){rows.querySelectorAll('.row:not(.head)').forEach(function(r){if(!vistas.has(r)&&!r.dataset.mv){r.dataset.mv='1';gsap.set(r,{autoAlpha:0});io.observe(r)}})};
    new MutationObserver(ver).observe(rows,{childList:true});ver();
  }
})();
