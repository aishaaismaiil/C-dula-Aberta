'use strict';
const L = require('../lib/_lib');
const ZONAS = ['N', 'C', 'L', 'S'];
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    const b = L.body(req);
    const nome = String(b.nome || '').trim(), cidade = String(b.cidade || '').trim(), area = String(b.area || '').trim();
    const cedula = String(b.cedula || '').trim();
    if (cedula.length < 3 || cedula.length > 30 || !/\d{3,}/.test(cedula)) return L.send(res, 400, { erro: 'Escreve o número da tua cédula profissional.' });
    const zonas = Array.isArray(b.zonas) ? b.zonas.filter((z) => ZONAS.includes(z)) : [];
    if (b.consentimento !== true) return L.send(res, 400, { erro: 'Precisamos da tua autorização para criar o perfil.' });
    if (nome.length < 2 || nome.length > 120 || cidade.length > 120 || area.length > 200) return L.send(res, 400, { erro: 'Confirma o nome, a cidade e a área.' });
    if (!(await L.allow('ficha:' + s.uid))) return L.send(res, 429, { erro: 'Demasiadas tentativas. Espera 15 minutos e tenta de novo.' });
    if (!['sim', 'nao', 'combinar'].includes(b.local_estagio)) return L.send(res, 400, { erro: 'Responde se a tua orientação pode incluir estágio no teu local de trabalho.' });
    const aberto = b.aberto === true;
    const vagas = Number.isInteger(b.vagas) ? b.vagas : null;
    if (aberto && !(vagas >= 1 && vagas <= 20)) return L.send(res, 400, { erro: 'Indica quantas vagas tens (1 a 20).' });
    const r = await L.sb('/rest/v1/rpc/criar_perfil_orientador', { method: 'POST', token: s.token, json: { p_nome: nome, p_cidade: cidade, p_zonas: zonas, p_area: area, p_aberto: aberto, p_vagas: aberto ? vagas : null, p_sem_numero_fixo: false, p_mostrar_email: b.mostrar_email === true, p_cedula: cedula } });
    if (!r.ok || r.data !== true) return L.send(res, 400, { erro: 'Não foi possível criar o perfil. Confirma o e-mail da conta.' });
    const m = await L.sb('/rest/v1/rpc/meu_perfil', { method: 'POST', token: s.token, json: {} });
    const p = m.ok && Array.isArray(m.data) ? m.data[0] : null;
    if (p && L.UUID.test(String(p.id || ''))) await L.sb('/rest/v1/orientadores?select=id&id=eq.' + p.id, { method: 'PATCH', token: s.token, json: { local_estagio: b.local_estagio } });
    L.send(res, 200, { ok: true });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
