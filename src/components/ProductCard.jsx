import { useMotion } from '../lib/motion.js';
import { money, imgUrl } from '../lib/format.js';
import { hasOptions, minPrice } from '../lib/pricing.js';
import { useI18n } from '../i18n/index.jsx';
import { IconPlus, IconStar } from './Icons.jsx';

/**
 * Tarjeta del menú. Si el producto tiene opciones (tamaños, mitad y mitad, adicionales) o es un combo,
 * el botón + abre el detalle en vez de agregar directo.
 * Para combos: `combo` con { price } (precio fijo) y sin favoritos.
 */
export default function ProductCard({ product, onOpen, onAdd, fav, onFav, inCart, variant = 'grid', combo }) {
  const ref = useMotion();
  const { t, tp } = useI18n();
  const p = tp(product);
  const sized = (product.sizes || []).some((s) => Number(s.price) > 0);
  const openFirst = !!combo || hasOptions(product);
  const price = combo ? combo.price : sized ? minPrice(product) : p.price;
  const tag = combo ? `🎁 ${t('combo')}` : p.tags?.[0] && t(`tag_${p.tags[0]}`);
  return (
    <article ref={ref} className={`card card--${variant} motion`} onClick={() => onOpen(product)}>
      <div className="card__media">
        <img src={imgUrl(p.images?.[0])} alt={p.name} loading="lazy" draggable="false" />
        <span className="card__shine" />
        {!combo && (
          <button
            className={`card__fav ${fav ? 'on' : ''}`}
            aria-label={fav ? t('fav_remove') : t('fav_add')}
            onClick={(e) => { e.stopPropagation(); onFav(p.id); }}
          >
            <IconStar width={16} height={16} />
          </button>
        )}
        {tag && <span className="card__tag">{tag}</span>}
      </div>
      <div className="card__body">
        <h3 className="card__title">{p.name}</h3>
        <p className="card__desc">{p.description}</p>
        <div className="card__foot">
          <span className="price">{!combo && sized && <small className="from">{t('from')} </small>}{money(price)}</span>
          <button
            className={`btn-add ${inCart ? 'is-in' : ''}`}
            aria-label={`${openFirst ? t('choose') : t('add')} ${p.name}`}
            onClick={(e) => { e.stopPropagation(); openFirst ? onOpen(product) : onAdd(product, e.currentTarget); }}
          >
            {inCart ? <b>{inCart}</b> : <IconPlus width={18} height={18} />}
          </button>
        </div>
      </div>
    </article>
  );
}
