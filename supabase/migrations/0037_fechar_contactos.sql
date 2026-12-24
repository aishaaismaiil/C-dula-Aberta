-- Aplicar depois de publicar o código que usa emails_dos_pedidos() e email_para_aviso().
revoke select (email_junior) on public.pedidos from authenticated;
revoke execute on function public.email_do_orientador(uuid) from public, anon, authenticated;
revoke execute on function public.email_do_junior(uuid) from public, anon, authenticated;
