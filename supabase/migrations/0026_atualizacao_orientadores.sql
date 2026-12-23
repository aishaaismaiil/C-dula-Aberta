-- Atualização obrigatória dos orientadores e classificação temporal das conversas.
-- As conversas já existentes ficam no regime anterior; só as novas recebem o novo regime.

alter table public.orientadores
  add column if not exists modalidade_atendimento text
    check (modalidade_atendimento in ('presencial','online','ambas')),
  add column if not exists orientacao_modalidade text
    check (orientacao_modalidade in ('gratuita','remunerada')),
  add column if not exists orientacao_preco numeric(10,2),
  add column if not exists orientacao_unidade text
    check (orientacao_unidade in ('sessao','hora','dia','semana','mes','pacote')),
  add column if not exists orientacao_condicoes text
    check (orientacao_condicoes is null or char_length(orientacao_condicoes) <= 1500),
  add column if not exists atualizacao_orientador_concluida boolean not null default false;

grant select (
  modalidade_atendimento, orientacao_modalidade, orientacao_preco,
  orientacao_unidade, orientacao_condicoes
) on public.orientadores to anon, authenticated;
grant select (atualizacao_orientador_concluida) on public.orientadores to authenticated;
revoke update (atualizacao_orientador_concluida) on public.orientadores from anon, authenticated;

-- Um registo por aceitação, não um registo mutável por orientador.
-- Assim preservamos a prova de cada versão dos termos aceite.
create table if not exists public.orientador_aceitacoes (
  id uuid primary key default gen_random_uuid(),
  orientador_id uuid not null references public.orientadores(id) on delete cascade,
  modalidade text not null check (modalidade in ('gratuita','remunerada')),
  preco numeric(10,2),
  unidade text check (unidade in ('sessao','hora','dia','semana','mes','pacote')),
  condicoes text check (condicoes is null or char_length(condicoes) <= 1500),
  atendimento text check (atendimento in ('presencial','online','ambas')),
  local_estagio text check (local_estagio in ('sim','nao','combinar')),
  aceite_termos boolean not null check (aceite_termos = true),
  versao_termos text not null,
  aceite_em timestamptz not null default now(),
  origem text not null check (origem in ('plataforma','email')),
  prova text check (prova is null or char_length(prova) <= 1500),
  atualizado_em timestamptz not null default now(),
  constraint orientador_aceitacoes_valor_check check (
    (modalidade = 'gratuita' and preco is null and unidade is null)
    or
    (modalidade = 'remunerada' and preco >= 1 and unidade is not null)
  )
);
create index if not exists orientador_aceitacoes_orientador_data_idx
  on public.orientador_aceitacoes (orientador_id, aceite_em desc);
alter table public.orientador_aceitacoes enable row level security;
revoke all on public.orientador_aceitacoes from anon, authenticated;
grant select on public.orientador_aceitacoes to authenticated;
drop policy if exists "Orientadores consultam a sua própria aceitação"
  on public.orientador_aceitacoes;
create policy "Orientadores consultam a sua própria aceitação"
  on public.orientador_aceitacoes for select to authenticated
  using (orientador_id = (select public.meu_orientador_id()));

-- Marca as conversas que já existiam antes da atualização. O DEFAULT só se aplica às novas.
alter table public.pedidos add column if not exists regime_comercial text;
update public.pedidos
  set regime_comercial = 'anterior_atualizacao'
  where regime_comercial is null;
alter table public.pedidos
  alter column regime_comercial set default 'novo_regime',
  alter column regime_comercial set not null;
alter table public.pedidos
  drop constraint if exists pedidos_regime_comercial_check;
alter table public.pedidos
  add constraint pedidos_regime_comercial_check
  check (regime_comercial in ('anterior_atualizacao','novo_regime'));
grant select (regime_comercial) on public.pedidos to authenticated;
