'use strict';
const L = require('../lib/_lib');
const MSG = 'Enviámos-te uma mensagem para confirmares o e-mail. Vê também o spam.';
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const b = L.body(req);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!L.EMAIL.test(email)) return L.send(res, 400, { erro: 'Confirma o e-mail.' });
    if (!L.passwordOk(password)) return L.send(res, 400, { erro: L.PASS_MSG });
    if (!(await L.allow('registo:' + L.hash(L.ip(req) + '|' + email)))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    if (!(await L.allow('registoip:' + L.hash(L.ip(req))))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    // Registo aberto a qualquer orientador; a resposta é sempre a mesma (não revela se o e-mail já tem conta).
    await L.sb('/auth/v1/signup', { method: 'POST', json: b.tipo === 'junior' ? { email, password, data: { tipo: 'junior' } } : { email, password } });
    L.send(res, 200, { mensagem: MSG });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
