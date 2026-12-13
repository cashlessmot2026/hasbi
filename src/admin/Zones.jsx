import { useMemo, useState } from 'react';
import { money } from '../lib/format.js';
import { searchZones } from '../lib/zones.js';
import { save, remove } from './api.js';

const num = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0;

/** Pestaña Domicilios: zonas / puntos de referencia y el valor del domicilio de cada una. */
export default function Zones({ zones, flash, onChanged }) {
  const [q, setQ] = useState('');
  const [fresh, setFresh] = useState({ name: '', fee: '' });
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => searchZones(zones || [], q, 10000), [zones, q]);
  // Agrupadas por valor: así se ve de un vistazo cada tarifa
  const groups = useMemo(() => {
    const m = new Map();
    for (const z of list) { if (!m.has(z.fee)) m.set(z.fee, []); m.get(z.fee).push(z); }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [list]);

  if (!zones) {
    return (
      <section>
        <header className="ahead"><div><h1>Domicilios</h1></div></header>
        <p className="aerr">Falta activar los domicilios en la base de datos: ejecuta <b>supabase/v8-domicilios.sql</b> en el SQL Editor de Supabase y recarga.</p>
      </section>
    );
  }

  const add = async (e) => {
    e.preventDefault();
    if (!fresh.name.trim()) return flash('⚠️ Escribe el nombre de la zona');
    setBusy(true);
    try {
      await save('zones', { name: fresh.name.trim(), fee: num(fresh.fee), active: true, sort: zones.length + 1 });
      setFresh({ name: '', fee: fresh.fee });
      flash('Zona agregada ✓'); onChanged();
    } catch (x) { flash(`⚠️ ${x.message}`); } finally { setBusy(false); }
  };

  return (
    <section>
      <header className="ahead">
        <div>
          <h1>Domicilios</h1>
          <p>Zonas y puntos de referencia que el cliente elige al pedir a domicilio. El valor se suma automáticamente al total del pedido.
            Si un cliente se equivoca de zona, corrígela en <b>Pedidos › ✏️ Corregir</b>.</p>
        </div>
      </header>

      <form className="acard azone-add" onSubmit={add}>
        <input value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} placeholder="Nueva zona o punto de referencia (ej. Hotel Decameron)" />
        <input value={fresh.fee} onChange={(e) => setFresh({ ...fresh, fee: e.target.value })} placeholder="Valor (ej. 6000)" inputMode="numeric" />
        <button className="abtn primary" disabled={busy}>＋ Agregar zona</button>
      </form>

      <div className="afilters">
        <input placeholder={`Buscar entre ${zones.length} zonas…`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {groups.map(([fee, items]) => (
        <div key={fee} className="azgroup">
          <h3>{money(fee)} <small>{items.length} zona(s)</small></h3>
          <div className="alist">
            {items.map((z) => <ZoneRow key={`${z.id}-${z.name}-${z.fee}-${z.active}`} z={z} flash={flash} onChanged={onChanged} />)}
          </div>
        </div>
      ))}
      {!groups.length && <p className="aempty">{q ? 'No hay zonas con ese nombre.' : 'Aún no hay zonas. Agrega la primera.'}</p>}
    </section>
  );
}

function ZoneRow({ z, flash, onChanged }) {
  const [name, setName] = useState(z.name);
  const [fee, setFee] = useState(String(z.fee));
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const dirty = name.trim() !== z.name || num(fee) !== z.fee;

  const run = async (fn, msg) => {
    setBusy(true);
    try { await fn(); flash(msg); onChanged(); } catch (x) { flash(`⚠️ ${x.message}`); } finally { setBusy(false); }
  };
  const saveRow = (patch = {}) => run(() => save('zones', { ...z, name: name.trim(), fee: num(fee), ...patch }), 'Zona guardada ✓');

  return (
    <article className={`arow-item azone-row ${z.active ? '' : 'faded'}`}>
      <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Zona"
        onKeyDown={(e) => e.key === 'Enter' && dirty && saveRow()} />
      <label className="azone-fee"><span>$</span>
        <input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="numeric" aria-label="Valor del domicilio"
          onKeyDown={(e) => e.key === 'Enter' && dirty && saveRow()} />
      </label>
      {confirm ? (
        <div className="aactions confirm">
          <span>¿Eliminar?</span>
          <button className="abtn sm danger" disabled={busy} onClick={() => run(() => remove('zones', z.id), 'Zona eliminada')}>Sí</button>
          <button className="abtn sm ghost" onClick={() => setConfirm(false)}>No</button>
        </div>
      ) : (
        <div className="aactions">
          {dirty && <button className="abtn sm primary" disabled={busy} onClick={() => saveRow()}>Guardar</button>}
          <button className="abtn sm ghost" disabled={busy} onClick={() => saveRow({ active: !z.active })}
            title={z.active ? 'Ocultar (el cliente no la verá)' : 'Mostrar'}>{z.active ? '👁️' : '🚫'}</button>
          <button className="abtn sm ghost" onClick={() => setConfirm(true)} title="Eliminar">🗑️</button>
        </div>
      )}
    </article>
  );
}
