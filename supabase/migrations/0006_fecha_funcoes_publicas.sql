-- Aplicada no Supabase como 0006 + 0006b (2 dez 2026).
-- 1) criar_perfil_junior: execute revogado (fluxo de júnior desligado). Para abrir:
--    grant execute on function public.criar_perfil_junior(text,text,text,text[],text,text,boolean) to anon, authenticated;
revoke execute on function public.criar_perfil_junior(text,text,text,text[],text,text,boolean) from public, anon, authenticated;
-- 2) pode_registar: cada chamada fica registada em tentativas; teto global de 60 por 15 min.
create or replace function public.pode_registar(p_email text)
returns boolean language plpgsql volatile security definer set search_path to '' as $$
declare n int;
begin
  select count(*) into n from public.tentativas where chave = 'pode_registar:global' and criado_em > now() - interval '15 minutes';
  if n >= 60 then return false; end if;
  insert into public.tentativas (chave) values ('pode_registar:global');
  return exists (select 1 from public.orientadores o where o.ativo and o.user_id is null and o.email is not null and lower(o.email) = lower(trim(p_email)));
end $$;
revoke execute on function public.pode_registar(text) from public;
grant execute on function public.pode_registar(text) to anon;
-- 3) registar_tentativa: teto global de 3000 por 15 min.
create or replace function public.registar_tentativa(p_chave text)
returns boolean language plpgsql security definer set search_path to '' as $$
declare n int; g int;
begin
  if p_chave is null or char_length(p_chave) > 120 then return false; end if;
  select count(*) into g from public.tentativas where criado_em > now() - interval '15 minutes';
  if g >= 3000 then return false; end if;
  select count(*) into n from public.tentativas where chave = p_chave and criado_em > now() - interval '15 minutes';
  if n >= 8 then return false; end if;
  insert into public.tentativas (chave) values (p_chave);
  return true;
end $$;
revoke execute on function public.registar_tentativa(text) from public;
grant execute on function public.registar_tentativa(text) to anon, authenticated;
