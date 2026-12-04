'use strict';
const L = require('./_lib');
const ZONAS = ['N', 'C', 'L', 'S'];
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    const b = L.body(req);
    const nome = String(b.nome || '').trim(), cidade = String(b.cidade || '').trim(), area = String(b.area || '').trim();
    const zonas = Array.isArray(b.zonas) ? b.zonas.filter((z) => ZONAS.includes(z)) : [];
    if (b.consentimento !== true) return L.send(res, 400, { erro: 'Precisamos da tua autorização para criar o perfil.' });
    if (nome.length < 2 || nome.length > 120 || cidade.length > 120 || area.length > 80) return L.send(res, 400, { erro: 'Confirma o nome, a cidade e a área.' });
    if (!(await L.allow('ficha:' + s.uid))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    const aberto = b.aberto === true, semNumero = aberto && b.sem_numero_fixo === true;
    const vagas = Number.isInteger(b.vagas) ? b.vagas : null;
    if (aberto && !semNumero && !(vagas >= 1 && vagas <= 20)) return L.send(res, 400, { erro: 'Indica quantas vagas tens (1 a 20) ou marca “Sem número fixo”.' });
    const r = await L.sb('/rest/v1/rpc/criar_perfil_orientador', { method: 'POST', token: s.token, json: { p_nome: nome, p_cidade: cidade, p_zonas: zonas, p_area: area, p_aberto: aberto, p_vagas: aberto && !semNumero ? vagas : null, p_sem_numero_fixo: semNumero, p_mostrar_email: b.mostrar_email === true } });
    if (!r.ok || r.data !== true) return L.send(res, 400, { erro: 'Não foi possível criar o perfil. Confirma o e-mail da conta.' });
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
