import { useEffect, useState } from 'react';

// Horario en que se reciben pedidos (hora de Colombia, UTC-5 sin horario de verano).
// Días: 0 = domingo … 6 = sábado. Cierre exclusivo: a las 22:30 ya no se aceptan pedidos.
export const ORDER_HOURS = { days: [1, 2, 3, 4, 5, 6], open: 15 * 60, close: 22 * 60 + 30, utcOffset: -5 };

/** ¿Se pueden hacer pedidos en este momento? */
export function isOrderTime(now = new Date(), h = ORDER_HOURS) {
  const local = new Date(now.getTime() + h.utcOffset * 3600e3);
  const mins = local.getUTCHours() * 60 + local.getUTCMinutes();
  return h.days.includes(local.getUTCDay()) && mins >= h.open && mins < h.close;
}

/** Igual que isOrderTime, pero se actualiza solo mientras la página está abierta. */
export function useOrderTime() {
  const [open, setOpen] = useState(() => isOrderTime());
  useEffect(() => {
    const tick = () => setOpen(isOrderTime());
    const id = setInterval(tick, 30e3);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return open;
}
