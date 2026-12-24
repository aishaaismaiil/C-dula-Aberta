'use strict';
const L = require('./_lib');
// Registo de horas: argumentos das funções sessao_junior/sessao_orientador e mensagens de erro.
const ERROS = {
  sem_acordo: 'Só podem registar horas depois de os dois aceitarem a orientação.',
  data: 'A data não pode ser no futuro nem ter mais de um ano.',
  dados: 'Confirma a data, a duração e o formato da sessão.',
  nao_existe: 'Sessão não encontrada.',
  limite: 'Este registo atingiu o limite de sessões.'
};
function argsSessao(x) {
  if (!x || !['registar', 'confirmar', 'apagar'].includes(x.acao)) return null;
  if (x.acao !== 'registar') return L.UUID.test(String(x.id || '')) ? { p_acao: x.acao, p_id: x.id } : null;
  const data = String(x.data || ''), minutos = Number(x.minutos);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isInteger(minutos) || !['online', 'presencial'].includes(x.modo)) return null;
  return { p_acao: 'registar', p_data: data, p_minutos: minutos, p_modo: x.modo };
}
const erroSessao = r => ERROS[String((r.data && r.data.message) || '').trim()] || 'Não foi possível guardar.';
const SEM_CONTACTOS = 'Os e-mails e telefones só podem ser trocados depois do primeiro pagamento (ou do acordo, se for gratuita).';
module.exports = { argsSessao, erroSessao, SEM_CONTACTOS, ERROS };
