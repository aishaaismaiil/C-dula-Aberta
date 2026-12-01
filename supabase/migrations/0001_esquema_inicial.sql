-- Cédula Aberta: esquema inicial (RLS ativo em todas as tabelas)

create table public.orientadores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  nome text not null check (char_length(nome) between 2 and 120),
  cidade text check (char_length(cidade) <= 120),
  zonas text[] not null default '{}',
  area text check (char_length(area) <= 80),
  aberto boolean not null default false,
  vagas integer check (vagas is null or vagas between 0 and 20),
  sem_numero_fixo boolean not null default false,
  mostrar_email boolean not null default false,
  email text check (email is null or char_length(email) <= 254),
  foto_url text,
  ativo boolean not null default true,
  consentimento_em timestamptz not null,
  consentimento_origem text not null default 'resposta por e-mail',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  nome_junior text not null check (char_length(nome_junior) between 2 and 120),
  email_junior text not null check (char_length(email_junior) between 5 and 254 and email_junior like '%_@_%._%'),
  mensagem text check (char_length(mensagem) <= 1000),
  estado text not null default 'pendente' check (estado in ('pendente','aceite','recusado','removido')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  email text not null check (char_length(email) between 5 and 254 and email like '%_@_%._%'),
  criado_em timestamptz not null default now(),
  unique (orientador_id, email)
);

create index on public.pedidos (orientador_id, estado);
create index on public.avisos (orientador_id);

create or replace function public.touch_atualizado_em()
returns trigger language plpgsql set search_path = '' as $$
begin new.atualizado_em = now(); return new; end $$;

create trigger orientadores_touch before update on public.orientadores
  for each row execute function public.touch_atualizado_em();
create trigger pedidos_touch before update on public.pedidos
  for each row execute function public.touch_atualizado_em();

alter table public.orientadores enable row level security;
alter table public.pedidos enable row level security;
alter table public.avisos enable row level security;

-- Lista pública: só orientadores ativos, e sem a coluna de e-mail
revoke all on public.orientadores from anon, authenticated;
grant select (id, nome, cidade, zonas, area, aberto, vagas, sem_numero_fixo, foto_url, ativo, atualizado_em)
  on public.orientadores to anon, authenticated;
grant update (nome, cidade, zonas, area, aberto, vagas, sem_numero_fixo, mostrar_email, email, foto_url, ativo)
  on public.orientadores to authenticated;

create policy "lista publica de ativos" on public.orientadores
  for select to anon, authenticated using (ativo = true);
create policy "orientador edita o proprio perfil" on public.orientadores
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Pedidos: qualquer pessoa envia, só o orientador vê e responde
revoke all on public.pedidos from anon, authenticated;
grant insert (orientador_id, nome_junior, email_junior, mensagem) on public.pedidos to anon, authenticated;
grant select on public.pedidos to authenticated;
grant update (estado) on public.pedidos to authenticated;

create policy "enviar pedido a orientador ativo" on public.pedidos
  for insert to anon, authenticated
  with check (exists (select 1 from public.orientadores o where o.id = orientador_id and o.ativo = true));
create policy "orientador ve os seus pedidos" on public.pedidos
  for select to authenticated
  using (exists (select 1 from public.orientadores o where o.id = orientador_id and o.user_id = (select auth.uid())));
create policy "orientador responde aos seus pedidos" on public.pedidos
  for update to authenticated
  using (exists (select 1 from public.orientadores o where o.id = orientador_id and o.user_id = (select auth.uid())))
  with check (exists (select 1 from public.orientadores o where o.id = orientador_id and o.user_id = (select auth.uid())));

-- Avisos "avisar-me quando abrir": só inserir
revoke all on public.avisos from anon, authenticated;
grant insert (orientador_id, email) on public.avisos to anon, authenticated;
grant select on public.avisos to authenticated;
create policy "pedir aviso de vaga" on public.avisos
  for insert to anon, authenticated
  with check (exists (select 1 from public.orientadores o where o.id = orientador_id and o.ativo = true));
create policy "orientador ve quem pediu aviso" on public.avisos
  for select to authenticated
  using (exists (select 1 from public.orientadores o where o.id = orientador_id and o.user_id = (select auth.uid())));

-- E-mail só aparece no detalhe e só se o orientador autorizou
create or replace function public.email_do_orientador(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select o.email from public.orientadores o
  where o.id = p_id and o.ativo and o.mostrar_email
$$;
revoke all on function public.email_do_orientador(uuid) from public;
grant execute on function public.email_do_orientador(uuid) to anon, authenticated;

-- Conservação: apagar pedidos e avisos com mais de 12 meses (ligar a um agendamento)
create or replace function public.limpar_dados_antigos()
returns void language sql security invoker set search_path = '' as $$
  delete from public.pedidos where criado_em < now() - interval '12 months';
  delete from public.avisos where criado_em < now() - interval '12 months';
$$;
revoke all on function public.limpar_dados_antigos() from public, anon, authenticated;
