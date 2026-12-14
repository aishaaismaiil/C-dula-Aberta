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
    // As caixas ficam sempre quietas; só as mensagens do exemplo aparecem uma a uma e os pontos "a escrever" saltam.
    var box=document.getElementById('vis');if(!box)return;
    var msgs=gsap.utils.toArray('#vis .m'),pontos=gsap.utils.toArray('#vis .typ i');
    if(!msgs.length)return;
    gsap.set(msgs,{autoAlpha:0,y:8});
    var tl=gsap.timeline({delay:.5,defaults:{ease:'power3.out'}});
    msgs.forEach(function(x,i){tl.to(x,{autoAlpha:1,y:0,duration:.45},i===0?'+=.1':'+=.9')});
    tl.add(function(){gsap.to(pontos,{y:-3,duration:.4,ease:'sine.inOut',yoyo:true,repeat:-1,stagger:.12})});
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
