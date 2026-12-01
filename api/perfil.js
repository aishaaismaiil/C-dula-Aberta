'use strict';
const L = require('./_lib');
const BOOL = ['sem_numero_fixo', 'mostrar_email', 'avisos_email'];
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    const b = L.body(req), upd = {};
    if ('aberto' in b) { if (b.aberto !== null && typeof b.aberto !== 'boolean') return L.send(res, 400, { erro: 'Dados inválidos.' }); upd.aberto = b.aberto; }
    if ('vagas' in b) { if (b.vagas !== null && !(Number.isInteger(b.vagas) && b.vagas >= 0 && b.vagas <= 20)) return L.send(res, 400, { erro: 'O número de vagas tem de estar entre 0 e 20.' }); upd.vagas = b.vagas; }
    for (const k of BOOL) if (k in b) { if (typeof b[k] !== 'boolean') return L.send(res, 400, { erro: 'Dados inválidos.' }); upd[k] = b[k]; }
    if (!Object.keys(upd).length) return L.send(res, 400, { erro: 'Nada para guardar.' });
    const r = await L.sb('/rest/v1/orientadores?user_id=eq.' + s.uid, { method: 'PATCH', token: s.token, json: upd, headers: { Prefer: 'return=representation' } });
    if (!r.ok || !Array.isArray(r.data) || !r.data[0]) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
    const { aberto, vagas, sem_numero_fixo, mostrar_email, avisos_email, atualizado_em } = r.data[0];
    L.send(res, 200, { perfil: { aberto, vagas, sem_numero_fixo, mostrar_email, avisos_email, atualizado_em } });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
