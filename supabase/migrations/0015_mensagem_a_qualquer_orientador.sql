-- Qualquer orientador ativo pode receber mensagem (com vaga, sem vaga ou por confirmar).
create or replace function public.iniciar_conversa(p_orientador uuid, p_nome text, p_email text, p_texto text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_nome text := trim(coalesce(p_nome,'')); v_email text := nullif(lower(trim(coalesce(p_email,''))), ''); v_texto text := trim(coalesce(p_texto,''));
        v_id uuid; v_tok uuid;
begin
  if char_length(v_nome) not between 2 and 120 then raise exception 'nome'; end if;
  if v_email is not null and (char_length(v_email) not between 5 and 254 or v_email not like '%_@_%._%') then raise exception 'email'; end if;
  if char_length(v_texto) not between 1 and 500 then raise exception 'texto'; end if;
  if not exists (select 1 from public.orientadores where id = p_orientador and ativo) then raise exception 'indisponivel'; end if;
  if v_email is not null and (select count(*) from public.pedidos where email_junior = v_email and criado_em > now() - interval '1 day') >= 3 then raise exception 'limite'; end if;
  if (select count(*) from public.pedidos where orientador_id = p_orientador and criado_em > now() - interval '1 hour') >= 20 then raise exception 'limite'; end if;
  insert into public.pedidos (orientador_id, nome_junior, email_junior, mensagem) values (p_orientador, v_nome, v_email, v_texto) returning id, token_junior into v_id, v_tok;
  insert into public.mensagens (pedido_id, de, texto) values (v_id, 'junior', v_texto);
  return v_tok;
end $$;
