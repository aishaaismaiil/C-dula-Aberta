-- Conta de júnior (e-mail + palavra-passe, o mesmo Supabase Auth dos orientadores), perfil, estado e acordo entre as duas partes.
create table if not exists public.junior_perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 80),
  cidade text check (char_length(cidade) <= 120),
  zonas text[] not null default '{}',
  formacao text check (char_length(formacao) <= 150),
  interesses text check (char_length(interesses) <= 200),
  onde text check (char_length(onde) <= 200),            -- onde quer fazer o estágio
  notas text check (char_length(notas) <= 600),
  email_contacto text check (email_contacto is null or (char_length(email_contacto) between 5 and 254 and email_contacto like '%_@_%._%')),
  estado text not null default 'procura' check (estado in ('procura','conversa','encontrou')),
  orientador_id uuid references public.orientadores(id) on delete set null,
  visivel boolean not null default true,
  plano text not null default 'base' check (plano in ('base','premium')),
  plano_ate timestamptz,
  stripe_cliente text,
  consentimento_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.junior_perfis enable row level security;
revoke all on public.junior_perfis from anon, authenticated;   -- só se acede pelas funções abaixo

alter table public.pedidos
  add column if not exists junior_user_id uuid references auth.users(id) on delete set null,
  add column if not exists aceite_junior boolean not null default false,
  add column if not exists aceite_orientador boolean not null default false,
  add column if not exists acordo_em timestamptz;
create index if not exists pedidos_junior_user_idx on public.pedidos (junior_user_id);

-- Máximo de orientadores que o júnior pode contactar (plano base 2; Premium 10).
create or replace function public._junior_max(p_uid uuid)
returns int language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.junior_perfis where user_id = p_uid and plano = 'premium' and (plano_ate is null or plano_ate > now())) then 10 else 2 end
$$;
revoke all on function public._junior_max(uuid) from public, anon, authenticated;

-- Perfil próprio
create or replace function public.meu_perfil_junior()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p.user_id is null then null else jsonb_build_object(
    'nome', p.nome, 'cidade', p.cidade, 'zonas', p.zonas, 'formacao', p.formacao, 'interesses', p.interesses, 'onde', p.onde,
    'notas', p.notas, 'email_contacto', p.email_contacto, 'estado', p.estado, 'visivel', p.visivel,
    'plano', case when p.plano = 'premium' and (p.plano_ate is null or p.plano_ate > now()) then 'premium' else 'base' end,
    'plano_ate', p.plano_ate, 'limite', public._junior_max(p.user_id),
    'contactados', (select count(distinct orientador_id) from public.pedidos where junior_user_id = p.user_id),
    'orientador', (select o.nome from public.orientadores o where o.id = p.orientador_id)) end
  from (select 1) x left join public.junior_perfis p on p.user_id = auth.uid()
$$;
revoke all on function public.meu_perfil_junior() from public, anon;
grant execute on function public.meu_perfil_junior() to authenticated;

create or replace function public.guardar_perfil_junior(
  p_nome text, p_cidade text, p_zonas text[], p_formacao text, p_interesses text, p_onde text, p_notas text,
  p_email_contacto text, p_visivel boolean, p_consentimento boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_conf timestamptz;
begin
  if v_uid is null then return false; end if;
  select email_confirmed_at into v_conf from auth.users where id = v_uid;
  if v_conf is null then raise exception 'email_por_confirmar'; end if;
  if not exists (select 1 from public.junior_perfis where user_id = v_uid) and p_consentimento is not true then raise exception 'consentimento'; end if;
  insert into public.junior_perfis (user_id, nome, cidade, zonas, formacao, interesses, onde, notas, email_contacto, visivel)
  values (v_uid, trim(p_nome), nullif(trim(coalesce(p_cidade,'')),''), coalesce(p_zonas,'{}'), nullif(trim(coalesce(p_formacao,'')),''),
          nullif(trim(coalesce(p_interesses,'')),''), nullif(trim(coalesce(p_onde,'')),''), nullif(trim(coalesce(p_notas,'')),''),
          nullif(lower(trim(coalesce(p_email_contacto,''))),''), coalesce(p_visivel, true))
  on conflict (user_id) do update set nome = excluded.nome, cidade = excluded.cidade, zonas = excluded.zonas, formacao = excluded.formacao,
    interesses = excluded.interesses, onde = excluded.onde, notas = excluded.notas, email_contacto = excluded.email_contacto,
    visivel = excluded.visivel, atualizado_em = now();
  return true;
end $$;
revoke all on function public.guardar_perfil_junior(text,text,text[],text,text,text,text,text,boolean,boolean) from public, anon;
grant execute on function public.guardar_perfil_junior(text,text,text[],text,text,text,text,text,boolean,boolean) to authenticated;

create or replace function public.junior_voltar_a_procurar()
returns boolean language sql security definer set search_path = '' as $$
  update public.junior_perfis set estado = 'procura', orientador_id = null, visivel = true, atualizado_em = now() where user_id = auth.uid() returning true
$$;
revoke all on function public.junior_voltar_a_procurar() from public, anon;
grant execute on function public.junior_voltar_a_procurar() to authenticated;

create or replace function public.apagar_perfil_junior_conta()
returns boolean language sql security definer set search_path = '' as $$
  delete from public.junior_perfis where user_id = auth.uid() returning true
$$;
revoke all on function public.apagar_perfil_junior_conta() from public, anon;
grant execute on function public.apagar_perfil_junior_conta() to authenticated;

-- Conversas do júnior com conta
create or replace function public.minhas_conversas_junior()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('token', p.token_junior, 'orientador', o.nome, 'estado', p.estado, 'acordo', p.acordo_em is not null,
    'aceite_junior', p.aceite_junior, 'aceite_orientador', p.aceite_orientador, 'atualizado_em', p.atualizado_em) order by p.atualizado_em desc), '[]'::jsonb)
  from public.pedidos p join public.orientadores o on o.id = p.orientador_id
  where p.junior_user_id = auth.uid() and p.estado <> 'removido'
$$;
revoke all on function public.minhas_conversas_junior() from public, anon;
grant execute on function public.minhas_conversas_junior() to authenticated;

-- Estado da conversa: junta o acordo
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
    'email_junior', case when p_vista = 'orientador' and p.estado = 'aceite' then p.email_junior end,
    'aceite_junior', p.aceite_junior, 'aceite_orientador', p.aceite_orientador, 'acordo', p.acordo_em is not null);
end $$;
revoke all on function public._chat_json(uuid, text) from public, anon, authenticated;

-- Acordo: quando os dois aceitam, a vaga do orientador desce 1 e o júnior passa a "Já com orientador" (sai da lista dos orientadores).
create or replace function public._fechar_acordo(p_pedido uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  select * into p from public.pedidos where id = p_pedido for update;
  if not found or p.acordo_em is not null or not (p.aceite_junior and p.aceite_orientador) then return; end if;
  update public.pedidos set acordo_em = now(), estado = 'aceite', atualizado_em = now() where id = p_pedido;
  update public.orientadores set vagas = greatest(vagas - 1, 0), aberto = (vagas - 1 > 0)
    where id = p.orientador_id and aberto is true and vagas is not null and coalesce(sem_numero_fixo, false) = false;
  if p.junior_user_id is not null then
    update public.junior_perfis set estado = 'encontrou', orientador_id = p.orientador_id, visivel = false, atualizado_em = now() where user_id = p.junior_user_id;
  end if;
end $$;
revoke all on function public._fechar_acordo(uuid) from public, anon, authenticated;

create or replace function public.chat_junior_aceitar(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.pedidos where token_junior = p_token and estado not in ('removido','recusado');
  if v_id is null then raise exception 'nao_existe'; end if;
  update public.pedidos set aceite_junior = true, atualizado_em = now() where id = v_id;
  perform public._fechar_acordo(v_id);
  return public._chat_json(v_id, 'junior');
end $$;

create or replace function public.chat_orientador_aceitar(p_pedido uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.pedidos set aceite_orientador = true, estado = 'aceite', atualizado_em = now()
    where id = p_pedido and orientador_id = public.meu_orientador_id() and estado not in ('removido','recusado');
  if not found then raise exception 'nao_existe'; end if;
  perform public._fechar_acordo(p_pedido);
  return public._chat_json(p_pedido, 'orientador');
end $$;
revoke all on function public.chat_junior_aceitar(uuid), public.chat_orientador_aceitar(uuid) from public, anon, authenticated;
grant execute on function public.chat_junior_aceitar(uuid) to anon, authenticated;
grant execute on function public.chat_orientador_aceitar(uuid) to authenticated;

-- Iniciar conversa: liga ao júnior com conta, aplica o limite do plano e passa o estado a "Em conversa".
drop function if exists public.iniciar_conversa(uuid,text,text,text,text);
create or replace function public.iniciar_conversa(p_orientador uuid, p_nome text, p_email text, p_texto text, p_origem text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_nome text := trim(coalesce(p_nome,'')); v_email text := nullif(lower(trim(coalesce(p_email,''))), ''); v_texto text := trim(coalesce(p_texto,''));
        v_orig text := nullif(left(coalesce(p_origem,''), 64), ''); v_uid uuid := auth.uid();
        v_id uuid; v_tok uuid; v_max int := 2; v_usados int;
begin
  if char_length(v_nome) not between 2 and 120 then raise exception 'nome'; end if;
  if v_email is not null and (char_length(v_email) not between 5 and 254 or v_email not like '%_@_%._%') then raise exception 'email'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  if not exists (select 1 from public.orientadores where id = p_orientador and ativo) then raise exception 'indisponivel'; end if;
  if v_uid is not null and exists (select 1 from public.junior_perfis where user_id = v_uid and estado = 'encontrou') then raise exception 'ja_encontrou'; end if;
  if v_email is not null and (select count(*) from public.pedidos where email_junior = v_email and criado_em > now() - interval '1 day') >= 3 then raise exception 'limite'; end if;
  if (select count(*) from public.pedidos where orientador_id = p_orientador and criado_em > now() - interval '1 hour') >= 20 then raise exception 'limite'; end if;
  if v_uid is not null then v_max := public._junior_max(v_uid); end if;
  select count(distinct orientador_id) into v_usados from public.pedidos
   where orientador_id <> p_orientador
     and ((v_uid is not null and junior_user_id = v_uid) or (v_email is not null and email_junior = v_email) or (v_orig is not null and origem = v_orig));
  if v_usados >= v_max then raise exception 'plano'; end if;
  insert into public.pedidos (orientador_id, nome_junior, email_junior, mensagem, origem, junior_user_id) values (p_orientador, v_nome, v_email, v_texto, v_orig, v_uid) returning id, token_junior into v_id, v_tok;
  insert into public.mensagens (pedido_id, de, texto) values (v_id, 'junior', v_texto);
  if v_uid is not null then update public.junior_perfis set estado = 'conversa', atualizado_em = now() where user_id = v_uid and estado = 'procura'; end if;
  return v_tok;
end $$;
revoke all on function public.iniciar_conversa(uuid,text,text,text,text) from public;
grant execute on function public.iniciar_conversa(uuid,text,text,text,text) to anon, authenticated;

-- Júniores visíveis aos orientadores (sem e-mail), incluindo os antigos sem conta.
create or replace function public.juniores_para_orientador()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.orientadores where user_id = auth.uid() and ativo) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'criado_em') desc) from (
    select jsonb_build_object('id', user_id, 'nome', nome, 'cidade', cidade, 'zonas', zonas, 'formacao', formacao, 'interesses', interesses,
      'onde', onde, 'mensagem', notas, 'estado', estado, 'criado_em', criado_em, 'conta', true) x
      from public.junior_perfis where visivel and estado <> 'encontrou'
    union all
    select jsonb_build_object('id', id, 'nome', nome, 'cidade', cidade, 'zonas', zonas, 'area', area, 'mensagem', mensagem, 'criado_em', criado_em, 'conta', false)
      from public.juniores where ativo
  ) t), '[]'::jsonb);
end $$;
revoke all on function public.juniores_para_orientador() from public, anon;
grant execute on function public.juniores_para_orientador() to authenticated;

create or replace function public.email_do_junior(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select j.email from public.juniores j where j.id = p_id and j.ativo),
    (select jp.email_contacto from public.junior_perfis jp where jp.user_id = p_id and jp.visivel and jp.estado <> 'encontrou'))
  where exists (select 1 from public.orientadores o where o.user_id = auth.uid() and o.ativo)
$$;
revoke all on function public.email_do_junior(uuid) from public, anon;
grant execute on function public.email_do_junior(uuid) to authenticated;
