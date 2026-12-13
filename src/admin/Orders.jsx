import { useState } from 'react';
import { money } from '../lib/format.js';
import { buildCustomerMessage, buildDeliveryChangeMessage, waPhone, whatsappUrl } from '../lib/whatsapp.js';
import { trackUrl, isFinal } from '../lib/orders.js';
import { searchZones } from '../lib/zones.js';
import { setOrderStatus, setOrderDelivery } from './api.js';

const PAY = { efectivo: 'Efectivo', nequi: 'Nequi', daviplata: 'Daviplata', transferencia: 'Transferencia', tarjeta: 'Tarjeta' };
const TYPE = { domicilio: '🛵 Domicilio', recoger: '🏃 Recoger', mesa: '🍽️ Mesa' };
const sentLabel = (type) => (type === 'recoger' ? 'Listo para recoger' : type === 'mesa' ? 'Sale a mesa' : 'En camino');
export const statusLabel = (s, type) => ({
  nuevo: 'Nuevo', confirmado: 'Aceptado', preparando: 'Preparando', enviado: sentLabel(type),
  entregado: 'Entregado', rechazado: 'Rechazado', cancelado: 'Cancelado',
}[s] || s);
// Siguiente paso del flujo normal (después de aceptar). En mesa son solo 3 estados: Recibido → Preparando → Sale a mesa.
const NEXT = { confirmado: 'preparando', preparando: 'enviado', enviado: 'entregado' };
const MESA_NEXT = { confirmado: 'preparando', preparando: 'enviado' };
const ALL = ['nuevo', 'confirmado', 'preparando', 'enviado', 'entregado', 'rechazado', 'cancelado'];
const MESA_ALL = ['nuevo', 'preparando', 'enviado', 'rechazado', 'cancelado'];
const NEXT_ICON = { preparando: '👨‍🍳', enviado: '🛵', entregado: '✔️' };
const nextIcon = (s, type) => (s === 'enviado' && type === 'mesa' ? '🍽️' : NEXT_ICON[s]);
const REASONS = ['No tenemos stock de algún producto', 'La dirección está fuera de nuestra zona de domicilio', 'Estamos cerrados o sin capacidad en este momento'];

const time = (iso) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export default function Orders({ orders, zones = [], onRefresh, onChanged, flash, alerts, onAlerts }) {
  const [filter, setFilter] = useState('activos');
  const list = orders.filter((o) => filter === 'todos' || !isFinal(o.status, o.order_type));
  const pending = orders.filter((o) => o.status === 'nuevo').length;
  return (
    <section>
      <header className="ahead">
        <div>
          <h1>Pedidos</h1>
          <p>Se actualiza solo cada 15 segundos. Deja esta pestaña abierta para escuchar los pedidos nuevos.</p>
        </div>
        <div className="arow">
          {!alerts && <button className="abtn" onClick={onAlerts}>🔔 Activar avisos</button>}
          <button className="abtn" onClick={onRefresh}>↻ Actualizar</button>
        </div>
      </header>
      <div className="achips aorders__filter">
        <button className={filter === 'activos' ? 'on' : ''} onClick={() => setFilter('activos')}>En curso{pending > 0 && ` · ${pending} nuevo(s)`}</button>
        <button className={filter === 'todos' ? 'on' : ''} onClick={() => setFilter('todos')}>Todos ({orders.length})</button>
      </div>
      <div className="aorders">
        {list.map((o) => <OrderCard key={o.id} o={o} zones={zones} onChanged={onChanged} flash={flash} />)}
        {!list.length && <p className="aempty">{filter === 'activos' ? 'No hay pedidos en curso.' : 'Aún no hay pedidos.'}</p>}
      </div>
    </section>
  );
}

function OrderCard({ o, zones, onChanged, flash }) {
  const [busy, setBusy] = useState(false);
  const [editingFee, setEditingFee] = useState(false);
  const [feeNotice, setFeeNotice] = useState(false); // tras corregir el domicilio: botón para avisar al cliente
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const status = o.status || 'nuevo';
  const link = o.track_token ? trackUrl(o.order_code, o.track_token) : null;
  const phone = waPhone(o.customer_phone);
  const mesa = o.order_type === 'mesa';
  const next = (mesa ? MESA_NEXT : NEXT)[status];

  const change = async (next, note = null) => {
    setBusy(true);
    try {
      await setOrderStatus(o.id, next, note);
      onChanged({ ...o, status: next, status_note: note, status_at: new Date().toISOString() });
      flash(`${o.order_code}: ${statusLabel(next, o.order_type)}`);
      setRejecting(false);
    } catch (e) { flash(`⚠️ ${e.message}`); } finally { setBusy(false); }
  };

  return (
    <article className={`aorder st-${status}`}>
      <header>
        <div className="arow">
          <b>{o.order_code}</b>
          <em className={`astatus st-${status}`}>{statusLabel(status, o.order_type)}</em>
        </div>
        <span>{time(o.created_at)}</span>
      </header>
      <p><b>{o.customer_name}</b> · {o.customer_phone || '—'} · {TYPE[o.order_type] || o.order_type}{o.payment_method && ` · ${PAY[o.payment_method] || o.payment_method}`}{o.language && o.language !== 'es' && ` · 🌐 ${o.language}`}</p>
      {o.order_type === 'domicilio' && (
        <p className="azone">📍 {o.delivery_zone || <i>Sin zona</i>} · Domicilio <b>{money(o.delivery_fee || 0)}</b>
          {!editingFee && <button className="abtn sm ghost" onClick={() => setEditingFee(true)}>✏️ Corregir</button>}</p>
      )}
      {editingFee && (
        <DeliveryEditor o={o} zones={zones} onCancel={() => setEditingFee(false)}
          onSaved={(next) => { onChanged(next); setEditingFee(false); setFeeNotice(true); flash(`${o.order_code}: domicilio actualizado · total ${money(next.total)}`); }} />
      )}
      {feeNotice && phone && (
        <div className="afeenote">
          <span>El total cambió a <b>{money(o.total)}</b>. Avísale al cliente:</span>
          <a className="abtn sm awa" href={whatsappUrl(buildDeliveryChangeMessage(o, link), phone)} target="_blank" rel="noopener noreferrer"
            onClick={() => setFeeNotice(false)}>💬 Notificar cambio por WhatsApp</a>
          <button className="abtn sm ghost" onClick={() => setFeeNotice(false)}>Cerrar</button>
        </div>
      )}
      {o.address && <p className="amuted">{o.order_type === 'mesa' ? '🪑 ' : '🏠 '}{o.address}</p>}
      {o.cash_with && <p className={`amuted ${o.cash_with < o.total ? 'awarn' : ''}`}>💵 Paga con {money(o.cash_with)} · {o.cash_with < o.total
        ? `faltan ${money(o.total - o.cash_with)} (cambió el domicilio)` : `vuelto ${money(o.cash_with - o.total)}`}</p>}
      <ul className="aitems">
        {(o.items || []).map((i, n) => (
          <li key={n}>{i.qty}× {i.kind === 'combo' && '🎁 '}{i.name}{i.options?.length > 0 && <small> — {i.options.join(' · ')}</small>}</li>
        ))}
      </ul>
      {o.notes && <p className="amuted">📝 {o.notes}</p>}
      {o.status_note && <p className="anote">Motivo: {o.status_note}</p>}

      {status === 'nuevo' && !rejecting && (
        <div className="arow astatus-actions">
          {/* En mesa no hay paso "Aceptado": aceptar = empezar a preparar */}
          <button className="abtn primary" disabled={busy} onClick={() => change(mesa ? 'preparando' : 'confirmado')}>{mesa ? '👨‍🍳 Aceptar y preparar' : '✅ Aceptar'}</button>
          <button className="abtn danger" disabled={busy} onClick={() => setRejecting(true)}>✖ Rechazar</button>
        </div>
      )}
      {rejecting && (
        <div className="areject">
          <b>¿Por qué no puedes aceptar el pedido? El cliente verá este motivo.</b>
          <div className="achips">
            {REASONS.map((r) => <button key={r} className={reason === r ? 'on' : ''} onClick={() => setReason(r)}>{r}</button>)}
          </div>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Escribe el motivo (ej. no hay pollo hoy)" />
          <div className="arow end">
            <button className="abtn ghost" onClick={() => setRejecting(false)}>Volver</button>
            <button className="abtn danger" disabled={busy || !reason.trim()} onClick={() => change('rechazado', reason.trim())}>Rechazar pedido</button>
          </div>
        </div>
      )}
      {next && (
        <div className="arow astatus-actions">
          <button className="abtn primary" disabled={busy} onClick={() => change(next)}>
            {nextIcon(next, o.order_type)} Marcar: {statusLabel(next, o.order_type)}
          </button>
        </div>
      )}

      <footer>
        <b className="aprice">{money(o.total)}{o.delivery_fee > 0 && <small> (incluye domicilio {money(o.delivery_fee)})</small>}</b>
        <div className="arow">
          {phone && (
            <a className="abtn sm awa" href={whatsappUrl(buildCustomerMessage(o, link), phone)} target="_blank" rel="noopener noreferrer"
              title="Abre WhatsApp con el mensaje listo para el cliente">💬 Avisar al cliente</a>
          )}
          {o.maps_url && <a className="abtn sm" href={o.maps_url} target="_blank" rel="noopener noreferrer">📍 Mapa</a>}
          {link && <a className="abtn sm" href={link} target="_blank" rel="noopener noreferrer">🎟️ Ticket digital</a>}
          {!link && o.ticket_url && <a className="abtn sm" href={o.ticket_url} target="_blank" rel="noopener noreferrer">🎟️ Ticket</a>}
          <select className="asel-status" value={status} disabled={busy} aria-label="Cambiar estado"
            onChange={(e) => (e.target.value === 'rechazado' ? setRejecting(true) : change(e.target.value))}>
            {(mesa && !['confirmado', 'entregado'].includes(status) ? MESA_ALL : ALL).map((s) => (
              <option key={s} value={s}>{statusLabel(s, o.order_type)}</option>
            ))}
          </select>
        </div>
      </footer>
    </article>
  );
}

/** Corrige la zona y el valor del domicilio (el cliente pudo elegir mal su zona). */
function DeliveryEditor({ o, zones, onCancel, onSaved }) {
  const [q, setQ] = useState('');
  const [zone, setZone] = useState(o.delivery_zone || '');
  const [fee, setFee] = useState(String(o.delivery_fee || 0));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const list = searchZones(zones, q, 40);
  const feeNum = Number(String(fee).replace(/\D/g, '')) || 0;
  const newTotal = o.total - (o.delivery_fee || 0) + feeNum;

  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const r = await setOrderDelivery(o.id, zone.trim(), feeNum);
      onSaved(r.order || { ...o, delivery_zone: zone.trim() || null, delivery_fee: feeNum, total: newTotal });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="afeeedit">
      <b>Corregir domicilio</b>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar zona o punto de referencia…" autoFocus />
      {q && (
        <div className="achips afeeedit__list">
          {list.map((z) => (
            <button key={z.id} className={zone === z.name ? 'on' : ''} onClick={() => { setZone(z.name); setFee(String(z.fee)); setQ(''); }}>
              {z.name} · {money(z.fee)}
            </button>
          ))}
          {!list.length && <small className="amuted">No hay zonas con ese nombre. Escribe la zona y el valor a mano abajo.</small>}
        </div>
      )}
      <div className="afeeedit__row">
        <label><small>Zona</small><input value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Zona" /></label>
        <label><small>Valor del domicilio</small><input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="numeric" /></label>
      </div>
      <p className="amuted">Productos {money(o.total - (o.delivery_fee || 0))} + domicilio {money(feeNum)} = <b>nuevo total {money(newTotal)}</b></p>
      {err && <p className="aerr">{err}</p>}
      <div className="arow end">
        <button className="abtn ghost" onClick={onCancel}>Cancelar</button>
        <button className="abtn primary" disabled={busy || (zone.trim() === (o.delivery_zone || '') && feeNum === (o.delivery_fee || 0))} onClick={submit}>
          {busy ? 'Guardando…' : 'Guardar cambio'}
        </button>
      </div>
    </div>
  );
}
