# Pizzas, combos y banners de promoción: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Las pizzas tienen tamaños, mitad y mitad y adicionales sugeridos. Hay combos con acompañante a elegir. Los banners pueden abrir un combo. Todo se edita desde /admin.

**Architecture:** columnas nuevas en `products` (`sizes`, `half_half`, `addons`), tabla `combos` y `banners.combo_id`. El carrito pasa a ser una lista de líneas configuradas. El precio vive solo en `src/lib/pricing.js`, en funciones puras con pruebas. Si la migración SQL aún no se ha ejecutado, el frontend funciona sin combos.

**Tech Stack:** React 18 + Vite 5, Supabase (Postgres + RPC), Vitest (nuevo, solo dev).

**Spec:** `docs/superpowers/specs/2026-11-26-pizzas-combos-design.md`

## Global Constraints
- Pedido al restaurante (WhatsApp, ticket, `orders.items`) siempre en español.
- Textos nuevos de interfaz traducidos en los 9 idiomas de `src/i18n/ui.js`. RTL para `ar` y `ar-LB`.
- Mitad y mitad = `max(priceOf(A,size), priceOf(B,size))`. Combo = `priceOf(main,size) + extra_price`. El acompañante cuesta 0.
- Adicional: si tiene un tamaño con el mismo `id` que la pizza, se usa ese precio; si no, su `price`.
- Carrito en `localStorage['hasbi.cart.v2']`. Se migra desde `hasbi.cart`.
- SQL nuevo en `supabase/v4-pizzas-combos.sql`, idempotente. Lo ejecuta el dueño.
- Si `combos` no existe o falla, `loadMenu` devuelve `combos: []` sin romper el menú.
- Precios provisionales (el dueño los ajusta en el admin):
  - pizza 6 porciones = 80 % del precio de 8, redondeado a 1.000;
  - fruta de pan = 10.000;
  - extra del Combo Shawarma = 8.000.

## Review Focus
1. Mitad y mitad entre sabores de distinto precio → cobra el mayor (prueba en pricing).
2. Carrito viejo `{id: qty}` en el celular → se convierte sin perder productos (prueba `migrateCart`).
3. Línea de un producto o combo borrado o inactivo → se ignora sin romper el total (prueba `resolveLines`).
4. A|B y B|A en mitad y mitad → misma línea (prueba `lineKey`).
5. Deploy antes de ejecutar el SQL → el menú carga sin combos (verificación manual con la build).

---

### Task 1: Lógica de precios y carrito (`src/lib/pricing.js`)

**Files:**
- Create: `src/lib/pricing.js`
- Create: `src/lib/pricing.test.js`
- Modify: `package.json` (devDependency `vitest`, script `"test": "vitest run"`)

**Interfaces (Produces):**
- `priceOf(product, sizeId?) -> number`
- `sizeOf(product, sizeId?) -> {id,label,price}|null`
- `lineKey(line) -> string`
- `linePrice(line, byId, combosById) -> number|null` (null si la línea no es válida)
- `describeLine(line, byId, combosById) -> { name, options: string[] }` (en español)
- `resolveLines(lines, byId, combosById) -> [{ line, price, name, options }]`
- `migrateCart(old: {[id]:qty}) -> line[]`
- `addonPrice(addon, sizeId?) -> number`
- `minPrice(product) -> number` (para "desde")

- [ ] Pruebas:
  - `priceOf` con y sin tamaños;
  - mitad y mitad 40.000 vs 60.000 → 60.000 en tamaño 8;
  - combo = principal + extra;
  - `addonPrice` con tamaño coincidente y sin él;
  - `lineKey` es simétrico en mitad y mitad;
  - `resolveLines` descarta los ids inexistentes;
  - `migrateCart({a:2})` → `[{kind:'product',productId:'a',qty:2,key:'p:a'}]`.
- [ ] `npm test` falla. Implementar. `npm test` pasa.

### Task 2: SQL v4 (`supabase/v4-pizzas-combos.sql`)
- Agregar columnas a `products` y `banners`. Crear la tabla `combos` con RLS de lectura pública si `active`.
- Ampliar `admin_data`, `admin_save` y `admin_delete` con `combos`. Al borrar un producto, limpiar sus referencias.
- Datos:
  - las 9 pizzas con tamaños 8/6 y `half_half`;
  - producto `fruta-de-pan` (imagen local `public/images/fruta-de-pan.webp`);
  - Combo Shawarma.
- Actualizar también `admin.sql` / `schema.sql` no hace falta: v4 es la migración incremental. El README documenta el orden.

### Task 3: Datos y carga
- `loadMenu` carga `combos` aparte, tolerante a errores.
- `src/data/menu.js` agrega `fruta-de-pan` al respaldo local.
- Imagen de fruta de pan, de Wikimedia Commons, en `public/images/`, con atribución en el README.

### Task 4: Cliente
- `App.jsx`: carrito v2 (`useStored('hasbi.cart.v2')` + migración), `addLine`, `setLineQty`, sección y filtro de Combos, banners con `combo_id`, sugerencias con adicionales primero, Repetir con `config`.
- `ProductDetail`: selector de tamaño, mitad y mitad y adicionales.
- `ComboDetail` (nuevo) y `ComboCard` (dentro de `ComboDetail.jsx` o `ProductCard.jsx`).
- `ProductCard`: "desde" y el + abre el detalle cuando hay opciones.
- `CartView`: líneas resueltas con opciones.
- `ui.js`: claves nuevas × 9 idiomas.

### Task 5: Pedido, ticket y WhatsApp
- Items con `kind`, `options` y `config`. `whatsapp.js` y `ticket.js` imprimen las opciones.

### Task 6: Admin
- `ProductEditor`: tamaños, mitad y mitad, adicionales.
- `ComboEditor` y pestaña Combos.
- `BannerEditor`: destino producto o combo.
- La pestaña Pedidos muestra las opciones.

### Task 7: Verificación y publicación
- `npm test`, `npm run build`. Prueba local con la build (`vite preview`).
- Actualizar `HISTORIAL.md`, commit y push a `main`. Confirmar que la Action terminó y que hasbi.online carga.
