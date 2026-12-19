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

-- Atualização e aceitação só podem ser feitas pelo próprio orientador autenticado.
-- O servidor define a data, a versão dos termos e a origem: o browser não consegue falsificar esses campos.
-- O estado da atualização fica visível ao orientador autenticado, mas não pode ser alterado pelo browser.
grant select (atualizacao_orientador_concluida) on public.orientadores to authenticated;
revoke update (
  atualizacao_orientador_concluida,
  atualizacao_orientador_concluida_em,
  termos_orientador_versao,
  termos_orientador_aceites_em,
  termos_orientador_origem,
  termos_orientador_prova
) on public.orientadores from anon, authenticated;
revoke select (
  atualizacao_orientador_concluida_em,
  termos_orientador_versao,
  termos_orientador_aceites_em,
  termos_orientador_origem,
  termos_orientador_prova
) on public.orientadores from anon, authenticated;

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
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_orientador_id uuid;
  v_preco numeric(10,2);
  v_unidade text;
  v_condicoes text;
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if p_perfil_confirmado is not true or p_aceitar_termos is not true then
    raise exception 'consentimento';
  end if;
  if p_modalidade not in ('gratuita','remunerada') then raise exception 'modalidade'; end if;
  if p_atendimento not in ('presencial','online','ambas') then raise exception 'atendimento'; end if;
  if p_local_estagio not in ('sim','nao','combinar') then raise exception 'local_estagio'; end if;

  if p_modalidade = 'gratuita' then
    if p_preco is not null or p_unidade is not null then raise exception 'preco_gratuito'; end if;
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

  select id into v_orientador_id
  from public.orientadores
  where user_id = v_uid and ativo = true
    and nullif(trim(coalesce(cidade,'')),'') is not null
    and nullif(trim(coalesce(area,'')),'') is not null
    and lower(trim(coalesce(area,''))) <> 'a confirmar'
    and aberto is not null
    and not (aberto = true and coalesce(sem_numero_fixo,false) = false and coalesce(vagas,0) < 1)
  limit 1;

  if v_orientador_id is null then raise exception 'perfil_incompleto'; end if;

  update public.orientadores
  set
    orientacao_modalidade = p_modalidade,
    orientacao_preco = v_preco,
    orientacao_unidade = v_unidade,
    orientacao_condicoes = v_condicoes,
    modalidade_atendimento = p_atendimento,
    local_estagio = p_local_estagio,
    atualizacao_orientador_concluida = true,
    atualizacao_orientador_concluida_em = now(),
    termos_orientador_versao = 'rj-orientadores-v1-2026-12-19',
    termos_orientador_aceites_em = now(),
    termos_orientador_origem = 'plataforma',
    termos_orientador_prova = 'Aceitação expressa registada na área de orientador.'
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
