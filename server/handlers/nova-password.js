'use strict';
const L = require('../lib/_lib');
// Recebe o token do e-mail de recuperação (só em memória na página) e define a nova palavra-passe.
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const b = L.body(req);
    const token = String(b.token || '');
    if (!L.passwordOk(b.password)) return L.send(res, 400, { erro: L.PASS_MSG });
    if (token.split('.').length !== 3 || token.length > 4000) return L.send(res, 400, { erro: 'A ligação expirou. Pede uma nova.' });
    if (!(await L.allow('novapass:' + L.hash(L.ip(req))))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    const r = await L.sb('/auth/v1/user', { method: 'PUT', token, json: { password: b.password } });
    if (!r.ok) return L.send(res, 400, { erro: 'A ligação expirou. Pede uma nova.' });
    L.clearSession(res);
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
