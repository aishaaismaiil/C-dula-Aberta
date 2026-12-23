-- Endurece funções internas usadas exclusivamente por triggers.
-- Não altera as RPCs públicas que dependem de tokens privados ou de sessão.
revoke all on function public._alerta_vaga() from public, anon, authenticated;
revoke all on function public._limpar_pagamento_pendente() from public, anon, authenticated;
