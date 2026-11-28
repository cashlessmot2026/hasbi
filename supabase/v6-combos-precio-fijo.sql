-- HASBI · v6: combos con precio fijo y opciones de adición
-- El combo cuesta lo que ponga el admin (`price`). El cliente elige un principal (sin precio visible)
-- y una opción de adición (`options`, incluida en el precio). `extra_price` y `sides` quedan sin uso.
-- Ejecutar en Supabase → SQL Editor. Se puede ejecutar más de una vez.

alter table public.combos add column if not exists price integer;
alter table public.combos add column if not exists options jsonb not null default '[]'::jsonb;

-- "Lleva tu shawarma en combo" (el combo al que apunta el banner) con las 3 opciones de la carta.
-- PRECIO PROVISIONAL $37.000: ajustarlo en /admin → Combos.
update public.combos set
  name = 'Lleva tu shawarma en combo',
  description = 'Elige tu sándwich y tu adición: papas con bebida.',
  price = coalesce(price, 37000),
  options = '[
    {"id":"papas-coca","name":"Papas + Coca Cola o H2O","i18n":{
      "en":{"name":"Fries + Coca-Cola or H2O"},"de":{"name":"Pommes + Coca-Cola oder H2O"},
      "pt-BR":{"name":"Batata frita + Coca-Cola ou H2O"},"it":{"name":"Patatine + Coca-Cola o H2O"},
      "ar-LB":{"name":"بطاطا + كوكا كولا أو H2O"},"ar":{"name":"بطاطس + كوكا كولا أو H2O"},
      "ru":{"name":"Картофель фри + Coca-Cola или H2O"},"uk":{"name":"Картопля фрі + Coca-Cola або H2O"}}},
    {"id":"papas-gaseosa","name":"Papas + Gaseosa tradicional","i18n":{
      "en":{"name":"Fries + classic soda"},"de":{"name":"Pommes + klassische Limonade"},
      "pt-BR":{"name":"Batata frita + refrigerante tradicional"},"it":{"name":"Patatine + bibita tradizionale"},
      "ar-LB":{"name":"بطاطا + مشروب غازي عادي"},"ar":{"name":"بطاطس + مشروب غازي تقليدي"},
      "ru":{"name":"Картофель фри + классическая газировка"},"uk":{"name":"Картопля фрі + класична газована вода"}}},
    {"id":"papas-cerveza","name":"Papas + Cerveza nacional","i18n":{
      "en":{"name":"Fries + Colombian beer"},"de":{"name":"Pommes + kolumbianisches Bier"},
      "pt-BR":{"name":"Batata frita + cerveja nacional"},"it":{"name":"Patatine + birra nazionale"},
      "ar-LB":{"name":"بطاطا + بيرة محلية"},"ar":{"name":"بطاطس + بيرة محلية"},
      "ru":{"name":"Картофель фри + колумбийское пиво"},"uk":{"name":"Картопля фрі + колумбійське пиво"}}}
  ]'::jsonb,
  i18n = '{
    "en":{"name":"Get your shawarma as a combo","description":"Choose your sandwich and your add-on: fries with a drink."},
    "de":{"name":"Dein Shawarma als Menü","description":"Wähle dein Sandwich und deine Beigabe: Pommes mit Getränk."},
    "pt-BR":{"name":"Leve seu shawarma em combo","description":"Escolha seu sanduíche e seu adicional: batata frita com bebida."},
    "it":{"name":"Il tuo shawarma in combo","description":"Scegli il tuo panino e la tua aggiunta: patatine con bibita."},
    "ar-LB":{"name":"خود الشاورما كومبو","description":"نقّي السندويشة والزيادة: بطاطا مع مشروب."},
    "ar":{"name":"الشاورما كوجبة كومبو","description":"اختر السندويش والإضافة: بطاطس مع مشروب."},
    "ru":{"name":"Шаурма в комбо","description":"Выберите сэндвич и добавку: картофель фри с напитком."},
    "uk":{"name":"Шаурма в комбо","description":"Оберіть сендвіч і доповнення: картопля фрі з напоєм."}
  }'::jsonb
where id = '42f1bcb6-7bb3-4eb0-a8ca-597d07b71278';

-- Los otros combos por bebida quedan cubiertos por las opciones: se ocultan (no se borran).
update public.combos set active = false
where id in ('ed20e16b-0cd0-4986-b3ba-9a4804a2933d', '6fc321cf-b8a5-4dc3-8251-37c626307b97', 'da5dffbb-b70c-48bb-a939-76a8f7c35aa6');

select id, name, price, active, jsonb_array_length(options) as opciones from public.combos order by active desc, sort;
