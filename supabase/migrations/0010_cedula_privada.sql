-- Número de cédula: obrigatório no registo, privado (só visível para quem gere o serviço), serve só para verificar.
-- 'anon' e 'authenticated' só têm SELECT/UPDATE por coluna, por isso estas colunas novas ficam fechadas por defeito.
alter table public.orientadores
  add column if not exists cedula text check (cedula is null or char_length(cedula) between 3 and 30),
  add column if not exists cedula_verificada boolean not null default false,
  add column if not exists cedula_verificada_em timestamptz;

drop function if exists public.criar_perfil_orientador(text,text,text[],text,boolean,integer,boolean,boolean);
create or replace function public.criar_perfil_orientador(
  p_nome text, p_cidade text, p_zonas text[], p_area text,
  p_aberto boolean, p_vagas integer, p_sem_numero_fixo boolean, p_mostrar_email boolean, p_cedula text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_email text; v_conf timestamptz; v_nome text := trim(coalesce(p_nome,''));
        v_aberto boolean := coalesce(p_aberto,false); v_sem boolean := v_aberto and coalesce(p_sem_numero_fixo,false);
        v_vagas integer; v_ced text := trim(coalesce(p_cedula,''));
begin
  if auth.uid() is null then return false; end if;
  select email, email_confirmed_at into v_email, v_conf from auth.users where id = auth.uid();
  if v_email is null or v_conf is null then return false; end if;
  if char_length(v_nome) not between 2 and 120 then raise exception 'nome'; end if;
  if char_length(v_ced) not between 3 and 30 or v_ced !~ '[0-9]{3,}' then raise exception 'cedula'; end if;
  if char_length(coalesce(p_cidade,'')) > 120 or char_length(coalesce(p_area,'')) > 80 then raise exception 'tamanho'; end if;
  if coalesce(p_zonas,'{}') <@ array['N','C','L','S'] is not true then raise exception 'zonas'; end if;
  if v_aberto and not v_sem then
    if p_vagas is null or p_vagas not between 1 and 20 then raise exception 'vagas'; end if;
    v_vagas := p_vagas;
  end if;
  if exists (select 1 from public.orientadores where user_id = auth.uid() or lower(email) = lower(v_email)) then return false; end if;
  insert into public.orientadores (user_id, nome, cidade, zonas, area, aberto, vagas, sem_numero_fixo, mostrar_email, email, cedula, consentimento_em, consentimento_origem)
    values (auth.uid(), v_nome, nullif(trim(coalesce(p_cidade,'')),''), coalesce(p_zonas,'{}'),
            coalesce(nullif(trim(coalesce(p_area,'')),''),'A confirmar'), v_aberto, v_vagas, v_sem,
            coalesce(p_mostrar_email,false), lower(v_email), v_ced, now(), 'registo no site');
  return true;
end $$;
revoke all on function public.criar_perfil_orientador(text,text,text[],text,boolean,integer,boolean,boolean,text) from public, anon;
grant execute on function public.criar_perfil_orientador(text,text,text[],text,boolean,integer,boolean,boolean,text) to authenticated;
