-- =========================================================
-- HASBI · v10: abrir pedidos antes de la hora (botón en /admin)
-- Ejecutar DESPUÉS de v9-productos.sql. Idempotente.
-- El admin abre los pedidos por el día de hoy (hora de Colombia) desde ya hasta el cierre (10:30 p. m.).
-- Al día siguiente vuelve solo al horario normal (lunes a sábado, 3:00 p. m. a 10:30 p. m.).
-- =========================================================

alter table public.settings add column if not exists early_open_on date;  -- día (hora Colombia) con apertura anticipada

create or replace function public.admin_early_open(pass text, open boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass); d date;
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  d := case when open then (now() at time zone 'America/Bogota')::date else null end;
  update public.settings set early_open_on = d, updated_at = now() where id = 1;
  return jsonb_build_object('ok', true, 'early_open_on', d);
end $$;
grant execute on function public.admin_early_open(text, boolean) to anon, authenticated;

select 'ok' as v10_abrir_temprano, early_open_on from public.settings where id = 1;
