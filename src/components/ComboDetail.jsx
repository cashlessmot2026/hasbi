import { useEffect, useState } from 'react';
import { money, imgUrl } from '../lib/format.js';
import { priceOf, minPrice, linePrice, makeLine, sidePrice } from '../lib/pricing.js';
import { IconBack, IconPlus, IconMinus, IconCheck } from './Icons.jsx';
import { useI18n } from '../i18n/index.jsx';

const live = (x) => x && x.active !== false;

/** Precio "desde" de un combo: principal más barato + valor extra + acompañante más barato. */
export const comboFrom = (combo, byId) => {
  const mains = (combo.main_products || []).map((id) => byId[id]).filter(live);
  const sides = (combo.sides || []).map((id) => byId[id]).filter(live);
  const side = sides.length ? Math.min(...sides.map(sidePrice)) : 0;
  return mains.length ? Math.min(...mains.map(minPrice)) + (Number(combo.extra_price) || 0) + side : 0;
};

/** El combo se muestra solo si tiene al menos un principal y un acompañante disponibles. */
export const comboAvailable = (combo, byId) => live(combo)
  && (combo.main_products || []).some((id) => live(byId[id]))
  && (combo.sides || []).some((id) => live(byId[id]));

export default function ComboDetail({ combo: raw, byId, onAddLines, onClose }) {
  const { t, tp, tsize } = useI18n();
  const combo = tp(raw);
  const mains = (raw.main_products || []).map((id) => byId[id]).filter(live);
  const sides = (raw.sides || []).map((id) => byId[id]).filter(live);
  const [mainId, setMainId] = useState(mains.length === 1 ? mains[0].id : null);
  const [sideId, setSideId] = useState(sides.length === 1 ? sides[0].id : null);
  const [sizeId, setSizeId] = useState();
  const [qty, setQty] = useState(1);

  useEffect(() => { setQty(1); }, [raw.id]);

  const main = mainId ? byId[mainId] : null;
  const sizes = (main?.sizes || []).filter((s) => Number(s.price) > 0);
  useEffect(() => { setSizeId(sizes[0]?.id); }, [mainId]); // eslint-disable-line react-hooks/exhaustive-deps

  const extra = Number(raw.extra_price) || 0;
  const ready = mainId && sideId;
  const line = { kind: 'combo', comboId: raw.id, mainId, sideId, sizeId: sizes.length ? sizeId : undefined };
  const unit = ready ? linePrice(line, byId, { [raw.id]: raw }) : comboFrom(raw, byId);

  const submit = (e) => {
    if (!ready) return;
    onAddLines([makeLine({ ...line, qty })], e.currentTarget, imgUrl(raw.image_url),
      `${qty > 1 ? qty + ' × ' : ''}${combo.name}`);
    onClose();
  };

  return (
    <div className="detail" role="dialog" aria-label={combo.name}>
      <div className="detail__scroll">
        <header className="detail__bar">
          <button className="icon-btn" onClick={onClose} aria-label={t('back')}><IconBack /></button>
        </header>
        <div className="detail__hero">
          <div className="detail__plate"><img src={imgUrl(raw.image_url)} alt={combo.name} draggable="false" /></div>
        </div>
        <section className="detail__info">
          <div className="detail__head">
            <h2>🎁 {combo.name}</h2>
            <div className="big-price">{!ready && <small className="from">{t('from')} </small>}<span dir="ltr">{money(unit)}</span></div>
          </div>
          {combo.description && <p className="detail__desc">{combo.description}</p>}

          <h4 className="section-title sm">1. {t('combo_main')}</h4>
          <div className="opt-list">
            {mains.map((m) => {
              const tm = tp(m);
              const on = mainId === m.id;
              return (
                <button key={m.id} type="button" className={`opt-item ${on ? 'on' : ''}`} onClick={() => setMainId(m.id)}>
                  {m.images?.[0] ? <img src={imgUrl(m.images[0])} alt="" loading="lazy" /> : <span className="opt-item__ph">🍽️</span>}
                  <span className="opt-item__name">{tm.name}</span>
                  <b>{money(minPrice(m) + extra)}</b>
                  {on && <IconCheck width={16} />}
                </button>
              );
            })}
          </div>

          {sizes.length > 0 && (
            <>
              <h4 className="section-title sm">{t('size')}</h4>
              <div className="opt-row">
                {sizes.map((s) => (
                  <button key={s.id} type="button" className={`opt ${String(s.id) === String(sizeId) ? 'on' : ''}`} onClick={() => setSizeId(s.id)}>
                    <span>{tsize(s)}</span><b>{money(priceOf(main, s.id) + extra)}</b>
                  </button>
                ))}
              </div>
            </>
          )}

          <h4 className="section-title sm">2. {t('combo_side')}</h4>
          <div className="opt-list">
            {sides.map((s) => {
              const ts = tp(s);
              const on = sideId === s.id;
              return (
                <button key={s.id} type="button" className={`opt-item ${on ? 'on' : ''}`} onClick={() => setSideId(s.id)}>
                  {s.images?.[0] ? <img src={imgUrl(s.images[0])} alt="" loading="lazy" /> : <span className="opt-item__ph">🍟</span>}
                  <span className="opt-item__name">{ts.name}</span>
                  {sidePrice(s) > 0 ? <b dir="ltr">+{money(sidePrice(s))}</b> : <b className="incl">{t('included')}</b>}
                  {on && <IconCheck width={16} />}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="detail__cta">
        <div className="stepper">
          <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="-"><IconMinus width={16} /></button>
          <span>{String(qty).padStart(2, '0')}</span>
          <button onClick={() => setQty((q) => q + 1)} aria-label="+"><IconPlus width={16} /></button>
        </div>
        <button className="btn-primary" disabled={!ready} onClick={submit}>
          {ready ? `${t('add')} · ${money(unit * qty)}` : t('combo_need')}
        </button>
      </footer>
    </div>
  );
}
