-- 1) O limite de tentativas dos perfis de júnior passa a guardar só um resumo (md5) do e-mail.
create or replace function public.criar_perfil_junior(
  p_nome text, p_email text, p_cidade text, p_zonas text[], p_area text, p_mensagem text, p_consentimento boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  if p_consentimento is not true then raise exception 'consentimento'; end if;
  if not public.registar_tentativa('junior:' || md5(lower(coalesce(p_email,'')))) then raise exception 'limite'; end if;
  insert into public.juniores (nome, email, cidade, zonas, area, mensagem)
    values (trim(p_nome), trim(p_email), nullif(trim(p_cidade),''), coalesce(p_zonas,'{}'), nullif(trim(p_area),''), nullif(trim(p_mensagem),''))
    returning token into v_token;
  return v_token;
end $$;
revoke all on function public.criar_perfil_junior(text,text,text,text[],text,text,boolean) from public;
grant execute on function public.criar_perfil_junior(text,text,text,text[],text,text,boolean) to anon, authenticated;

-- 2) Limpeza automática todos os dias (cumpre os 12 meses prometidos na política de privacidade).
create extension if not exists pg_cron;
select cron.schedule('rumo-junior-limpeza', '17 3 * * *', 'select public.limpar_dados_antigos()');
