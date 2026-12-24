-- Toque duplo, dois separadores ou "voltar atrás" no Stripe reutilizam o mesmo registo de pagamento.
-- O servidor usa o ID do registo como chave de idempotência, por isso a Stripe devolve o mesmo checkout.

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
      and acordo_em is not null and regime_comercial = 'novo_regime'
    for update; -- serializa pedidos simultâneos para o mesmo acordo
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
  -- Checkout ainda aberto (a Stripe expira-o em 24 h e guarda a chave de idempotência 24 h).
  select id, comissao_plataforma into v_id, v_comissao from public.orientacao_pagamentos
    where pedido_id = v_p.id and junior_user_id = auth.uid() and tipo = p_tipo
      and estado in ('a_criar','pendente') and preco_bruto = v_preco
      and stripe_account_id = v_o.stripe_account_id
      and termos_versao = v_cfg.versao_termos_pagamentos
      and criado_em > now() - interval '23 hours'
    order by criado_em desc limit 1;
  if v_id is null then
    v_comissao := round(v_preco * 0.10, 2);
    insert into public.orientacao_pagamentos (
      pedido_id,orientador_id,junior_user_id,tipo,preco_bruto,comissao_plataforma,
      stripe_account_id,junior_aceitou_termos_em,termos_versao,estado
    ) values (
      v_p.id,v_o.id,auth.uid(),p_tipo,v_preco,v_comissao,
      v_o.stripe_account_id,now(),v_cfg.versao_termos_pagamentos,'a_criar'
    ) returning id into v_id;
  end if;
  return jsonb_build_object(
    'pagamento_id',v_id,'preco_centimos',round(v_preco*100)::integer,
    'comissao_centimos',round(v_comissao*100)::integer,
    'stripe_account_id',v_o.stripe_account_id,
    'termos_versao',v_cfg.versao_termos_pagamentos
  );
end;
$$;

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
  where id = p_pagamento_id and junior_user_id = auth.uid()
    and (estado = 'a_criar' or (estado = 'pendente' and stripe_checkout_session = p_checkout_session));
  if not found then raise exception 'pagamento'; end if;
  return true;
end;
$$;
