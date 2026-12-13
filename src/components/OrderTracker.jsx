import { useState } from 'react';
import { money } from '../lib/format.js';
import { renderTicket } from '../lib/ticket.js';
import { whatsappUrl } from '../lib/whatsapp.js';
import { stepsFor, stepIndex, statusKey, isFinal, trackUrl } from '../lib/orders.js';
import { useI18n } from '../i18n/index.jsx';
import { IconBack, IconDownload, IconShare, IconWhatsApp } from './Icons.jsx';

const EMOJI = { nuevo: '🧾', confirmado: '✅', preparando: '👨‍🍳', enviado_domicilio: '🛵', enviado_recoger: '🛍️', enviado_mesa: '🍽️', entregado: '🎉', rechazado: '😔', cancelado: '❌' };
const emojiOf = (status, type) => EMOJI[status === 'enviado' ? `enviado_${type}` : status] || '🧾';

/** Ticket digital del cliente con la barra de progreso del pedido. */
export default function OrderTracker({ order, sync, itemName, onBack, onNewOrder }) {
  const { t, lang } = useI18n();
  const [msg, setMsg] = useState('');
  const status = order.status || 'nuevo';
  const type = order.order_type || 'domicilio';
  const stopped = status === 'rechazado' || status === 'cancelado';
  const steps = stepsFor(type);
  const idx = stepIndex(status, type);
  const finished = isFinal(status, type) && !stopped; // entregado (o "sale a mesa" en mesa)
  const sKey = statusKey(status, type);
  const link = order.track_token ? trackUrl(order.order_code, order.track_token) : null;
  const time = (iso) => (iso ? new Date(iso).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' }) : '');
  const note = (m) => { setMsg(m); setTimeout(() => setMsg(''), 2200); };

  const download = async () => {
    try {
      const blob = await renderTicket(order);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `ticket-${order.order_code}.png`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch { note(t('ticketError')); }
  };
  const share = async () => {
    if (!link) return;
    if (navigator.share) { try { await navigator.share({ title: `${t('tr_title')} ${order.order_code}`, url: link }); return; } catch { return; } }
    try { await navigator.clipboard.writeText(link); note(t('tr_copied')); } catch { window.prompt(t('tr_share'), link); }
  };

  return (
    <section className="track">
      <div className="page-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={t('back')}><IconBack className="flip-rtl" /></button>
        <h1 className="page-title">{t('tr_title')}</h1>
      </div>

      <div className={`track__card ${stopped ? 'is-stopped' : ''} ${finished ? 'is-done' : ''}`}>
        <div className="track__top">
          <b dir="ltr">{order.order_code}</b>
          <span className="muted">{order.date_label}</span>
        </div>

        <div className="track__status" aria-live="polite">
          <span className="track__emoji" key={status}>{emojiOf(status, type)}</span>
          <div>
            <h2>{t(sKey)}</h2>
            <p>{t(sKey.replace(/^st_/, 'sd_'))}</p>
            {stopped && order.status_note && <p className="track__reason">{t('tr_reason', { r: order.status_note })}</p>}
          </div>
        </div>

        {!stopped && (
          <ol className="track__steps" style={{ '--p': Math.max(0, idx) / (steps.length - 1), '--n': steps.length }}>
            {steps.map((s, i) => (
              <li key={s} className={i < idx || finished ? 'done' : i === idx ? 'now' : ''}>
                <i>{i < idx || finished ? '✓' : i + 1}</i>
                <span>{t(statusKey(s, type))}</span>
              </li>
            ))}
          </ol>
        )}

        {!isFinal(status, type) && order.track_token && (
          <p className={`track__live ${sync?.offline ? 'off' : ''}`}>
            <i />{sync?.offline ? t('tr_offline') : `${t('tr_live')}${sync?.at ? ` · ${t('tr_updated', { t: time(sync.at) })}` : ''}`}
          </p>
        )}
        {!isFinal(status, type) && <p className="track__keep">{t('tr_keep')}</p>}
      </div>

      <div className="track__card">
        <h3>{t('tr_details')}</h3>
        <ul className="track__items">
          {(order.items || []).map((it, n) => (
            <li key={n}>
              <span>{it.qty}×</span>
              <div>
                <b>{it.kind === 'combo' && '🎁 '}{itemName(it)}</b>
                {it.options?.length > 0 && <small>{it.options.join(' · ')}</small>}
              </div>
              <em dir="ltr">{money(it.subtotal)}</em>
            </li>
          ))}
        </ul>
        {order.delivery_fee > 0 && (
          <dl className="sum track__sum">
            <div><dt>{t('subtotal')}</dt><dd dir="ltr">{money(order.total - order.delivery_fee)}</dd></div>
            <div><dt>{t('deliveryFee')}{order.delivery_zone ? ` · ${order.delivery_zone}` : ''}</dt><dd dir="ltr">{money(order.delivery_fee)}</dd></div>
          </dl>
        )}
        <div className="track__total"><span>{t('total')}</span><strong dir="ltr">{money(order.total)}</strong></div>
        <dl className="track__info">
          <div><dt>{t('tr_delivery')}</dt><dd>{t(`type_${type}`)}{order.delivery_zone ? ` · ${order.delivery_zone}` : ''}{order.address ? ` · ${order.address}` : ''}</dd></div>
          {order.payment_method && (
            <div><dt>{t('payment').replace(/\s*\*$/, '')}</dt>
              <dd>{t(`pay_${order.payment_method}`)}{order.cash_with ? ` · ${t('change', { n: money(Math.max(0, order.cash_with - order.total)) })}` : ''}</dd></div>
          )}
          {order.notes && <div><dt>{t('notes')}</dt><dd>{order.notes}</dd></div>}
        </dl>
      </div>

      <div className="track__btns">
        <button className="btn-soft" onClick={download}><IconDownload width={18} /> {t('tk_download')}</button>
        {link && <button className="btn-soft" onClick={share}><IconShare width={18} /> {t('tr_share')}</button>}
        <a className="btn-soft wa" href={whatsappUrl(`Hola, tengo una consulta sobre mi pedido ${order.order_code}`)} target="_blank" rel="noopener noreferrer">
          <IconWhatsApp width={18} /> {t('tr_contact')}
        </a>
      </div>
      {isFinal(status, type) && <button className="btn-primary block" onClick={onNewOrder}>{t('tr_newOrder')}</button>}
      {msg && <div className="toast" role="status">{msg}</div>}
    </section>
  );
}
