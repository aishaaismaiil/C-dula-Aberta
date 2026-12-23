-- Preços independentes para sessões individuais e de grupo.
-- Aplicar apenas depois de testar o formulário e a RPC em ambiente isolado.
alter table public.orientadores
  add column if not exists orientacao_preco_grupo numeric(10,2),
  add column if not exists orientacao_unidade_grupo text
    check (orientacao_unidade_grupo in ('sessao','hora','dia','semana','mes','pacote'));
grant select (orientacao_preco_grupo, orientacao_unidade_grupo) on public.orientadores to anon, authenticated;

alter table public.orientador_aceitacoes
  add column if not exists preco_grupo numeric(10,2),
  add column if not exists unidade_grupo text
    check (unidade_grupo in ('sessao','hora','dia','semana','mes','pacote'));

create or replace function public.aceitar_atualizacao_orientador_v2(
  p_user_id uuid,
  p_modalidade text,
  p_preco numeric,
  p_unidade text,
  p_preco_grupo numeric,
  p_unidade_grupo text,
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
  v_preco numeric(10,2);
  v_unidade text;
  v_preco_grupo numeric(10,2);
  v_unidade_grupo text;
  v_condicoes text;
  v_local_estagio text;
begin
  if v_uid is null then raise exception 'sessao'; end if;
  if p_perfil_confirmado is not true or p_aceitar_termos is not true then raise exception 'consentimento'; end if;
  if p_modalidade not in ('gratuita','remunerada') then raise exception 'modalidade'; end if;
  if p_atendimento is not null and p_atendimento not in ('presencial','online','ambas') then raise exception 'atendimento'; end if;

  if p_modalidade = 'gratuita' then
    if p_preco is not null or p_unidade is not null or p_preco_grupo is not null or p_unidade_grupo is not null or p_condicoes is not null then raise exception 'preco_gratuito'; end if;
    v_preco := null;
    v_unidade := null;
    v_condicoes := null;
    v_preco_grupo := null;
    v_unidade_grupo := null;
  else
    if p_preco is null or p_preco < 1 or p_preco > 50000 then raise exception 'preco'; end if;
    if p_unidade not in ('sessao','hora','dia','semana','mes','pacote') then raise exception 'unidade'; end if;
    v_condicoes := null;
    v_preco := round(p_preco,2);
    if p_preco_grupo is null or p_preco_grupo < 1 or p_preco_grupo > 50000 then raise exception 'preco_grupo'; end if;
    if p_unidade_grupo not in ('sessao','hora','dia','semana','mes','pacote') then raise exception 'unidade_grupo'; end if;
    v_unidade := p_unidade;
    v_preco_grupo := round(p_preco_grupo,2);
    v_unidade_grupo := p_unidade_grupo;
  end if;

  select id, local_estagio
    into v_orientador_id, v_local_estagio
  from public.orientadores
  where user_id = v_uid and ativo = true
  limit 1;

  if v_orientador_id is null then raise exception 'perfil'; end if;
  if p_local_estagio is not null and p_local_estagio not in ('sim','nao','combinar') then raise exception 'local_estagio'; end if;
  v_local_estagio := coalesce(p_local_estagio, v_local_estagio);

  insert into public.orientador_aceitacoes (
    orientador_id, modalidade, preco, unidade, preco_grupo, unidade_grupo, condicoes, atendimento, local_estagio,
    aceite_termos, versao_termos, aceite_em, origem, prova, atualizado_em
  ) values (
    v_orientador_id, p_modalidade, v_preco, v_unidade, v_preco_grupo, v_unidade_grupo, v_condicoes, p_atendimento, v_local_estagio,
    true, 'rj-orientadores-v1-2026-12-19', now(), 'plataforma',
    'Aceitação expressa registada na área de orientador.', now()
  )
  on conflict (orientador_id) do update set
    modalidade = excluded.modalidade, preco = excluded.preco, unidade = excluded.unidade,
    preco_grupo = excluded.preco_grupo, unidade_grupo = excluded.unidade_grupo,
    condicoes = excluded.condicoes, atendimento = coalesce(excluded.atendimento, public.orientador_aceitacoes.atendimento), local_estagio = excluded.local_estagio,
    aceite_termos = true, versao_termos = excluded.versao_termos, aceite_em = excluded.aceite_em,
    origem = excluded.origem, prova = excluded.prova, atualizado_em = excluded.atualizado_em;

  update public.orientadores
  set modalidade_atendimento = coalesce(p_atendimento, modalidade_atendimento), orientacao_modalidade = p_modalidade,
      orientacao_preco = v_preco, orientacao_unidade = v_unidade,
      orientacao_preco_grupo = v_preco_grupo, orientacao_unidade_grupo = v_unidade_grupo,
      orientacao_condicoes = v_condicoes,
      atualizacao_orientador_concluida = true
  where id = v_orientador_id and user_id = v_uid;

  return true;
end;
$$;


revoke all on function public.aceitar_atualizacao_orientador_v2(uuid,text,numeric,text,numeric,text,text,text,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.aceitar_atualizacao_orientador_v2(uuid,text,numeric,text,numeric,text,text,text,boolean,boolean) to service_role;
