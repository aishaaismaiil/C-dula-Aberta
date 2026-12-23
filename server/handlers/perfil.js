'use strict';
const L = require('../lib/_lib');
const BOOL = ['sem_numero_fixo', 'mostrar_email', 'avisos_email'];
module.exports = async (req, res) => {
  if (!L.guard(req, res, ['POST'])) return;
  try {
    const s = await L.session(req, res);
    if (!s) return L.send(res, 401, { erro: 'Sessão terminada.' });
    const b = L.body(req);
    if (b.acao === 'aceitar_atualizacao') {
      // A sessão é validada pelo servidor; a RPC recebe apenas o UID extraído do JWT.
      // SUPABASE_SERVICE_ROLE_KEY é uma variável privada do Vercel, nunca enviada ao browser.
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const base = process.env.SUPABASE_URL || L.SB_URL;
      if (!key) return L.send(res, 503, { erro: 'A atualização está temporariamente indisponível. Contacta a Rumo Júnior.' });
      const auth = await L.sb('/auth/v1/user', { token: s.token });
      if (!auth.ok || !auth.data || !auth.data.id) return L.send(res, 401, { erro: 'Sessão inválida. Inicia sessão novamente.' });
      const preco = b.preco == null || b.preco === '' ? null : Number(b.preco);
      const response = await fetch(base.replace(/\/$/, '') + '/rest/v1/rpc/aceitar_atualizacao_orientador_v2', {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          p_user_id: auth.data.id,
          p_modalidade: b.modalidade,
          p_preco: preco,
          p_unidade: b.unidade || null,
          p_preco_grupo: b.preco_grupo == null || b.preco_grupo === '' ? null : Number(b.preco_grupo),
          p_unidade_grupo: b.unidade_grupo || null,
          p_condicoes: b.condicoes || null,
          p_atendimento: b.atendimento || null,
          p_local_estagio: null,
          p_perfil_confirmado: b.perfil_confirmado === true,
          p_aceitar_termos: b.aceitar_termos === true
        })
      });
      const result = await response.text();
      if (!response.ok || result !== 'true') {
        const msg = String(result || '');
        const erro = msg.includes('perfil_incompleto') ? 'Atualiza primeiro a localização, a área e o estado das vagas no teu perfil.' :
          msg.includes('vagas') ? 'Indica o número de vagas ou fecha temporariamente a disponibilidade.' :
          msg.includes('consentimento') ? 'Tens de confirmar o perfil e aceitar expressamente os termos.' :
          msg.includes('preco') || msg.includes('unidade') ? 'Confirma o valor (mínimo 1 €) e a unidade da orientação remunerada.' :
          'Não foi possível registar a aceitação. Confirma os campos e tenta novamente.';
        return L.send(res, 400, { erro });
      }
      // A RPC só devolve true depois de gravar a atualização. Evitamos uma segunda
      // chamada de leitura que poderia falhar depois de a alteração já estar confirmada.
      return L.send(res, 200, { ok: true, perfil: {
        orientacao_modalidade: b.modalidade,
        orientacao_preco: preco,
        orientacao_unidade: b.unidade || null,
        orientacao_preco_grupo: b.preco_grupo == null || b.preco_grupo === '' ? null : Number(b.preco_grupo),
        orientacao_unidade_grupo: b.unidade_grupo || null,
        orientacao_condicoes: null,
        ...(b.atendimento ? { modalidade_atendimento: b.atendimento } : {}),
        atualizacao_orientador_concluida: true
      }});
    }
    const upd = {};
    if ('aberto' in b) { if (b.aberto !== null && typeof b.aberto !== 'boolean') return L.send(res, 400, { erro: 'Dados inválidos.' }); upd.aberto = b.aberto; }
    if ('vagas' in b) { if (b.vagas !== null && !(Number.isInteger(b.vagas) && b.vagas >= 0 && b.vagas <= 20)) return L.send(res, 400, { erro: 'O número de vagas tem de estar entre 0 e 20.' }); upd.vagas = b.vagas; }
    if (b.sem_numero_fixo === true) return L.send(res, 400, { erro: 'Indica um número de vagas (1 ou mais).' });
    if (upd.aberto === true && !(Number.isInteger(upd.vagas) && upd.vagas >= 1 && upd.vagas <= 20)) return L.send(res, 400, { erro: 'Indica quantas vagas tens (1 a 20).' });
    if (upd.aberto === true) upd.sem_numero_fixo = false;
    if (upd.vagas === 0) return L.send(res, 400, { erro: 'O número de vagas tem de estar entre 1 e 20.' });
    if ('nome' in b) { const n = String(b.nome || '').trim(); if (n.length < 2 || n.length > 80) return L.send(res, 400, { erro: 'Escreve o teu nome (2 a 80 letras).' }); upd.nome = n; }
    if ('area' in b) { const a = String(b.area || '').trim(); if (a.length > 200) return L.send(res, 400, { erro: 'A área é demasiado longa (máximo 200 letras).' }); upd.area = a; }
    if ('cidade' in b) { const c = String(b.cidade || '').trim(); if (c.length < 1 || c.length > 120) return L.send(res, 400, { erro: 'Confirma as localidades.' }); upd.cidade = c; }
    if ('zonas' in b) { if (!Array.isArray(b.zonas)) return L.send(res, 400, { erro: 'Dados inválidos.' }); upd.zonas = b.zonas.filter((z) => ['N', 'C', 'L', 'S'].includes(z)); }
    for (const k of BOOL) if (k in b) { if (typeof b[k] !== 'boolean') return L.send(res, 400, { erro: 'Dados inválidos.' }); upd[k] = b[k]; }
    if ('local_estagio' in b) { if (!['sim', 'nao', 'combinar'].includes(b.local_estagio)) return L.send(res, 400, { erro: 'Dados inválidos.' }); upd.local_estagio = b.local_estagio; }
    let ced = null;
    if ('cedula' in b) { ced = String(b.cedula || '').trim(); if (ced.length < 3 || ced.length > 30 || !/\d{3,}/.test(ced)) return L.send(res, 400, { erro: 'Confirma o número da cédula.' }); }
    if (!Object.keys(upd).length && ced === null) return L.send(res, 400, { erro: 'Nada para guardar.' });
    // O orientador não tem permissão de leitura em user_id nem em mostrar_email/avisos_email:
    // filtramos por id (obtido pela função meu_perfil) e voltamos a ler o perfil pela mesma função.
    const m0 = await L.sb('/rest/v1/rpc/meu_perfil', { method: 'POST', token: s.token, json: {} });
    const p0 = m0.ok && Array.isArray(m0.data) ? m0.data[0] : null;
    if (!p0 || !L.UUID.test(String(p0.id || ''))) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
    if ((upd.aberto === true) && !upd.local_estagio && !p0.local_estagio) return L.send(res, 400, { erro: 'Antes de abrir vaga, responde se a tua orientação pode incluir estágio no teu local de trabalho.' });
    if (ced !== null) {
      const c = await L.sb('/rest/v1/rpc/guardar_cedula', { method: 'POST', token: s.token, json: { p_cedula: ced } });
      if (!c.ok || c.data !== true) return L.send(res, 400, { erro: 'Não foi possível guardar a cédula (se já está verificada, não precisas de a enviar).' });
    }
    if (Object.keys(upd).length) {
      const r = await L.sb('/rest/v1/orientadores?select=id&id=eq.' + p0.id, { method: 'PATCH', token: s.token, json: upd, headers: { Prefer: 'return=representation' } });
      if (!r.ok || !Array.isArray(r.data) || !r.data[0]) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
    }
    const m1 = await L.sb('/rest/v1/rpc/meu_perfil', { method: 'POST', token: s.token, json: {} });
    const p1 = m1.ok && Array.isArray(m1.data) ? m1.data[0] : null;
    if (!p1) return L.send(res, 400, { erro: 'Não foi possível guardar.' });
    const { aberto, vagas, sem_numero_fixo, mostrar_email, avisos_email, atualizado_em, nome, area, cidade, zonas, local_estagio } = p1;
    const cedula_estado = p1.cedula_verificada ? 'verificada' : p1.cedula ? 'enviada' : 'em_falta';
    L.send(res, 200, { perfil: { aberto, vagas, sem_numero_fixo, mostrar_email, avisos_email, atualizado_em, nome, area, cidade, zonas, local_estagio, cedula_estado } });
  } catch (_) { L.send(res, 500, { erro: L.ERRO }); }
};
