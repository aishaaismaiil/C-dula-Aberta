-- IMPORTANTE: aplicar apenas depois do envio do aviso por e-mail aos orientadores.
-- Perfis existentes passam a ter a atualização pendente sem serem removidos da lista pública.

alter table public.orientadores
  add column if not exists modalidade_atendimento text
    check (modalidade_atendimento in ('presencial','online','ambas')),
  add column if not exists orientacao_modalidade text
    check (orientacao_modalidade in ('gratuita','remunerada')),
  add column if not exists orientacao_preco numeric(10,2),
  add column if not exists orientacao_unidade text
    check (orientacao_unidade in ('sessao','hora','mes','pacote')),
  add column if not exists orientacao_condicoes text
    check (orientacao_condicoes is null or char_length(orientacao_condicoes) <= 1500),
  add column if not exists atualizacao_orientador_concluida boolean not null default false,
  add column if not exists atualizacao_orientador_concluida_em timestamptz,
  add column if not exists termos_orientador_versao text,
  add column if not exists termos_orientador_aceites_em timestamptz,
  add column if not exists termos_orientador_origem text
    check (termos_orientador_origem is null or termos_orientador_origem in ('plataforma','email')),
  add column if not exists termos_orientador_prova text
    check (termos_orientador_prova is null or char_length(termos_orientador_prova) <= 1500);

alter table public.orientadores
  drop constraint if exists orientadores_condicoes_orientacao_check;
alter table public.orientadores
  add constraint orientadores_condicoes_orientacao_check check (
    orientacao_modalidade is null
    or (
      orientacao_modalidade = 'gratuita'
      and orientacao_preco is null
      and orientacao_unidade is null
    )
    or (
      orientacao_modalidade = 'remunerada'
      and orientacao_preco is not null
      and orientacao_preco > 0
      and orientacao_unidade in ('sessao','hora','mes','pacote')
      and nullif(trim(coalesce(orientacao_condicoes,'')),'') is not null
    )
  );

alter table public.orientadores
  drop constraint if exists orientadores_atualizacao_orientador_check;
alter table public.orientadores
  add constraint orientadores_atualizacao_orientador_check check (
    not atualizacao_orientador_concluida
    or (
      orientacao_modalidade is not null
      and modalidade_atendimento is not null
      and local_estagio is not null
      and atualizacao_orientador_concluida_em is not null
      and termos_orientador_versao is not null
      and termos_orientador_aceites_em is not null
      and termos_orientador_origem is not null
    )
  );


-- Os dados comerciais e a modalidade de atendimento são públicos no perfil do orientador.
grant select (
  modalidade_atendimento,
  orientacao_modalidade,
  orientacao_preco,
  orientacao_unidade,
  orientacao_condicoes
) on public.orientadores to anon, authenticated;

-- Campo simples de estado; o registo probatório fica numa tabela privada.
alter table public.orientadores
  add column if not exists atualizacao_orientador_concluida boolean not null default false;
grant select (atualizacao_orientador_concluida) on public.orientadores to authenticated;
revoke update (atualizacao_orientador_concluida) on public.orientadores from anon, authenticated;

-- Modalidade e preço são públicos no perfil; a prova de consentimento não é.
grant select (
  modalidade_atendimento,
  orientacao_modalidade,
  orientacao_preco,
  orientacao_unidade,
  orientacao_condicoes
) on public.orientadores to anon, authenticated;

create table if not exists public.orientador_aceitacoes (
  orientador_id uuid primary key references public.orientadores(id) on delete cascade,
  modalidade text not null check (modalidade in ('gratuita','remunerada')),
  preco numeric(10,2),
  unidade text check (unidade in ('sessao','hora','mes','pacote')),
  condicoes text check (condicoes is null or char_length(condicoes) <= 1500),
  atendimento text not null check (atendimento in ('presencial','online','ambas')),
  local_estagio text not null check (local_estagio in ('sim','nao','combinar')),
  aceite_termos boolean not null check (aceite_termos = true),
  versao_termos text not null,
  aceite_em timestamptz not null default now(),
  origem text not null check (origem in ('plataforma','email')),
  prova text check (prova is null or char_length(prova) <= 1500),
  atualizado_em timestamptz not null default now(),
  constraint orientador_aceitacoes_valor_check check (
    (modalidade = 'gratuita' and preco is null and unidade is null and condicoes is null)
    or
    (modalidade = 'remunerada' and preco > 0 and unidade is not null and nullif(trim(coalesce(condicoes,'')),'') is not null)
  )
);
alter table public.orientador_aceitacoes enable row level security;
revoke all on public.orientador_aceitacoes from anon, authenticated;
grant select on public.orientador_aceitacoes to authenticated;
create policy "Orientadores consultam a sua própria aceitação"
  on public.orientador_aceitacoes for select to authenticated
  using (exists (
    select 1 from public.orientadores o
    where o.id = orientador_aceitacoes.orientador_id
      and o.user_id = (select auth.uid())
  ));

create or replace function public.aceitar_atualizacao_orientador(
  p_modalidade text,
  p_preco numeric,
  p_unidade text,
  p_condicoes text,
  p_atendimento text,
  p_local_estagio text,
  p_perfil_confirmado boolean,
  p_aceitar_termos boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_orientador_id uuid;
  v_cidade text;
  v_area text;
  v_aberto boolean;
  v_vagas integer;
  v_sem_numero_fixo boolean;
  v_preco numeric(10,2);
  v_unidade text;
  v_condicoes text;
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if p_perfil_confirmado is not true or p_aceitar_termos is not true then raise exception 'consentimento'; end if;
  if p_modalidade not in ('gratuita','remunerada') then raise exception 'modalidade'; end if;
  if p_atendimento not in ('presencial','online','ambas') then raise exception 'atendimento'; end if;
  if p_local_estagio not in ('sim','nao','combinar') then raise exception 'local_estagio'; end if;

  if p_modalidade = 'gratuita' then
    if p_preco is not null or p_unidade is not null or p_condicoes is not null then raise exception 'preco_gratuito'; end if;
    v_preco := null;
    v_unidade := null;
    v_condicoes := null;
  else
    if p_preco is null or p_preco <= 0 or p_preco > 50000 then raise exception 'preco'; end if;
    if p_unidade not in ('sessao','hora','mes','pacote') then raise exception 'unidade'; end if;
    v_condicoes := nullif(trim(coalesce(p_condicoes,'')),'');
    if v_condicoes is null or char_length(v_condicoes) > 1500 then raise exception 'condicoes'; end if;
    v_preco := round(p_preco,2);
    v_unidade := p_unidade;
  end if;

  select id, cidade, area, aberto, vagas, sem_numero_fixo
    into v_orientador_id, v_cidade, v_area, v_aberto, v_vagas, v_sem_numero_fixo
  from public.orientadores
  where user_id = v_uid and ativo = true
  limit 1;

  if v_orientador_id is null then raise exception 'perfil'; end if;
  if nullif(trim(coalesce(v_cidade,'')),'') is null
     or nullif(trim(coalesce(v_area,'')),'') is null
     or lower(trim(coalesce(v_area,''))) = 'a confirmar'
     or v_aberto is null then
    raise exception 'perfil_incompleto';
  end if;
  if v_aberto = true and coalesce(v_sem_numero_fixo,false) = false and coalesce(v_vagas,0) < 1 then
    raise exception 'vagas';
  end if;

  insert into public.orientador_aceitacoes (
    orientador_id, modalidade, preco, unidade, condicoes, atendimento, local_estagio,
    aceite_termos, versao_termos, aceite_em, origem, prova, atualizado_em
  ) values (
    v_orientador_id, p_modalidade, v_preco, v_unidade, v_condicoes, p_atendimento, p_local_estagio,
    true, 'rj-orientadores-v1-2026-12-19', now(), 'plataforma',
    'Aceitação expressa registada na área de orientador.', now()
  )
  on conflict (orientador_id) do update set
    modalidade = excluded.modalidade, preco = excluded.preco, unidade = excluded.unidade,
    condicoes = excluded.condicoes, atendimento = excluded.atendimento, local_estagio = excluded.local_estagio,
    aceite_termos = true, versao_termos = excluded.versao_termos, aceite_em = excluded.aceite_em,
    origem = excluded.origem, prova = excluded.prova, atualizado_em = excluded.atualizado_em;

  update public.orientadores
  set modalidade_atendimento = p_atendimento, orientacao_modalidade = p_modalidade,
      orientacao_preco = v_preco, orientacao_unidade = v_unidade,
      orientacao_condicoes = v_condicoes, local_estagio = p_local_estagio,
      atualizacao_orientador_concluida = true
  where id = v_orientador_id and user_id = v_uid;

  return true;
end;
$$;

revoke all on function public.aceitar_atualizacao_orientador(text,numeric,text,text,text,text,boolean,boolean) from public, anon;
grant execute on function public.aceitar_atualizacao_orientador(text,numeric,text,text,text,text,boolean,boolean) to authenticated;

-- Respostas aceites por e-mail: preencher os mesmos campos na tabela public.orientadores
-- através do Table Editor do Supabase. Definir modalidade/preço/unidade/condições,
-- modalidade_atendimento e local_estagio; depois:
-- atualizacao_orientador_concluida = true
-- atualizacao_orientador_concluida_em = data de confirmação
-- termos_orientador_versao = 'rj-orientadores-v1-2026-12-19'
-- termos_orientador_aceites_em = data de confirmação
-- termos_orientador_origem = 'email'
-- termos_orientador_prova = referência ao e-mail de resposta (data, remetente e assunto).
