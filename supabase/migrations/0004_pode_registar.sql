-- Só deixa criar conta quem já está confirmado como orientador (evita enviar e-mails a estranhos).
create or replace function public.pode_registar(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orientadores o
    where o.ativo and o.user_id is null and o.email is not null
      and lower(o.email) = lower(trim(p_email))
  )
$$;
revoke all on function public.pode_registar(text) from public;
grant execute on function public.pode_registar(text) to anon;
