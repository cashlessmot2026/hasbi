// Zonas de domicilio: búsqueda por barrio o punto de referencia y valor del domicilio.

/** Minúsculas y sin tildes, para buscar "union" y encontrar "La Unión". */
export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Zonas que coinciden con lo escrito. Cada palabra debe aparecer en el nombre.
 * Primero las que empiezan por el texto buscado; luego por valor y nombre.
 */
export function searchZones(zones, query, limit = 60) {
  const q = fold(query);
  const words = q.split(' ').filter(Boolean);
  const list = (zones || []).filter((z) => {
    const name = fold(z.name);
    return words.every((w) => name.includes(w));
  });
  const starts = (z) => (q && fold(z.name).startsWith(q) ? 0 : 1);
  return list
    .sort((a, b) => starts(a) - starts(b) || a.fee - b.fee || fold(a.name).localeCompare(fold(b.name)))
    .slice(0, limit);
}

/** Valor del domicilio del pedido: solo aplica a domicilio y con una zona elegida. */
export const deliveryFee = (type, zone) => (type === 'domicilio' && zone ? Number(zone.fee) || 0 : 0);
