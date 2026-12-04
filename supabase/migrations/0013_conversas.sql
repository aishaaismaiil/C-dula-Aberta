-- Conversas ao vivo entre júnior e orientador/a: máximo 5 mensagens de cada lado.
-- No fim, o/a orientador/a decide se partilha o e-mail. O/A júnior entra com uma ligação privada (token), sem conta.
alter table public.pedidos
  add column if not exists token_junior uuid not null default gen_random_uuid(),
  add column if not exists email_partilhado boolean,                         -- null = por decidir
  add column if not exists contacto_pedido boolean not null default false;   -- chegou ao limite de mensagens
create unique index if not exists pedidos_token_junior_idx on public.pedidos (token_junior);

-- O e-mail do/a júnior passa a ser opcional.
alter table public.pedidos alter column email_junior drop not null;
alter table public.pedidos drop constraint if exists pedidos_email_junior_check;
alter table public.pedidos add constraint pedidos_email_junior_check
  check (email_junior is null or (char_length(email_junior) between 5 and 254 and email_junior like '%_@_%._%'));

-- O/A orientador/a nunca pode ler o token do/a júnior: leitura por colunas.
revoke select on public.pedidos from authenticated;
grant select (id, orientador_id, nome_junior, email_junior, mensagem, estado, criado_em, atualizado_em, email_partilhado, contacto_pedido)
  on public.pedidos to authenticated;

create table if not exists public.mensagens (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  de text not null check (de in ('junior','orientador')),
  texto text not null check (char_length(texto) between 1 and 500),
  criado_em timestamptz not null default now()
);
create index if not exists mensagens_pedido_idx on public.mensagens (pedido_id, criado_em);
alter table public.mensagens enable row level security;
revoke all on public.mensagens from anon, authenticated;   -- só se acede pelas funções abaixo

-- Estado completo da conversa (interno). vista = 'junior' ou 'orientador'.
create or replace function public._chat_json(p_pedido uuid, p_vista text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p record; o record; nj int; no int; msgs jsonb; v_email text;
begin
  select * into p from public.pedidos where id = p_pedido;
  if not found then return null; end if;
  select nome, email, mostrar_email into o from public.orientadores where id = p.orientador_id;
  select count(*) filter (where de='junior'), count(*) filter (where de='orientador') into nj, no from public.mensagens where pedido_id = p_pedido;
  select coalesce(jsonb_agg(jsonb_build_object('de', de, 'texto', texto, 'em', criado_em) order by criado_em), '[]'::jsonb) into msgs from public.mensagens where pedido_id = p_pedido;
  if p_vista = 'junior' and (o.mostrar_email or p.email_partilhado is true) then v_email := o.email; end if;
  return jsonb_build_object(
    'pedido', p.id, 'estado', p.estado, 'orientador', o.nome, 'junior', p.nome_junior,
    'mensagens', msgs,
    'restantes_junior', greatest(5 - nj, 0), 'restantes_orientador', greatest(5 - no, 0),
    'limite', (nj >= 5 or no >= 5),
    'email_publico', coalesce(o.mostrar_email, false),
    'email_decisao', p.email_partilhado,
    'email_orientador', v_email,
    'email_junior', case when p_vista = 'orientador' and p.estado = 'aceite' then p.email_junior end);
end $$;
revoke all on function public._chat_json(uuid, text) from public, anon, authenticated;

-- Júnior: abrir conversa (só com orientadores ativos e com vaga). Devolve o token privado.
create or replace function public.iniciar_conversa(p_orientador uuid, p_nome text, p_email text, p_texto text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_nome text := trim(coalesce(p_nome,'')); v_email text := nullif(lower(trim(coalesce(p_email,''))), ''); v_texto text := trim(coalesce(p_texto,''));
        v_id uuid; v_tok uuid;
begin
  if char_length(v_nome) not between 2 and 120 then raise exception 'nome'; end if;
  if v_email is not null and (char_length(v_email) not between 5 and 254 or v_email not like '%_@_%._%') then raise exception 'email'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  if not exists (select 1 from public.orientadores where id = p_orientador and ativo and aberto is true) then raise exception 'indisponivel'; end if;
  if v_email is not null and (select count(*) from public.pedidos where email_junior = v_email and criado_em > now() - interval '1 day') >= 3 then raise exception 'limite'; end if;
  if (select count(*) from public.pedidos where orientador_id = p_orientador and criado_em > now() - interval '1 hour') >= 20 then raise exception 'limite'; end if;
  insert into public.pedidos (orientador_id, nome_junior, email_junior, mensagem) values (p_orientador, v_nome, v_email, v_texto) returning id, token_junior into v_id, v_tok;
  insert into public.mensagens (pedido_id, de, texto) values (v_id, 'junior', v_texto);
  return v_tok;
end $$;

create or replace function public.chat_junior_ver(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.pedidos where token_junior = p_token and estado <> 'removido';
  if v_id is null then return null; end if;
  return public._chat_json(v_id, 'junior');
end $$;

create or replace function public.chat_junior_enviar(p_token uuid, p_texto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_estado text; v_texto text := trim(coalesce(p_texto,'')); nj int;
begin
  select id, estado into v_id, v_estado from public.pedidos where token_junior = p_token and estado <> 'removido';
  if v_id is null then raise exception 'nao_existe'; end if;
  if v_estado = 'recusado' then raise exception 'fechado'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  select count(*) into nj from public.mensagens where pedido_id = v_id and de = 'junior';
  if nj >= 5 then raise exception 'limite'; end if;
  insert into public.mensagens (pedido_id, de, texto) values (v_id, 'junior', v_texto);
  if nj + 1 >= 5 then update public.pedidos set contacto_pedido = true where id = v_id; end if;
  update public.pedidos set atualizado_em = now() where id = v_id;
  return public._chat_json(v_id, 'junior');
end $$;

-- Orientador/a (só nos seus pedidos).
create or replace function public.chat_orientador_ver(p_pedido uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.pedidos where id = p_pedido and orientador_id = public.meu_orientador_id()) then return null; end if;
  return public._chat_json(p_pedido, 'orientador');
end $$;

create or replace function public.chat_orientador_enviar(p_pedido uuid, p_texto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_estado text; v_texto text := trim(coalesce(p_texto,'')); n int;
begin
  select estado into v_estado from public.pedidos where id = p_pedido and orientador_id = public.meu_orientador_id();
  if v_estado is null then raise exception 'nao_existe'; end if;
  if v_estado in ('recusado','removido') then raise exception 'fechado'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  select count(*) into n from public.mensagens where pedido_id = p_pedido and de = 'orientador';
  if n >= 5 then raise exception 'limite'; end if;
  insert into public.mensagens (pedido_id, de, texto) values (p_pedido, 'orientador', v_texto);
  update public.pedidos set estado = case when estado = 'pendente' then 'aceite' else estado end,
    contacto_pedido = contacto_pedido or (n + 1 >= 5), atualizado_em = now() where id = p_pedido;
  return public._chat_json(p_pedido, 'orientador');
end $$;

create or replace function public.chat_orientador_partilhar(p_pedido uuid, p_sim boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.pedidos set email_partilhado = p_sim, atualizado_em = now()
    where id = p_pedido and orientador_id = public.meu_orientador_id();
  if not found then raise exception 'nao_existe'; end if;
  return public._chat_json(p_pedido, 'orientador');
end $$;

revoke all on function public.iniciar_conversa(uuid,text,text,text), public.chat_junior_ver(uuid), public.chat_junior_enviar(uuid,text),
  public.chat_orientador_ver(uuid), public.chat_orientador_enviar(uuid,text), public.chat_orientador_partilhar(uuid,boolean) from public, anon, authenticated;
grant execute on function public.iniciar_conversa(uuid,text,text,text), public.chat_junior_ver(uuid), public.chat_junior_enviar(uuid,text) to anon, authenticated;
grant execute on function public.chat_orientador_ver(uuid), public.chat_orientador_enviar(uuid,text), public.chat_orientador_partilhar(uuid,boolean) to authenticated;
