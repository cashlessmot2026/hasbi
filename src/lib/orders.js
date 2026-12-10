// Seguimiento del pedido: estados, enlace secreto y consulta al servidor.

/** Estados finales: ya no cambian, se deja de consultar. */
export const FINAL = ['entregado', 'rechazado', 'cancelado'];
export const isFinal = (status) => FINAL.includes(status);

/** Pasos de la barra de progreso (el 4.º cambia de nombre según el tipo de entrega). */
export const STEPS = ['nuevo', 'confirmado', 'preparando', 'enviado', 'entregado'];
export const stepIndex = (status) => STEPS.indexOf(status);
/** Clave de traducción del estado; "enviado" depende de domicilio / recoger / mesa. */
export const statusKey = (status, type) => (status === 'enviado' ? `st_enviado_${type || 'domicilio'}` : `st_${status || 'nuevo'}`);

/** Pedidos de seguimiento activos: con token, sin estado final y de las últimas 24 h. */
export const isActive = (o) => !!o?.track_token && !isFinal(o.status)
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
