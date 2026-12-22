-- IMPORTANTE: aplicar apenas depois do envio do aviso por e-mail aos orientadores.
-- Perfis existentes passam a ter a atualização pendente sem serem removidos da lista pública.

alter table public.orientadores
  add column if not exists modalidade_atendimento text
    check (modalidade_atendimento in ('presencial','online','ambas')),
  add column if not exists orientacao_modalidade text
    check (orientacao_modalidade in ('gratuita','remunerada')),
  add column if not exists orientacao_preco numeric(10,2),
  add column if not exists orientacao_unidade text
    check (orientacao_unidade in ('sessao','hora','dia','semana','mes','pacote')),
  add column if not exists orientacao_condicoes text
    check (orientacao_condicoes is null or char_length(orientacao_condicoes) <= 1500);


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

create table if not exists public.orientador_aceitacoes (
  orientador_id uuid primary key references public.orientadores(id) on delete cascade,
  modalidade text not null check (modalidade in ('gratuita','remunerada')),
  preco numeric(10,2),
  unidade text check (unidade in ('sessao','hora','dia','semana','mes','pacote')),
  condicoes text check (condicoes is null or char_length(condicoes) <= 1500),
  atendimento text check (atendimento in ('presencial','online','ambas')),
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
    (modalidade = 'remunerada' and preco >= 1 and unidade is not null and condicoes is null)
  )
);
alter table public.orientador_aceitacoes enable row level security;
revoke all on public.orientador_aceitacoes from anon, authenticated;
grant select on public.orientador_aceitacoes to authenticated;
-- A política pode ser recriada sem falhar numa repetição controlada da migração.
drop policy if exists "Orientadores consultam a sua própria aceitação"
  on public.orientador_aceitacoes;
create policy "Orientadores consultam a sua própria aceitação"
  on public.orientador_aceitacoes for select to authenticated
  using (orientador_id = (select public.meu_orientador_id()));

create or replace function public.aceitar_atualizacao_orientador(
  p_user_id uuid,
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
  v_uid uuid := p_user_id;
  v_orientador_id uuid;
  v_cidade text;
  v_area text;
  v_aberto boolean;
  v_vagas integer;
  v_sem_numero_fixo boolean;
  v_preco numeric(10,2);
  v_unidade text;
  v_condicoes text;
  v_local_estagio text;
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if p_perfil_confirmado is not true or p_aceitar_termos is not true then raise exception 'consentimento'; end if;
  if p_modalidade not in ('gratuita','remunerada') then raise exception 'modalidade'; end if;
  if p_atendimento is not null and p_atendimento not in ('presencial','online','ambas') then raise exception 'atendimento'; end if;

  if p_modalidade = 'gratuita' then
    if p_preco is not null or p_unidade is not null or p_condicoes is not null then raise exception 'preco_gratuito'; end if;
    v_preco := null;
    v_unidade := null;
    v_condicoes := null;
  else
    if p_preco is null or p_preco < 1 or p_preco > 50000 then raise exception 'preco'; end if;
    if p_unidade not in ('sessao','hora','dia','semana','mes','pacote') then raise exception 'unidade'; end if;
    v_condicoes := null;
    v_preco := round(p_preco,2);
    v_unidade := p_unidade;
  end if;

  select id, cidade, area, aberto, vagas, sem_numero_fixo, local_estagio
    into v_orientador_id, v_cidade, v_area, v_aberto, v_vagas, v_sem_numero_fixo, v_local_estagio
  from public.orientadores
  where user_id = v_uid and ativo = true
  limit 1;

  if v_orientador_id is null then raise exception 'perfil'; end if;
  if p_local_estagio is not null and p_local_estagio not in ('sim','nao','combinar') then raise exception 'local_estagio'; end if;
  v_local_estagio := coalesce(p_local_estagio, v_local_estagio);
  if v_local_estagio is null then raise exception 'local_estagio'; end if;
  if nullif(trim(coalesce(v_cidade,'')),'') is null
     or nullif(trim(coalesce(v_area,'')),'') is null
     or lower(trim(coalesce(v_area,''))) = 'a confirmar'
     or v_aberto is null then raise exception 'perfil_incompleto'; end if;
  if v_aberto = true and coalesce(v_sem_numero_fixo,false) = false and coalesce(v_vagas,0) < 1 then raise exception 'vagas'; end if;

  insert into public.orientador_aceitacoes (
    orientador_id, modalidade, preco, unidade, condicoes, atendimento, local_estagio,
    aceite_termos, versao_termos, aceite_em, origem, prova, atualizado_em
  ) values (
    v_orientador_id, p_modalidade, v_preco, v_unidade, v_condicoes, p_atendimento, v_local_estagio,
    true, 'rj-orientadores-v1-2026-12-19', now(), 'plataforma',
    'Aceitação expressa registada na área de orientador.', now()
  )
  on conflict (orientador_id) do update set
    modalidade = excluded.modalidade, preco = excluded.preco, unidade = excluded.unidade,
    condicoes = excluded.condicoes, atendimento = coalesce(excluded.atendimento, public.orientador_aceitacoes.atendimento), local_estagio = excluded.local_estagio,
    aceite_termos = true, versao_termos = excluded.versao_termos, aceite_em = excluded.aceite_em,
    origem = excluded.origem, prova = excluded.prova, atualizado_em = excluded.atualizado_em;

  update public.orientadores
  set modalidade_atendimento = coalesce(p_atendimento, modalidade_atendimento), orientacao_modalidade = p_modalidade,
      orientacao_preco = v_preco, orientacao_unidade = v_unidade,
      orientacao_condicoes = v_condicoes,
      atualizacao_orientador_concluida = true
  where id = v_orientador_id and user_id = v_uid;

  return true;
end;
$$;

revoke all on function public.aceitar_atualizacao_orientador(uuid,text,numeric,text,text,text,text,boolean,boolean) from public, anon, authenticated;
-- A RPC só pode ser chamada pelo backend, após validar a sessão e associar o ID do utilizador autenticado.
grant execute on function public.aceitar_atualizacao_orientador(uuid,text,numeric,text,text,text,text,boolean,boolean) to service_role;

-- Respostas aceites por e-mail:
-- 1) Confirmar que o orientador declarou expressamente a modalidade e aceitou os termos e a comissão.
-- 2) Criar/atualizar a linha correspondente em public.orientador_aceitacoes (tabela privada), com:
--    orientador_id, modalidade, preco, unidade, condicoes, atendimento, local_estagio,
--    aceite_termos=true, versao_termos='rj-orientadores-v1-2026-12-19',
--    aceite_em, origem='email', prova (assunto, data, remetente e referência do e-mail).
-- 3) Atualizar public.orientadores apenas com os dados do perfil público e
--    atualizacao_orientador_concluida=true. Nunca guardar a prova do consentimento
--    na tabela pública. A atualização manual só deve ser feita depois da aceitação expressa.
