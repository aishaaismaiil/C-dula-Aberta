-- Registo aberto: um orientador novo cria conta, confirma o e-mail e preenche a ficha.
-- A ficha fica ativa de imediato (decisão da Aisha, 4 dez 2026). O e-mail vem sempre da conta confirmada.
create or replace function public.criar_perfil_orientador(p_nome text, p_cidade text, p_zonas text[], p_area text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_email text; v_conf timestamptz; v_nome text := trim(coalesce(p_nome,''));
begin
  if auth.uid() is null then return false; end if;
  select email, email_confirmed_at into v_email, v_conf from auth.users where id = auth.uid();
  if v_email is null or v_conf is null then return false; end if;
  if char_length(v_nome) not between 2 and 120 then raise exception 'nome'; end if;
  if char_length(coalesce(p_cidade,'')) > 120 or char_length(coalesce(p_area,'')) > 80 then raise exception 'tamanho'; end if;
  if coalesce(p_zonas,'{}') <@ array['N','C','L','S'] is not true then raise exception 'zonas'; end if;
  if exists (select 1 from public.orientadores where user_id = auth.uid() or lower(email) = lower(v_email)) then return false; end if;
  insert into public.orientadores (user_id, nome, cidade, zonas, area, email, consentimento_em, consentimento_origem)
    values (auth.uid(), v_nome, nullif(trim(coalesce(p_cidade,'')),''), coalesce(p_zonas,'{}'),
            coalesce(nullif(trim(coalesce(p_area,'')),''),'A confirmar'), lower(v_email), now(), 'registo no site');
  return true;
end $$;
revoke all on function public.criar_perfil_orientador(text,text,text[],text) from public, anon;
grant execute on function public.criar_perfil_orientador(text,text,text[],text) to authenticated;
