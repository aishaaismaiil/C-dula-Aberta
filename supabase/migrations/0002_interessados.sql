create table public.interessados (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 5 and 254 and email like '%_@_%._%'),
  perfil text not null check (perfil in ('junior','orientador','entidade')),
  criado_em timestamptz not null default now(),
  unique (email, perfil)
);
alter table public.interessados enable row level security;
revoke all on public.interessados from anon, authenticated;
grant insert (email, perfil) on public.interessados to anon, authenticated;
create policy "inscrever interesse" on public.interessados
  for insert to anon, authenticated with check (char_length(email) <= 254);
-- limpar_dados_antigos() passa a incluir interessados (12 meses)
