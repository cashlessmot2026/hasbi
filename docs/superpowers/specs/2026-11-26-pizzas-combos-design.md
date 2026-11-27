# Pizzas con tamaños y mitad/mitad, combos y banners de promoción: diseño

Fecha: 26 nov 2026 · Estado: borrador para aprobación

## 1. Intención

El dueño de Hasbi quiere vender más por pedido y ofrecer pizzas como en una pizzería real:
- Cada pizza en dos tamaños (6 y 8 porciones).
- Sugerir adicionales al elegirla (borde de queso, bebidas).
- Permitir mitad de un sabor y mitad de otro.
- Armar **combos**: un producto principal con acompañante incluido.
- Promocionar todo con banners.

Todo lo debe poder crear y editar el admin desde /admin, sin tocar código. En un mismo pedido pueden ir productos sueltos y combos.

## 2. Objetivos

1. **Tamaños por producto.** Cada tamaño tiene su propio precio y el cliente elige uno. Las 9 pizzas actuales quedan con "8 porciones" y "6 porciones".
2. **Mitad y mitad.** En los productos con esta opción activa, el cliente elige un segundo sabor de la misma categoría. Paga el precio del sabor más caro en el tamaño elegido.
3. **Adicionales sugeridos por producto.** Son productos normales del menú (borde de queso, bebidas…) que el admin asocia a cada producto. Se ofrecen en el detalle y en la hoja de sugerencias previa al pago.
4. **Combos** con pestaña propia en el admin:
   - nombre, descripción, foto, valor extra;
   - productos principales elegibles;
   - acompañantes, de los que el cliente elige uno, incluido.
   - Precio del combo = precio del principal + valor extra.
5. **Combo inicial:** "Combo Shawarma", con principal a elegir entre los 4 sándwiches y acompañante a elegir entre papas francesas y fruta de pan frita (producto nuevo, con foto libre de Wikimedia Commons).
6. **Banners que abren un combo** además de un producto, para promociones.

## 3. Fuera de alcance
- Fechas de inicio y fin de promociones, cupones y descuentos porcentuales.
- Grupos de opciones genéricos ("elige tu salsa" en bowls, etc.).
- Mitad y mitad dentro de un combo.
- Inventario o agotados.

## 4. Lo que no debe pasar
- **Que el restaurante reciba un pedido ambiguo.** El WhatsApp y el ticket deben decir sin dudas tamaño, sabores, acompañante y adicionales.
- **Que se rompa el flujo actual o los pedidos guardados:**
  - carrito guardado en el celular;
  - "Mis pedidos" → Repetir;
  - pedidos antiguos en el admin.
- **Que el admin quede difícil de usar.** Un producto sin tamaños ni opciones se edita igual que hoy.
- **Que el precio cobrado no coincida con el mostrado.**

## 5. Restricciones (lo que ya existe)
- **Carrito:** hoy es `{ productId: qty }` en `localStorage['hasbi.cart']` (`src/App.jsx`). No puede guardar opciones, así que hay que cambiarlo.
- **Escrituras del admin:** pasan por `admin_save` / `admin_delete` / `admin_data` (`supabase/admin.sql`), con lista blanca de entidades. Hay que agregar `combos`.
  - `admin_save` de productos usa `jsonb_populate_record(null::public.products, …)`, así que las columnas nuevas de `products` se guardan sin cambiar esa rama.
- **`orders.items`** es jsonb: las líneas nuevas caben sin migrar la tabla.
- **Textos de interfaz en 9 idiomas** (`src/i18n/ui.js`). Árabe y libanés se leen de derecha a izquierda. El pedido llega al restaurante **siempre en español**.
- **SQL:** se ejecuta a mano en el SQL Editor de Supabase. Va en un archivo nuevo, `supabase/v4-pizzas-combos.sql`, idempotente.
- **Deploy:** push a `main` → GitHub Pages (`VITE_BASE: /`).

## 6. Enfoques considerados

| | Enfoque | Ventaja | Costo |
|---|---|---|---|
| **A (elegido)** | Opciones específicas en productos (tamaños, mitad/mitad, adicionales) + tabla `combos` aparte | Hace justo lo pedido; admin simple | Otras opciones futuras (salsas) requieren trabajo aparte |
| B | Grupos de opciones genéricos (estilo Rappi) | Lo más flexible | Admin mucho más complejo; mitad/mitad encaja mal |
| C | Duplicar productos por tamaño; combos como productos | Rápido | Sin mitad/mitad ni acompañante automático |

El usuario eligió **A**. El precio del combo como "principal + valor extra" fue propuesta mía y el usuario no la objetó.

## 7. Diseño

### 7.1 Base de datos (`supabase/v4-pizzas-combos.sql`)

**`products`**, columnas nuevas:
- `sizes jsonb not null default '[]'`. Formato: `[{ "id": "8", "label": "8 porciones", "price": 50000 }, …]`.
  - Vacío = producto sin tamaños, se usa `price` como hoy.
  - Si tiene tamaños, `price` se guarda como el menor precio de tamaño; la tarjeta lo muestra como "desde".
- `half_half boolean not null default false`.
- `addons text[] not null default '{}'`: ids de productos sugeridos, en orden.

**`combos`**, tabla nueva:

```
id uuid pk default gen_random_uuid()
name text not null
description text
image_url text
extra_price integer not null default 0
main_products text[] not null default '{}'   -- ids elegibles como principal
sides text[] not null default '{}'           -- ids; el cliente elige 1, incluido
active boolean default true, sort integer default 0
i18n jsonb default '{}'                       -- { en: { name, description }, … }
created_at timestamptz default now()
```

- RLS: lectura pública si `active`; sin escritura pública.

**`banners`:** nueva columna `combo_id uuid null references combos(id) on delete set null`.

**RPC:**
- `admin_data` también devuelve `combos`.
- `admin_save` y `admin_delete` aceptan `entity = 'combos'`.
- `admin_delete` de un producto lo quita también de `combos.main_products`, `combos.sides` y `products.addons`.

**Datos iniciales**, en el mismo archivo:
- Las 9 pizzas quedan con `half_half = true` y estos tamaños:
  - `8 porciones` = su precio actual.
  - `6 porciones` = **precio pendiente** (ver §9).
- Producto nuevo **"Fruta de pan frita"** (`fruta-de-pan`), categoría *Entradas y acompañantes*:
  - descripción: "Breadfruit frito, tradición de San Andrés islas";
  - imagen subida al bucket `menu`.
- Combo **"Combo Shawarma"**:
  - principales: `shawarma-pollo`, `shawarma-mixto`, `shawarma-cheddar`, `sandwich-falafel`;
  - acompañantes: `papa-francesas`, `fruta-de-pan`;
  - valor extra: pendiente.

### 7.2 Precio (un solo lugar: `src/lib/pricing.js`)

**Precio de un producto según tamaño:** `priceOf(product, sizeId)`.
- Si el producto tiene ese tamaño, se usa el precio de ese tamaño.
- Si no, se usa el primer tamaño.
- Si no tiene tamaños, se usa `product.price`.

**Línea de producto:** `priceOf(A, size)`. Con mitad/mitad (sabor B):
- `max(priceOf(A, size), priceOf(B, size))`.
- B debe tener `half_half` y compartir categoría con A.

**Línea de combo:** `priceOf(main, size) + combo.extra_price`. El acompañante cuesta 0.

**Precio de un adicional:**
- Si el adicional tiene un tamaño con el mismo `id` que el tamaño elegido de la pizza, se usa ese precio. Así un "Borde de queso" con tamaños 6/8 cobra según la pizza.
- Si no, se usa su precio normal.

El precio siempre se calcula con los datos actuales del menú, nunca se guarda en el carrito. Al enviar el pedido se congela en `items`.

### 7.3 Carrito

**Formato nuevo**, en `localStorage['hasbi.cart.v2']`: un arreglo de líneas.

```
{ key, kind: 'product', productId, sizeId?, halfId?, qty }
{ key, kind: 'combo', comboId, mainId, sizeId?, sideId, qty }
{ key, kind: 'product', productId: 'borde-queso', sizeId: '8', qty }   // adicional = línea normal
```

- `key` se deriva de las opciones (`p:pepperoni|s:8|h:hawaiana`), así que dos configuraciones iguales se suman. La mitad/mitad normaliza el orden de los sabores (A|B = B|A).
- **Migración:** si existe `hasbi.cart` viejo, se convierte a líneas `kind:'product'` y se borra.
- Una línea cuyo producto o combo ya no existe o quedó inactivo se descarta al calcular, igual que hoy con `byId`.
- **Repetir pedido:** usa los campos de configuración que guarda cada item (§7.6). Los pedidos antiguos sin esos campos se repiten como producto simple.

### 7.4 Cliente (menú público)

**Tarjeta de producto:**
- Con tamaños, muestra "desde $X".
- El botón **+** abre el detalle en vez de agregar directo cuando el producto tiene tamaños, mitad/mitad o adicionales.

**Detalle de producto (`ProductDetail`):**
- **Tamaño:** selector segmentado, obligatorio, con el primero preseleccionado. Muestra el precio de cada tamaño.
- **Mitad y mitad** (si `half_half`): un interruptor despliega la lista de otros sabores de la misma categoría con `half_half`. Cada uno muestra su precio en el tamaño elegido, con la nota "Pagas el valor del sabor más costoso". La foto queda la del sabor principal.
- **Adicionales:** "Agrégale", fichas seleccionables con foto y precio (según tamaño).
- **Botón Agregar:** muestra el total = (línea + adicionales) × cantidad. Agrega la línea principal y una línea por adicional, con la misma cantidad que la pizza.

**Combos:**
- En inicio, una sección **"🎁 Combos"** antes de las categorías, con tarjetas: foto, nombre, "desde $X" = principal más barato + extra.
- Una ficha "🎁 Combos" primero en la barra de categorías filtra solo combos.

**Detalle de combo (`ComboDetail`):**
1. Elige tu principal: tarjetas con precio ya sumado el extra. Si el principal tiene tamaños, aparece el selector de tamaño.
2. Elige tu acompañante: opción única, obligatoria, marcada como "incluido".
3. Cantidad y botón Agregar, que se habilita cuando ambos pasos están completos.

**Carrito:**
- Cada línea muestra nombre y una segunda línea con las opciones. Por ejemplo:
  - "8 porciones · ½ Pepperoni ½ Hawaiana"
  - "Shawarma mixto + Fruta de pan"
- El stepper y el botón de eliminar actúan por `key`.

**Hoja de sugerencias:** antes del pago, primero muestra los adicionales de los productos que hay en el carrito y que no se han agregado, luego los productos con `upsell`. Máximo 6.

**Banners:** si un banner tiene `combo_id`, al tocarlo se abre el detalle de ese combo.

**Textos nuevos:** tamaño, mitad y mitad, elige segundo sabor, nota de precio, agrégale, combos, elige principal, elige acompañante, incluido, desde. Van traducidos a los 9 idiomas en `ui.js`.
- Nombres y descripciones de combos: se traducen con `combo.i18n` (mismo patrón que productos), con respaldo en español.
- Etiquetas de tamaño: se muestran tal como las escribe el admin. Si siguen el patrón "N porciones", se traducen (p. ej. "8 slices").

### 7.5 Admin

**Producto (`ProductEditor`)**, sección "Opciones":
- **Tamaños:** filas nombre + precio, con botones agregar/quitar/ordenar.
  - Si hay tamaños, el campo *Precio* se oculta y se calcula solo (el menor).
  - Sin tamaños, todo queda como hoy.
- **Interruptor** "Permite mitad y mitad (cobra el sabor más costoso)".
- **Adicionales sugeridos:** fichas con todos los productos, filtrables por categoría. El orden es el orden de selección.

**Pestaña nueva "🎁 Combos"**, entre Categorías y Banners:
- Lista en tarjetas con foto, nombre, extra, cantidad de principales y acompañantes, visible y orden.
- Editor `ComboEditor` con estos campos:
  - imagen única, nombre, descripción, valor extra;
  - principales: fichas agrupadas por categoría, con botón "todos" por categoría;
  - acompañantes: fichas;
  - orden, visible, traducciones.
- Validación: al menos un principal y un acompañante.

**Banner:** "Al tocar, abrir" pasa a ser un selector Ninguno / Producto / Combo, con la lista correspondiente.

**Pedidos:** cada item muestra también sus opciones.

### 7.6 Pedido, ticket y WhatsApp

Cada item de `orders.items` queda así:

```
{ id, name, price, qty, subtotal,
  kind, options: ["8 porciones", "½ Pepperoni ½ Hawaiana"],   // en español, legibles
  config: { productId, sizeId, halfId } | { comboId, mainId, sizeId, sideId } }
```

- `name`:
  - pizza mitad/mitad: "Pizza Pepperoni / Hawaiana";
  - combo: "Combo Shawarma";
  - resto: el nombre del producto.

**WhatsApp:** `• 1 x Combo Shawarma — $40.000` y debajo una línea por opción, sangrada (`   ↳ Shawarma mixto`, `   ↳ Acompañante: Papas francesas`).

**Ticket PNG:** las mismas opciones en texto pequeño debajo del nombre.

## 8. Lo que queda a criterio del constructor
- Estilos visuales de los selectores, siguiendo el diseño actual: azul noche y degradado naranja-coral.
- Nombres exactos de componentes y archivos.
- Cómo conseguir y recortar la foto libre de fruta de pan (Wikimedia Commons, con licencia compatible y atribución en el README).
- Validar en el cliente que un combo sin principales o acompañantes activos no se muestra.

## 9. Pendientes del dueño
- Precio de cada pizza en **6 porciones**. Si no se da, se crea el tamaño con el precio de 8 para que el admin lo corrija.
- **Valor extra del Combo Shawarma.**
- **Precio de la fruta de pan** como producto suelto.
- Crear desde el admin los adicionales: borde de queso (con tamaños 6/8) y bebidas.

## 10. Verificación
- `npm run build` sin errores.
- Prueba manual en local:
  - pizza 6/8;
  - mitad/mitad con sabores de distinto precio (cobra el mayor);
  - adicional con precio por tamaño;
  - combo con cada acompañante;
  - carrito mixto;
  - migración de un carrito viejo;
  - mensaje de WhatsApp y ticket;
  - Repetir pedido;
  - vista en árabe (derecha a izquierda).
- En el admin: crear, editar y borrar un combo; banner que abre un combo; producto sin opciones (que siga igual que hoy).
- En Supabase: sin clave, `combos` no acepta escritura (0 filas), y la lectura anónima solo devuelve combos activos.
