-- Estágio no local de trabalho: o/a orientador/a indica se a orientação pode incluir local de estágio;
-- o/a júnior indica o que procura. Mais uma fila de avisos por e-mail aos orientadores.
alter table public.orientadores add column if not exists local_estagio text check (local_estagio in ('sim','nao','combinar'));
alter table public.junior_perfis add column if not exists local_estagio text check (local_estagio in ('local','so_orientacao','indiferente'));
grant select (local_estagio) on public.orientadores to anon, authenticated;
grant update (local_estagio) on public.orientadores to authenticated;

drop function if exists public.guardar_perfil_junior(text, text, text[], text, text, text, text, text, boolean, boolean);
create or replace function public.guardar_perfil_junior(p_nome text, p_cidade text, p_zonas text[], p_formacao text, p_interesses text, p_onde text, p_notas text, p_email_contacto text, p_visivel boolean, p_consentimento boolean, p_local text default null)
returns boolean language plpgsql security definer set search_path to '' as $f$
declare v_uid uuid := auth.uid(); v_conf timestamptz; v_local text := nullif(p_local,'');
begin
  if v_uid is null then return false; end if;
  select email_confirmed_at into v_conf from auth.users where id = v_uid;
  if v_conf is null then raise exception 'email_por_confirmar'; end if;
  if v_local is not null and v_local not in ('local','so_orientacao','indiferente') then raise exception 'local'; end if;
  if not exists (select 1 from public.junior_perfis where user_id = v_uid) and p_consentimento is not true then raise exception 'consentimento'; end if;
  insert into public.junior_perfis (user_id, nome, cidade, zonas, formacao, interesses, onde, notas, email_contacto, visivel, local_estagio)
  values (v_uid, trim(p_nome), nullif(trim(coalesce(p_cidade,'')),''), coalesce(p_zonas,'{}'), nullif(trim(coalesce(p_formacao,'')),''),
          nullif(trim(coalesce(p_interesses,'')),''), nullif(trim(coalesce(p_onde,'')),''), nullif(trim(coalesce(p_notas,'')),''),
          nullif(lower(trim(coalesce(p_email_contacto,''))),''), coalesce(p_visivel, true), v_local)
  on conflict (user_id) do update set nome = excluded.nome, cidade = excluded.cidade, zonas = excluded.zonas, formacao = excluded.formacao,
    interesses = excluded.interesses, onde = excluded.onde, notas = excluded.notas, email_contacto = excluded.email_contacto,
    visivel = excluded.visivel, local_estagio = excluded.local_estagio, atualizado_em = now();
  return true;
end $f$;
revoke all on function public.guardar_perfil_junior(text, text, text[], text, text, text, text, text, boolean, boolean, text) from public, anon;
grant execute on function public.guardar_perfil_junior(text, text, text[], text, text, text, text, text, boolean, boolean, text) to authenticated;

create or replace function public.meu_perfil_junior()
returns jsonb language sql stable security definer set search_path to '' as $f$
  select case when p.user_id is null then null else jsonb_build_object(
    'nome', p.nome, 'cidade', p.cidade, 'zonas', p.zonas, 'formacao', p.formacao, 'interesses', p.interesses, 'onde', p.onde,
    'notas', p.notas, 'email_contacto', p.email_contacto, 'estado', p.estado, 'visivel', p.visivel, 'alertas', p.alertas, 'local', p.local_estagio,
    'plano', case when public._e_premium(p.user_id) then 'premium' else 'base' end,
    'plano_ate', p.plano_ate, 'limite', public._junior_max(p.user_id),
    'contactados', (select count(distinct orientador_id) from public.pedidos where junior_user_id = p.user_id),
    'orientador', (select o.nome from public.orientadores o where o.id = p.orientador_id)) end
  from (select 1) x left join public.junior_perfis p on p.user_id = auth.uid()
$f$;

create or replace function public.juniores_para_orientador()
returns jsonb language plpgsql stable security definer set search_path to '' as $f$
begin
  if not exists (select 1 from public.orientadores where user_id = auth.uid() and ativo) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'criado_em') desc) from (
    select jsonb_build_object('id', user_id, 'nome', nome, 'cidade', cidade, 'zonas', zonas, 'formacao', formacao, 'interesses', interesses,
      'onde', onde, 'mensagem', notas, 'estado', estado, 'criado_em', criado_em, 'conta', true, 'local', local_estagio) x
      from public.junior_perfis where visivel and estado <> 'encontrou'
    union all
    select jsonb_build_object('id', id, 'nome', nome, 'cidade', cidade, 'zonas', zonas, 'area', area, 'mensagem', mensagem, 'criado_em', criado_em, 'conta', false)
      from public.juniores where ativo
  ) t), '[]'::jsonb);
end $f$;

-- Fila de avisos aos orientadores (só lida pela tarefa diária, com o segredo)
create table if not exists public.avisos_orientadores (
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  tipo text not null, criado_em timestamptz not null default now(), enviado_em timestamptz,
  primary key (orientador_id, tipo));
alter table public.avisos_orientadores enable row level security;
revoke all on public.avisos_orientadores from anon, authenticated;

create or replace function public.avisos_orientadores_pendentes(p_segredo text)
returns jsonb language plpgsql security definer set search_path to '' as $f$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', a.orientador_id, 'tipo', a.tipo, 'email', o.email, 'nome', o.nome) x
      from public.avisos_orientadores a join public.orientadores o on o.id = a.orientador_id
     where a.enviado_em is null and o.user_id is not null and o.avisos_email is true and o.email is not null and o.local_estagio is null
     order by a.criado_em limit 30) t), '[]'::jsonb);
end $f$;
create or replace function public.avisos_orientadores_marcar(p_segredo text, p_ids uuid[])
returns boolean language plpgsql security definer set search_path to '' as $f$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return false; end if;
  update public.avisos_orientadores set enviado_em = now() where orientador_id = any(p_ids) and enviado_em is null;
  return true;
end $f$;
revoke all on function public.avisos_orientadores_pendentes(text), public.avisos_orientadores_marcar(text, uuid[]) from public;
grant execute on function public.avisos_orientadores_pendentes(text), public.avisos_orientadores_marcar(text, uuid[]) to anon, authenticated;
