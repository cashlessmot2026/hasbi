import { useEffect, useState } from 'react';

// Horario en que se reciben pedidos (hora de Colombia, UTC-5 sin horario de verano).
// Días: 0 = domingo … 6 = sábado. Cierre exclusivo: a las 22:30 ya no se aceptan pedidos.
export const ORDER_HOURS = { days: [1, 2, 3, 4, 5, 6], open: 15 * 60, close: 22 * 60 + 30, utcOffset: -5 };

// Apertura anticipada: el admin puede abrir los pedidos "hoy" antes de la hora (settings.early_open_on).
export const EARLY = { date: null };

const local = (now, h) => new Date(now.getTime() + h.utcOffset * 3600e3);
/** Fecha de hoy en Colombia, 'AAAA-MM-DD' (como la guarda la base de datos). */
export const todayCo = (now = new Date(), h = ORDER_HOURS) => local(now, h).toISOString().slice(0, 10);

/** ¿Se pueden hacer pedidos en este momento? */
export function isOrderTime(now = new Date(), h = ORDER_HOURS, earlyDate = EARLY.date) {
  const l = local(now, h);
  const mins = l.getUTCHours() * 60 + l.getUTCMinutes();
  if (mins >= h.close) return false;
  if (earlyDate && earlyDate === todayCo(now, h)) return true; // abierto antes de la hora, solo hoy
  return h.days.includes(l.getUTCDay()) && mins >= h.open;
}

/**
 * Igual que isOrderTime, pero se actualiza solo mientras la página está abierta.
 * `refresh` (opcional) vuelve a leer la apertura anticipada mientras está cerrado,
 * para que el cliente vea abrirse los pedidos sin recargar.
 */
export function useOrderTime(refresh) {
  const [open, setOpen] = useState(() => isOrderTime());
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (!isOrderTime() && refresh && document.visibilityState === 'visible') {
        try { EARLY.date = (await refresh()) ?? null; } catch {}
      }
      if (alive) setOpen(isOrderTime());
    };
    tick();
    const id = setInterval(tick, 30e3);
    document.addEventListener('visibilitychange', tick);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [refresh]);
  return open;
}
