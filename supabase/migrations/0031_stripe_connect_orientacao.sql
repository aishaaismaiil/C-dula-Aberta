-- Estrutura de Stripe Connect para orientação. A funcionalidade fica DESATIVADA por defeito.
-- Só pode ser ativada depois de configurada a versão final dos termos e recolhidas as aceitações.
create table if not exists public.rj_configuracao (
  id smallint primary key default 1 check (id = 1),
  pagamentos_orientacao_ativos boolean not null default false,
  versao_termos_pagamentos text,
  atualizado_em timestamptz not null default now()
);
insert into public.rj_configuracao (id, pagamentos_orientacao_ativos)
values (1, false) on conflict (id) do nothing;

alter table public.orientadores
  add column if not exists stripe_account_id text,
  add column if not exists stripe_charges_enabled boolean not null default false,
  add column if not exists stripe_payouts_enabled boolean not null default false,
  add column if not exists stripe_details_submitted boolean not null default false;
create unique index if not exists orientadores_stripe_account_id_uidx
  on public.orientadores (stripe_account_id) where stripe_account_id is not null;

create table if not exists public.orientador_pagamentos_aceitacoes (
  id uuid primary key default gen_random_uuid(),
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  user_id uuid not null,
  versao_termos text not null,
  aceite_em timestamptz not null default now(),
  origem text not null default 'plataforma' check (origem in ('plataforma','email')),
  prova text check (prova is null or char_length(prova) <= 1500)
);
create index if not exists orientador_pagamentos_aceitacoes_idx
  on public.orientador_pagamentos_aceitacoes (orientador_id, versao_termos, aceite_em desc);

create table if not exists public.orientacao_pagamentos (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos(id),
  orientador_id uuid not null references public.orientadores(id),
  junior_user_id uuid not null,
  tipo text not null check (tipo in ('individual','grupo')),
  preco_bruto numeric(10,2) not null check (preco_bruto >= 1),
  comissao_plataforma numeric(10,2) not null check (comissao_plataforma >= 0),
  taxa_stripe numeric(10,2),
  valor_liquido_orientador numeric(10,2),
  moeda text not null default 'eur' check (moeda = 'eur'),
  stripe_account_id text not null,
  stripe_checkout_session text unique,
  stripe_payment_intent text,
  estado text not null default 'a_criar' check (estado in ('a_criar','pendente','pago','falhado','reembolsado','cancelado')),
  junior_aceitou_termos_em timestamptz not null,
  termos_versao text not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.orientacao_pagamentos add column if not exists valor_reembolsado numeric(10,2) not null default 0;
alter table public.orientacao_pagamentos add column if not exists stripe_refund_id text;

create index if not exists orientacao_pagamentos_pedido_idx on public.orientacao_pagamentos (pedido_id, criado_em desc);
create index if not exists orientacao_pagamentos_estado_idx on public.orientacao_pagamentos (estado, criado_em desc);

create table if not exists public.orientacao_pagamentos_eventos (
  stripe_event_id text primary key,
  pagamento_id uuid not null references public.orientacao_pagamentos(id),
  tipo_evento text not null,
  recebido_em timestamptz not null default now()
);

alter table public.rj_configuracao enable row level security;
alter table public.orientador_pagamentos_aceitacoes enable row level security;
alter table public.orientacao_pagamentos enable row level security;
alter table public.orientacao_pagamentos_eventos enable row level security;
revoke all on public.rj_configuracao, public.orientador_pagamentos_aceitacoes,
  public.orientacao_pagamentos, public.orientacao_pagamentos_eventos from anon, authenticated;
grant all on public.rj_configuracao, public.orientador_pagamentos_aceitacoes,
  public.orientacao_pagamentos, public.orientacao_pagamentos_eventos to service_role;

create or replace function public.obter_conta_stripe_orientador()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  select jsonb_build_object(
    'account_id', stripe_account_id,
    'charges_enabled', stripe_charges_enabled,
    'payouts_enabled', stripe_payouts_enabled,
    'details_submitted', stripe_details_submitted
  ) into v
  from public.orientadores where user_id = auth.uid() and ativo = true limit 1;
  if v is null then raise exception 'perfil'; end if;
  return v;
end;
$$;

create or replace function public.guardar_conta_stripe_orientador(
  p_account_id text,
  p_charges_enabled boolean default false,
  p_payouts_enabled boolean default false,
  p_details_submitted boolean default false
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_account_id !~ '^acct_[A-Za-z0-9]+$' then raise exception 'dados'; end if;
  update public.orientadores set
    stripe_account_id = p_account_id,
    stripe_charges_enabled = coalesce(p_charges_enabled,false),
    stripe_payouts_enabled = coalesce(p_payouts_enabled,false),
    stripe_details_submitted = coalesce(p_details_submitted,false),
    atualizado_em = now()
  where user_id = auth.uid() and ativo = true;
  if not found then raise exception 'perfil'; end if;
  return true;
end;
$$;

create or replace function public.aceitar_termos_pagamentos_orientador(p_versao text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid; v_versao text;
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  select versao_termos_pagamentos into v_versao from public.rj_configuracao where id = 1;
  if v_versao is null or p_versao is distinct from v_versao then raise exception 'versao'; end if;
  select id into v_id from public.orientadores where user_id = auth.uid() and ativo = true limit 1;
  if v_id is null then raise exception 'perfil'; end if;
  insert into public.orientador_pagamentos_aceitacoes (orientador_id,user_id,versao_termos)
  values (v_id,auth.uid(),v_versao);
  return true;
end;
$$;

create or replace function public.preparar_pagamento_orientacao(
  p_pedido uuid,
  p_tipo text,
  p_aceitar_termos boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p record; v_o record; v_cfg record; v_preco numeric(10,2);
  v_id uuid; v_comissao numeric(10,2);
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  if p_aceitar_termos is not true then raise exception 'consentimento'; end if;
  if p_tipo not in ('individual','grupo') then raise exception 'tipo'; end if;
  select * into v_cfg from public.rj_configuracao where id = 1;
  if not coalesce(v_cfg.pagamentos_orientacao_ativos,false) or v_cfg.versao_termos_pagamentos is null then
    raise exception 'indisponivel';
  end if;
  select * into v_p from public.pedidos
    where id = p_pedido and junior_user_id = auth.uid()
      and estado = 'aceite' and aceite_junior is true and aceite_orientador is true
      and acordo_em is not null and regime_comercial = 'novo_regime';
  if v_p.id is null then raise exception 'pedido'; end if;
  select * into v_o from public.orientadores where id = v_p.orientador_id and ativo is true;
  if v_o.id is null or v_o.orientacao_modalidade <> 'remunerada'
     or v_o.stripe_account_id is null or not v_o.stripe_charges_enabled
     or not v_o.stripe_payouts_enabled then raise exception 'orientador'; end if;
  if not exists (
    select 1 from public.orientador_pagamentos_aceitacoes a
    where a.orientador_id = v_o.id and a.user_id = v_o.user_id
      and a.versao_termos = v_cfg.versao_termos_pagamentos
  ) then raise exception 'termos_orientador'; end if;
  v_preco := case when p_tipo = 'individual' then v_o.orientacao_preco else v_o.orientacao_preco_grupo end;
  if v_preco is null or v_preco < 1 then raise exception 'preco'; end if;
  v_comissao := round(v_preco * 0.10, 2);
  insert into public.orientacao_pagamentos (
    pedido_id,orientador_id,junior_user_id,tipo,preco_bruto,comissao_plataforma,
    stripe_account_id,junior_aceitou_termos_em,termos_versao,estado
  ) values (
    v_p.id,v_o.id,auth.uid(),p_tipo,v_preco,v_comissao,
    v_o.stripe_account_id,now(),v_cfg.versao_termos_pagamentos,'a_criar'
  ) returning id into v_id;
  return jsonb_build_object(
    'pagamento_id',v_id,'preco_centimos',round(v_preco*100)::integer,
    'comissao_centimos',round(v_comissao*100)::integer,
    'stripe_account_id',v_o.stripe_account_id,
    'termos_versao',v_cfg.versao_termos_pagamentos
  );
end;
$$;

create or replace function public.registar_evento_pagamento_orientacao(
  p_event_id text,
  p_pagamento_id uuid,
  p_tipo_evento text,
  p_checkout_session text,
  p_payment_intent text,
  p_estado text,
  p_taxa_stripe numeric default null,
  p_valor_liquido numeric default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' then raise exception 'sem_permissao'; end if;
  if p_estado not in ('pendente','pago','falhado','reembolsado','cancelado') then raise exception 'estado'; end if;
  insert into public.orientacao_pagamentos_eventos (stripe_event_id,pagamento_id,tipo_evento)
  values (p_event_id,p_pagamento_id,p_tipo_evento)
  on conflict (stripe_event_id) do nothing;
  if not found then return true; end if;
  update public.orientacao_pagamentos set
    stripe_checkout_session = coalesce(p_checkout_session,stripe_checkout_session),
    stripe_payment_intent = coalesce(p_payment_intent,stripe_payment_intent),
    estado = p_estado,
    taxa_stripe = coalesce(p_taxa_stripe,taxa_stripe),
    valor_liquido_orientador = coalesce(p_valor_liquido,valor_liquido_orientador),
    atualizado_em = now()
  where id = p_pagamento_id;
  return found;
end;
$$;

create or replace function public.configurar_pagamentos_orientacao(
  p_ativos boolean,
  p_versao text,
  p_termos_aprovados boolean default false
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public._e_admin() then raise exception 'sem_permissao'; end if;
  if p_ativos is true and (nullif(trim(coalesce(p_versao,'')),'') is null) then
    raise exception 'versao_obrigatoria';
  end if;
  if p_ativos is true and p_termos_aprovados is not true then
    raise exception 'termos_nao_aprovados';
  end if;
  if p_ativos is true and exists (
    select 1 from public.orientadores o
    where o.ativo and o.orientacao_modalidade = 'remunerada'
      and (o.stripe_account_id is null or not o.stripe_charges_enabled or not o.stripe_payouts_enabled
        or not exists (select 1 from public.orientador_pagamentos_aceitacoes a
          where a.orientador_id = o.id and a.user_id = o.user_id and a.versao_termos = p_versao))
  ) then raise exception 'orientadores_pendentes'; end if;
  update public.rj_configuracao set
    pagamentos_orientacao_ativos = coalesce(p_ativos,false),
    versao_termos_pagamentos = nullif(trim(coalesce(p_versao,'')),''),
    atualizado_em = now()
  where id = 1;
  return true;
end;
$$;

revoke all on function public.obter_conta_stripe_orientador() from public, anon;
grant execute on function public.obter_conta_stripe_orientador() to authenticated;
revoke all on function public.guardar_conta_stripe_orientador(text,boolean,boolean,boolean) from public, anon;
grant execute on function public.guardar_conta_stripe_orientador(text,boolean,boolean,boolean) to authenticated;
revoke all on function public.aceitar_termos_pagamentos_orientador(text) from public, anon;
grant execute on function public.aceitar_termos_pagamentos_orientador(text) to authenticated;
revoke all on function public.preparar_pagamento_orientacao(uuid,text,boolean) from public, anon;
grant execute on function public.preparar_pagamento_orientacao(uuid,text,boolean) to authenticated;
revoke all on function public.registar_evento_pagamento_orientacao(text,uuid,text,text,text,text,numeric,numeric) from public, anon, authenticated;
grant execute on function public.registar_evento_pagamento_orientacao(text,uuid,text,text,text,text,numeric,numeric) to service_role;
revoke all on function public.configurar_pagamentos_orientacao(boolean,text,boolean) from public, anon;
grant execute on function public.configurar_pagamentos_orientacao(boolean,text,boolean) to authenticated;

create or replace function public.registar_checkout_orientacao(
  p_pagamento_id uuid,
  p_checkout_session text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_checkout_session !~ '^cs_[A-Za-z0-9_]+$' then raise exception 'dados'; end if;
  update public.orientacao_pagamentos set
    stripe_checkout_session = p_checkout_session,
    estado = 'pendente',
    atualizado_em = now()
  where id = p_pagamento_id and junior_user_id = auth.uid() and estado = 'a_criar';
  if not found then raise exception 'pagamento'; end if;
  return true;
end;
$$;
revoke all on function public.registar_checkout_orientacao(uuid,text) from public, anon;
grant execute on function public.registar_checkout_orientacao(uuid,text) to authenticated;

create or replace function public.estado_pagamentos_orientador()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid; v_cfg record; v_account record; v_accepted boolean;
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  select id,stripe_account_id,stripe_charges_enabled,stripe_payouts_enabled,stripe_details_submitted
    into v_account from public.orientadores
    where user_id = auth.uid() and ativo = true limit 1;
  if v_account.id is null then raise exception 'perfil'; end if;
  select * into v_cfg from public.rj_configuracao where id = 1;
  select exists(select 1 from public.orientador_pagamentos_aceitacoes
    where orientador_id = v_account.id and user_id = auth.uid()
      and versao_termos = v_cfg.versao_termos_pagamentos) into v_accepted;
  return jsonb_build_object(
    'pagamentos_ativos',coalesce(v_cfg.pagamentos_orientacao_ativos,false),
    'termos_versao',v_cfg.versao_termos_pagamentos,
    'termos_aceites',coalesce(v_accepted,false),
    'account_id',v_account.stripe_account_id,
    'charges_enabled',v_account.stripe_charges_enabled,
    'payouts_enabled',v_account.stripe_payouts_enabled,
    'details_submitted',v_account.stripe_details_submitted
  );
end;
$$;
revoke all on function public.estado_pagamentos_orientador() from public, anon;
grant execute on function public.estado_pagamentos_orientador() to authenticated;

create or replace function public.cotacao_pagamento_orientacao(p_pedido uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_p record; v_o record; v_cfg record; v_accepted boolean;
begin
  if auth.uid() is null then raise exception 'sessao'; end if;
  select * into v_p from public.pedidos
  where id = p_pedido and junior_user_id = auth.uid()
    and estado = 'aceite' and aceite_junior is true and aceite_orientador is true
    and acordo_em is not null and regime_comercial = 'novo_regime';
  if v_p.id is null then raise exception 'pedido'; end if;
  select id,nome,orientacao_modalidade,orientacao_preco,orientacao_unidade,
    orientacao_preco_grupo,orientacao_unidade_grupo,stripe_account_id,
    stripe_charges_enabled,stripe_payouts_enabled,user_id
  into v_o from public.orientadores where id = v_p.orientador_id and ativo;
  if v_o.id is null then raise exception 'orientador'; end if;
  select * into v_cfg from public.rj_configuracao where id = 1;
  select exists(select 1 from public.orientador_pagamentos_aceitacoes
    where orientador_id = v_o.id and user_id = v_o.user_id
      and versao_termos = v_cfg.versao_termos_pagamentos) into v_accepted;
  return jsonb_build_object(
    'pedido_id',v_p.id,'orientador',v_o.nome,
    'modalidade',v_o.orientacao_modalidade,
    'preco_individual',v_o.orientacao_preco,'unidade_individual',v_o.orientacao_unidade,
    'preco_grupo',v_o.orientacao_preco_grupo,'unidade_grupo',v_o.orientacao_unidade_grupo,
    'pagamentos_ativos',coalesce(v_cfg.pagamentos_orientacao_ativos,false),
    'orientador_aceitou_termos',coalesce(v_accepted,false),
    'conta_pronta',coalesce(v_o.stripe_charges_enabled,false) and coalesce(v_o.stripe_payouts_enabled,false),
    'elegivel',coalesce(v_cfg.pagamentos_orientacao_ativos,false) and coalesce(v_accepted,false)
      and coalesce(v_o.stripe_charges_enabled,false) and coalesce(v_o.stripe_payouts_enabled,false)
      and v_o.orientacao_modalidade = 'remunerada'
  );
end;
$$;
revoke all on function public.cotacao_pagamento_orientacao(uuid) from public, anon;
grant execute on function public.cotacao_pagamento_orientacao(uuid) to authenticated;
