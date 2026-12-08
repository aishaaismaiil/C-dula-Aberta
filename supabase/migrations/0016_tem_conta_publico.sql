-- Mostra no site (sem expor user_id) se o perfil já foi ativado pelo orientador.
alter table public.orientadores add column if not exists tem_conta boolean generated always as (user_id is not null) stored;
grant select (tem_conta) on public.orientadores to anon, authenticated;
