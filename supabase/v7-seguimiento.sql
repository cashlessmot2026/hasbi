-- =========================================================
-- HASBI · v7: seguimiento del pedido en vivo
-- Ejecutar DESPUÉS de v5. Idempotente.
--  - Cada pedido lleva un token secreto: con código + token el cliente ve su pedido
--    (ticket digital con barra de progreso) sin poder leer los de otros.
--  - El admin cambia el estado (aceptar, rechazar con motivo, preparando, en camino, entregado).
-- =========================================================

alter table public.orders add column if not exists track_token text;
alter table public.orders add column if not exists status_note text;      -- motivo de rechazo u observación
alter table public.orders add column if not exists status_at   timestamptz;
alter table public.orders add column if not exists status_log  jsonb not null default '[]'::jsonb; -- [{status, at, note}]
create unique index if not exists orders_track_idx on public.orders (order_code, track_token);

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('nuevo','confirmado','preparando','enviado','entregado','rechazado','cancelado'));

-- El cliente solo puede crear pedidos en estado "nuevo" (no puede marcarlos como aceptados).
drop policy if exists "crear pedidos" on public.orders;
create policy "crear pedidos" on public.orders for insert to anon, authenticated
  with check (total >= 0 and jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0
              and status = 'nuevo' and status_note is null and status_log = '[]'::jsonb);

-- ---------- RPC pública: seguimiento (código + token) ----------
create or replace function public.order_track(code text, token text) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'order_code', o.order_code, 'status', o.status, 'status_note', o.status_note,
    'status_at', coalesce(o.status_at, o.created_at), 'status_log', o.status_log, 'created_at', o.created_at,
    'customer_name', o.customer_name, 'order_type', o.order_type, 'address', o.address,
    'payment_method', o.payment_method, 'cash_with', o.cash_with, 'notes', o.notes,
    'items', o.items, 'total', o.total, 'ticket_url', o.ticket_url, 'language', o.language)
  from public.orders o
  where o.order_code = code and o.track_token = token
    and coalesce(token, '') <> '' and length(token) >= 20
$$;
revoke all on function public.order_track(text, text) from public;
grant execute on function public.order_track(text, text) to anon, authenticated;

-- ---------- RPC admin: últimos pedidos (liviana, para refrescar cada pocos segundos) ----------
create or replace function public.admin_orders(pass text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  return jsonb_build_object('orders', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc)
    from (select * from public.orders order by created_at desc limit 100) o), '[]'));
end $$;

-- ---------- RPC admin: cambiar estado ----------
create or replace function public.admin_order_status(pass text, order_id uuid, new_status text, note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if new_status not in ('nuevo','confirmado','preparando','enviado','entregado','rechazado','cancelado') then
    return jsonb_build_object('error', 'Estado no válido');
  end if;
  update public.orders set
    status = new_status,
    status_note = nullif(trim(coalesce(note, '')), ''),
    status_at = now(),
    status_log = status_log || jsonb_build_array(jsonb_build_object('status', new_status, 'at', now(), 'note', nullif(trim(coalesce(note, '')), '')))
  where id = order_id;
  if not found then return jsonb_build_object('error', 'Pedido no encontrado'); end if;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.admin_orders(text), public.admin_order_status(text, uuid, text, text) to anon, authenticated;

select 'ok' as v7_seguimiento,
  (select count(*) from information_schema.columns where table_name = 'orders' and column_name in ('track_token','status_note','status_at','status_log')) as columnas_nuevas;
