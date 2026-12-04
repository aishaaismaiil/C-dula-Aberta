-- NÃO APLICADA (4 dez 2026): o Supabase pediu confirmação e ficou sem resposta. Aplicar com a Aisha presente.
-- Problema: as políticas de pedidos, juniores e avisos consultam orientadores.user_id, coluna sem SELECT para
-- 'authenticated' → GET /pedidos e /juniores devolvem 403. Solução: funções SECURITY DEFINER, sem abrir permissões.
create or replace function public.meu_orientador_id() returns uuid
language sql stable security definer set search_path = '' as $$ select id from public.orientadores where user_id = auth.uid() limit 1 $$;
create or replace function public.sou_orientador_ativo() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.orientadores where user_id = auth.uid() and ativo) $$;
revoke all on function public.meu_orientador_id() from public, anon;
revoke all on function public.sou_orientador_ativo() from public, anon;
grant execute on function public.meu_orientador_id() to authenticated;
grant execute on function public.sou_orientador_ativo() to authenticated;

drop policy "orientador ve quem pediu aviso" on public.avisos;
create policy "orientador ve quem pediu aviso" on public.avisos for select to authenticated
  using (orientador_id = (select public.meu_orientador_id()));

drop policy "orientadores ligados veem juniores ativos" on public.juniores;
create policy "orientadores ligados veem juniores ativos" on public.juniores for select to authenticated
  using (ativo and (select public.sou_orientador_ativo()));

drop policy "orientador responde aos seus pedidos" on public.pedidos;
create policy "orientador responde aos seus pedidos" on public.pedidos for update to authenticated
  using (orientador_id = (select public.meu_orientador_id()))
  with check (orientador_id = (select public.meu_orientador_id()));

drop policy "orientador ve os seus pedidos" on public.pedidos;
create policy "orientador ve os seus pedidos" on public.pedidos for select to authenticated
  using (orientador_id = (select public.meu_orientador_id()));
