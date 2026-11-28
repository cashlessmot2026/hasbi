import { money, imgUrl } from '../lib/format.js';
import { useI18n } from '../i18n/index.jsx';
import { IconPlus, IconMinus, IconTrash, IconCart } from './Icons.jsx';

/** Paso 1: revisar los productos del pedido. `lines`: [{ line, price, name, options, img }] ya traducidas. */
export default function CartView({ lines, total, count, setQty, remove, onContinue, onBrowse, orderOpen = true }) {
  const { t } = useI18n();

  if (!lines.length) {
    return (
      <div className="empty">
        <div className="empty__icon"><IconCart width={40} height={40} /></div>
        <h2>{t('emptyTitle')}</h2>
        <p>{t('emptyText')}</p>
        <button className="btn-primary" onClick={onBrowse}>{t('seeMenu')}</button>
      </div>
    );
  }

  return (
    <div className="cart">
      <h1 className="page-title">{t('yourOrder')}</h1>
      <ul className="cart__list">
        {lines.map(({ line, price, name, options, img }) => (
          <li key={line.key} className="cart-line">
            {img ? <img src={imgUrl(img)} alt="" /> : <span className="cart-line__ph">{line.kind === 'combo' ? '🎁' : '🍽️'}</span>}
            <div className="cart-line__info">
              <h3>{line.kind === 'combo' && '🎁 '}{name}</h3>
              {options.length > 0 && <span className="cart-line__opts">{options.join(' · ')}</span>}
              <span className="muted">{money(price)} {t('each')}</span>
              <b className="price">{money(price * line.qty)}</b>
            </div>
            <div className="cart-line__ctrl">
              <button type="button" className="icon-btn sm ghost" onClick={() => remove(line.key)} aria-label={t('remove')}><IconTrash width={16} /></button>
              <div className="stepper sm">
                <button type="button" onClick={() => setQty(line.key, line.qty - 1)} aria-label="-"><IconMinus width={14} /></button>
                <span>{line.qty}</span>
                <button type="button" onClick={() => setQty(line.key, line.qty + 1)} aria-label="+"><IconPlus width={14} /></button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {!orderOpen && <p className="closed-note" role="status">🕒 {t('closed')}</p>}
      <div className="cart__total">
        <div>
          <span className="muted">{t('total')} · {t('items', { n: count })}</span>
          <strong>{money(total)}</strong>
        </div>
        <button type="button" className={`btn-primary lg ${orderOpen ? '' : 'is-closed'}`} onClick={onContinue} disabled={!orderOpen}>{orderOpen ? t('continue') : t('closed_btn')}</button>
      </div>
    </div>
  );
}
