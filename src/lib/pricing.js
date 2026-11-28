// Precios y líneas del carrito. Única fuente de verdad del valor a cobrar.
//
// Línea de producto: { key, kind: 'product', productId, sizeId?, halfId?, qty }
// Línea de combo:    { key, kind: 'combo', comboId, mainId, sizeId?, optionId?, qty }
//   El combo tiene precio fijo (`price`, lo pone el admin) y opciones de adición ya incluidas
//   (`options`: [{ id, name, i18n }]). El principal y la opción elegidos no cambian el precio.

const sizesOf = (p) => (Array.isArray(p?.sizes) ? p.sizes.filter((s) => s && Number(s.price) > 0) : []);

/** Tamaño elegido (o el primero) de un producto; null si no tiene tamaños. */
export function sizeOf(product, sizeId) {
  const list = sizesOf(product);
  if (!list.length) return null;
  return list.find((s) => String(s.id) === String(sizeId)) || list[0];
}

/** Precio de un producto en un tamaño. Sin tamaños usa `price`. */
export function priceOf(product, sizeId) {
  const s = sizeOf(product, sizeId);
  return s ? Number(s.price) : Number(product?.price) || 0;
}

/** Precio más bajo (para mostrar "desde"). */
export function minPrice(product) {
  const list = sizesOf(product);
  return list.length ? Math.min(...list.map((s) => Number(s.price))) : Number(product?.price) || 0;
}

export const hasOptions = (p) => sizesOf(p).length > 0 || !!p?.half_half || (p?.addons?.length > 0);

/** Un adicional usa el precio del tamaño con el mismo id que el de la pizza; si no, su precio normal. */
export function addonPrice(addon, sizeId) {
  const s = sizesOf(addon).find((x) => String(x.id) === String(sizeId));
  return s ? Number(s.price) : Number(addon?.price) || 0;
}

/** Tamaño que se usa para un adicional: solo si coincide con el de la pizza. */
export const addonSizeId = (addon, sizeId) =>
  sizesOf(addon).some((x) => String(x.id) === String(sizeId)) ? String(sizeId) : undefined;

/** Clave estable: mismas opciones = misma línea. Mitad y mitad se normaliza (A|B = B|A). */
export function lineKey(l) {
  if (l.kind === 'combo') return ['c:' + l.comboId, 'm:' + l.mainId, l.sizeId ? 's:' + l.sizeId : '', l.optionId ? 'o:' + l.optionId : ''].filter(Boolean).join('|');
  const ids = l.halfId ? [l.productId, l.halfId].sort() : [l.productId];
  return ['p:' + ids.join('+'), l.sizeId ? 's:' + l.sizeId : ''].filter(Boolean).join('|');
}

const live = (x) => x && x.active !== false;

/** Precio fijo de un combo (0 si el admin no lo ha puesto). */
export const comboPrice = (c) => Number(c?.price) || 0;
export const comboOptions = (c) => (Array.isArray(c?.options) ? c.options.filter((o) => o && o.id && o.name) : []);
const optionOf = (c, id) => comboOptions(c).find((o) => String(o.id) === String(id));

/** Precio unitario de una línea, o null si ya no es válida (producto/combo borrado o inactivo). */
export function linePrice(l, byId, combosById) {
  if (l.kind === 'combo') {
    const c = combosById?.[l.comboId];
    if (!live(c) || !comboPrice(c)) return null;
    if (!(c.main_products || []).includes(l.mainId) || !live(byId[l.mainId])) return null;
    if (comboOptions(c).length && !optionOf(c, l.optionId)) return null;
    return comboPrice(c);
  }
  const p = byId[l.productId];
  if (!live(p)) return null;
  if (l.halfId) {
    const b = byId[l.halfId];
    if (!live(b)) return null;
    return Math.max(priceOf(p, l.sizeId), priceOf(b, l.sizeId));
  }
  return sizesOf(p).length ? priceOf(p, l.sizeId) : Number(p.price) || 0;
}

const ES = { side: 'Incluye', size: (s) => s.label };

/**
 * Nombre y opciones legibles de una línea.
 * Por defecto en español (para el restaurante); `name` traduce un producto/combo y `L` las etiquetas.
 */
export function describeLine(l, byId, combosById, { name = (x) => x.name, L = ES } = {}) {
  if (l.kind === 'combo') {
    const c = combosById[l.comboId], main = byId[l.mainId], opt = optionOf(c, l.optionId);
    const s = sizeOf(main, l.sizeId);
    const options = [`${name(main)}${s ? ` · ${L.size(s)}` : ''}`];
    if (opt) options.push(`${L.side}: ${name(opt)}`);
    return { name: name(c), options };
  }
  const p = byId[l.productId];
  const s = sizesOf(p).length ? sizeOf(p, l.sizeId) : null;
  const options = s ? [L.size(s)] : [];
  if (l.halfId) {
    const b = byId[l.halfId];
    options.push(`½ ${name(p)} ½ ${name(b)}`);
    return { name: `${name(p)} / ${name(b)}`, options };
  }
  return { name: name(p), options };
}

/** Líneas válidas con su precio unitario resuelto. */
export function resolveLines(lines, byId, combosById, opts) {
  return (lines || [])
    .filter((l) => l && l.qty > 0)
    .map((line) => ({ line, price: linePrice(line, byId, combosById || {}) }))
    .filter((r) => r.price != null)
    .map((r) => ({ ...r, ...describeLine(r.line, byId, combosById || {}, opts) }));
}

/** Convierte el carrito antiguo { productId: qty } al formato de líneas. */
export function migrateCart(old) {
  return Object.entries(old || {})
    .filter(([, q]) => q > 0)
    .map(([productId, qty]) => ({ kind: 'product', productId, qty, key: lineKey({ kind: 'product', productId }) }));
}

/** Línea normalizada con su clave. */
export const makeLine = (l) => {
  const clean = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return { ...clean, key: lineKey(clean) };
};
