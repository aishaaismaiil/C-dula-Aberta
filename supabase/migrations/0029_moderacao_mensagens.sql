-- Rumo Júnior: fila de moderação de mensagens.
-- Não apaga conteúdo nem altera conversas antigas: preserva prova e permite ocultação reversível.
alter table public.mensagens
  add column if not exists moderacao_oculta boolean not null default false;

create table if not exists public.mensagens_denuncias (
  id uuid primary key default gen_random_uuid(),
  mensagem_id uuid not null references public.mensagens(id) on delete cascade,
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  denunciante_tipo text not null check (denunciante_tipo in ('junior','orientador')),
  denunciante_id uuid,
  motivo text not null check (char_length(motivo) between 5 and 500),
  estado text not null default 'aberta' check (estado in ('aberta','ocultada','arquivada','restaurada')),
  nota_admin text check (nota_admin is null or char_length(nota_admin) <= 1000),
  criada_em timestamptz not null default now(),
  decidida_em timestamptz,
  decidida_por uuid
);
create index if not exists mensagens_denuncias_estado_data_idx
  on public.mensagens_denuncias (estado, criada_em desc);
create unique index if not exists mensagens_denuncias_aberta_unica_idx
  on public.mensagens_denuncias (mensagem_id, denunciante_tipo, coalesce(denunciante_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where estado = 'aberta';

alter table public.mensagens_denuncias enable row level security;
revoke all on public.mensagens_denuncias from anon, authenticated;
grant select on public.mensagens_denuncias to authenticated;

create or replace function public.denunciar_mensagem(
  p_mensagem uuid,
  p_token uuid,
  p_motivo text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pedido uuid;
  v_tipo text;
  v_denunciante uuid;
  v_uid uuid := auth.uid();
  v_texto text := trim(coalesce(p_motivo, ''));
begin
  if p_mensagem is null or char_length(v_texto) not between 5 and 500 then
    raise exception 'dados_invalidos';
  end if;
  select m.pedido_id into v_pedido
    from public.mensagens m
    join public.pedidos p on p.id = m.pedido_id
    where m.id = p_mensagem and p.estado <> 'removido';
  if v_pedido is null then raise exception 'nao_existe'; end if;

  if p_token is not null and exists (
    select 1 from public.pedidos p where p.id = v_pedido and p.token_junior = p_token
  ) then
    v_tipo := 'junior';
    v_denunciante := null;
  elsif v_uid is not null and exists (
    select 1 from public.pedidos p
    join public.orientadores o on o.id = p.orientador_id
    where p.id = v_pedido and o.user_id = v_uid
  ) then
    v_tipo := 'orientador';
    v_denunciante := v_uid;
  else
    raise exception 'sem_permissao';
  end if;

  insert into public.mensagens_denuncias (mensagem_id,pedido_id,denunciante_tipo,denunciante_id,motivo)
  values (p_mensagem,v_pedido,v_tipo,v_denunciante,v_texto)
  on conflict do nothing;
  return true;
end;
$$;

create or replace function public.moderacao_fila()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  if not public._e_admin() then raise exception 'sem_permissao'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'denuncia_id', d.id,
    'mensagem_id', d.mensagem_id,
    'pedido_id', d.pedido_id,
    'motivo', d.motivo,
    'estado', d.estado,
    'criada_em', d.criada_em,
    'denunciante_tipo', d.denunciante_tipo,
    'mensagem', case when m.moderacao_oculta then '[mensagem ocultada]' else m.texto end,
    'autor', m.de,
    'mensagem_em', m.criado_em,
    'junior', p.nome_junior,
    'orientador', o.nome,
    'regime_comercial', p.regime_comercial
  ) order by d.criada_em), '[]'::jsonb)
  into v_result
  from public.mensagens_denuncias d
  join public.mensagens m on m.id = d.mensagem_id
  join public.pedidos p on p.id = d.pedido_id
  join public.orientadores o on o.id = p.orientador_id
  where d.estado in ('aberta','ocultada');
  return v_result;
end;
$$;

create or replace function public.moderacao_decidir(
  p_denuncia uuid,
  p_acao text,
  p_nota text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_mensagem uuid;
begin
  if not public._e_admin() then raise exception 'sem_permissao'; end if;
  if p_acao not in ('ocultar','arquivar','restaurar') then raise exception 'acao_invalida'; end if;
  if char_length(coalesce(p_nota,'')) > 1000 then raise exception 'nota_invalida'; end if;

  select mensagem_id into v_mensagem
    from public.mensagens_denuncias
    where id = p_denuncia and estado = 'aberta'
    for update;
  if v_mensagem is null then raise exception 'nao_existe'; end if;

  if p_acao = 'ocultar' then
    update public.mensagens set moderacao_oculta = true where id = v_mensagem;
    update public.mensagens_denuncias
      set estado = 'ocultada', nota_admin = nullif(trim(coalesce(p_nota,'')), ''),
          decidida_em = now(), decidida_por = auth.uid()
      where id = p_denuncia;
  elsif p_acao = 'restaurar' then
    if not exists (select 1 from public.mensagens_denuncias where id = p_denuncia and estado = 'ocultada') then
      raise exception 'nao_ocultada';
    end if;
    update public.mensagens set moderacao_oculta = false where id = v_mensagem;
    update public.mensagens_denuncias
      set estado = 'restaurada', nota_admin = nullif(trim(coalesce(p_nota,'')), ''),
          decidida_em = now(), decidida_por = auth.uid()
      where id = p_denuncia;
  else
    update public.mensagens_denuncias
      set estado = 'arquivada', nota_admin = nullif(trim(coalesce(p_nota,'')), ''),
          decidida_em = now(), decidida_por = auth.uid()
      where id = p_denuncia;
  end if;
  return true;
end;
$$;

create or replace function public._chat_json(p_pedido uuid, p_vista text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare p record; o record; nj int; no int; msgs jsonb; v_email text;
begin
  select * into p from public.pedidos where id = p_pedido;
  if not found then return null; end if;
  select nome, email, mostrar_email into o from public.orientadores where id = p.orientador_id;
  select count(*) filter (where de='junior'), count(*) filter (where de='orientador')
    into nj, no from public.mensagens where pedido_id = p_pedido;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'de', de,
    'texto', case when moderacao_oculta then '[Esta mensagem foi ocultada pela moderação.]' else texto end,
    'em', criado_em, 'oculta', moderacao_oculta
  ) order by criado_em), '[]'::jsonb)
    into msgs from public.mensagens where pedido_id = p_pedido;
  if p_vista = 'junior' and (o.mostrar_email or p.email_partilhado is true) then v_email := o.email; end if;
  return jsonb_build_object(
    'pedido', p.id, 'estado', p.estado, 'orientador', o.nome, 'junior', p.nome_junior,
    'mensagens', msgs,
    'restantes_junior', greatest(5 - nj, 0), 'restantes_orientador', greatest(5 - no, 0),
    'limite', (nj >= 5 or no >= 5),
    'email_publico', coalesce(o.mostrar_email, false),
    'email_decisao', p.email_partilhado,
    'email_orientador', v_email,
    'email_junior', case when p_vista = 'orientador' and p.estado = 'aceite' then p.email_junior end,
    'aceite_junior', p.aceite_junior, 'aceite_orientador', p.aceite_orientador,
    'acordo', p.acordo_em is not null
  );
end;
$$;

revoke all on function public.denunciar_mensagem(uuid,uuid,text) from public, anon;
grant execute on function public.denunciar_mensagem(uuid,uuid,text) to authenticated, anon;
revoke all on function public.moderacao_fila() from public, anon;
grant execute on function public.moderacao_fila() to authenticated;
revoke all on function public.moderacao_decidir(uuid,text,text) from public, anon;
grant execute on function public.moderacao_decidir(uuid,text,text) to authenticated;
-- Função interna: só é chamada por RPCs que validam o token ou a sessão. Nunca conceder a anon/authenticated.
revoke all on function public._chat_json(uuid,text) from public, anon, authenticated;
