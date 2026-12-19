'use strict';
const L = require('./_lib');
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['GET'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    await L.sb('/rest/v1/rpc/ligar_conta', { method: 'POST', token: s.token, json: {} });
    const r = await L.sb('/rest/v1/rpc/meu_perfil', { method: 'POST', token: s.token, json: {} });
    const p = r.ok && Array.isArray(r.data) ? r.data[0] : null;
    if (!p) {
      const m = (L.jwtPayload ? L.jwtPayload(s.token) : null);
      return L.send(res, 200, { perfil: null, junior: !!(m && m.user_metadata && m.user_metadata.tipo === 'junior') });
    }
    const { id, nome, cidade, zonas, area, aberto, vagas, sem_numero_fixo, mostrar_email, email, avisos_email, atualizado_em, local_estagio, modalidade_atendimento, orientacao_modalidade, orientacao_preco, orientacao_unidade, orientacao_condicoes, atualizacao_orientador_concluida, atualizacao_orientador_concluida_em, termos_orientador_versao, termos_orientador_aceites_em, termos_orientador_origem } = p;
    const cedula_estado = p.cedula_verificada ? 'verificada' : p.cedula ? 'enviada' : 'em_falta';
    L.send(res, 200, { perfil: { cedula_estado, id, nome, cidade, zonas, area, aberto, vagas, sem_numero_fixo, mostrar_email, email, avisos_email, atualizado_em, local_estagio, modalidade_atendimento, orientacao_modalidade, orientacao_preco, orientacao_unidade, orientacao_condicoes, atualizacao_orientador_concluida, atualizacao_orientador_concluida_em, termos_orientador_versao, termos_orientador_aceites_em, termos_orientador_origem } });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
