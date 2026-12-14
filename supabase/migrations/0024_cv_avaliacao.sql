-- Avaliação de CV: Premium recebe uma avaliação escrita; Plus recebe também uma versão melhorada.
-- Os CVs ficam num bucket privado; só o próprio júnior e a administradora os veem.

-- 1) Administradora (verificada sempre no servidor, nunca no cliente)
create table if not exists public.admins (user_id uuid primary key);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
insert into public.admins (user_id) values ('2588918a-1dc8-4c49-bcc7-a42efa439c69') on conflict do nothing;

create or replace function public._e_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;
revoke all on function public._e_admin() from public, anon;
grant execute on function public._e_admin() to authenticated;

-- 2) Pedidos de CV
create table if not exists public.cv_pedidos (
  id uuid primary key,
  user_id uuid not null,
  tipo text not null check (tipo in ('avaliacao','melhoria')),
  ficheiro text,
  nota text check (nota is null or char_length(nota) <= 600),
  estado text not null default 'pendente' check (estado in ('pendente','respondido')),
  avaliacao text check (avaliacao is null or char_length(avaliacao) <= 8000),
  ficheiro_resposta text,
  criado_em timestamptz not null default now(),
  respondido_em timestamptz,
  apagado_em timestamptz
);
alter table public.cv_pedidos enable row level security;
revoke all on public.cv_pedidos from anon, authenticated;
create index if not exists cv_pedidos_user on public.cv_pedidos (user_id);

-- 3) Bucket privado, só PDF, até 2 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 2097152, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['application/pdf'];

create or replace function public.cv_pode_enviar()
returns boolean language sql stable security definer set search_path = '' as $$
  select public._e_premium(auth.uid())
$$;
revoke all on function public.cv_pode_enviar() from public, anon;
grant execute on function public.cv_pode_enviar() to authenticated;

drop policy if exists cvs_inserir on storage.objects;
create policy cvs_inserir on storage.objects for insert to authenticated with check (
  bucket_id = 'cvs' and (
    ((storage.foldername(name))[1] = auth.uid()::text and public.cv_pode_enviar())
    or public._e_admin()));
drop policy if exists cvs_ver on storage.objects;
create policy cvs_ver on storage.objects for select to authenticated using (
  bucket_id = 'cvs' and ((storage.foldername(name))[1] = auth.uid()::text or public._e_admin()));
drop policy if exists cvs_apagar on storage.objects;
create policy cvs_apagar on storage.objects for delete to authenticated using (
  bucket_id = 'cvs' and ((storage.foldername(name))[1] = auth.uid()::text or public._e_admin()));

-- 4) Funções do/da júnior
create or replace function public.cv_meus()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'tipo', c.tipo, 'estado', c.estado, 'nota', c.nota, 'avaliacao', c.avaliacao,
      'tem_resposta', c.ficheiro_resposta is not null, 'apagado', c.apagado_em is not null,
      'criado_em', c.criado_em, 'respondido_em', c.respondido_em) order by c.criado_em desc)
    from public.cv_pedidos c where c.user_id = auth.uid()), '[]'::jsonb);
end $$;
revoke all on function public.cv_meus() from public, anon;
grant execute on function public.cv_meus() to authenticated;

create or replace function public.cv_criar(p_id uuid, p_tipo text, p_nota text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'sessao'; end if;
  if p_tipo not in ('avaliacao','melhoria') then raise exception 'tipo'; end if;
  if not public._e_premium(v) then raise exception 'plano'; end if;
  if p_tipo = 'melhoria' and not public._e_plus(v) then raise exception 'plano'; end if;
  if exists (select 1 from public.cv_pedidos where user_id = v and estado = 'pendente') then raise exception 'pendente'; end if;
  if exists (select 1 from public.cv_pedidos where user_id = v and tipo = p_tipo) then raise exception 'ja_usado'; end if;
  insert into public.cv_pedidos (id, user_id, tipo, ficheiro, nota)
    values (p_id, v, p_tipo, v::text || '/' || p_id::text || '.pdf', nullif(left(trim(coalesce(p_nota,'')), 600), ''));
  return true;
end $$;
revoke all on function public.cv_criar(uuid, text, text) from public, anon;
grant execute on function public.cv_criar(uuid, text, text) to authenticated;

-- Apagar o próprio CV: o ficheiro sai do pedido (a API apaga-o do armazenamento); o pedido fica para contar o uso.
create or replace function public.cv_apagar(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  update public.cv_pedidos set apagado_em = now(), nota = null where id = p_id and user_id = auth.uid() and apagado_em is null
    returning ficheiro into v;
  return v;
end $$;
revoke all on function public.cv_apagar(uuid) from public, anon;
grant execute on function public.cv_apagar(uuid) to authenticated;

create or replace function public.cv_caminho_resposta(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select ficheiro_resposta from public.cv_pedidos where id = p_id and user_id = auth.uid()
$$;
revoke all on function public.cv_caminho_resposta(uuid) from public, anon;
grant execute on function public.cv_caminho_resposta(uuid) to authenticated;

-- 5) Funções da administradora
create or replace function public.cv_admin_lista()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._e_admin() then raise exception 'admin'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'tipo', c.tipo, 'estado', c.estado, 'nota', c.nota, 'avaliacao', c.avaliacao,
      'nome', p.nome, 'plano', p.plano, 'apagado', c.apagado_em is not null,
      'criado_em', c.criado_em, 'respondido_em', c.respondido_em) order by (c.estado = 'pendente') desc, c.criado_em)
    from public.cv_pedidos c left join public.junior_perfis p on p.user_id = c.user_id), '[]'::jsonb);
end $$;
revoke all on function public.cv_admin_lista() from public, anon;
grant execute on function public.cv_admin_lista() to authenticated;

create or replace function public.cv_admin_caminho(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public._e_admin() then raise exception 'admin'; end if;
  select jsonb_build_object('ficheiro', c.ficheiro, 'user_id', c.user_id, 'tipo', c.tipo) into r
    from public.cv_pedidos c where c.id = p_id and c.apagado_em is null;
  return r;
end $$;
revoke all on function public.cv_admin_caminho(uuid) from public, anon;
grant execute on function public.cv_admin_caminho(uuid) to authenticated;

-- Responde ao pedido; devolve nome e e-mail do/da júnior para o aviso.
create or replace function public.cv_admin_responder(p_id uuid, p_avaliacao text, p_resposta text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public._e_admin() then raise exception 'admin'; end if;
  if char_length(trim(coalesce(p_avaliacao,''))) < 20 then raise exception 'curta'; end if;
  update public.cv_pedidos set estado = 'respondido', avaliacao = left(trim(p_avaliacao), 8000),
      ficheiro_resposta = nullif(p_resposta, ''), respondido_em = now()
    where id = p_id and apagado_em is null;
  select jsonb_build_object('email', u.email, 'nome', p.nome) into r
    from public.cv_pedidos c join auth.users u on u.id = c.user_id left join public.junior_perfis p on p.user_id = c.user_id
    where c.id = p_id;
  return r;
end $$;
revoke all on function public.cv_admin_responder(uuid, text, text) from public, anon;
grant execute on function public.cv_admin_responder(uuid, text, text) to authenticated;

-- Pedidos com CV ainda guardado, respondidos há mais de 30 dias (para apagar na página de administração)
create or replace function public.cv_admin_antigos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._e_admin() then raise exception 'admin'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'ficheiro', ficheiro, 'resposta', ficheiro_resposta))
    from public.cv_pedidos where apagado_em is null and estado = 'respondido' and respondido_em < now() - interval '30 days'), '[]'::jsonb);
end $$;
revoke all on function public.cv_admin_antigos() from public, anon;
grant execute on function public.cv_admin_antigos() to authenticated;

create or replace function public.cv_admin_marcar_apagado(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public._e_admin() then raise exception 'admin'; end if;
  update public.cv_pedidos set apagado_em = now(), nota = null where id = p_id and apagado_em is null;
end $$;
revoke all on function public.cv_admin_marcar_apagado(uuid) from public, anon;
grant execute on function public.cv_admin_marcar_apagado(uuid) to authenticated;
