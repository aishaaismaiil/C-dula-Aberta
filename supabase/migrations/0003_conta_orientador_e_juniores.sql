-- Rumo Júnior: contas de orientador, perfis de júnior à procura, limite de tentativas

alter table public.orientadores add column avisos_email boolean; -- null = ainda não perguntado
create unique index orientadores_email_unico on public.orientadores (lower(email)) where email is not null;
grant update (avisos_email) on public.orientadores to authenticated;

-- Limite de tentativas (login, registo, criação de perfis)
create table public.tentativas (
  id bigint generated always as identity primary key,
  chave text not null,
  criado_em timestamptz not null default now()
);
create index on public.tentativas (chave, criado_em);
alter table public.tentativas enable row level security;
revoke all on public.tentativas from anon, authenticated;

create or replace function public.registar_tentativa(p_chave text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_chave is null or char_length(p_chave) > 120 then return false; end if;
  select count(*) into n from public.tentativas
    where chave = p_chave and criado_em > now() - interval '15 minutes';
  if n >= 8 then return false; end if;
  insert into public.tentativas (chave) values (p_chave);
  return true;
end $$;
revoke all on function public.registar_tentativa(text) from public;
grant execute on function public.registar_tentativa(text) to anon, authenticated;

-- Liga a conta ao perfil de orientador pelo e-mail confirmado
create or replace function public.ligar_conta()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_email text; v_conf timestamptz;
begin
  if auth.uid() is null then return false; end if;
  select email, email_confirmed_at into v_email, v_conf from auth.users where id = auth.uid();
  if v_email is null or v_conf is null then return false; end if;
  update public.orientadores set user_id = auth.uid()
    where lower(email) = lower(v_email) and user_id is null and ativo;
  return exists (select 1 from public.orientadores where user_id = auth.uid());
end $$;
revoke all on function public.ligar_conta() from public, anon;
grant execute on function public.ligar_conta() to authenticated;

create or replace function public.meu_perfil()
returns setof public.orientadores language sql stable security definer set search_path = '' as $$
  select * from public.orientadores where user_id = auth.uid()
$$;
revoke all on function public.meu_perfil() from public, anon;
grant execute on function public.meu_perfil() to authenticated;

-- Júniores à procura de orientador (visíveis só a orientadores com conta ligada)
create table public.juniores (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 80),
  email text not null check (char_length(email) between 5 and 254 and email like '%_@_%._%'),
  cidade text check (char_length(cidade) <= 120),
  zonas text[] not null default '{}',
  area text check (char_length(area) <= 80),
  mensagem text check (char_length(mensagem) <= 600),
  ativo boolean not null default true,
  token uuid not null default gen_random_uuid(),
  consentimento_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create unique index juniores_email_unico on public.juniores (lower(email));
alter table public.juniores enable row level security;
revoke all on public.juniores from anon, authenticated;
grant select (id, nome, cidade, zonas, area, mensagem, criado_em) on public.juniores to authenticated;
create policy "orientadores ligados veem juniores ativos" on public.juniores
  for select to authenticated
  using (ativo and exists (select 1 from public.orientadores o where o.user_id = (select auth.uid()) and o.ativo));

create or replace function public.criar_perfil_junior(
  p_nome text, p_email text, p_cidade text, p_zonas text[], p_area text, p_mensagem text, p_consentimento boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  if p_consentimento is not true then raise exception 'consentimento'; end if;
  if not public.registar_tentativa('junior:' || lower(coalesce(p_email,''))) then raise exception 'limite'; end if;
  insert into public.juniores (nome, email, cidade, zonas, area, mensagem)
    values (trim(p_nome), trim(p_email), nullif(trim(p_cidade),''), coalesce(p_zonas,'{}'), nullif(trim(p_area),''), nullif(trim(p_mensagem),''))
    returning token into v_token;
  return v_token;
end $$;
revoke all on function public.criar_perfil_junior(text,text,text,text[],text,text,boolean) from public;
grant execute on function public.criar_perfil_junior(text,text,text,text[],text,text,boolean) to anon, authenticated;

create or replace function public.apagar_perfil_junior(p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.juniores where token = p_token;
  return found;
end $$;
revoke all on function public.apagar_perfil_junior(uuid) from public;
grant execute on function public.apagar_perfil_junior(uuid) to anon, authenticated;

create or replace function public.email_do_junior(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select j.email from public.juniores j
  where j.id = p_id and j.ativo
    and exists (select 1 from public.orientadores o where o.user_id = auth.uid() and o.ativo)
$$;
revoke all on function public.email_do_junior(uuid) from public, anon;
grant execute on function public.email_do_junior(uuid) to authenticated;

create or replace function public.limpar_dados_antigos()
returns void language sql security invoker set search_path = '' as $$
  delete from public.pedidos where criado_em < now() - interval '12 months';
  delete from public.avisos where criado_em < now() - interval '12 months';
  delete from public.interessados where criado_em < now() - interval '12 months';
  delete from public.juniores where criado_em < now() - interval '12 months';
  delete from public.tentativas where criado_em < now() - interval '1 day';
$$;
revoke all on function public.limpar_dados_antigos() from public, anon, authenticated;
