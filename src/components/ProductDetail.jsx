import { useEffect, useMemo, useRef, useState } from 'react';
import { money, imgUrl } from '../lib/format.js';
import { useGyro } from '../lib/motion.js';
import { sizeOf, priceOf, linePrice, addonPrice, addonSizeId, makeLine } from '../lib/pricing.js';
import { IconBack, IconStar, IconShare, IconPlus, IconMinus, IconExpand, IconCheck } from './Icons.jsx';
import Lightbox from './Lightbox.jsx';
import { useI18n } from '../i18n/index.jsx';

const live = (x) => x && x.active !== false;

export default function ProductDetail({ product: raw, byId, products, fav, onFav, onAddLines, onClose, pairings, onOpen }) {
  const { t, tp, tsize } = useI18n();
  const product = tp(raw);
  const sizes = (raw.sizes || []).filter((s) => Number(s.price) > 0);
  const [qty, setQty] = useState(1);
  const [img, setImg] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [sizeId, setSizeId] = useState(sizes[0]?.id);
  const [half, setHalf] = useState(false);
  const [halfId, setHalfId] = useState(null);
  const [addons, setAddons] = useState([]);
  const heroRef = useRef(null);
  const scrollRef = useRef(null);
  useGyro(heroRef);

  useEffect(() => {
    setQty(1); setImg(0); setSizeId((raw.sizes || []).find((s) => Number(s.price) > 0)?.id);
    setHalf(false); setHalfId(null); setAddons([]);
    scrollRef.current?.scrollTo(0, 0);
  }, [raw.id]);

  useEffect(() => {
    const el = scrollRef.current;
    const on = () => heroRef.current?.style.setProperty('--s', Math.min(el.scrollTop / 300, 1).toFixed(3));
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);

  // Otros sabores para mitad y mitad: misma categoría y que también lo permitan.
  const flavors = useMemo(() => !raw.half_half ? [] : products.filter((x) =>
    x.id !== raw.id && x.half_half && live(x) && x.categories.some((c) => raw.categories.includes(c))), [raw, products]);
  const addonList = (raw.addons || []).map((id) => byId[id]).filter(live);

  const line = { kind: 'product', productId: raw.id, sizeId: sizes.length ? sizeId : undefined, halfId: half ? halfId : undefined };
  const unit = linePrice(line, byId, {}) ?? priceOf(raw, sizeId);
  const addonsUnit = addons.reduce((s, id) => s + addonPrice(byId[id], sizeId), 0);
  const needHalf = half && !halfId;

  const share = async () => {
    const data = { title: `Hasbi · ${product.name}`, text: `${product.name} — ${money(unit)}`, url: location.href };
    try { if (navigator.share) await navigator.share(data); else await navigator.clipboard.writeText(`${data.text} ${data.url}`); } catch {}
  };

  const submit = (e) => {
    if (needHalf) return;
    const lines = [makeLine({ ...line, qty })];
    addons.forEach((id) => lines.push(makeLine({ kind: 'product', productId: id, sizeId: addonSizeId(byId[id], sizeId), qty })));
    const label = half && halfId ? `${product.name} / ${tp(byId[halfId]).name}` : product.name;
    onAddLines(lines, e.currentTarget, imgUrl(raw.images?.[0]), `${qty > 1 ? qty + ' × ' : ''}${label}`);
    onClose();
  };

  const [whole, cents] = money(unit).split(/(?=\.\d{3}$)/);
  const images = product.images || [];

  return (
    <div className="detail" role="dialog" aria-label={product.name}>
      <div className="detail__scroll" ref={scrollRef}>
        <header className="detail__bar">
          <button className="icon-btn" onClick={onClose} aria-label={t('back')}><IconBack /></button>
          <div className="detail__actions">
            <button className={`icon-btn ghost ${fav ? 'fav-on' : ''}`} onClick={() => onFav(raw.id)} aria-label={fav ? t('fav_remove') : t('fav_add')}><IconStar /></button>
            <button className="icon-btn ghost" onClick={share} aria-label={t('share')}><IconShare /></button>
          </div>
        </header>

        <div className="detail__hero" ref={heroRef}>
          <div className="detail__plate" onClick={() => images.length && setZoom(true)}>
            <img src={imgUrl(images[img])} alt={product.name} draggable="false" />
            {images.length > 0 && <span className="detail__expand"><IconExpand width={18} height={18} /></span>}
          </div>
          {images.length > 1 && (
            <div className="thumbs">
              {images.map((src, n) => (
                <button key={src} className={n === img ? 'on' : ''} onClick={() => setImg(n)}>
                  <img src={imgUrl(src)} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <section className="detail__info">
          <div className="detail__head">
            <h2>{product.name}</h2>
            <div className="big-price"><small>$</small>{whole.replace('$', '')}<sup>{cents || ''}</sup></div>
          </div>
          {product.tags?.length > 0 && (
            <div className="tags">{product.tags.map((g) => <span key={g}>{t(`tag_${g}`)}</span>)}</div>
          )}
          <p className="detail__desc">{product.description}</p>

          {sizes.length > 0 && (
            <>
              <h4 className="section-title sm">{t('size')}</h4>
              <div className="opt-row">
                {sizes.map((s) => (
                  <button key={s.id} type="button" className={`opt ${String(s.id) === String(sizeId) ? 'on' : ''}`} onClick={() => setSizeId(s.id)}>
                    <span>{tsize(s)}</span>
                    <b>{money(half && halfId ? Math.max(priceOf(raw, s.id), priceOf(byId[halfId], s.id)) : Number(s.price))}</b>
                  </button>
                ))}
              </div>
            </>
          )}

          {flavors.length > 0 && (
            <>
              <button type="button" className={`opt-toggle ${half ? 'on' : ''}`} onClick={() => { setHalf(!half); if (half) setHalfId(null); }} aria-pressed={half}>
                <i /> <span>🍕 {t('halfHalf')}</span>
              </button>
              {half && (
                <>
                  <p className="opt-note">{t('halfPick')} · {t('halfNote')}</p>
                  <div className="opt-list">
                    {flavors.map((f) => {
                      const tf = tp(f);
                      const on = halfId === f.id;
                      return (
                        <button key={f.id} type="button" className={`opt-item ${on ? 'on' : ''}`} onClick={() => setHalfId(f.id)}>
                          {f.images?.[0] ? <img src={imgUrl(f.images[0])} alt="" loading="lazy" /> : <span className="opt-item__ph">🍕</span>}
                          <span className="opt-item__name">½ {tf.name}</span>
                          <b>{money(priceOf(f, sizeOf(raw, sizeId)?.id))}</b>
                          {on && <IconCheck width={16} />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {addonList.length > 0 && (
            <>
              <h4 className="section-title sm">{t('addonsTitle')}</h4>
              <div className="upsell-grid">
                {addonList.map((a) => {
                  const ta = tp(a);
                  const on = addons.includes(a.id);
                  return (
                    <button key={a.id} type="button" className={`upsell ${on ? 'added' : ''}`}
                      onClick={() => setAddons(on ? addons.filter((x) => x !== a.id) : [...addons, a.id])}>
                      <img src={imgUrl(a.images?.[0])} alt="" loading="lazy" />
                      <span className="upsell__name">{ta.name}</span>
                      <span className="upsell__foot">
                        <b>+{money(addonPrice(a, sizeId))}</b>
                        <i>{on ? <IconCheck width={14} height={14} /> : <IconPlus width={14} height={14} />}</i>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {pairings.length > 0 && !addonList.length && (
            <>
              <h4 className="section-title sm">{t('pairsWith')}</h4>
              <div className="mini-row">
                {pairings.map(tp).map((p) => (
                  <button key={p.id} className="mini" onClick={() => onOpen(p)}>
                    <img src={imgUrl(p.images?.[0])} alt="" loading="lazy" />
                    <span>{p.name}</span>
                    <b>{money(p.price)}</b>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <footer className="detail__cta">
        <div className="stepper">
          <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="-"><IconMinus width={16} /></button>
          <span>{String(qty).padStart(2, '0')}</span>
          <button onClick={() => setQty((q) => q + 1)} aria-label="+"><IconPlus width={16} /></button>
        </div>
        <button className="btn-primary" disabled={needHalf} onClick={submit}>
          {needHalf ? t('halfPick') : `${t('add')} · ${money((unit + addonsUnit) * qty)}`}
        </button>
      </footer>

      {zoom && <Lightbox images={images} start={img} alt={product.name} onClose={() => setZoom(false)} />}
    </div>
  );
}
