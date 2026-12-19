'use strict';
const L = require('../lib/_lib');
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const t = L.cookies(req).rj_at;
    if (t) await L.sb('/auth/v1/logout', { method: 'POST', token: t });
  } catch (_) {}
  L.clearSession(res);
  L.send(res, 200, { ok: true });
};
