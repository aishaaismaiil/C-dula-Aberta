-- Corrige a transição de estado na moderação: uma denúncia ocultada também tem de poder ser selecionada para restauro.
create or replace function public.moderacao_decidir(
  p_denuncia uuid,
  p_acao text,
  p_nota text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensagem uuid;
  v_estado text;
begin
  if not public._e_admin() then raise exception 'sem_permissao'; end if;
  if p_acao not in ('ocultar','arquivar','restaurar') then raise exception 'acao_invalida'; end if;
  if char_length(coalesce(p_nota,'')) > 1000 then raise exception 'nota_invalida'; end if;

  select mensagem_id, estado into v_mensagem, v_estado
    from public.mensagens_denuncias
    where id = p_denuncia and estado in ('aberta','ocultada')
    for update;
  if v_mensagem is null then raise exception 'nao_existe'; end if;

  if p_acao = 'ocultar' then
    if v_estado <> 'aberta' then raise exception 'estado_invalido'; end if;
    update public.mensagens set moderacao_oculta = true where id = v_mensagem;
    update public.mensagens_denuncias
      set estado = 'ocultada', nota_admin = nullif(trim(coalesce(p_nota,'')), ''),
          decidida_em = now(), decidida_por = auth.uid()
      where id = p_denuncia;
  elsif p_acao = 'restaurar' then
    if v_estado <> 'ocultada' then raise exception 'nao_ocultada'; end if;
    update public.mensagens set moderacao_oculta = false where id = v_mensagem;
    update public.mensagens_denuncias
      set estado = 'restaurada', nota_admin = nullif(trim(coalesce(p_nota,'')), ''),
          decidida_em = now(), decidida_por = auth.uid()
      where id = p_denuncia;
  else
    update public.mensagens_denuncias
      set estado = 'arquivada', nota_admin = nullif(trim(coalesce(p_nota,'')), ''),
          decidida_em = now(), decidida_por = auth.uid()
      where id = p_denuncia;
  end if;
  return true;
end;
$$;
