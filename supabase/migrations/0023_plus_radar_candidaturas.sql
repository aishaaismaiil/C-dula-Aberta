-- Plano Plus do júnior: radar de vagas (alertas por filtro) e painel de candidaturas.
-- O Plus inclui tudo o Premium. A ativação continua a ser feita só pelo webhook (segredo partilhado).
alter table public.junior_perfis drop constraint if exists junior_perfis_plano_check;
alter table public.junior_perfis add constraint junior_perfis_plano_check check (plano in ('base','premium','plus'));

-- Premium e Plus têm as funções Premium (favoritos, alertas, até 10 orientadores)
create or replace function public._e_premium(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.junior_perfis where user_id = p_uid and plano in ('premium','plus') and (plano_ate is null or plano_ate > now()))
$$;
create or replace function public._e_plus(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.junior_perfis where user_id = p_uid and plano = 'plus' and (plano_ate is null or plano_ate > now()))
$$;
revoke all on function public._e_plus(uuid) from public, anon, authenticated;

create or replace function public._junior_max(p_uid uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when public._e_premium(p_uid) then 10 else 2 end
$$;

-- Ativação por plano (premium ou plus). Um upgrade de Premium para Plus não acrescenta outros 12 meses.
create or replace function public.ativar_plano(p_user uuid, p_sessao text, p_cliente text, p_segredo text, p_plano text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_atual text; v_ate timestamptz;
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return false; end if;
  if p_plano not in ('premium','plus') then return false; end if;
  insert into public.pagamentos (sessao, user_id) values (p_sessao, p_user) on conflict do nothing;
  if not found then return true; end if;
  select plano, plano_ate into v_atual, v_ate from public.junior_perfis where user_id = p_user;
  if p_plano = 'plus' and v_atual = 'premium' and v_ate is not null and v_ate > now() then
    update public.junior_perfis set plano = 'plus', stripe_cliente = coalesce(nullif(p_cliente,''), stripe_cliente), atualizado_em = now() where user_id = p_user;
  else
    update public.junior_perfis set plano = p_plano, stripe_cliente = nullif(p_cliente,''),
      plano_ate = greatest(coalesce(plano_ate, now()), now()) + interval '12 months', atualizado_em = now() where user_id = p_user;
  end if;
  return true;
end $$;
revoke all on function public.ativar_plano(uuid,text,text,text,text) from public;
grant execute on function public.ativar_plano(uuid,text,text,text,text) to anon, authenticated;

-- Radar de vagas (Plus): alerta quando abre vaga em qualquer orientador que corresponda a estes filtros
create table if not exists public.junior_radar (
  user_id uuid primary key references auth.users(id) on delete cascade,
  zonas text[] not null default '{}',
  area text check (area is null or char_length(area) <= 80),
  atualizado_em timestamptz not null default now());
alter table public.junior_radar enable row level security;
revoke all on public.junior_radar from anon, authenticated;

create or replace function public.meu_radar()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('zonas', zonas, 'area', area) from public.junior_radar where user_id = auth.uid()), '{}'::jsonb)
$$;
revoke all on function public.meu_radar() from public, anon;
grant execute on function public.meu_radar() to authenticated;

create or replace function public.definir_radar(p_zonas text[], p_area text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_z text[];
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if not public._e_plus(v_uid) then raise exception 'plus'; end if;
  select coalesce(array_agg(z), '{}') into v_z from unnest(coalesce(p_zonas, '{}')) z where z in ('N','C','L','S');
  insert into public.junior_radar (user_id, zonas, area) values (v_uid, v_z, nullif(left(trim(coalesce(p_area,'')), 80), ''))
  on conflict (user_id) do update set zonas = excluded.zonas, area = excluded.area, atualizado_em = now();
  return true;
end $$;
revoke all on function public.definir_radar(text[], text) from public, anon;
grant execute on function public.definir_radar(text[], text) to authenticated;

-- Alerta de vaga: favoritos (Premium/Plus) e radar (Plus). Uma só linha por pessoa e orientador.
create or replace function public._alerta_vaga()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.aberto is true and coalesce(old.aberto, false) is not true and new.ativo then
    insert into public.alertas_fila (user_id, orientador_id)
    select distinct u.user_id, new.id from (
      select f.user_id from public.junior_favoritos f where f.orientador_id = new.id
      union
      select r.user_id from public.junior_radar r
       where (cardinality(r.zonas) = 0 or r.zonas && new.zonas)
         and (r.area is null or coalesce(new.area, '') ilike '%' || replace(replace(r.area, '%', ''), '_', '') || '%')
    ) u
    join public.junior_perfis p on p.user_id = u.user_id
    where p.alertas and p.estado <> 'encontrou' and public._e_premium(u.user_id)
      and (exists (select 1 from public.junior_favoritos f2 where f2.user_id = u.user_id and f2.orientador_id = new.id) or public._e_plus(u.user_id));
  end if;
  return new;
end $$;

-- Painel de candidaturas (Plus)
create table if not exists public.junior_candidaturas (
  user_id uuid not null references auth.users(id) on delete cascade,
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  etapa text not null default 'a_contactar' check (etapa in ('a_contactar','enviado','aguardar','respondeu','entrevista','recusado','aceite')),
  nota text check (nota is null or char_length(nota) <= 300),
  insistir_em date,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, orientador_id));
alter table public.junior_candidaturas enable row level security;
revoke all on public.junior_candidaturas from anon, authenticated;

create or replace function public.minhas_candidaturas()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('orientador', o.id, 'nome', o.nome, 'cidade', o.cidade, 'aberto', o.aberto,
    'etapa', c.etapa, 'nota', c.nota, 'insistir_em', c.insistir_em) order by c.atualizado_em desc), '[]'::jsonb)
  from public.junior_candidaturas c join public.orientadores o on o.id = c.orientador_id
  where c.user_id = auth.uid() and o.ativo
$$;
revoke all on function public.minhas_candidaturas() from public, anon;
grant execute on function public.minhas_candidaturas() to authenticated;

create or replace function public.guardar_candidatura(p_orientador uuid, p_etapa text, p_nota text, p_insistir date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if not public._e_plus(v_uid) then raise exception 'plus'; end if;
  if p_etapa not in ('a_contactar','enviado','aguardar','respondeu','entrevista','recusado','aceite') then raise exception 'dados'; end if;
  if not exists (select 1 from public.orientadores where id = p_orientador and ativo) then raise exception 'indisponivel'; end if;
  if not exists (select 1 from public.junior_candidaturas where user_id = v_uid and orientador_id = p_orientador)
     and (select count(*) from public.junior_candidaturas where user_id = v_uid) >= 50 then raise exception 'limite'; end if;
  insert into public.junior_candidaturas (user_id, orientador_id, etapa, nota, insistir_em)
  values (v_uid, p_orientador, p_etapa, nullif(left(trim(coalesce(p_nota,'')), 300), ''), p_insistir)
  on conflict (user_id, orientador_id) do update set etapa = excluded.etapa, nota = excluded.nota, insistir_em = excluded.insistir_em, atualizado_em = now();
  return true;
end $$;
revoke all on function public.guardar_candidatura(uuid, text, text, date) from public, anon;
grant execute on function public.guardar_candidatura(uuid, text, text, date) to authenticated;

create or replace function public.remover_candidatura(p_orientador uuid)
returns boolean language sql security definer set search_path = '' as $$
  delete from public.junior_candidaturas where user_id = auth.uid() and orientador_id = p_orientador returning true
$$;
revoke all on function public.remover_candidatura(uuid) from public, anon;
grant execute on function public.remover_candidatura(uuid) to authenticated;

-- O estado do plano passa a distinguir 'plus'
create or replace function public.meu_perfil_junior()
returns jsonb language sql stable security definer set search_path to '' as $f$
  select case when p.user_id is null then null else jsonb_build_object(
    'nome', p.nome, 'cidade', p.cidade, 'zonas', p.zonas, 'formacao', p.formacao, 'interesses', p.interesses, 'onde', p.onde,
    'notas', p.notas, 'email_contacto', p.email_contacto, 'estado', p.estado, 'visivel', p.visivel, 'alertas', p.alertas, 'local', p.local_estagio,
    'plano', case when public._e_plus(p.user_id) then 'plus' when public._e_premium(p.user_id) then 'premium' else 'base' end,
    'plano_ate', p.plano_ate, 'limite', public._junior_max(p.user_id),
    'pagamento_pendente', (not public._e_premium(p.user_id)) and exists (select 1 from public.pagamentos_pendentes x where x.user_id = p.user_id),
    'contactados', (select count(distinct orientador_id) from public.pedidos where junior_user_id = p.user_id),
    'orientador', (select o.nome from public.orientadores o where o.id = p.orientador_id)) end
  from (select 1) x left join public.junior_perfis p on p.user_id = auth.uid()
$f$;
