-- Premium do júnior: ativação só pelo webhook do Stripe (segredo partilhado guardado fora do alcance dos clientes).
create table if not exists public.premium_segredo (id boolean primary key default true check (id), valor text not null);
alter table public.premium_segredo enable row level security;
revoke all on public.premium_segredo from anon, authenticated;
insert into public.premium_segredo (valor) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict do nothing;

create table if not exists public.pagamentos (sessao text primary key, user_id uuid references auth.users(id) on delete set null, criado_em timestamptz not null default now());
alter table public.pagamentos enable row level security;
revoke all on public.pagamentos from anon, authenticated;

create or replace function public.ativar_premium(p_user uuid, p_sessao text, p_cliente text, p_segredo text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return false; end if;
  insert into public.pagamentos (sessao, user_id) values (p_sessao, p_user) on conflict do nothing;
  if not found then return true; end if;
  update public.junior_perfis set plano = 'premium', stripe_cliente = nullif(p_cliente,''),
    plano_ate = greatest(coalesce(plano_ate, now()), now()) + interval '12 months', atualizado_em = now() where user_id = p_user;
  return true;
end $$;
revoke all on function public.ativar_premium(uuid,text,text,text) from public;
grant execute on function public.ativar_premium(uuid,text,text,text) to anon, authenticated;
