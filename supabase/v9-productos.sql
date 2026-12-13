-- =========================================================
-- HASBI · v9: productos del sistema de caja (Productos (1).xlsx)
-- Ejecutar DESPUÉS de v8-domicilios.sql. Idempotente.
--
-- 1. Crea los productos de la carta que aún no están en la página (no toca los que ya existen).
-- 2. Ajusta los precios de los productos que ya existen para que coincidan con la caja.
-- 3. Enlaza los adicionales nuevos a pizzas y shawarmas.
--
-- No se cargan: cortesías (precio $0), activos, servicios, domicilios (ahora van por zona),
-- "Bebidas general"/"H2O general", promos de pizza, Bono Cajasai, lechuga (insumo) y los combos
-- Doble Queso / Duo Max / Ideal (falta saber qué incluye cada uno: créalos en Admin › Combos).
-- Fotos: las de los productos nuevos están en /images (ver docs/creditos-imagenes.md);
-- las variantes de productos que ya existen reutilizan la foto actual del producto.
-- =========================================================

-- ---------- 1. Productos nuevos ----------
with nuevos (id, name, description, price, categories, images, tags, sizes, sort, en) as (values
  -- Shawarma
  ('shawarma-mini', 'Shawarma mini', 'Nuestro shawarma en tamaño mini, ideal para un antojo.', 22000, array['shawarma'],
    (select images from public.products where id = 'shawarma-pollo'), array[]::text[], '[]'::jsonb, 20, 'Mini shawarma'),
  -- Bowls
  ('bowl-pollo', 'Bowl de pollo', 'Pollo shawarma servido en bowl con los acompañantes de la casa.', 44000, array['bowls'],
    array['bowl-pollo.webp'], array[]::text[], '[]'::jsonb, 20, 'Chicken bowl'),
  ('bowl-papas-mediano', 'Bowl papas mediano', 'Nuestro bowl de papas en tamaño mediano.', 39000, array['bowls'],
    (select images from public.products where id = 'bowl-papas'), array[]::text[], '[]'::jsonb, 21, 'Medium fries bowl'),
  -- Vegetarianas
  ('masa-falafel', 'Masa de falafel sin fritar · 1 kg', 'Masa de garbanzo, hierbas y especias lista para fritar en casa. 1 kilo.', 30000, array['vegetarianas'],
    array['masa-falafel.webp'], array['vegano'], '[]'::jsonb, 20, 'Uncooked falafel mix · 1 kg'),
  -- Entradas y acompañantes
  ('falafel-unidad', 'Falafel unidad', 'Una croqueta de falafel recién frita.', 3000, array['entradas'],
    (select images from public.products where id = 'combo-falafel-x3'), array['vegano'], '[]'::jsonb, 20, 'Falafel (1 piece)'),
  ('kibbeh-mini', 'Kibbeh mini', 'Kibbeh en tamaño mini.', 5000, array['entradas'],
    (select images from public.products where id = 'kibbeh-unidad'), array[]::text[], '[]'::jsonb, 21, 'Mini kibbeh'),
  ('kibbeh-mediano', 'Kibbeh mediano', 'Kibbeh en tamaño mediano.', 5000, array['entradas'],
    (select images from public.products where id = 'kibbeh-unidad'), array[]::text[], '[]'::jsonb, 22, 'Medium kibbeh'),
  -- Bandejas familiares (por número de personas)
  ('arroz-arabe', 'Arroz árabe', 'Arroz árabe familiar con fideos tostados.', 66000, array['bandejas'],
    array['arroz-arabe.webp'], array['para compartir'],
    '[{"id":"x4","label":"Para 4 personas","price":66000},{"id":"x6","label":"Para 6 personas","price":93500},{"id":"x8","label":"Para 8 personas","price":120000},{"id":"x10","label":"Para 10 personas","price":150000}]'::jsonb, 20, 'Arabic rice'),
  ('hummus-familiar', 'Hummus familiar', 'Hummus de garbanzo con tahini, limón y aceite de oliva, para compartir.', 33000, array['bandejas','vegetarianas'],
    (select images from public.products where id = 'hummus'), array['para compartir'],
    '[{"id":"x4","label":"Para 4 personas","price":33000},{"id":"x6","label":"Para 6 personas","price":49500},{"id":"x8","label":"Para 8 personas","price":66000},{"id":"x10","label":"Para 10 personas","price":82500}]'::jsonb, 21, 'Family hummus'),
  ('tabbouleh-familiar', 'Tabbouleh familiar', 'Ensalada de perejil, tomate, trigo y limón, para compartir.', 55000, array['bandejas','vegetarianas'],
    (select images from public.products where id = 'tabbuleh'), array['para compartir'],
    '[{"id":"x4","label":"Para 4 personas","price":55000},{"id":"x6","label":"Para 6 personas","price":77000},{"id":"x8","label":"Para 8 personas","price":88000}]'::jsonb, 22, 'Family tabbouleh'),
  ('babaganush', 'Babaganush', 'Crema de berenjena asada con tahini, limón y aceite de oliva.', 49500, array['bandejas','vegetarianas'],
    array['babaganush.webp'], array['para compartir'],
    '[{"id":"x4","label":"Para 4 personas","price":49500},{"id":"x18","label":"Para 18 personas","price":220000}]'::jsonb, 23, 'Baba ghanoush'),
  ('fattush', 'Fattush x18', 'Ensalada libanesa con pan árabe tostado, para 18 personas.', 209000, array['bandejas','vegetarianas'],
    array['fattush.webp'], array['para compartir'], '[]'::jsonb, 24, 'Fattoush (serves 18)'),
  ('rollitos-uva', 'Rollitos de hoja de uva', 'Hojas de uva rellenas de arroz, al estilo libanés.', 49500, array['bandejas'],
    array['rollitos-uva.webp'], array['para compartir'],
    '[{"id":"x20","label":"20 unidades","price":49500},{"id":"x40","label":"40 unidades","price":82500},{"id":"x60","label":"60 unidades","price":115500},{"id":"x120","label":"120 unidades","price":209000}]'::jsonb, 25, 'Stuffed grape leaves'),
  ('rollitos-repollo', 'Rollitos de repollo x40', 'Hojas de repollo rellenas de arroz, 40 unidades.', 99000, array['bandejas'],
    array['rollitos-repollo.webp'], array['para compartir'], '[]'::jsonb, 26, 'Stuffed cabbage rolls (40)'),
  -- Horneados
  ('fatayer-mediano', 'Fatayer mediano', 'Fatayer horneado en tamaño mediano.', 7000, array['horneados'],
    (select images from public.products where id = 'fatayer-espinaca-queso'), array[]::text[], '[]'::jsonb, 20, 'Medium fatayer'),
  ('mini-fatayer', 'Mini fatayer', 'Fatayer horneado en tamaño mini.', 4500, array['horneados'],
    (select images from public.products where id = 'fatayer-pollo'), array[]::text[],
    '[{"id":"espinaca","label":"Espinaca y queso","price":4500},{"id":"pollo","label":"Pollo","price":4500}]'::jsonb, 21, 'Mini fatayer'),
  ('manakish', 'Manakish', 'Pan libanés horneado con zaatar y aceite de oliva.', 4500, array['horneados'],
    array['manakish.webp'], array[]::text[],
    '[{"id":"mini","label":"Mini","price":4500},{"id":"grande","label":"Grande","price":12000}]'::jsonb, 22, 'Manakish'),
  ('pan-arabe', 'Pan árabe (paquete)', 'Paquete de pan árabe para llevar.', 17000, array['horneados'],
    array['pan-arabe.webp'], array[]::text[],
    '[{"id":"original","label":"Original","price":22000},{"id":"mini","label":"Mini","price":17000},{"id":"ismael","label":"Pan Ismael","price":17000}]'::jsonb, 23, 'Pita bread (pack)'),
  -- Adiciones
  ('adicion-vegetales-pizza', 'Adición vegetales (pizza)', 'Porción extra de vegetales para tu pizza.', 4000, array['adiciones'],
    array['adicion-vegetales.webp'], array[]::text[], '[]'::jsonb, 20, 'Extra vegetables (pizza)'),
  ('adicion-proteina-pizza', 'Adición proteína (pizza)', 'Porción extra de proteína para tu pizza.', 8000, array['adiciones'],
    array['adicion-proteina.webp'], array[]::text[], '[]'::jsonb, 21, 'Extra protein (pizza)'),
  ('adicion-vegetales-shawarma', 'Adición vegetales (shawarma)', 'Porción extra de vegetales para tu shawarma.', 4000, array['adiciones'],
    array['adicion-vegetales.webp'], array[]::text[], '[]'::jsonb, 22, 'Extra vegetables (shawarma)'),
  ('adicion-papas-dentro', 'Papas por dentro', 'Papas a la francesa dentro de tu shawarma.', 4000, array['adiciones'],
    array['adicion-papas.webp'], array[]::text[], '[]'::jsonb, 23, 'Fries inside'),
  ('adicion-carnes-mixtas', 'Adición carnes mixtas', 'Porción extra de carnes mixtas para tu shawarma.', 20000, array['adiciones'],
    array['adicion-carnes-mixtas.webp'], array[]::text[], '[]'::jsonb, 24, 'Extra mixed meats'),
  ('queso-cheddar-personal', 'Queso cheddar personal', 'Salsa de queso cheddar en porción personal.', 8000, array['adiciones'],
    array['queso-cheddar.webp'], array[]::text[], '[]'::jsonb, 25, 'Cheddar cheese sauce'),
  ('tahini-personal', 'Tahini personal', 'Salsa de tahini (ajonjolí) en porción personal.', 8000, array['adiciones'],
    array['tahini.webp'], array['vegano'], '[]'::jsonb, 26, 'Tahini sauce'),
  -- Bebidas
  ('gaseosa-1-5', 'Gaseosa 1,5 L', 'Gaseosa familiar de 1,5 litros.', 10000, array['bebidas'], array['gaseosa-1-5.webp'], array[]::text[], '[]'::jsonb, 20, 'Soda 1.5 L'),
  ('sprite', 'Sprite', 'Gaseosa Sprite.', 5000, array['bebidas'], array['sprite.webp'], array[]::text[], '[]'::jsonb, 21, 'Sprite'),
  ('quatro', 'Quatro', 'Gaseosa Quatro sabor toronja.', 5000, array['bebidas'], array['quatro.webp'], array[]::text[], '[]'::jsonb, 22, 'Quatro grapefruit soda'),
  ('ginger', 'Ginger', 'Ginger ale.', 6000, array['bebidas'], array['ginger.webp'], array[]::text[], '[]'::jsonb, 23, 'Ginger ale'),
  ('pony-malta', 'Pony Malta', 'Bebida de malta.', 5000, array['bebidas'], array['pony-malta.webp'], array[]::text[], '[]'::jsonb, 24, 'Pony Malta'),
  ('kola-roman', 'Kola Román', 'Gaseosa Kola Román.', 5000, array['bebidas'], array[]::text[], array[]::text[], '[]'::jsonb, 25, 'Kola Román'),
  ('bretana', 'Bretaña', 'Agua con gas Bretaña.', 5000, array['bebidas'], array[]::text[], array[]::text[], '[]'::jsonb, 26, 'Bretaña soda water'),
  ('mr-tea', 'Mr. Tea', 'Té frío.', 5000, array['bebidas'], array['mr-tea.webp'], array[]::text[], '[]'::jsonb, 27, 'Mr. Tea iced tea'),
  ('jugo-hit', 'Jugo Hit', 'Jugo Hit.', 5000, array['bebidas'], array['jugo-hit.webp'], array[]::text[], '[]'::jsonb, 28, 'Hit juice'),
  ('jugo-naranja', 'Jugo de naranja 400 ml', 'Jugo de naranja en botella de 400 ml.', 5000, array['bebidas'], array['jugo-naranja.webp'], array[]::text[], '[]'::jsonb, 29, 'Orange juice 400 ml'),
  ('agua-brisa-manzana', 'Agua Brisa manzana 600 ml', 'Agua saborizada de manzana, 600 ml.', 5000, array['bebidas'], array['agua-brisa-manzana.webp'], array[]::text[], '[]'::jsonb, 30, 'Brisa apple water 600 ml')
)
insert into public.products (id, name, description, price, categories, images, tags, sizes, sort, active, featured, upsell, i18n, updated_at)
select id, name, description, price, categories, coalesce(images, array[]::text[]), tags, sizes, sort, true, false, false,
  jsonb_build_object('en', jsonb_build_object('name', en)), now()
from nuevos
on conflict (id) do nothing;

-- Pizzas de la carta (v5) que no aparecen en la página: si no existen se crean; si están ocultas no se tocan.
with carta (id, name, description, p4, p8, tags, sort) as (values
  ('maiz-y-tocineta', 'Maíz y tocineta', 'Salsa a base de tomate, maíz tierno y tocineta.', 30000, 50000, array[]::text[], 7),
  ('vegetariana', 'Vegetariana', 'Salsa a base de tomate, aceitunas, pimentón rojo, cebolla, tomate, espinaca fresca y queso mozzarella.', 22000, 45000, array['vegetariano'], 8),
  ('pollo-dulce', 'Pollo dulce', 'Salsa a base de tomate, jamón, pollo, piña y queso mozzarella.', 29000, 55000, array['especial'], 10),
  ('zaatar', 'Zaatar', '100% vegana. Tradicional árabe de orégano, ajonjolí y aceite de oliva, se acompaña con yerba buena, tomate y aceitunas.', 25000, 40000, array['vegano'], 11)
)
insert into public.products (id, name, description, price, categories, images, tags, sort, active, half_half, sizes, updated_at)
select id, name, description, p4, array['pizzas'], '{}', tags, sort, true, true,
  jsonb_build_array(jsonb_build_object('id', '4', 'label', 'Pequeña · 4 porciones', 'price', p4),
                    jsonb_build_object('id', '8', 'label', 'Mediana · 8 porciones', 'price', p8)), now()
from carta
on conflict (id) do nothing;

-- ---------- 2. Precios de la caja para productos que ya existen ----------
-- Sin tamaños
update public.products p set price = v.price, updated_at = now()
from (values
  ('shawarma-especial', 42000),   -- estaba en 32.000
  ('cocacola-clasica',   7000),   -- estaba en 6.000
  ('cocacoma-zero',      7000),   -- estaba en 6.000
  ('fruta-de-pan',       9000),   -- estaba en 10.000
  ('cerveza-nacional',  10000)    -- Club Colombia / Andina Light: estaba en 8.000
) as v(id, price)
where p.id = v.id and p.price <> v.price and p.sizes = '[]'::jsonb;

-- Con sabores (todos al mismo precio)
update public.products p set
  price = v.price,
  sizes = (select coalesce(jsonb_agg(s || jsonb_build_object('price', v.price)), '[]'::jsonb) from jsonb_array_elements(p.sizes) s),
  updated_at = now()
from (values
  ('h2o',                  8000),   -- estaba en 6.000
  ('hatsu',                9000),   -- estaba en 8.000
  ('bebidas-colombianas',  5000)    -- Postobón 400 ml: estaba en 4.000
) as v(id, price)
where p.id = v.id and p.price <> v.price;

-- Pizzas: tamaño pequeño (10") según la caja
update public.products p set
  sizes = (select jsonb_agg(case when s->>'id' = '4' then s || jsonb_build_object('price', v.p4) else s end) from jsonb_array_elements(p.sizes) s),
  price = v.p4, updated_at = now()
from (values ('pollo-y-champinones', 33000), ('vegetariana', 22000)) as v(id, p4)
where p.id = v.id and p.sizes <> '[]'::jsonb and p.price <> v.p4;

-- Bandeja: pasa de "Bandeja x4" a una bandeja con tamaños (4, 6, 8 y 10 personas)
update public.products set
  name = 'Bandeja familiar',
  price = 195000,
  sizes = '[{"id":"x4","label":"Para 4 personas","price":195000},{"id":"x6","label":"Para 6 personas","price":270000},{"id":"x8","label":"Para 8 personas","price":350000},{"id":"x10","label":"Para 10 personas","price":385000}]'::jsonb,
  updated_at = now()
where id = 'bandeja-x4' and sizes = '[]'::jsonb;

-- ---------- 3. Adicionales sugeridos al pedir pizza o shawarma ----------
update public.products set addons = addons || array(
    select a from unnest(array['adicion-proteina-pizza','adicion-vegetales-pizza']) a where not a = any(addons)), updated_at = now()
where 'pizzas' = any(categories) and not (addons @> array['adicion-proteina-pizza','adicion-vegetales-pizza']);

update public.products set addons = addons || array(
    select a from unnest(array['adicion-papas-dentro','adicion-vegetales-shawarma','queso-cheddar-personal','adicion-carnes-mixtas']) a where not a = any(addons)), updated_at = now()
where 'shawarma' = any(categories) and id <> 'sandwich-falafel'
  and not (addons @> array['adicion-papas-dentro','adicion-vegetales-shawarma','queso-cheddar-personal','adicion-carnes-mixtas']);

select category, count(*) as productos
from (select unnest(categories) as category from public.products where active) x
group by category order by category;
