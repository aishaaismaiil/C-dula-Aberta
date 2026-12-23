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
 estado=r.d.estado;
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
  $('#termos-texto').textContent='Versão disponível: '+estado.termos_versao+'. A aceitação fica registada com data e conta autenticada.';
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
$('#atualizar').addEventListener('click',carregar);
carregar();
})();