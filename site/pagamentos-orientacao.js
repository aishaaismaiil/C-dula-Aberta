(function(){
'use strict';
const $=s=>document.querySelector(s),status=$('#status'),dados=$('#dados'),termos=$('#termos'),ligar=$('#ligar'),aceite=$('#aceite'),aceitar=$('#aceitar');
async function api(method,body){const r=await fetch('/api/pagamentos-orientacao',{method,credentials:'same-origin',headers:{'X-RJ':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));return{ok:r.ok,status:r.status,d}}
function aviso(t){status.textContent=t}
function el(tag,attrs,...kids){const n=document.createElement(tag);for(const k in attrs||{}){if(k==='class')n.className=attrs[k];else n.setAttribute(k,attrs[k])}kids.flat().forEach(x=>{if(x!=null)n.append(x)});return n}
let estado=null;
async function carregar(){
 aviso('A verificar a sessão e a ligação Stripe…');dados.replaceChildren();ligar.hidden=true;termos.hidden=true;
 const r=await api('GET');
 if(!r.ok){aviso(r.status===401?'Inicia sessão na área do orientador.':r.status===403?'Esta área só está disponível para orientadores com perfil ativo.':'Não foi possível consultar a configuração.');return}
 estado=r.d.estado;aviso('');
 dados.append(
  el('p',{},'Estado da conta: '+(estado.account_id?'ligada':'ainda não ligada')),
  el('p',{},'Verificação Stripe: '+(estado.details_submitted?'dados submetidos':'por concluir')),
  el('p',{},'Receber pagamentos: '+(estado.charges_enabled?'ativo':'por validar')),
  el('p',{},'Transferências: '+(estado.payouts_enabled?'ativas':'por validar')),
  el('p',{},'Pagamentos de orientação na plataforma: '+(estado.pagamentos_ativos?'ativos':'desativados'))
 );
 ligar.hidden=false;ligar.textContent=estado.account_id?'Continuar/verificar conta Stripe':'Configurar conta Stripe';
 if(estado.termos_versao){
  termos.hidden=false;
  $('#termos-texto').textContent='Versão '+estado.termos_versao+'. Comissão da plataforma: 10% do valor bruto de cada pagamento concluído. As taxas de processamento cobradas pela Stripe são suportadas pelo orientador e deduzidas no cálculo do valor líquido a receber, de acordo com os preços e regras da Stripe em vigor. O valor líquido final depende das taxas efetivamente aplicadas e será apurado após o processamento. Estas condições aplicam-se apenas a novas orientações abrangidas pelo novo regime comercial, não sendo aplicadas retroativamente a contactos anteriores a 22/12/2026. A ligação de uma conta Stripe não ativa, por si só, cobranças. Só devem ser iniciadas sessões remuneradas através da plataforma depois de o Rumo Júnior anunciar a ativação dos pagamentos. Cancelamento antes de a orientação começar: o júnior recebe de volta todo o valor. Depois de começar: é devolvida só a parte ainda não prestada; uma sessão já realizada não é reembolsada. Num reembolso total, o Rumo Júnior devolve a comissão de 10%; a taxa que a Stripe não devolver fica a cargo do orientador. Reclamações para rumojunior.pt@gmail.com, com resposta em 10 dias úteis. Texto completo nos Termos de Utilização.';
  if(estado.termos_aceites){aceite.checked=true;aceite.disabled=true;aceitar.disabled=true;aceitar.textContent='Termos aceites'}
  else{aceite.checked=false;aceite.disabled=false;aceitar.disabled=true;aceitar.textContent='Aceitar termos de pagamento'}
 }else{
  aviso('Conta consultada. Os termos definitivos ainda não foram publicados; não é possível aceitá-los nem ativar pagamentos.');
 }
}
ligar.addEventListener('click',async()=>{
 ligar.disabled=true;aviso('A abrir a configuração segura da Stripe…');
 const r=await api('POST',{acao:'onboarding'});
 if(!r.ok){aviso(r.d.erro||'Não foi possível abrir a Stripe.');ligar.disabled=false;return}
 location.href=r.d.url;
});
aceite.addEventListener('change',()=>{aceitar.disabled=!aceite.checked||!!(estado&&estado.termos_aceites)});
aceitar.addEventListener('click',async()=>{
 if(!estado||!estado.termos_versao||!aceite.checked)return;
 aceitar.disabled=true;aviso('A registar a aceitação…');
 const r=await api('POST',{acao:'aceitar_termos',versao:estado.termos_versao});
 if(!r.ok){aviso(r.d.erro||'Não foi possível registar a aceitação.');aceitar.disabled=false;return}
 aviso('Aceitação registada.');await carregar();
});
async function historico(){
 const r=await fetch('/api/pagamentos-orientacao?historico=orientador',{credentials:'same-origin',headers:{'X-RJ':'1'}}).catch(()=>null);
 const d=r&&r.ok?await r.json().catch(()=>({})):{};
 if(!d.pagamentos||!d.pagamentos.length)return;
 const eur=v=>v.toLocaleString('pt-PT',{style:'currency',currency:'EUR'});
 $('#historico-lista').replaceChildren(...d.pagamentos.map(p=>el('li',{},
  el('span',{},el('b',{},p.com),' · '+new Date(p.data).toLocaleDateString('pt-PT')+' · '+eur(p.valor)+' · comissão '+eur(p.comissao)),
  el('span',{class:'tg'+(p.estado==='pago'?' ok':'')},p.estado==='reembolsado'?'Reembolsado':p.reembolsado>0?'Reembolsado em parte ('+eur(p.reembolsado)+')':'Pago'))));
 $('#historico').hidden=false;
}
$('#atualizar').addEventListener('click',carregar);
historico();
carregar();
})();