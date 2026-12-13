import { useEffect, useState } from 'react';
import { isOrderTime, todayCo, ORDER_HOURS } from '../lib/hours.js';
import { setEarlyOpen } from './api.js';

const hhmm = (m) => {
  const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0');
  return `${h > 12 ? h - 12 : h}:${mm} ${h >= 12 ? 'p. m.' : 'a. m.'}`;
};

/** Botón del panel: abrir los pedidos hoy antes de las 3:00 p. m. (o volver al horario normal). */
export default function EarlyOpen({ settings, flash, onChanged }) {
  const [, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(id); }, []);

  if (settings && !('early_open_on' in settings)) {
    return <div className="aearly"><small>Para abrir pedidos antes de hora ejecuta <b>supabase/v10-abrir-temprano.sql</b>.</small></div>;
  }
  const early = settings?.early_open_on === todayCo();
  const open = isOrderTime(new Date(), ORDER_HOURS, settings?.early_open_on);
  const normalOpen = isOrderTime(new Date(), ORDER_HOURS, null);

  const toggle = async (next) => {
    setBusy(true);
    try {
      const r = await setEarlyOpen(next);
      onChanged(r.early_open_on || null);
      flash(next ? '🔓 Pedidos abiertos: los clientes ya pueden pedir' : '🔒 Volvió el horario normal');
    } catch (e) { flash(`⚠️ ${e.message}`); } finally { setBusy(false); }
  };

  return (
    <div className={`aearly ${open ? 'is-open' : ''}`}>
      <div className="aearly__st"><i />{open ? 'Pedidos abiertos' : 'Pedidos cerrados'}</div>
      <small>
        {early && !normalOpen && open ? `Abiertos antes de hora · hasta las ${hhmm(ORDER_HOURS.close)}`
          : open ? `Horario normal · hasta las ${hhmm(ORDER_HOURS.close)}`
          : `Horario: lun–sáb ${hhmm(ORDER_HOURS.open)} – ${hhmm(ORDER_HOURS.close)}`}
      </small>
      {early && !normalOpen && open ? (
        <button className="abtn sm block" disabled={busy} onClick={() => toggle(false)}>🔒 Cerrar y volver al horario</button>
      ) : !open ? (
        <button className="abtn primary block" disabled={busy} onClick={() => toggle(true)}>🔓 Abrir pedidos ahora</button>
      ) : null}
    </div>
  );
}
