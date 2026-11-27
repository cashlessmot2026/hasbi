-- =========================================================
-- HASBI · v5: carta de pizzas "Pizzas en horno de barro y ladrillo"
-- Tamaños: Pequeña (4 porciones) y Mediana (8 porciones). Mitad y mitad: aplica el valor más alto.
-- Ejecutar DESPUÉS de v4-pizzas-combos.sql. Idempotente.
-- Conserva las fotos ya subidas (no toca la columna images de las pizzas existentes).
-- =========================================================

with carta (id, name, description, p4, p8, tags, sort) as (values
  -- TRADICIONALES
  ('margarita',           'Margarita',           'Salsa a base de tomate, queso mozzarella y albahaca.',                                                  25000, 40000, array[]::text[],          1),
  ('pepperoni',           'Pepperoni',           'Salsa a base de tomate, pepperoni y queso mozzarella.',                                                 28000, 50000, array[]::text[],          2),
  ('carnes',              'Carnes',              'Salsa a base de tomate, jamón, pepperoni, salami y queso mozzarella.',                                  29000, 55000, array[]::text[],          3),
  ('hawaiana',            'Hawaiana',            'Salsa a base de tomate, jamón, piña en cuadritos y queso mozzarella.',                                  28000, 50000, array[]::text[],          4),
  ('pepperoni-y-pina',    'Pepperoni y piña',    'Salsa a base de tomate, pepperoni, piña y queso mozzarella.',                                           29000, 52000, array[]::text[],          5),  -- pequeña: verificar (no se lee en la foto)
  ('pollo-y-champinones', 'Pollo y champiñones', 'Salsa a base de tomate, pechuga de pollo desmechada con champiñones y queso mozzarella.',                30000, 60000, array[]::text[],          6),  -- pequeña: verificar (no se lee en la foto)
  ('maiz-y-tocineta',     'Maíz y tocineta',     'Salsa a base de tomate, maíz tierno y tocineta.',                                                       30000, 50000, array[]::text[],          7),
  ('vegetariana',         'Vegetariana',         'Salsa a base de tomate, aceitunas, pimentón rojo, cebolla, tomate, espinaca fresca y queso mozzarella.', 25000, 45000, array['vegetariano'],      8),
  -- ESPECIALES
  ('pollo-tentacion',     'Pollo tentación',     'Salsa a base de tomate, pollo, pepperoni, maíz, cebolla roja y queso mozzarella.',                      29000, 55000, array['especial'],         9),
  ('pollo-dulce',         'Pollo dulce',         'Salsa a base de tomate, jamón, pollo, piña y queso mozzarella.',                                        29000, 55000, array['especial'],        10),
  ('zaatar',              'Zaatar',              '100% vegana. Tradicional árabe de orégano, ajonjolí y aceite de oliva, se acompaña con yerba buena, tomate y aceitunas.', 25000, 40000, array['vegano'], 11)
),
borrar as (
  -- Pizzas que no están en la carta: se eliminan (solo si su única categoría es pizzas)
  delete from public.products p
  where 'pizzas' = any(p.categories) and p.categories = array['pizzas'] and p.id not in (select id from carta)
  returning p.id
)
insert into public.products as cur (id, name, description, price, categories, images, tags, sort, active, half_half, sizes, updated_at)
select id, name, description, p4, array['pizzas'], '{}', tags, sort, true, true,
  jsonb_build_array(
    jsonb_build_object('id', '4', 'label', 'Pequeña · 4 porciones', 'price', p4),
    jsonb_build_object('id', '8', 'label', 'Mediana · 8 porciones', 'price', p8)
  ), now()
from carta
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  price = excluded.price,
  sizes = excluded.sizes,
  half_half = true,
  tags = excluded.tags,
  sort = excluded.sort,
  active = true,
  categories = case when 'pizzas' = any(cur.categories) then cur.categories else cur.categories || array['pizzas'] end,
  updated_at = now();

-- Quitar referencias a pizzas eliminadas (adicionales y combos)
update public.products set addons = array(select a from unnest(addons) a where exists (select 1 from public.products x where x.id = a))
where exists (select 1 from unnest(addons) a where not exists (select 1 from public.products x where x.id = a));
update public.combos set
  main_products = array(select a from unnest(main_products) a where exists (select 1 from public.products x where x.id = a)),
  sides         = array(select a from unnest(sides) a where exists (select 1 from public.products x where x.id = a));

select id, name, price as desde, sizes->1->>'price' as mediana, tags
from public.products where 'pizzas' = any(categories) order by sort;
