-- O/A júnior pode indicar o estado da procura (À procura, Em conversa, Já com orientador).
-- "Já com orientador" esconde o perfil da lista dos orientadores; "À procura" volta a mostrá-lo.
create or replace function public.definir_estado_junior(p_estado text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  if p_estado not in ('procura','conversa','encontrou') then raise exception 'dados'; end if;
  update public.junior_perfis set
    estado = p_estado,
    orientador_id = case when p_estado = 'encontrou' then orientador_id else null end,
    visivel = case when p_estado = 'encontrou' then false when p_estado = 'procura' then true else visivel end,
    atualizado_em = now()
  where user_id = auth.uid();
  return found;
end $$;
revoke all on function public.definir_estado_junior(text) from public, anon;
grant execute on function public.definir_estado_junior(text) to authenticated;
