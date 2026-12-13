-- =========================================================
-- HASBI · v8: domicilios por zona
-- Ejecutar DESPUÉS de v7-seguimiento.sql. Idempotente (se puede correr varias veces).
--  - Tabla de zonas / puntos de referencia con su valor de domicilio (editable en /admin › Domicilios).
--  - El pedido guarda la zona y el valor del domicilio; el total ya lo incluye.
--  - El servidor toma el valor real de la zona al crear el pedido (el cliente no puede cambiarlo).
--  - El admin puede corregir la zona y el valor de un pedido (y se recalcula el total).
-- =========================================================

-- ---------- Zonas de domicilio ----------
create table if not exists public.delivery_zones (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  fee         integer not null check (fee >= 0),   -- COP
  active      boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.delivery_zones enable row level security;
drop policy if exists "zonas publicas" on public.delivery_zones;
create policy "zonas publicas" on public.delivery_zones for select to anon, authenticated using (active);
revoke insert, update, delete on public.delivery_zones from anon, authenticated;
grant select on public.delivery_zones to anon, authenticated;

-- Tarifas iniciales (tarifas_domicilio_por_referencia.xlsx). No pisa las que ya existan.
insert into public.delivery_zones (name, fee, sort) values
  ('Centro', 5000, 1),
  ('Av. Colombia', 5000, 2),
  ('Barrio Obrero', 5000, 3),
  ('La Unión', 5000, 4),
  ('Bolivariano', 5000, 5),
  ('Gaviotas', 5000, 6),
  ('Juan 23', 5000, 7),
  ('Los Almendros', 5000, 8),
  ('Cartagena Alegre', 5000, 9),
  ('Cocal', 5000, 10),
  ('Aeropuerto', 5000, 11),
  ('Fuerza Aérea', 5000, 12),
  ('Bombonier', 5000, 13),
  ('Carmelo', 5000, 14),
  ('Modelo', 5000, 15),
  ('Sagrada Familia', 5000, 16),
  ('Doña Ramona', 5000, 17),
  ('Rocha Hole', 5000, 18),
  ('Mis Joyce', 5000, 19),
  ('Clínica Villareal', 5000, 20),
  ('Pery Hill', 6000, 21),
  ('Natalia', 6000, 22),
  ('Atlántico', 6000, 23),
  ('Tienda Cerrana', 6000, 24),
  ('Barrio Los Amigos', 6000, 25),
  ('Serie Bay', 6000, 26),
  ('Barrock', 6000, 27),
  ('Serranilla', 6000, 28),
  ('Simpsowell', 6000, 29),
  ('Barrio 5 de Noviembre', 6000, 30),
  ('Canteras', 6000, 31),
  ('Guardacostas', 6000, 32),
  ('School House', 6000, 33),
  ('Bigth', 6000, 34),
  ('Hospital', 6000, 35),
  ('Hotel Boutique Casa Hendaus', 6000, 36),
  ('Sol Cable Visión', 6000, 37),
  ('Castel Blanc', 6000, 38),
  ('Infotep', 6000, 39),
  ('Edificio Par View', 6000, 40),
  ('Hotel Habibi', 6000, 41),
  ('Las Palmas', 7000, 42),
  ('Ciudad Paraíso', 7000, 43),
  ('Barrios Los Bigth', 7000, 44),
  ('Después de Salsipuedes', 7000, 45),
  ('Provigas', 7000, 46),
  ('La Paz', 7000, 47),
  ('La Jungla (Campo Hermoso)', 7000, 48),
  ('Tablitas', 7000, 49),
  ('Barrio San Francisco', 7000, 50),
  ('Coralina', 7000, 51),
  ('Barrio de los Policías', 7000, 52),
  ('Corales', 8000, 53),
  ('Loma Naranja', 8000, 54),
  ('Backer Hill', 8000, 55),
  ('Loma Single Hill', 8000, 56),
  ('Loma Los Bent', 8000, 57),
  ('Flowers Hill', 8000, 58),
  ('Cabañas Altamar', 8000, 59),
  ('Hotel By These Guesthouse', 8000, 60),
  ('Ender’s House', 8000, 61),
  ('Jakatova House', 8000, 62),
  ('Mar Azul', 9000, 63),
  ('Sea Horse', 9000, 64),
  ('Shamey', 9000, 65),
  ('La Mansión', 9000, 66),
  ('Teleisla', 9000, 67),
  ('Loma por la iglesia del padre Marcelino', 9000, 68),
  ('Angular Place', 9000, 69),
  ('La Rocosa', 9000, 70),
  ('Sunset Paradise', 9000, 71),
  ('In.D House of Reggae', 9000, 72),
  ('Hotel Blue Reef', 9000, 73),
  ('Posada Betina', 9000, 74),
  ('Rocky Cay', 10000, 75),
  ('Morris Landing', 10000, 76),
  ('Brook Shill', 10000, 77),
  ('Antiguo Biutw', 10000, 78),
  ('Barrack (Casa de la Cultura)', 10000, 79),
  ('Hotel Carribean Coral Boutique', 10000, 80),
  ('Little Hill', 15000, 81),
  ('Barrack Laguna o por la iglesia del pastor Gordon', 15000, 82),
  ('Sol Caribe Club de Playa', 15000, 83),
  ('Puesto de salud de San Luis', 15000, 84),
  ('Rancho', 15000, 85),
  ('Colegio Rubén Darío', 15000, 86),
  ('Coliseo de San Luis La Virgencita', 15000, 87),
  ('Hotel Isla Bonita', 15000, 88),
  ('Alka’s Paradise House', 15000, 89),
  ('Sound Bay', 25000, 90),
  ('Loma Radar', 25000, 91),
  ('Toom Hooker', 25000, 92),
  ('Batallón', 25000, 93),
  ('Zaba Beach House', 25000, 94),
  ('Base Naval', 25000, 95),
  ('Cove', 25000, 96),
  ('Hotel Boutique Mira Flores', 25000, 97),
  ('Hotel Bucunos', 25000, 98),
  ('Hotel Sunset', 25000, 99),
  ('Casa Iguanna', 25000, 100),
  ('Mar y Sol', 25000, 101),
  ('Blue Cove', 25000, 102),
  ('Blue Lizard House', 25000, 103),
  ('Villa Ulla', 25000, 104)
on conflict (name) do nothing;

-- ---------- Pedidos: zona y valor del domicilio ----------
alter table public.orders add column if not exists delivery_zone text;
alter table public.orders add column if not exists delivery_fee  integer not null default 0 check (delivery_fee >= 0);

-- El valor del domicilio lo pone el servidor según la zona (y corrige el total).
create or replace function public.orders_delivery_fee() returns trigger
language plpgsql security definer set search_path = '' as $$
declare real_fee int;
begin
  if new.order_type <> 'domicilio' then
    new.total := new.total - coalesce(new.delivery_fee, 0);
    new.delivery_fee := 0; new.delivery_zone := null;
    return new;
  end if;
  select fee into real_fee from public.delivery_zones where name = new.delivery_zone and active;
  if real_fee is not null then
    new.total := new.total - coalesce(new.delivery_fee, 0) + real_fee;
    new.delivery_fee := real_fee;
  end if;
  return new;
end $$;
drop trigger if exists orders_delivery_fee on public.orders;
create trigger orders_delivery_fee before insert on public.orders
  for each row execute function public.orders_delivery_fee();

-- ---------- RPC pública: seguimiento (ahora con zona y domicilio) ----------
create or replace function public.order_track(code text, token text) returns jsonb
language sql security definer stable set search_path = '' as $$
  select jsonb_build_object(
    'order_code', o.order_code, 'status', o.status, 'status_note', o.status_note,
    'status_at', coalesce(o.status_at, o.created_at), 'status_log', o.status_log, 'created_at', o.created_at,
    'customer_name', o.customer_name, 'order_type', o.order_type, 'address', o.address,
    'payment_method', o.payment_method, 'cash_with', o.cash_with, 'notes', o.notes,
    'items', o.items, 'total', o.total, 'ticket_url', o.ticket_url, 'language', o.language,
    'delivery_zone', o.delivery_zone, 'delivery_fee', o.delivery_fee)
  from public.orders o
  where o.order_code = code and o.track_token = token
    and coalesce(token, '') <> '' and length(token) >= 20
$$;
revoke all on function public.order_track(text, text) from public;
grant execute on function public.order_track(text, text) to anon, authenticated;

-- ---------- RPC admin: todos los datos (incluye zonas) ----------
create or replace function public.admin_data(pass text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  return jsonb_build_object(
    'products',   coalesce((select jsonb_agg(to_jsonb(p) order by p.sort, p.name) from public.products p), '[]'),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort) from public.categories c), '[]'),
    'combos',     coalesce((select jsonb_agg(to_jsonb(x) order by x.sort, x.created_at) from public.combos x), '[]'),
    'banners',    coalesce((select jsonb_agg(to_jsonb(b) order by b.sort, b.created_at) from public.banners b), '[]'),
    'locations',  coalesce((select jsonb_agg(to_jsonb(l) order by l.sort, l.created_at) from public.locations l), '[]'),
    'zones',      coalesce((select jsonb_agg(to_jsonb(z) order by z.fee, z.sort, z.name) from public.delivery_zones z), '[]'),
    'settings',   (select to_jsonb(s) from public.settings s where id = 1),
    'orders',     coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc)
                            from (select * from public.orders order by created_at desc limit 100) o), '[]')
  );
end $$;

-- ---------- RPC admin: guardar (crear o editar) ----------
create or replace function public.admin_save(pass text, entity text, rec jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass);
begin
  if e is not null then return jsonb_build_object('error', e); end if;

  if entity = 'products' then
    if coalesce(rec->>'id', '') = '' or coalesce(rec->>'name', '') = '' then return jsonb_build_object('error', 'Falta id o nombre'); end if;
    rec := jsonb_build_object('categories', '[]'::jsonb, 'images', '[]'::jsonb, 'tags', '[]'::jsonb, 'i18n', '{}'::jsonb,
             'featured', false, 'upsell', false, 'sort', 0, 'active', true, 'price', 0,
             'sizes', '[]'::jsonb, 'half_half', false, 'addons', '[]'::jsonb,
             'created_at', coalesce((select created_at from public.products where id = rec->>'id'), now()))
           || (rec - 'updated_at') || jsonb_build_object('updated_at', now());
    delete from public.products where id = rec->>'id';
    insert into public.products select * from jsonb_populate_record(null::public.products, rec);

  elsif entity = 'categories' then
    if coalesce(rec->>'id', '') = '' or coalesce(rec->>'name', '') = '' then return jsonb_build_object('error', 'Falta id o nombre'); end if;
    rec := jsonb_build_object('sort', 0, 'active', true, 'i18n', '{}'::jsonb,
             'created_at', coalesce((select created_at from public.categories where id = rec->>'id'), now())) || rec;
    delete from public.categories where id = rec->>'id';
    insert into public.categories select * from jsonb_populate_record(null::public.categories, rec);

  elsif entity = 'combos' then
    if coalesce(rec->>'name', '') = '' then return jsonb_build_object('error', 'El combo necesita un nombre'); end if;
    if jsonb_array_length(coalesce(rec->'main_products', '[]'::jsonb)) = 0 then return jsonb_build_object('error', 'Elige al menos un producto principal'); end if;
    if jsonb_array_length(coalesce(rec->'sides', '[]'::jsonb)) = 0 then return jsonb_build_object('error', 'Elige al menos un acompañante'); end if;
    rec := jsonb_build_object('id', gen_random_uuid(), 'active', true, 'sort', 0, 'extra_price', 0, 'i18n', '{}'::jsonb) || rec;
    rec := rec || jsonb_build_object('created_at', coalesce((select created_at from public.combos where id = (rec->>'id')::uuid), now()));
    delete from public.combos where id = (rec->>'id')::uuid;
    insert into public.combos select * from jsonb_populate_record(null::public.combos, rec);

  elsif entity = 'banners' then
    if coalesce(rec->>'image_url', '') = '' then return jsonb_build_object('error', 'El banner necesita una imagen'); end if;
    rec := jsonb_build_object('id', gen_random_uuid(), 'active', true, 'sort', 0, 'created_at', now()) || rec;
    delete from public.banners where id = (rec->>'id')::uuid;
    insert into public.banners select * from jsonb_populate_record(null::public.banners, rec);

  elsif entity = 'locations' then
    if coalesce(rec->>'name', '') = '' then return jsonb_build_object('error', 'La sede necesita un nombre'); end if;
    rec := jsonb_build_object('id', gen_random_uuid(), 'active', true, 'sort', 0, 'created_at', now()) || rec;
    delete from public.locations where id = (rec->>'id')::uuid;
    insert into public.locations select * from jsonb_populate_record(null::public.locations, rec);

  elsif entity = 'zones' then
    if trim(coalesce(rec->>'name', '')) = '' then return jsonb_build_object('error', 'La zona necesita un nombre'); end if;
    if coalesce(rec->>'fee', '') !~ '^[0-9]+$' then return jsonb_build_object('error', 'El valor del domicilio debe ser un número'); end if;
    if exists (select 1 from public.delivery_zones where lower(name) = lower(trim(rec->>'name'))
               and id::text <> coalesce(rec->>'id', '')) then
      return jsonb_build_object('error', 'Ya existe una zona con ese nombre');
    end if;
    if coalesce(rec->>'id', '') <> '' and exists (select 1 from public.delivery_zones where id = (rec->>'id')::uuid) then
      update public.delivery_zones set
        name = trim(rec->>'name'), fee = (rec->>'fee')::int,
        active = coalesce((rec->>'active')::boolean, active), sort = coalesce((rec->>'sort')::int, sort)
      where id = (rec->>'id')::uuid;
    else
      insert into public.delivery_zones (name, fee, active, sort)
      values (trim(rec->>'name'), (rec->>'fee')::int, coalesce((rec->>'active')::boolean, true), coalesce((rec->>'sort')::int, 0));
    end if;

  elsif entity = 'settings' then
    if coalesce(rec->>'whatsapp', '') !~ '^[0-9]{8,15}$' then
      return jsonb_build_object('error', 'WhatsApp: solo dígitos con indicativo de país, ej. 573232252945');
    end if;
    update public.settings set
      business_name = coalesce(nullif(rec->>'business_name', ''), business_name),
      tagline       = coalesce(rec->>'tagline', tagline),
      whatsapp      = rec->>'whatsapp',
      phone_label   = coalesce(nullif(rec->>'phone_label', ''), rec->>'whatsapp'),
      hours         = rec->>'hours',
      instagram     = rec->>'instagram',
      updated_at    = now()
    where id = 1;

  else
    return jsonb_build_object('error', 'Entidad no válida');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- RPC admin: eliminar ----------
create or replace function public.admin_delete(pass text, entity text, rec_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if entity = 'products' then
    delete from public.products where id = rec_id;
    update public.products set addons = array_remove(addons, rec_id) where rec_id = any(addons);
    update public.combos set main_products = array_remove(main_products, rec_id), sides = array_remove(sides, rec_id)
      where rec_id = any(main_products) or rec_id = any(sides);
  elsif entity = 'categories' then
    if exists (select 1 from public.products where rec_id = any(categories)) then
      return jsonb_build_object('error', 'Hay productos en esta categoría. Muévelos antes de eliminarla.');
    end if;
    delete from public.categories where id = rec_id;
  elsif entity = 'combos' then delete from public.combos where id = rec_id::uuid;
  elsif entity = 'banners' then delete from public.banners where id = rec_id::uuid;
  elsif entity = 'locations' then delete from public.locations where id = rec_id::uuid;
  elsif entity = 'zones' then delete from public.delivery_zones where id = rec_id::uuid;
  else return jsonb_build_object('error', 'Entidad no válida');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- RPC admin: corregir zona y valor del domicilio de un pedido ----------
-- Recalcula el total (productos + nuevo domicilio). El cliente lo ve en su ticket digital.
create or replace function public.admin_order_delivery(pass text, order_id uuid, zone text, fee int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass); o public.orders;
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if fee is null or fee < 0 then return jsonb_build_object('error', 'Valor del domicilio no válido'); end if;
  update public.orders set
    delivery_zone = nullif(trim(coalesce(zone, '')), ''),
    total = total - delivery_fee + fee,
    delivery_fee = fee,
    status_log = status_log || jsonb_build_array(jsonb_build_object('status', status, 'at', now(),
      'note', 'Domicilio corregido: ' || coalesce(nullif(trim(coalesce(zone, '')), ''), 'sin zona') || ' · $' || fee))
  where id = order_id and order_type = 'domicilio'
  returning * into o;
  if not found then return jsonb_build_object('error', 'Pedido a domicilio no encontrado'); end if;
  return jsonb_build_object('ok', true, 'order', to_jsonb(o));
end $$;

grant execute on function public.admin_data(text), public.admin_save(text, text, jsonb),
  public.admin_delete(text, text, text), public.admin_order_delivery(text, uuid, text, int) to anon, authenticated;

select 'ok' as v8_domicilios,
  (select count(*) from public.delivery_zones) as zonas,
  (select count(*) from information_schema.columns where table_name = 'orders' and column_name in ('delivery_zone','delivery_fee')) as columnas_nuevas;
