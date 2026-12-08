-- Premium do júnior: favoritos e alertas de vaga por e-mail.
alter table public.junior_perfis add column if not exists alertas boolean not null default true;

create table if not exists public.junior_favoritos (
  user_id uuid not null references auth.users(id) on delete cascade,
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (user_id, orientador_id));
alter table public.junior_favoritos enable row level security;
revoke all on public.junior_favoritos from anon, authenticated;

create table if not exists public.alertas_fila (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz);
alter table public.alertas_fila enable row level security;
revoke all on public.alertas_fila from anon, authenticated;

create or replace function public._e_premium(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.junior_perfis where user_id = p_uid and plano = 'premium' and (plano_ate is null or plano_ate > now()))
$$;
revoke all on function public._e_premium(uuid) from public, anon, authenticated;

create or replace function public._alerta_vaga()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.aberto is true and coalesce(old.aberto, false) is not true and new.ativo then
    insert into public.alertas_fila (user_id, orientador_id)
    select f.user_id, new.id from public.junior_favoritos f
      join public.junior_perfis p on p.user_id = f.user_id
     where f.orientador_id = new.id and p.alertas and p.estado <> 'encontrou' and public._e_premium(f.user_id);
  end if;
  return new;
end $$;
drop trigger if exists orientadores_alerta_vaga on public.orientadores;
create trigger orientadores_alerta_vaga after update of aberto on public.orientadores
  for each row execute function public._alerta_vaga();

create or replace function public.meus_favoritos()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nome', o.nome, 'cidade', o.cidade, 'area', o.area, 'aberto', o.aberto, 'vagas', o.vagas) order by f.criado_em desc), '[]'::jsonb)
  from public.junior_favoritos f join public.orientadores o on o.id = f.orientador_id
  where f.user_id = auth.uid() and o.ativo
$$;
revoke all on function public.meus_favoritos() from public, anon;
grant execute on function public.meus_favoritos() to authenticated;

create or replace function public.alternar_favorito(p_orientador uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if not public._e_premium(v_uid) then raise exception 'premium'; end if;
  if exists (select 1 from public.junior_favoritos where user_id = v_uid and orientador_id = p_orientador) then
    delete from public.junior_favoritos where user_id = v_uid and orientador_id = p_orientador; return false;
  end if;
  if not exists (select 1 from public.orientadores where id = p_orientador and ativo) then raise exception 'indisponivel'; end if;
  if (select count(*) from public.junior_favoritos where user_id = v_uid) >= 50 then raise exception 'limite'; end if;
  insert into public.junior_favoritos (user_id, orientador_id) values (v_uid, p_orientador);
  return true;
end $$;
revoke all on function public.alternar_favorito(uuid) from public, anon;
grant execute on function public.alternar_favorito(uuid) to authenticated;

create or replace function public.definir_alertas(p_sim boolean)
returns boolean language sql security definer set search_path = '' as $$
  update public.junior_perfis set alertas = coalesce(p_sim, true), atualizado_em = now() where user_id = auth.uid() returning true
$$;
revoke all on function public.definir_alertas(boolean) from public, anon;
grant execute on function public.definir_alertas(boolean) to authenticated;

create or replace function public.alertas_pendentes(p_segredo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', a.id, 'email', u.email, 'nome', p.nome, 'orientador', o.nome, 'cidade', o.cidade) x
      from public.alertas_fila a
      join public.junior_perfis p on p.user_id = a.user_id
      join auth.users u on u.id = a.user_id
      join public.orientadores o on o.id = a.orientador_id
     where a.enviado_em is null and p.alertas and o.aberto and public._e_premium(a.user_id)
     order by a.criado_em limit 50) t), '[]'::jsonb);
end $$;
revoke all on function public.alertas_pendentes(text) from public;
grant execute on function public.alertas_pendentes(text) to anon, authenticated;

create or replace function public.alertas_marcar(p_segredo text, p_ids uuid[])
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return false; end if;
  update public.alertas_fila set enviado_em = now() where id = any(p_ids);
  -- fila antiga ou sem efeito (já sem vaga, sem Premium, alertas desligados): marcada para não acumular
  update public.alertas_fila set enviado_em = now() where enviado_em is null and criado_em < now() - interval '3 days';
  return true;
end $$;
revoke all on function public.alertas_marcar(text, uuid[]) from public;
grant execute on function public.alertas_marcar(text, uuid[]) to anon, authenticated;

create or replace function public.meu_perfil_junior()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p.user_id is null then null else jsonb_build_object(
    'nome', p.nome, 'cidade', p.cidade, 'zonas', p.zonas, 'formacao', p.formacao, 'interesses', p.interesses, 'onde', p.onde,
    'notas', p.notas, 'email_contacto', p.email_contacto, 'estado', p.estado, 'visivel', p.visivel, 'alertas', p.alertas,
    'plano', case when public._e_premium(p.user_id) then 'premium' else 'base' end,
    'plano_ate', p.plano_ate, 'limite', public._junior_max(p.user_id),
    'contactados', (select count(distinct orientador_id) from public.pedidos where junior_user_id = p.user_id),
    'orientador', (select o.nome from public.orientadores o where o.id = p.orientador_id)) end
  from (select 1) x left join public.junior_perfis p on p.user_id = auth.uid()
$$;
revoke all on function public.meu_perfil_junior() from public, anon;
grant execute on function public.meu_perfil_junior() to authenticated;
