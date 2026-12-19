'use strict';
const L = require('../lib/_lib');
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const b = L.body(req);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!L.EMAIL.test(email) || !password || password.length > 200) return L.send(res, 400, { erro: 'Confirma o e-mail e a palavra-passe.' });
    if (!(await L.allow('login:' + L.hash(L.ip(req) + '|' + email)))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    const r = await L.sb('/auth/v1/token?grant_type=password', { method: 'POST', json: { email, password } });
    if (!r.ok || !r.data || !r.data.access_token) return L.send(res, 401, { erro: 'E-mail ou palavra-passe incorretos.' });
    L.setSession(res, r.data);
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
