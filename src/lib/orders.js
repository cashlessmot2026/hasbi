// Seguimiento del pedido: estados, enlace secreto y consulta al servidor.

/** Estados finales: ya no cambian, se deja de consultar. En mesa, "sale a mesa" (enviado) es el último paso. */
export const FINAL = ['entregado', 'rechazado', 'cancelado'];
export const isFinal = (status, type) => FINAL.includes(status) || (type === 'mesa' && status === 'enviado');

/** Pasos de la barra de progreso. Domicilio y recoger: 5 pasos. En mesa: Recibido → Preparando → Sale a mesa. */
export const STEPS = ['nuevo', 'confirmado', 'preparando', 'enviado', 'entregado'];
export const MESA_STEPS = ['nuevo', 'preparando', 'enviado'];
export const stepsFor = (type) => (type === 'mesa' ? MESA_STEPS : STEPS);
export function stepIndex(status, type) {
  if (type === 'mesa') {
    if (status === 'confirmado') return 0;  // por si el admin lo marcó como aceptado
    if (status === 'entregado') return 2;
  }
  return stepsFor(type).indexOf(status);
}
/** Clave de traducción del estado; "enviado" depende de domicilio / recoger / mesa. */
export const statusKey = (status, type) => (status === 'enviado' ? `st_enviado_${type || 'domicilio'}` : `st_${status || 'nuevo'}`);

/** Pedidos de seguimiento activos: con token, sin estado final y de las últimas 24 h. */
export const isActive = (o) => !!o?.track_token && !isFinal(o.status, o.order_type)
  && Date.now() - new Date(o.created_at || 0).getTime() < 24 * 3600e3;

/** Token secreto del pedido (128 bits): con código + token se consulta el pedido. */
export function newToken() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** Enlace al ticket digital. Va en la raíz (?pedido=…) para que GitHub Pages responda 200. */
export const trackUrl = (code, token, base = `${window.location.origin}${import.meta.env.BASE_URL}`) =>
  `${base}?pedido=${encodeURIComponent(code)}&k=${encodeURIComponent(token)}`;

/** Lee ?pedido=…&k=… de la URL actual (enlace abierto desde WhatsApp). */
export function trackFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const code = p.get('pedido'), token = p.get('k');
  return code && token ? { code, token } : null;
}

/** Consulta el estado del pedido. Devuelve null si no existe o el token no coincide. */
export async function fetchOrder(supabase, code, token) {
  const { data, error } = await supabase.rpc('order_track', { code, token });
  if (error) throw error;
  return data || null;
}
