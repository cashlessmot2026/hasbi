const cop = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

export const money = (n) => `$${cop.format(n)}`;

// Imagen de respaldo para productos sin foto (evita el ícono de imagen rota).
const NO_IMG = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2d2f4b"/><stop offset="1" stop-color="#25273f"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><text x="200" y="230" font-size="120" text-anchor="middle">🍽️</text></svg>'
)}`;

export const imgUrl = (src) =>
  !src ? NO_IMG :/^https?:\/\//.test(src) ? src : `${import.meta.env.BASE_URL}images/${src.replace(/^\/?(images\/)?/, '')}`;

export function orderCode() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `H${ymd}-${rnd}`;
}

export const dateLabel = (d = new Date()) =>
  d.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
