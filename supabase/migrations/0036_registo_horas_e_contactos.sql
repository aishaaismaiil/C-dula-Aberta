-- Registo de horas de orientação e troca de contactos só depois do acordo.

alter table public.pedidos add column if not exists iniciado_por text not null default 'junior'
  check (iniciado_por in ('junior','orientador'));

create table if not exists public.orientacao_sessoes (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  data date not null,
  minutos integer not null check (minutos between 15 and 600),
  modo text not null check (modo in ('online','presencial')),
  criado_por text not null check (criado_por in ('junior','orientador')),
  criado_em timestamptz not null default now(),
  confirmado_em timestamptz,
  unique (pedido_id, data, minutos, modo)
);
alter table public.orientacao_sessoes enable row level security;
revoke all on public.orientacao_sessoes from public, anon, authenticated;

-- Só pode ser chamada pelas duas funções abaixo, que confirmam quem é quem.
create or replace function public._sessao(p_pedido uuid, p_quem text, p_acao text, p_id uuid, p_data date, p_minutos integer, p_modo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_acordo timestamptz; v_estado text;
begin
  select acordo_em, estado into v_acordo, v_estado from public.pedidos where id = p_pedido for update;
  if v_acordo is null or v_estado in ('recusado','removido') then raise exception 'sem_acordo'; end if;
  if p_acao = 'registar' then
    if p_data is null or p_data > (now() at time zone 'Europe/Lisbon')::date or p_data < current_date - 366 then raise exception 'data'; end if;
    if p_minutos is null or p_minutos not between 15 and 600 or p_modo not in ('online','presencial') or p_modo is null then raise exception 'dados'; end if;
    if (select count(*) from public.orientacao_sessoes where pedido_id = p_pedido) >= 200 then raise exception 'limite'; end if;
    insert into public.orientacao_sessoes (pedido_id, data, minutos, modo, criado_por)
      values (p_pedido, p_data, p_minutos, p_modo, p_quem) on conflict (pedido_id, data, minutos, modo) do nothing;
  elsif p_acao = 'confirmar' then
    update public.orientacao_sessoes set confirmado_em = coalesce(confirmado_em, now())
      where id = p_id and pedido_id = p_pedido and criado_por <> p_quem;
    if not found then raise exception 'nao_existe'; end if;
  elsif p_acao = 'apagar' then
    -- Uma sessão confirmada pelos dois fica no registo.
    delete from public.orientacao_sessoes where id = p_id and pedido_id = p_pedido and criado_por = p_quem and confirmado_em is null;
  else
    raise exception 'dados';
  end if;
  return public._chat_json(p_pedido, p_quem);
end $$;
revoke all on function public._sessao(uuid,text,text,uuid,date,integer,text) from public, anon, authenticated;

create or replace function public.sessao_junior(p_token uuid, p_acao text, p_id uuid default null, p_data date default null, p_minutos integer default null, p_modo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.pedidos where token_junior = p_token and estado <> 'removido';
  if v_id is null then raise exception 'nao_existe'; end if;
  return public._sessao(v_id, 'junior', p_acao, p_id, p_data, p_minutos, p_modo);
end $$;
revoke all on function public.sessao_junior(uuid,text,uuid,date,integer,text) from public;
grant execute on function public.sessao_junior(uuid,text,uuid,date,integer,text) to anon, authenticated;

create or replace function public.sessao_orientador(p_pedido uuid, p_acao text, p_id uuid default null, p_data date default null, p_minutos integer default null, p_modo text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.pedidos where id = p_pedido and orientador_id = public.meu_orientador_id()) then raise exception 'nao_existe'; end if;
  return public._sessao(p_pedido, 'orientador', p_acao, p_id, p_data, p_minutos, p_modo);
end $$;
revoke all on function public.sessao_orientador(uuid,text,uuid,date,integer,text) from public, anon;
grant execute on function public.sessao_orientador(uuid,text,uuid,date,integer,text) to authenticated;

-- Se o acordo é gratuito fica fixado no momento em que é fechado.
alter table public.pedidos add column if not exists acordo_gratuito boolean;
create or replace function public._marcar_modalidade() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.acordo_em is null and new.acordo_em is not null then
    select case orientacao_modalidade when 'gratuita' then true when 'remunerada' then false end
      into new.acordo_gratuito from public.orientadores where id = new.orientador_id;
  end if;
  return new;
end $$;
revoke all on function public._marcar_modalidade() from public, anon, authenticated;
drop trigger if exists pedidos_marcar_modalidade on public.pedidos;
create trigger pedidos_marcar_modalidade before update on public.pedidos for each row execute function public._marcar_modalidade();

-- Contactos libertados: acordo gratuito, ou acordo com o primeiro pagamento feito.
create or replace function public._contactos_libertos(p_pedido uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.acordo_em is not null and (
      coalesce(p.acordo_gratuito, o.orientacao_modalidade = 'gratuita', false)
      or exists (select 1 from public.orientacao_pagamentos g where g.pedido_id = p.id and g.estado in ('pago','reembolsado')))
    from public.pedidos p join public.orientadores o on o.id = p.orientador_id where p.id = p_pedido), false)
$$;
revoke all on function public._contactos_libertos(uuid) from public, anon, authenticated;

create or replace function public._max_mensagens(p_pedido uuid) returns integer language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.pedidos where id = p_pedido and acordo_em is not null) then 30 else 5 end
$$;
revoke all on function public._max_mensagens(uuid) from public, anon, authenticated;

-- Júnior que falou sem conta e depois entrou: liga a conversa à conta para poder pagar.
create or replace function public.junior_ligar_conta(p_token uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.pedidos set junior_user_id = auth.uid()
    where token_junior = p_token and junior_user_id is null and estado <> 'removido'
      and exists (select 1 from public.junior_perfis where user_id = auth.uid());
  return found;
end $$;
revoke all on function public.junior_ligar_conta(uuid) from public, anon;
grant execute on function public.junior_ligar_conta(uuid) to authenticated;

create or replace function public.chat_junior_enviar(p_token uuid, p_texto text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_estado text; v_texto text := trim(coalesce(p_texto,'')); nj int;
begin
  select id, estado into v_id, v_estado from public.pedidos where token_junior = p_token and estado <> 'removido';
  if v_id is null then raise exception 'nao_existe'; end if;
  if v_estado = 'recusado' then raise exception 'fechado'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  select count(*) into nj from public.mensagens where pedido_id = v_id and de = 'junior';
  if nj >= public._max_mensagens(v_id) then raise exception 'limite'; end if;
  insert into public.mensagens (pedido_id, de, texto) values (v_id, 'junior', v_texto);
  if nj + 1 >= public._max_mensagens(v_id) then update public.pedidos set contacto_pedido = true where id = v_id; end if;
  update public.pedidos set atualizado_em = now() where id = v_id;
  return public._chat_json(v_id, 'junior');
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
  if n >= public._max_mensagens(p_pedido) then raise exception 'limite'; end if;
  insert into public.mensagens (pedido_id, de, texto) values (p_pedido, 'orientador', v_texto);
  update public.pedidos set estado = case when estado = 'pendente' then 'aceite' else estado end,
    contacto_pedido = contacto_pedido or (n + 1 >= public._max_mensagens(p_pedido)), atualizado_em = now() where id = p_pedido;
  return public._chat_json(p_pedido, 'orientador');
end $$;

-- Conversa: nos contactos novos, os e-mails só aparecem quando os contactos são libertados.
create or replace function public._chat_json(p_pedido uuid, p_vista text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p record; o record; nj int; no int; msgs jsonb; v_novo boolean; v_acordo boolean; v_email text; v_email_j text; v_sessoes jsonb := '[]'::jsonb; v_libertos boolean; v_max int; v_prontos boolean; c record;
begin
  select * into p from public.pedidos where id = p_pedido;
  if not found then return null; end if;
  select id, nome, email, mostrar_email, user_id, orientacao_modalidade, orientacao_preco, stripe_charges_enabled, stripe_payouts_enabled into o from public.orientadores where id = p.orientador_id;
  select count(*) filter (where de='junior'), count(*) filter (where de='orientador')
    into nj, no from public.mensagens where pedido_id = p_pedido;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'de', de,
    'texto', case when moderacao_oculta then '[Esta mensagem foi ocultada pela moderação.]' else texto end,
    'em', criado_em, 'oculta', moderacao_oculta
  ) order by criado_em), '[]'::jsonb)
    into msgs from public.mensagens where pedido_id = p_pedido;
  v_novo := p.regime_comercial = 'novo_regime';
  v_acordo := p.acordo_em is not null;
  v_libertos := public._contactos_libertos(p_pedido);
  v_max := public._max_mensagens(p_pedido);
  select * into c from public.rj_configuracao where id = 1;
  v_prontos := coalesce(c.pagamentos_orientacao_ativos, false) and o.orientacao_modalidade = 'remunerada' and o.orientacao_preco is not null
    and coalesce(o.stripe_charges_enabled, false) and coalesce(o.stripe_payouts_enabled, false)
    and exists (select 1 from public.orientador_pagamentos_aceitacoes a where a.orientador_id = o.id and a.user_id = o.user_id and a.versao_termos = c.versao_termos_pagamentos);
  if p_vista = 'junior' and (v_libertos or (not v_novo and (o.mostrar_email or p.email_partilhado is true))) then v_email := o.email; end if;
  if p_vista = 'orientador' and (v_libertos or (not v_novo and p.estado = 'aceite')) then
    v_email_j := coalesce(p.email_junior, (select email from auth.users where id = p.junior_user_id));
  end if;
  if v_acordo then
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'minutos', minutos, 'modo', modo,
      'por', criado_por, 'confirmada', confirmado_em is not null) order by data desc, criado_em desc), '[]'::jsonb)
      into v_sessoes from public.orientacao_sessoes where pedido_id = p_pedido;
  end if;
  return jsonb_build_object(
    'pedido', p.id, 'estado', p.estado, 'orientador', o.nome, 'junior', p.nome_junior,
    'mensagens', msgs,
    'restantes_junior', greatest(v_max - nj, 0), 'restantes_orientador', greatest(v_max - no, 0),
    'limite', (nj >= v_max or no >= v_max), 'max', v_max,
    'libertos', v_libertos,
    'modalidade', case when p.acordo_gratuito then 'gratuita' else o.orientacao_modalidade end,
    'pagamentos_prontos', coalesce(v_prontos, false),
    'sem_conta', p_vista = 'junior' and p.junior_user_id is null,
    'novo', v_novo,
    'email_publico', (not v_novo) and coalesce(o.mostrar_email, false),
    'email_decisao', p.email_partilhado,
    'email_orientador', v_email,
    'email_junior', v_email_j,
    'aceite_junior', p.aceite_junior, 'aceite_orientador', p.aceite_orientador,
    'acordo', v_acordo, 'sessoes', v_sessoes,
    'falta_email', p_vista = 'junior' and v_novo and p.email_junior is null and p.junior_user_id is null
  );
end $$;

-- Antes de os contactos serem libertados não se trocam e-mails nem telefones nas mensagens.
create or replace function public._sem_contactos() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.pedidos where id = new.pedido_id and regime_comercial = 'novo_regime' and not public._contactos_libertos(id))
     and (new.texto ~* '[[:alnum:]._%+-]+[[:space:]]*(@|\(at\)|\[at\]|[[:space:]]arroba[[:space:]])[[:space:]]*[[:alnum:]-]+[[:space:]]*(\.|[[:space:]]ponto[[:space:]])[[:space:]]*[[:alpha:]]{2,}'
       or new.texto ~ '(^|[^0-9])(9[1236]|2[1-9])([ .-]?[0-9]){7}($|[^0-9])') then
    raise exception 'contacto';
  end if;
  return new;
end $$;
revoke all on function public._sem_contactos() from public, anon, authenticated;
drop trigger if exists mensagens_sem_contactos on public.mensagens;
create trigger mensagens_sem_contactos before insert on public.mensagens for each row execute function public._sem_contactos();

-- Um contacto com horas registadas não pode ser removido (o registo é dos dois).
create or replace function public._guardar_registo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado in ('removido','recusado') and old.estado is distinct from new.estado
     and exists (select 1 from public.orientacao_sessoes where pedido_id = new.id) then raise exception 'sessoes'; end if;
  return new;
end $$;
revoke all on function public._guardar_registo() from public, anon, authenticated;
drop trigger if exists pedidos_guardar_registo on public.pedidos;
create trigger pedidos_guardar_registo before update of estado on public.pedidos for each row execute function public._guardar_registo();

-- E-mails que o/a orientador/a pode ver na lista de contactos.
create or replace function public.emails_dos_pedidos() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, coalesce(p.email_junior, u.email)), '{}'::jsonb)
  from public.pedidos p left join auth.users u on u.id = p.junior_user_id
  where p.orientador_id = public.meu_orientador_id() and coalesce(p.email_junior, u.email) is not null and p.estado <> 'removido'
    and (public._contactos_libertos(p.id) or (p.regime_comercial <> 'novo_regime' and p.estado = 'aceite'))
$$;
revoke all on function public.emails_dos_pedidos() from public, anon;
grant execute on function public.emails_dos_pedidos() to authenticated;

-- Júnior sem conta nem e-mail: indica-o ao aceitar (só é mostrado depois de os dois aceitarem).
create or replace function public.junior_guardar_email(p_token uuid, p_email text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v text := lower(trim(coalesce(p_email,'')));
begin
  if char_length(v) not between 5 and 254 or v not like '%_@_%._%' then raise exception 'email'; end if;
  update public.pedidos set email_junior = v where token_junior = p_token and email_junior is null and estado not in ('removido','recusado');
  return true;
end $$;
revoke all on function public.junior_guardar_email(uuid,text) from public;
grant execute on function public.junior_guardar_email(uuid,text) to anon, authenticated;

-- Só o servidor: e-mail para avisar o/a júnior (nunca chega ao navegador do/a orientador/a).
create or replace function public.email_para_aviso(p_pedido uuid, p_user_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select p.email_junior from public.pedidos p join public.orientadores o on o.id = p.orientador_id
  where p.id = p_pedido and o.user_id = p_user_id and o.ativo
$$;
revoke all on function public.email_para_aviso(uuid,uuid) from public, anon, authenticated;
grant execute on function public.email_para_aviso(uuid,uuid) to service_role;

-- Convite do/a orientador/a a um/a júnior da lista, sem revelar contactos. Só o servidor.
create or replace function public.convidar_junior(p_user_id uuid, p_junior uuid, p_texto text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o record; j record; v_texto text := trim(coalesce(p_texto,'')); v_id uuid; v_tok uuid;
begin
  select id, nome into o from public.orientadores where user_id = p_user_id and ativo;
  if o.id is null then raise exception 'indisponivel'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  select x.nome, lower(x.email) as email, x.uid into j from (
    select nome, email, null::uuid as uid from public.juniores where id = p_junior and ativo
    union all
    select nome, email_contacto, user_id from public.junior_perfis where user_id = p_junior and visivel and estado <> 'encontrou') x limit 1;
  if j.email is null then raise exception 'nao_existe'; end if;
  if exists (select 1 from public.pedidos where orientador_id = o.id and (email_junior = j.email or junior_user_id = j.uid)) then raise exception 'ja_existe'; end if;
  if (select count(*) from public.pedidos where orientador_id = o.id and iniciado_por = 'orientador' and criado_em > now() - interval '1 day') >= 10 then raise exception 'limite'; end if;
  insert into public.pedidos (orientador_id, nome_junior, email_junior, mensagem, junior_user_id, estado, iniciado_por)
    values (o.id, j.nome, j.email, v_texto, j.uid, 'aceite', 'orientador') returning id, token_junior into v_id, v_tok;
  insert into public.mensagens (pedido_id, de, texto) values (v_id, 'orientador', v_texto);
  return jsonb_build_object('token', v_tok, 'email', j.email, 'nome', j.nome, 'orientador', o.nome);
end $$;
revoke all on function public.convidar_junior(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.convidar_junior(uuid,uuid,text) to service_role;

-- A limpeza diária não pode apagar pagamentos nem um registo de horas recente.
create or replace function public.limpar_dados_antigos() returns void language sql set search_path = '' as $$
  delete from public.pedidos p where p.criado_em < now() - interval '12 months'
    and not exists (select 1 from public.orientacao_pagamentos g where g.pedido_id = p.id)
    and not exists (select 1 from public.orientacao_sessoes s where s.pedido_id = p.id and s.criado_em > now() - interval '12 months');
  delete from public.avisos where criado_em < now() - interval '12 months';
  delete from public.interessados where criado_em < now() - interval '12 months';
  delete from public.juniores where criado_em < now() - interval '12 months';
  delete from public.tentativas where criado_em < now() - interval '1 day';
$$;

-- Os convites de orientadores não contam para o limite de contactos do/a júnior.
do $$
declare d text := pg_get_functiondef('public.iniciar_conversa(uuid,text,text,text,text)'::regprocedure); n text;
begin
  if d like '%iniciado_por%' then return; end if;
  n := replace(d, 'where orientador_id <> p_orientador', 'where orientador_id <> p_orientador and iniciado_por = ''junior''');
  if n = d then raise exception 'iniciar_conversa mudou'; end if;
  execute n;
end $$;
