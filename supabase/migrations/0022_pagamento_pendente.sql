-- Pagamento pendente: aviso por e-mail (enviado pela tarefa com o segredo) e aviso no painel do/a júnior até pagar.
create table if not exists public.pagamentos_pendentes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now(), enviado_em timestamptz);
alter table public.pagamentos_pendentes enable row level security;
revoke all on public.pagamentos_pendentes from anon, authenticated;

-- Quando o plano é ativado (pagamento confirmado), o aviso deixa de existir
create or replace function public._limpar_pagamento_pendente() returns trigger language plpgsql security definer set search_path to '' as $f$
begin delete from public.pagamentos_pendentes where user_id = new.user_id; return new; end $f$;
drop trigger if exists limpar_pagamento_pendente on public.junior_perfis;
create trigger limpar_pagamento_pendente after update of plano_ate on public.junior_perfis
  for each row when (new.plano_ate is distinct from old.plano_ate and new.plano_ate is not null) execute function public._limpar_pagamento_pendente();

create or replace function public.pagamento_pendente_envios(p_segredo text)
returns jsonb language plpgsql security definer set search_path to '' as $f$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id', a.user_id, 'nome', p.nome, 'email', coalesce(nullif(p.email_contacto,''), u.email)) x
      from public.pagamentos_pendentes a join public.junior_perfis p on p.user_id = a.user_id join auth.users u on u.id = a.user_id
     where a.enviado_em is null and not public._e_premium(a.user_id) order by a.criado_em limit 30) t), '[]'::jsonb);
end $f$;
create or replace function public.pagamento_pendente_marcar(p_segredo text, p_ids uuid[])
returns boolean language plpgsql security definer set search_path to '' as $f$
begin
  if p_segredo is null or p_segredo <> (select valor from public.premium_segredo where id) then return false; end if;
  update public.pagamentos_pendentes set enviado_em = now() where user_id = any(p_ids) and enviado_em is null;
  return true;
end $f$;
revoke all on function public.pagamento_pendente_envios(text), public.pagamento_pendente_marcar(text, uuid[]) from public;
grant execute on function public.pagamento_pendente_envios(text), public.pagamento_pendente_marcar(text, uuid[]) to anon, authenticated;

create or replace function public.meu_perfil_junior()
returns jsonb language sql stable security definer set search_path to '' as $f$
  select case when p.user_id is null then null else jsonb_build_object(
    'nome', p.nome, 'cidade', p.cidade, 'zonas', p.zonas, 'formacao', p.formacao, 'interesses', p.interesses, 'onde', p.onde,
    'notas', p.notas, 'email_contacto', p.email_contacto, 'estado', p.estado, 'visivel', p.visivel, 'alertas', p.alertas, 'local', p.local_estagio,
    'plano', case when public._e_premium(p.user_id) then 'premium' else 'base' end,
    'plano_ate', p.plano_ate, 'limite', public._junior_max(p.user_id),
    'pagamento_pendente', (not public._e_premium(p.user_id)) and exists (select 1 from public.pagamentos_pendentes x where x.user_id = p.user_id),
    'contactados', (select count(distinct orientador_id) from public.pedidos where junior_user_id = p.user_id),
    'orientador', (select o.nome from public.orientadores o where o.id = p.orientador_id)) end
  from (select 1) x left join public.junior_perfis p on p.user_id = auth.uid()
$f$;
