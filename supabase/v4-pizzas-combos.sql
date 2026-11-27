-- =========================================================
-- HASBI · v4: tamaños, mitad y mitad, adicionales, combos y banners de combo
-- Ejecutar DESPUÉS de schema.sql, seed.sql y admin.sql. Idempotente (se puede correr varias veces).
-- =========================================================

-- ---------- Productos: opciones ----------
alter table public.products add column if not exists sizes     jsonb  not null default '[]'::jsonb;   -- [{id,label,price}]
alter table public.products add column if not exists half_half boolean not null default false;        -- permite mitad y mitad
alter table public.products add column if not exists addons    text[] not null default '{}';          -- ids de adicionales sugeridos

-- ---------- Combos ----------
create table if not exists public.combos (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  description   text,
  image_url     text,
  extra_price   integer not null default 0,           -- se suma al precio del principal
  main_products text[] not null default '{}',         -- productos que puede elegir como principal
  sides         text[] not null default '{}',         -- acompañantes: el cliente elige 1 (incluido)
  active        boolean not null default true,
  sort          int not null default 0,
  i18n          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
alter table public.combos enable row level security;
drop policy if exists "combos publicos" on public.combos;
create policy "combos publicos" on public.combos for select to anon, authenticated using (active);
revoke insert, update, delete on public.combos from anon, authenticated;
grant select on public.combos to anon, authenticated;

-- ---------- Banners: pueden abrir un combo ----------
alter table public.banners add column if not exists combo_id uuid references public.combos(id) on delete set null;

-- ---------- RPC: todos los datos (incluye combos) ----------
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
    'settings',   (select to_jsonb(s) from public.settings s where id = 1),
    'orders',     coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc)
                            from (select * from public.orders order by created_at desc limit 100) o), '[]')
  );
end $$;

-- ---------- RPC: guardar (crear o editar) ----------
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

-- ---------- RPC: eliminar ----------
create or replace function public.admin_delete(pass text, entity text, rec_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := private.admin_check(pass);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if entity = 'products' then
    delete from public.products where id = rec_id;
    -- quitar referencias al producto borrado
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
  else return jsonb_build_object('error', 'Entidad no válida');
  end if;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.admin_data(text), public.admin_save(text, text, jsonb),
  public.admin_delete(text, text, text) to anon, authenticated;

-- =========================================================
-- Datos iniciales (precios provisionales: ajústalos en /admin)
-- =========================================================

-- Pizzas: tamaño 8 = precio actual, 6 = 80 % redondeado a mil. Todas permiten mitad y mitad.
update public.products set
  sizes = jsonb_build_array(
    jsonb_build_object('id', '8', 'label', '8 porciones', 'price', price),
    jsonb_build_object('id', '6', 'label', '6 porciones', 'price', (round(price * 0.8 / 1000.0) * 1000)::int)
  ),
  price = (round(price * 0.8 / 1000.0) * 1000)::int,
  half_half = true,
  updated_at = now()
where 'pizzas' = any(categories) and sizes = '[]'::jsonb;

-- Fruta de pan (breadfruit), tradición de San Andrés islas
insert into public.products (id, name, description, price, categories, images, tags, featured, upsell, sort, active, i18n)
values ('fruta-de-pan', 'Fruta de pan frita', 'Breadfruit frito, tradición de San Andrés islas. Crujiente por fuera y suave por dentro.',
  10000, array['entradas'], array['fruta-de-pan.webp'], array[]::text[], false, true, 6, true,
  '{"en":{"name":"Fried breadfruit","description":"Fried breadfruit, a San Andrés island tradition. Crispy outside, soft inside."}}'::jsonb)
on conflict (id) do nothing;

-- Combo Shawarma: elige tu sándwich + papas o fruta de pan
insert into public.combos (id, name, description, image_url, extra_price, main_products, sides, sort, i18n)
values ('7b1f3c2e-5a4d-4e8b-9c61-0d2a8f4e6b13', 'Combo Shawarma',
  'Tu sándwich shawarma favorito con papas francesas o fruta de pan frita.',
  coalesce((select images[1] from public.products where id = 'shawarma-mixto'), 'shawarma-mixto.webp'),
  8000, array['shawarma-pollo','shawarma-mixto','shawarma-cheddar','sandwich-falafel'], array['papa-francesas','fruta-de-pan'], 0,
  '{"en":{"name":"Shawarma combo","description":"Your favorite shawarma sandwich with french fries or fried breadfruit."}}'::jsonb)
on conflict (id) do nothing;

-- El banner "Pídelo en combo" (si existe) ahora abre el combo
update public.banners set combo_id = '7b1f3c2e-5a4d-4e8b-9c61-0d2a8f4e6b13'
where combo_id is null and subtitle ilike '%combo%';

select 'ok' as v4,
  (select count(*) from public.products where sizes <> '[]'::jsonb) as productos_con_tamanos,
  (select count(*) from public.combos) as combos;
