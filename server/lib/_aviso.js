'use strict';
// Aviso por e-mail ao/à júnior quando o pedido é aceite ou recusado.
// Só funciona se BREVO_API_KEY existir no Vercel; sem chave, não faz nada (falha em silêncio).
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function avisarJunior({ para, nomeJunior, nomeOrientador, estado }) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !para || !['aceite', 'recusado'].includes(estado)) return false;
  const aceite = estado === 'aceite';
  const assunto = aceite ? 'O teu pedido foi aceite' : 'Resposta ao teu pedido';
  const texto = aceite
    ? `${esc(nomeOrientador)} respondeu ao teu pedido e aceitou conversar. Continua na conversa no Rumo Júnior (na ligação que guardaste ou na tua área). Depois de os dois aceitarem a orientação, os e-mails são partilhados com o primeiro pagamento (ou logo, se for gratuita).`
    : `${esc(nomeOrientador)} não tem disponibilidade neste momento. Há outros orientadores com vaga em https://rumojunior.com.`;
  const html = `<p>Olá ${esc(nomeJunior)},</p><p>${texto}</p><p style="color:#666;font-size:12px">Recebeste este e-mail porque enviaste um pedido no Rumo Júnior. Não vamos enviar mais mensagens a menos que faças outro pedido. Rumo Júnior é independente e gratuito.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Rumo Júnior', email: 'ola@rumojunior.com' }, to: [{ email: para }], subject: assunto, htmlContent: html })
    });
    return r.ok;
  } catch (_) { return false; }
}

async function avisarVaga({ para, nomeJunior, orientador, cidade }) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !para) return false;
  const html = `<p>Olá ${esc(nomeJunior)},</p><p>${esc(orientador)}${cidade ? ' (' + esc(cidade) + ')' : ''}, um dos teus favoritos, abriu uma vaga.</p><p><a href="https://rumojunior.com/">Ver no Rumo Júnior</a></p><p style="color:#666;font-size:12px">Recebes este alerta por teres o plano Premium e alertas ligados. Podes desligá-los na tua área, em Favoritos.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Rumo Júnior', email: 'ola@rumojunior.com' }, to: [{ email: para }], subject: 'Um favorito abriu uma vaga', htmlContent: html })
    });
    return r.ok;
  } catch (_) { return false; }
}
async function avisarLocalEstagio({ para, nome }) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !para) return false;
  const html = `<p>Olá ${esc(nome)},</p><p>Muitos psicólogos juniores só procuram orientador depois de terem local de estágio. Por isso, juntámos ao Rumo Júnior uma pergunta nova: <b>a tua orientação pode incluir estágio no teu local de trabalho?</b></p><p>Basta escolher uma de três respostas (sim, depende, ou só orientação). Fica visível no teu perfil público e ajuda os júniores a perceber se podes acolhê-los.</p><p><b>É uma tarefa pendente obrigatória:</b> aparece no teu painel até responderes, e a partir de agora é preciso responder para abrir uma vaga.</p><p><a href="https://rumojunior.com/orientadores.html">Responder no Rumo Júnior</a></p><p style="color:#666;font-size:12px">Recebes este e-mail porque tens conta de orientador/a e as notificações por e-mail ligadas. É um aviso único (a tarefa pendente continua no teu painel). Podes desligar as notificações nas definições da tua conta.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Rumo Júnior', email: 'ola@rumojunior.com' }, to: [{ email: para }], subject: 'A tua orientação pode incluir estágio no teu local de trabalho?', htmlContent: html })
    });
    if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 200); } catch (_) {} console.error('brevo_local ' + r.status + ' ' + t); }
    return r.ok;
  } catch (e) { console.error('brevo_local erro'); return false; }
}
async function avisarPagamentoPendente({ para, nome }) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !para) return false;
  const html = `<p>Olá ${esc(nome)},</p><p>Obrigada por teres aderido ao Premium do Rumo Júnior!</p><p>O pagamento do teu plano está <b>pendente</b>, por isso as funcionalidades Premium (falar com mais orientadores, favoritos e alertas de vagas por e-mail) só ficam disponíveis depois de pagares. Entretanto, a tua conta continua ativa e podes contactar orientadores normalmente.</p><p><b>Como pagar:</b> clica no link abaixo, entra na tua conta e vais direto para a página de pagamento. É um pagamento único, válido 12 meses, sem renovação automática. O aviso também aparece no teu painel até o pagamento estar feito.</p><p><a href="https://rumojunior.com/junior.html?pagar=1"><b>Pagar o Premium</b></a></p><p style="color:#666;font-size:12px">Recebeste este e-mail porque a tua conta de júnior tem um pagamento Premium pendente. É um aviso único. Rumo Júnior é independente.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Rumo Júnior', email: 'ola@rumojunior.com' }, to: [{ email: para }], subject: 'O pagamento do teu Premium está pendente', htmlContent: html })
    });
    if (!r.ok) console.error('brevo_pagamento ' + r.status);
    return r.ok;
  } catch (_) { return false; }
}
async function avisarCV({ para, nome, tipo }) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !para) return false;
  const melhoria = tipo === 'melhoria';
  const html = `<p>Olá ${esc(nome || '')},</p><p>${melhoria ? 'A tua avaliação do CV e a versão melhorada já estão prontas.' : 'A avaliação do teu CV já está pronta.'}</p><p><a href="https://rumojunior.com/junior.html">Ver na tua área, em CV</a></p><p style="color:#666;font-size:12px">Recebeste este e-mail porque enviaste um CV no Rumo Júnior. É um aviso único. Podes apagar o teu CV a qualquer momento na tua área.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Rumo Júnior', email: 'ola@rumojunior.com' }, to: [{ email: para }], subject: melhoria ? 'O teu CV foi avaliado e melhorado' : 'A avaliação do teu CV está pronta', htmlContent: html })
    });
    if (!r.ok) console.error('brevo_cv ' + r.status);
    return r.ok;
  } catch (_) { return false; }
}
async function avisarConvite({ para, nomeJunior, nomeOrientador, token }) {
  const key = process.env.BREVO_API_KEY;
  if (!key || !para) return false;
  const html = `<p>Olá ${esc(nomeJunior)},</p><p>${esc(nomeOrientador)} viu o teu perfil no Rumo Júnior e enviou-te uma mensagem.</p><p><a href="https://rumojunior.com/conversa.html#${encodeURIComponent(token)}">Abrir a conversa</a></p><p style="color:#666;font-size:12px">Esta ligação é privada: não a reencaminhes. O teu e-mail não foi mostrado ao/à orientador/a. Recebes esta mensagem porque deixaste o teu perfil visível para orientadores.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Rumo Júnior', email: 'ola@rumojunior.com' }, to: [{ email: para }], subject: 'Um/a orientador/a escreveu-te', htmlContent: html })
    });
    if (!r.ok) console.error('brevo_convite ' + r.status);
    return r.ok;
  } catch (_) { return false; }
}
module.exports = { avisarConvite, avisarCV, avisarJunior, avisarVaga, avisarLocalEstagio, avisarPagamentoPendente };
