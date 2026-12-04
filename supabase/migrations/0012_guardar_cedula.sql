-- Permite ao/à orientador/a enviar ou atualizar a sua cédula (campo privado, só escrita) a partir de "Editar perfil".
create or replace function public.guardar_cedula(p_cedula text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ced text := trim(coalesce(p_cedula,''));
begin
  if auth.uid() is null then return false; end if;
  if char_length(v_ced) not between 3 and 30 or v_ced !~ '[0-9]{3,}' then raise exception 'cedula'; end if;
  update public.orientadores set cedula = v_ced, cedula_verificada = false, cedula_verificada_em = null
    where user_id = auth.uid() and cedula_verificada = false;
  return found;
end $$;
revoke all on function public.guardar_cedula(text) from public, anon;
grant execute on function public.guardar_cedula(text) to authenticated;
