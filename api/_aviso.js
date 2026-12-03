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
    ? `${esc(nomeOrientador)} aceitou o teu pedido. Vai entrar em contacto contigo por e-mail. Se não vires nada nos próximos dias, espreita o spam.`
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
module.exports = { avisarJunior };
