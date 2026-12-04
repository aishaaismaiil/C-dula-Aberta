-- O pedido deixa de poder ser criado diretamente: só pela função iniciar_conversa (com limites).
-- Aplicar depois de o site novo (conversas) estar no ar.
drop policy if exists "enviar pedido a orientador ativo" on public.pedidos;
revoke insert on public.pedidos from anon, authenticated;
