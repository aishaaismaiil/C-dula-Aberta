-- Fecha a possibilidade de um utilizador associar diretamente uma conta Stripe arbitrária ao seu perfil.
-- A associação só pode ser escrita pelo servidor depois de confirmar a conta na API Stripe.
revoke all on function public.guardar_conta_stripe_orientador(text,boolean,boolean,boolean)
  from public, anon, authenticated;
grant execute on function public.guardar_conta_stripe_orientador(text,boolean,boolean,boolean)
  to service_role;

create or replace function public.guardar_conta_stripe_orientador_seguro(
  p_user_id uuid,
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
  if auth.role() <> 'service_role' then raise exception 'sem_permissao'; end if;
  if p_user_id is null or p_account_id !~ '^acct_[A-Za-z0-9]+$' then raise exception 'dados'; end if;

  update public.orientadores set
    stripe_account_id = p_account_id,
    stripe_charges_enabled = coalesce(p_charges_enabled,false),
    stripe_payouts_enabled = coalesce(p_payouts_enabled,false),
    stripe_details_submitted = coalesce(p_details_submitted,false),
    atualizado_em = now()
  where user_id = p_user_id and ativo = true
    and (stripe_account_id is null or stripe_account_id = p_account_id);

  if not found then raise exception 'perfil_ou_conta_incompativel'; end if;
  return true;
end;
$$;

revoke all on function public.guardar_conta_stripe_orientador_seguro(uuid,text,boolean,boolean,boolean)
  from public, anon, authenticated;
grant execute on function public.guardar_conta_stripe_orientador_seguro(uuid,text,boolean,boolean,boolean)
  to service_role;
