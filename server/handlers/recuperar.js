'use strict';
const L = require('../lib/_lib');
const MSG = 'Se este e-mail tiver conta, enviámos uma ligação para definires uma nova palavra-passe. Vê também o spam.';
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const email = String(L.body(req).email || '').trim().toLowerCase();
    if (!L.EMAIL.test(email)) return L.send(res, 400, { erro: 'Confirma o e-mail.' });
    if (!(await L.allow('recuperar:' + L.hash(L.ip(req) + '|' + email)))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    await L.sb('/auth/v1/recover', { method: 'POST', json: { email } });
    L.send(res, 200, { mensagem: MSG });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
