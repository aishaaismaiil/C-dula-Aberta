'use strict';
const L = require('./_lib');
const MSG = 'Se este e-mail estiver na lista de orientadores, enviámos-te uma mensagem para confirmares a conta. Vê também o spam.';
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const b = L.body(req);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!L.EMAIL.test(email)) return L.send(res, 400, { erro: 'Confirma o e-mail.' });
    if (!L.passwordOk(password)) return L.send(res, 400, { erro: L.PASS_MSG });
    if (!(await L.allow('registo:' + L.hash(L.ip(req) + '|' + email)))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    // Só cria conta para e-mails já confirmados como orientadores; a resposta é sempre a mesma.
    const p = await L.sb('/rest/v1/rpc/pode_registar', { method: 'POST', json: { p_email: email } });
    if (p.ok && p.data === true) await L.sb('/auth/v1/signup', { method: 'POST', json: { email, password } });
    L.send(res, 200, { mensagem: MSG });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
