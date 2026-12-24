(function(){
'use strict';
// Conversa ao vivo (júnior e orientador/a). Máximo de 5 mensagens de cada lado (30 depois do acordo); no fim, e-mail por decisão do/a orientador/a.
function el(tag,attrs,...kids){const e=document.createElement(tag);for(const k in attrs||{}){const v=attrs[k];if(v===false||v==null)continue;if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}kids.flat().forEach(c=>{if(c!=null&&c!==false)e.append(c)});return e}
async function once(btn,fn){if(btn.disabled)return;btn.disabled=true;try{await fn()}finally{btn.disabled=false}}
function hora(t){try{const d=new Date(t);return d.toLocaleDateString('pt-PT',{day:'numeric',month:'short'})+', '+d.toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'})}catch(_){return ''}}
// opts: {modo:'junior'|'orientador', carregar(), enviar(texto), partilhar(bool)?, aviso(msg)}
function montar(opts){
  const modo=opts.modo,eu=modo==='junior'?'junior':'orientador',outro=modo==='junior'?'orientador':'junior';
  const raiz=el('div',{class:'chatbox'});
  const lista=el('div',{class:'chat',role:'log','aria-live':'polite','aria-label':'Mensagens'});
  const area=el('textarea',{rows:'2',maxlength:'500',placeholder:'Escreve a tua mensagem',style:'margin-bottom:8px'});
  const env=el('button',{class:'btn',type:'button'},'Enviar');
  const resto=el('p',{class:'hint',style:'margin:0 0 8px'});
  const compos=el('div',{class:'compos'},area,el('div',{class:'actions'},env),resto);
  const extra=el('div',{class:'chatextra'});
  const registo=el('div',{});
  let modoSel='online';
  const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Lisbon'});
  const fData=el('input',{type:'date',max:hoje,value:hoje});
  const fDur=el('select',{},[[30,'30 min'],[45,'45 min'],[60,'1 h'],[90,'1 h 30'],[120,'2 h'],[180,'3 h']].map(([v,t])=>el('option',{value:String(v),selected:v===60},t)));
  const fModo=el('select',{},el('option',{value:'online'},'Online'),el('option',{value:'presencial'},'Presencial'));
  const fOk=el('button',{class:'btn',type:'button'},'Guardar sessão');
  const forma=el('div',{hidden:true,style:'margin-top:12px'},el('label',{},'Data',fData),el('label',{},'Duração',fDur),el('label',{},'Formato',fModo),el('div',{class:'actions'},fOk));
  const abrirForma=el('button',{class:'btn',type:'button'},'Registar sessão');
  abrirForma.addEventListener('click',()=>{forma.hidden=!forma.hidden});
  fOk.addEventListener('click',()=>once(fOk,async()=>{
    if(!fData.value)return opts.aviso&&opts.aviso('Escolhe a data da sessão.');
    if(await sessao({acao:'registar',data:fData.value,minutos:Number(fDur.value),modo:fModo.value}))forma.hidden=true}));
  async function sessao(x){const r=await opts.sessao(x);if(r.ok){pintar(r.d.conversa);return true}opts.aviso&&opts.aviso(r.d.erro||'Não foi possível guardar.');return false}
  const horas=m=>(Math.floor(m/60)?Math.floor(m/60)+' h':'')+(m%60?' '+m%60+' min':'')||'0 h';
  const dia=d=>d.split('-').reverse().join('/');
  function descarregar(){
    const ok=c.sessoes.filter(s=>s.confirmada).slice().reverse();
    const folha=el('div',{id:'rj-folha'},el('h1',{},'Registo de orientação'),
      el('p',{},'Júnior: '+c.junior),el('p',{},'Orientador/a: '+c.orientador),
      el('table',{},el('thead',{},el('tr',{},el('th',{},'Data'),el('th',{},'Duração'),el('th',{},'Formato'))),
        el('tbody',{},ok.map(s=>el('tr',{},el('td',{},dia(s.data)),el('td',{},horas(s.minutos)),el('td',{},s.modo==='online'?'Online':'Presencial'))))),
      el('p',{},el('b',{},'Total confirmado: '+horas(ok.reduce((t,s)=>t+s.minutos,0)))),
      el('p',{},'Sessões confirmadas pelas duas pessoas no Rumo Júnior. Emitido a '+new Date().toLocaleDateString('pt-PT')+'. Documento de apoio: não substitui o registo oficial na Ordem dos Psicólogos Portugueses.'));
    document.body.append(folha);document.body.classList.add('rj-a-imprimir');
    const fim=()=>{folha.remove();document.body.classList.remove('rj-a-imprimir');window.removeEventListener('afterprint',fim)};
    window.addEventListener('afterprint',fim);window.print();
  }
  let formaVista=false;
  function pintarRegisto(){
    if(!c.acordo||!opts.sessao){registo.replaceChildren();formaVista=false;return}
    const total=c.sessoes.filter(s=>s.confirmada).reduce((t,s)=>t+s.minutos,0);
    const linhas=c.sessoes.map(s=>{
      const acoes=[];
      if(!s.confirmada&&s.por!==eu){const b=el('button',{class:'btn ghost',type:'button'},'Confirmar');b.addEventListener('click',()=>once(b,()=>sessao({acao:'confirmar',id:s.id})));acoes.push(b)}
      if(!s.confirmada&&s.por===eu){const b=el('button',{class:'link',type:'button'},'Apagar');b.addEventListener('click',()=>once(b,()=>sessao({acao:'apagar',id:s.id})));acoes.push(b)}
      return el('div',{class:'sessao'},el('span',{},dia(s.data)+' · '+horas(s.minutos)+' · '+(s.modo==='online'?'online':'presencial')),
        el('small',{},s.confirmada?'Confirmada':s.por===eu?'À espera de confirmação':'Falta a tua confirmação'),...acoes);
    });
    const pdf=el('button',{class:'link',type:'button'},'Descarregar PDF');pdf.addEventListener('click',descarregar);
    if(!formaVista){formaVista=true;forma.hidden=true}
    const lista=el('div',{},el('h3',{style:'margin:0 0 4px'},'Registo de orientação'),
      el('p',{style:'margin:0 0 10px'},'Total confirmado: ',el('b',{},horas(total))));
    let painel=registo.firstChild;
    if(!painel){painel=el('div',{class:'panel registo',style:'margin-top:16px'},lista,el('div',{class:'actions'},abrirForma),forma,el('div',{}));registo.append(painel)}
    else painel.replaceChild(lista,painel.firstChild);
    painel.lastChild.replaceChildren(...linhas,...(total?[el('p',{},pdf)]:[]));
  }
  raiz.append(lista,compos,extra,registo);
  let ultimo='',parar=false,c=null;
  function pintar(conv){
    c=conv;const minhas=modo==='junior'?c.restantes_junior:c.restantes_orientador;
    const fechada=c.estado==='recusado'||c.estado==='removido';
    const perto=lista.scrollTop+lista.clientHeight>=lista.scrollHeight-40;
    lista.replaceChildren(...c.mensagens.map(m=>{
      const bub=el('div',{class:'bub'+(m.de===eu?' eu':'')},el('span',{},m.texto),el('small',{},(m.de===eu?'Tu':(modo==='junior'?c.orientador:c.junior))+' · '+hora(m.em)));
      if(m.id&&!m.oculta&&typeof opts.denunciar==='function'){
        const report=el('button',{type:'button',class:'link',style:'display:block;margin-top:6px;font-size:12px'},'Denunciar mensagem');
        report.addEventListener('click',async()=>{
          const motivo=window.prompt('Indica o motivo da denúncia (5 a 500 caracteres):');
          if(motivo===null)return;
          if(motivo.trim().length<5||motivo.trim().length>500){opts.aviso&&opts.aviso('O motivo deve ter entre 5 e 500 caracteres.');return}
          const r=await opts.denunciar(m.id,motivo.trim());
          if(r&&r.ok){report.disabled=true;report.textContent='Denúncia enviada';opts.aviso&&opts.aviso('A denúncia foi enviada para análise.')}
          else opts.aviso&&opts.aviso((r&&r.d&&r.d.erro)||(r&&r.erro)||'Não foi possível denunciar.');
        });
        bub.append(report);
      }
      return bub;
    }));
    if(!lista.children.length)lista.append(el('p',{class:'hint'},'Ainda não há mensagens.'));
    if(perto||!ultimo)lista.scrollTop=lista.scrollHeight;
    const bloq=fechada||minhas<=0;
    area.disabled=bloq;env.disabled=bloq;
    compos.hidden=false;
    resto.textContent=fechada?'Esta conversa foi fechada.':minhas<=0?'Usaste as tuas '+(c.max||5)+' mensagens.':'Podes enviar mais '+minhas+(minhas===1?' mensagem.':' mensagens.');
    area.placeholder=bloq?'':'Escreve a tua mensagem';
    // E-mail
    const nos=[];
    if(modo==='junior'){
      if(c.email_orientador){
        const corpo=el('textarea',{rows:'4',maxlength:'1500',placeholder:'Escreve aqui o teu e-mail ao/à orientador/a',style:'margin-bottom:8px'});
        const abrir=el('a',{class:'btn',href:'#',role:'button'},'Abrir no meu e-mail');
        abrir.addEventListener('click',e=>{if(!corpo.value.trim()){e.preventDefault();opts.aviso&&opts.aviso('Escreve primeiro a mensagem.');return}
          abrir.href='mailto:'+c.email_orientador+'?subject='+encodeURIComponent('Rumo Júnior: orientação')+'&body='+encodeURIComponent(corpo.value)});
        nos.push(el('div',{class:'panel',style:'margin-top:16px'},el('h3',{style:'margin:0 0 6px'},'Escrever por e-mail'),
          el('p',{class:'hint',style:'margin:0 0 8px'},c.libertos?'E-mail de '+c.orientador+': ':c.orientador+(c.email_publico?' tem o e-mail visível no perfil: ':' partilhou o e-mail: '),el('b',{},c.email_orientador),'.'),
          corpo,el('div',{class:'actions'},abrir)));
      }else if(c.limite&&c.novo){
        nos.push(el('p',{class:'notice',style:'margin-top:16px'},'Chegaram ao limite de mensagens. '+(c.acordo?'':'Para continuarem, aceitem os dois a orientação.')));
      }else if(c.limite){
        nos.push(el('p',{class:'notice',style:'margin-top:16px'},c.email_decisao===false?c.orientador+' prefere não partilhar o e-mail. Podes experimentar outro/a orientador/a na lista.':'Chegaste ao limite de mensagens. Pedimos a '+c.orientador+' que partilhe o e-mail. Esta página atualiza sozinha quando responder.'));
      }
    }else{
      if(c.email_junior)nos.push(el('p',{class:'hint',style:'margin-top:12px'},'E-mail de '+c.junior+': ',el('a',{href:'mailto:'+c.email_junior},c.email_junior)));
      if(c.limite&&c.novo){
        if(!c.acordo)nos.push(el('p',{class:'notice',style:'margin-top:16px'},'Chegaram ao limite de mensagens. Para continuarem, aceitem os dois a orientação.'));
      }else if(c.limite&&!c.email_publico){
        if(c.email_decisao==null&&opts.partilhar){
          const sim=el('button',{class:'btn',type:'button'},'Sim, partilhar o meu e-mail'),nao=el('button',{class:'btn ghost',type:'button'},'Não');
          sim.addEventListener('click',()=>once(sim,()=>decidir(true)));nao.addEventListener('click',()=>once(nao,()=>decidir(false)));
          nos.push(el('div',{class:'notice',style:'margin-top:16px'},el('p',{style:'margin:0 0 10px'},'A conversa com '+c.junior+' chegou ao limite de mensagens. Queres partilhar o teu e-mail para continuarem por e-mail?'),el('div',{class:'actions'},sim,nao)));
        }else nos.push(el('p',{class:'hint',style:'margin-top:12px'},c.email_decisao===true?'Partilhaste o teu e-mail com '+c.junior+'.':'Escolheste não partilhar o teu e-mail.'));
      }else if(c.limite&&c.email_publico)nos.push(el('p',{class:'hint',style:'margin-top:12px'},'O teu e-mail é público no perfil, por isso '+c.junior+' pode escrever-te por e-mail.'));
    }
    // Acordo: quando os dois aceitam, a vaga do orientador desce uma e o júnior fica "Já com orientador".
    const nomeOutro=modo==='junior'?c.orientador:c.junior,eleAceitou=modo==='junior'?c.aceite_orientador:c.aceite_junior,euAceitei=modo==='junior'?c.aceite_junior:c.aceite_orientador;
    const temResposta=c.mensagens.some(m=>m.de==='orientador');
    if(c.acordo){
      nos.push(el('p',{class:'notice',style:'margin-top:16px',role:'status'},modo==='junior'?'Acordo fechado com '+c.orientador+'. O teu estado passou a “Já com orientador” e a vaga foi atualizada.':'Acordo fechado com '+c.junior+'. A tua vaga desceu uma.'));
      if(c.novo&&!c.libertos){
        const paga=c.modalidade==='remunerada',pronta=c.pagamentos_prontos;
        const texto=modo==='junior'
          ?(paga&&pronta?'Os e-mails aparecem depois do primeiro pagamento. Até lá, falem por aqui.':c.orientador+(paga?' ainda está a preparar os pagamentos.':' ainda não indicou se a orientação é paga ou gratuita.')+' Até lá, falem por aqui.')
          :(paga&&pronta?'Os e-mails aparecem depois de '+c.junior+' fazer o primeiro pagamento.':(paga?'Falta preparares os pagamentos. Os e-mails aparecem depois do primeiro pagamento.':'Falta indicares no teu perfil se a orientação é paga ou gratuita.'));
        nos.push(el('p',{class:'hint',style:'margin-top:10px'},texto));
        if(modo==='orientador'&&!(paga&&pronta))nos.push(el('p',{},el('a',{href:paga?'pagamentos-orientacao.html':'orientadores.html?ir=editar'},paga?'Preparar pagamentos':'Indicar no perfil')));
        if(modo==='junior'&&paga&&c.sem_conta)nos.push(el('div',{class:'actions'},el('a',{class:'btn',href:'junior.html',target:'_blank',rel:'noopener'},'Criar conta ou entrar para pagar')),el('p',{class:'hint'},'Depois de entrares, volta a abrir esta página.'));
      }
    }else if(!fechada&&temResposta&&opts.aceitar){
      const ac=el('button',{class:'btn',type:'button'},euAceitei?'Aceitaste':(eleAceitou?'Aceitar e fechar acordo':'Aceitar esta orientação'));
      ac.disabled=euAceitei;
      const mail=modo==='junior'&&c.falta_email&&!euAceitei?el('input',{type:'email',maxlength:'254',autocomplete:'email',placeholder:'O teu e-mail','aria-label':'O teu e-mail',style:'margin-bottom:10px;width:100%'}):null;
      ac.addEventListener('click',()=>once(ac,async()=>{
        if(mail&&!/^\S+@\S+\.\S+$/.test(mail.value.trim()))return opts.aviso&&opts.aviso('Escreve o teu e-mail para aceitar. Ainda não é mostrado agora.');
        const r=await opts.aceitar(mail?mail.value.trim():undefined);if(r.ok)pintar(r.d.conversa);else opts.aviso&&opts.aviso(r.d.erro||'Não foi possível guardar.')}));
      nos.push(el('div',{class:'panel',style:'margin-top:16px'},el('h3',{style:'margin:0 0 6px'},'Combinaram?'),
        el('p',{class:'hint',style:'margin:0 0 10px'},(c.novo?'Ao aceitar, concordas com os Termos de utilização; os e-mails só aparecem depois do primeiro pagamento (ou logo, se for gratuita). ':'')+(eleAceitou?nomeOutro+' já aceitou.':euAceitei?'À espera que '+nomeOutro+' aceite.':'Quando os dois aceitarem, a vaga de '+(modo==='junior'?c.orientador:'tu')+' desce uma e o perfil do júnior passa a “Já com orientador”.')),
        mail,el('div',{class:'actions'},ac)));
    }
    const antes=extra.querySelector('input[type=email]'),escrito=antes&&antes.value;
    extra.replaceChildren(...nos);
    const depois=extra.querySelector('input[type=email]');if(depois&&escrito)depois.value=escrito;
    pintarRegisto();
    ultimo=JSON.stringify(c);
  }
  async function decidir(v){const r=await opts.partilhar(v);if(r.ok)pintar(r.d.conversa);else opts.aviso&&opts.aviso(r.d.erro||'Não foi possível guardar.')}
  env.addEventListener('click',()=>once(env,async()=>{
    const t=area.value.trim();if(!t)return;
    const r=await opts.enviar(t);
    if(!r.ok)return opts.aviso&&opts.aviso(r.d.erro||'Não foi possível enviar.');
    area.value='';pintar(r.d.conversa)}));
  async function atualizar(){
    if(parar||document.hidden)return;
    const r=await opts.carregar();
    if(r&&r.ok&&JSON.stringify(r.d.conversa)!==ultimo)pintar(r.d.conversa);
    return r;
  }
  const iv=setInterval(()=>{if(!raiz.isConnected){parar=true;clearInterval(iv);return}atualizar()},5000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizar()});
  return {raiz,atualizar,destruir:()=>{parar=true;clearInterval(iv)}};
}
window.RJChat={montar,el,once};
})();
