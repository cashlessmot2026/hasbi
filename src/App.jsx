import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadMenu, uploadTicket, saveOrder } from './lib/supabase.js';
import { CATEGORIES, PRODUCTS } from './data/menu.js';
import { money, imgUrl, orderCode, dateLabel } from './lib/format.js';
import { renderTicket } from './lib/ticket.js';
import { buildMessage, whatsappUrl } from './lib/whatsapp.js';
import { useMotion } from './lib/motion.js';
import { useI18n, LANGS } from './i18n/index.jsx';
import ProductCard from './components/ProductCard.jsx';
import ProductDetail from './components/ProductDetail.jsx';
import CartView from './components/CartView.jsx';
import CheckoutView from './components/CheckoutView.jsx';
import UpsellSheet from './components/UpsellSheet.jsx';
import TicketModal from './components/TicketModal.jsx';
import ComboDetail, { comboFrom, comboAvailable } from './components/ComboDetail.jsx';
import { useOrderTime, isOrderTime } from './lib/hours.js';
import { resolveLines, migrateCart, makeLine, addonPrice, addonSizeId, sizeOf } from './lib/pricing.js';
import {
  IconHome, IconCart, IconReceipt, IconStar, IconSearch, IconClose, IconInstall, IconWhatsApp, IconGlobe, IconCheck,
} from './components/Icons.jsx';
import { BUSINESS } from './config.js';

// ---------- estado persistente ----------
function useStored(key, initial) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  return [v, setV];
}

// Carrito v1 ({ productId: qty }) → v2 (lista de líneas con opciones). Se migra una sola vez.
function legacyCart() {
  try {
    const old = JSON.parse(localStorage.getItem('hasbi.cart') || 'null');
    localStorage.removeItem('hasbi.cart');
    if (old && !Array.isArray(old) && typeof old === 'object') return migrateCart(old);
  } catch {}
  return [];
}
const INITIAL_CART = legacyCart();
const live = (x) => x && x.active !== false;

const EMPTY_CUSTOMER ={ name: '', phone: '', type: 'domicilio', address: '', notes: '', payment: '', cashWith: '' };
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;

export default function App() {
  const { t, tp, tc, tsize, lang, setLang, meta } = useI18n();
  const [menu, setMenu] = useState({ categories: CATEGORIES, products: PRODUCTS, source: 'local', banners: [], locations: [], combos: [] });
  const [view, setView] = useState('home'); // home | cart | checkout | orders | favs
  const [cat, setCat] = useState('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [comboDetail, setComboDetail] = useState(null);
  const [cart, setCart] = useStored('hasbi.cart.v2', INITIAL_CART); // [{ key, kind, productId|comboId, …, qty }]
  const [favs, setFavs] = useStored('hasbi.favs', []);
  const [history, setHistory] = useStored('hasbi.orders', []);
  const [storedCustomer, setCustomer] = useStored('hasbi.customer', EMPTY_CUSTOMER);
  const customer = { ...EMPTY_CUSTOMER, ...storedCustomer };
  const [location, setLocation] = useState(null);                // GPS: no se guarda entre sesiones
  const [upsell, setUpsell] = useState(false);
  const [upsellAdded, setUpsellAdded] = useState(0);
  const [langOpen, setLangOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [toast, setToast] = useState(null);
  const [installEvt, setInstallEvt] = useState(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const cartBtn = useRef(null);

  useEffect(() => {
    loadMenu().then((m) => {
      // Datos del negocio editables desde /admin (WhatsApp que recibe pedidos, nombre, eslogan)
      if (m.settings) Object.assign(BUSINESS, {
        name: m.settings.business_name || BUSINESS.name,
        tagline: m.settings.tagline || BUSINESS.tagline,
        whatsapp: m.settings.whatsapp || BUSINESS.whatsapp,
        whatsappLabel: m.settings.phone_label || BUSINESS.whatsappLabel,
        hours: m.settings.hours, instagram: m.settings.instagram,
      });
      setMenu(m);
    });
  }, []);

  useEffect(() => {
    const on = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', on);
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !isStandalone();
    let dismissed = false; try { dismissed = !!localStorage.getItem('hasbi.iosHint'); } catch {}
    if (ios && !dismissed) setTimeout(() => setShowIosHint(true), 2500);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);
  useEffect(() => {
    document.body.style.overflow = detail || comboDetail || upsell || result || langOpen ? 'hidden' : '';
  }, [detail, comboDetail, upsell, result, langOpen]);

  const byId = useMemo(() => Object.fromEntries(menu.products.map((p) => [p.id, p])), [menu.products]);
  const combosById = useMemo(() => Object.fromEntries((menu.combos || []).map((c) => [c.id, c])), [menu.combos]);
  const combos = useMemo(() => (menu.combos || []).filter((c) => comboAvailable(c, byId)), [menu.combos, byId]);
  const orderOpen = useOrderTime();
  const cartLines = Array.isArray(cart) ? cart : [];
  // Para mostrar al cliente (traducido) y para el restaurante (español).
  const lines = useMemo(() => resolveLines(cartLines, byId, combosById, { name: (x) => tp(x).name, L: { side: t('side'), size: tsize } })
    .map((r) => ({ ...r, img: r.line.kind === 'combo' ? combosById[r.line.comboId]?.image_url : byId[r.line.productId]?.images?.[0] })),
  [cartLines, byId, combosById, tp, t, tsize]);
  const total = lines.reduce((s, l) => s + l.price * l.line.qty, 0);
  const count = lines.reduce((s, l) => s + l.line.qty, 0);
  const qtyOf = (productId) => cartLines.reduce((s, l) => s + (l.kind === 'product' && l.productId === productId ? l.qty : 0), 0);
  const comboQty = (comboId) => cartLines.reduce((s, l) => s + (l.kind === 'combo' && l.comboId === comboId ? l.qty : 0), 0);

  const flash = (msg) => { setToast(msg); clearTimeout(flash.t); flash.t = setTimeout(() => setToast(null), 1800); };

  const flyToCart = (from, src) => {
    const to = cartBtn.current; if (!from || !to || !src) return;
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const el = document.createElement('img');
    el.src = src; el.className = 'fly';
    el.style.left = `${a.left + a.width / 2 - 22}px`; el.style.top = `${a.top + a.height / 2 - 22}px`;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top - (a.top + a.height / 2)}px) scale(.3)`;
      el.style.opacity = '0.4';
    });
    setTimeout(() => { el.remove(); to.classList.remove('bump'); void to.offsetWidth; to.classList.add('bump'); }, 650);
  };

  /** Suma líneas al carrito; las que tienen la misma configuración se acumulan. */
  const addLines = useCallback((newLines, fromEl, img, label) => {
    setCart((c) => {
      const next = (Array.isArray(c) ? c : []).map((l) => ({ ...l }));
      for (const nl of newLines) {
        const hit = next.find((l) => l.key === nl.key);
        if (hit) hit.qty += nl.qty; else next.push(nl);
      }
      return next;
    });
    flyToCart(fromEl, img);
    if (label) flash(t('added', { name: label }));
  }, [setCart, t]);
  /** Producto simple (sin opciones) desde una tarjeta o sugerencia. */
  const add = useCallback((p, fromEl, qty = 1, sizeId) => {
    addLines([makeLine({ kind: 'product', productId: p.id, sizeId, qty })], fromEl, imgUrl(p.images?.[0]),
      `${qty > 1 ? qty + ' × ' : ''}${tp(p).name}`);
  }, [addLines, tp]);
  const setQty = (key, q) => setCart((c) => (Array.isArray(c) ? c : [])
    .map((l) => (l.key === key ? { ...l, qty: q } : l)).filter((l) => l.qty > 0));
  const toggleFav = (id) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  // ---------- catálogo ----------
  const q = query.trim().toLowerCase();
  const filtered = menu.products.filter((p) => {
    if (!p.categories?.length) return false; // sin categoría = solo se usa dentro de combos
    if (cat !== 'all' && cat !== 'combos' && !p.categories.includes(cat)) return false;
    if (!q) return true;
    const tr = tp(p);
    return `${p.name} ${p.description} ${tr.name} ${tr.description}`.toLowerCase().includes(q);
  });
  const featured = menu.products.filter((p) => p.featured);
  const upsellPool = menu.products.filter((p) => p.upsell && live(p));
  // Sugerencias: primero los adicionales de lo que ya está en el carrito (con el tamaño de esa pizza), luego los "sugeridos".
  const suggestions = useMemo(() => {
    const out = [], seen = new Set();
    const push = (p, sizeId) => {
      if (!live(p) || seen.has(p.id)) return;
      seen.add(p.id);
      const sz = sizeId ?? sizeOf(p)?.id;
      out.push({ product: p, sizeId: sz, price: addonPrice(p, sz) });
    };
    for (const l of cartLines) {
      if (l.kind !== 'product') continue;
      for (const id of byId[l.productId]?.addons || []) push(byId[id], addonSizeId(byId[id], l.sizeId));
    }
    upsellPool.filter((p) => !qtyOf(p.id)).forEach((p) => push(p));
    upsellPool.forEach((p) => push(p));
    return out.slice(0, 6);
  }, [cartLines, byId, upsellPool]); // eslint-disable-line react-hooks/exhaustive-deps
  const pairingsFor = (p) => upsellPool.filter((x) => x.id !== p.id).slice(0, 5);

  // ---------- flujo: carrito → sugerencias → datos de entrega → WhatsApp ----------
  const openUpsell = () => { if (!isOrderTime()) return flash(t('closed_short')); setUpsellAdded(0); setUpsell(true); };
  const upsellAdd = (s, el) => { add(s.product, el, 1, s.sizeId); setUpsellAdded((n) => n + 1); };
  const goCheckout = () => { setUpsell(false); setView('checkout'); };

  const finalize = async (loc) => {
    if (!isOrderTime()) return flash(t('closed_short')); // por si el horario terminó con el formulario abierto
    setBusy(true);
    // Se abre la pestaña dentro del gesto del usuario para evitar el bloqueo de ventanas emergentes.
    const win = isStandalone() ? null : window.open('', '_blank');
    if (win) win.document.write('<p style="font:16px system-ui;padding:24px">WhatsApp…</p>');

    const delivery = customer.type === 'domicilio';
    const cash = customer.payment === 'efectivo' ? Number(String(customer.cashWith).replace(/\D/g, '')) || null : null;
    const order = {
      order_code: orderCode(),
      date_label: dateLabel(),
      customer_name: customer.name.trim(),
      customer_phone: customer.phone.trim(),
      order_type: customer.type,
      address: customer.type === 'recoger' ? null : customer.address.trim() || null,
      latitude: delivery && loc ? loc.lat : null,
      longitude: delivery && loc ? loc.lng : null,
      location_accuracy: delivery && loc ? loc.acc : null,
      maps_url: delivery && loc ? `https://maps.google.com/?q=${loc.lat},${loc.lng}` : null,
      payment_method: customer.payment,
      cash_with: cash && cash >= total ? cash : null,
      notes: customer.notes.trim() || null,
      language: lang,
      // Los productos se envían en español: el pedido lo lee el restaurante.
      items: resolveLines(cartLines, byId, combosById).map(({ line, price, name, options }) => {
        const { key, qty, ...config } = line;
        return {
          id: line.kind === 'combo' ? line.comboId : line.productId, name, price, qty, subtotal: price * qty,
          kind: line.kind, options, config,
        };
      }),
      total,
      ticket_url: null,
    };
    try {
      const blob = await renderTicket(order);
      try { order.ticket_url = await uploadTicket(blob, order.order_code); } catch (e) { console.warn('[Hasbi] ticket no subido:', e?.message); }
      const waUrl = whatsappUrl(buildMessage({ ...order, language_label: meta.sub || meta.label }));
      const { date_label, ...row } = order;
      saveOrder(row).catch((e) => console.warn('[Hasbi] pedido no guardado:', e?.message));

      if (win) win.location.href = waUrl; else window.location.href = waUrl;

      setHistory((h) => [{ ...order, waUrl, created_at: new Date().toISOString() }, ...h].slice(0, 30));
      setCart([]);
      setCustomer((c) => ({ ...c, notes: '', cashWith: '' }));
      setResult({ blob, waUrl, order });
      setView('orders');
    } catch (e) {
      win?.close();
      flash(t('ticketError'));
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  const install = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice.catch(() => {});
    setInstallEvt(null);
  };

  const catName = (id) => tc(menu.categories.find((c) => c.id === id));

  return (
    <div className="app">
      <main className="screen">
        {view === 'home' && (
          <>
            <header className="topbar">
              {searchOpen ? (
                <div className="search">
                  <IconSearch width={18} />
                  <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchPh')} />
                  <button className="icon-btn sm ghost" onClick={() => { setQuery(''); setSearchOpen(false); }} aria-label={t('close')}><IconClose width={18} /></button>
                </div>
              ) : (
                <>
                  <div className="topbar__left">
                    <button className="icon-btn" onClick={() => setSearchOpen(true)} aria-label={t('searchPh')}><IconSearch /></button>
                    <button className="lang-btn" onClick={() => setLangOpen(true)} aria-label={t('language')}>
                      <IconGlobe width={18} /> <span>{meta.flag}</span> <b>{lang.split('-')[0].toUpperCase()}</b>
                    </button>
                  </div>
                  <div className="hello">
                    {installEvt ? (
                      <button className="install" onClick={install}><IconInstall width={18} /> {t('install')}</button>
                    ) : <span>{t('hello')}</span>}
                    <div className="logo-badge">H</div>
                  </div>
                </>
              )}
            </header>

            {!q && (
              <>
                <div className="brand">
                  <h1>{BUSINESS.name}</h1>
                  <p>{lang === 'es' ? BUSINESS.tagline : t('tagline')}</p>
                </div>
                {menu.banners?.length
                  ? <Banners items={menu.banners} canOpen={(b) => !!(combosById[b.combo_id] || byId[b.product_id])}
                      onOpen={(b) => (combosById[b.combo_id] ? setComboDetail(combosById[b.combo_id]) : byId[b.product_id] && setDetail(byId[b.product_id]))} />
                  : <Hero items={featured} onOpen={setDetail} />}
              </>
            )}

            <h2 className="section-title">{t('categories')}</h2>
            <nav className="chips" aria-label={t('categories')}>
              <button className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>{t('all')}</button>
              {combos.length > 0 && (
                <button className={cat === 'combos' ? 'on' : ''} onClick={() => setCat('combos')}><span>🎁</span> {t('combos')}</button>
              )}
              {menu.categories.map((c) => (
                <button key={c.id} className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>
                  <span>{c.emoji}</span> {tc(c)}
                </button>
              ))}
            </nav>

            {cat === 'all' && !q && (
              <>
                <h2 className="section-title">{t('popular')}</h2>
                <div className="hscroll">
                  {featured.map((p) => (
                    <ProductCard key={p.id} variant="h" product={p} onOpen={setDetail} onAdd={add}
                      fav={favs.includes(p.id)} onFav={toggleFav} inCart={qtyOf(p.id)} />
                  ))}
                </div>
              </>
            )}

            {(cat === 'all' || cat === 'combos') && !q && combos.length > 0 && (
              <section className="cat-section">
                <h2 className="section-title"><span>🎁 {t('combos')}</span></h2>
                <div className="grid">
                  {combos.map((c) => (
                    <ProductCard key={c.id} product={{ ...c, images: c.image_url ? [c.image_url] : [] }} combo={{ from: comboFrom(c, byId) }}
                      onOpen={() => setComboDetail(c)} inCart={comboQty(c.id)} />
                  ))}
                </div>
              </section>
            )}

            {cat === 'combos' && !q ? null : cat === 'all' && !q ? (
              menu.categories.map((c) => {
                const list = menu.products.filter((p) => p.categories.includes(c.id));
                if (!list.length) return null;
                return (
                  <section key={c.id} className="cat-section">
                    <h2 className="section-title">
                      <span>{c.emoji} {tc(c)}</span>
                      <button className="see-more" onClick={() => { setCat(c.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t('seeAll')}</button>
                    </h2>
                    <div className="grid">
                      {list.map((p) => (
                        <ProductCard key={p.id} product={p} onOpen={setDetail} onAdd={add}
                          fav={favs.includes(p.id)} onFav={toggleFav} inCart={qtyOf(p.id)} />
                      ))}
                    </div>
                  </section>
                );
              })
            ) : (
              <section className="cat-section">
                <h2 className="section-title">{q ? t('results', { n: filtered.length }) : catName(cat)}</h2>
                {filtered.length ? (
                  <div className="grid">
                    {filtered.map((p) => (
                      <ProductCard key={p.id} product={p} onOpen={setDetail} onAdd={add}
                        fav={favs.includes(p.id)} onFav={toggleFav} inCart={qtyOf(p.id)} />
                    ))}
                  </div>
                ) : <p className="muted pad">{t('noResults', { q: query })}</p>}
              </section>
            )}

            {menu.locations?.length > 0 && !q && (
              <section className="cat-section">
                <h2 className="section-title">📍 {t('ourLocations')}</h2>
                <div className="locs">
                  {menu.locations.map((l) => {
                    const dest = l.latitude != null ? `${l.latitude},${l.longitude}` : encodeURIComponent([l.address, l.city].filter(Boolean).join(', '));
                    return (
                      <article key={l.id} className="loc">
                        <b>{l.name}</b>
                        {(l.address || l.city) && <span>{[l.address, l.city].filter(Boolean).join(', ')}</span>}
                        {l.hours && <span className="muted">🕒 {l.hours}</span>}
                        <div className="loc__btns">
                          <a className="btn-soft sm" href={`https://www.google.com/maps/dir/?api=1&destination=${dest}`} target="_blank" rel="noopener noreferrer">🧭 {t('directions')}</a>
                          {l.phone && <a className="btn-soft sm" href={`tel:${l.phone.replace(/[^\d+]/g, '')}`} dir="ltr">📞 {t('call')}</a>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            <footer className="foot">
              <a href={`https://api.whatsapp.com/send?phone=${BUSINESS.whatsapp}`} target="_blank" rel="noopener noreferrer" dir="ltr"><IconWhatsApp width={18} /> {BUSINESS.whatsappLabel}</a>
              <span>{t('pricesNote')}</span>
            </footer>
          </>
        )}

        {view === 'cart' && (
          <CartView lines={lines} total={total} count={count} setQty={setQty} remove={(id) => setQty(id, 0)}
            onContinue={openUpsell} onBrowse={() => setView('home')} orderOpen={orderOpen} />
        )}

        {view === 'checkout' && (lines.length ? (
          <CheckoutView total={total} count={count} customer={customer} setCustomer={setCustomer}
            location={location} setLocation={setLocation} onBack={() => setView('cart')} onSubmit={finalize} busy={busy} orderOpen={orderOpen} />
        ) : (
          <CartView lines={lines} total={0} count={0} onBrowse={() => setView('home')} />
        ))}

        {view === 'favs' && (
          <section>
            <h1 className="page-title">{t('fav_title')}</h1>
            {favs.filter((id) => byId[id]).length ? (
              <div className="grid">
                {favs.filter((id) => byId[id]).map((id) => (
                  <ProductCard key={id} product={byId[id]} onOpen={setDetail} onAdd={add} fav onFav={toggleFav} inCart={qtyOf(id)} />
                ))}
              </div>
            ) : (
              <div className="empty"><div className="empty__icon"><IconStar width={40} height={40} /></div>
                <h2>{t('fav_emptyTitle')}</h2><p>{t('fav_emptyText')}</p>
                <button className="btn-primary" onClick={() => setView('home')}>{t('explore')}</button></div>
            )}
          </section>
        )}

        {view === 'orders' && (
          <section>
            <h1 className="page-title">{t('ord_title')}</h1>
            {history.length ? (
              <ul className="orders">
                {history.map((o) => (
                  <li key={o.order_code} className="order">
                    <div className="order__head"><b dir="ltr">{o.order_code}</b><span className="muted">{o.date_label}</span></div>
                    <p className="muted">{o.items.map((i) => `${i.qty}× ${!i.kind && byId[i.id] ? tp(byId[i.id]).name : i.name}`).join(' · ')}</p>
                    <div className="order__foot">
                      <strong className="price">{money(o.total)}</strong>
                      <div className="order__btns">
                        <button className="btn-soft sm" onClick={() => {
                          // Pedidos nuevos guardan su configuración; los antiguos se repiten como producto simple.
                          const next = o.items.map((i) => makeLine(i.config ? { ...i.config, qty: i.qty } : { kind: 'product', productId: i.id, qty: i.qty }));
                          setCart(resolveLines(next, byId, combosById).map((r) => r.line)); setView('cart');
                        }}>{t('repeat')}</button>
                        <a className="btn-soft sm wa" href={o.waUrl} target="_blank" rel="noopener noreferrer"><IconWhatsApp width={16} /> {t('resend')}</a>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty"><div className="empty__icon"><IconReceipt width={40} height={40} /></div>
                <h2>{t('ord_emptyTitle')}</h2><p>{t('ord_emptyText')}</p>
                <button className="btn-primary" onClick={() => setView('home')}>{t('makeOrder')}</button></div>
            )}
          </section>
        )}
      </main>

      {count > 0 && view !== 'cart' && view !== 'checkout' && (
        <button className="cart-bar" onClick={() => setView('cart')}>
          <span className="cart-bar__count">{count}</span>
          <span>{t('viewOrder')}</span>
          <b>{money(total)}</b>
        </button>
      )}

      <nav className="tabbar" aria-label="Menu">
        <button className={view === 'home' ? 'on' : ''} onClick={() => setView('home')} aria-label={t('nav_home')}><IconHome /></button>
        <button ref={cartBtn} className={view === 'cart' || view === 'checkout' ? 'on' : ''} onClick={() => setView('cart')} aria-label={t('nav_cart')}>
          <IconCart />{count > 0 && <i className="badge">{count}</i>}
        </button>
        <button className={view === 'orders' ? 'on' : ''} onClick={() => setView('orders')} aria-label={t('nav_orders')}><IconReceipt /></button>
        <button className={view === 'favs' ? 'on' : ''} onClick={() => setView('favs')} aria-label={t('nav_favs')}><IconStar /></button>
      </nav>

      {showIosHint && (
        <div className="ios-hint" onClick={() => { setShowIosHint(false); try { localStorage.setItem('hasbi.iosHint', '1'); } catch {} }}>
          {t('iosHint')} <span>✕</span>
        </div>
      )}

      {detail && (
        <ProductDetail product={detail} byId={byId} products={menu.products} fav={favs.includes(detail.id)} onFav={toggleFav} onAddLines={addLines}
          onClose={() => setDetail(null)} pairings={pairingsFor(detail)} onOpen={(p) => setDetail(byId[p.id] || p)} />
      )}
      {comboDetail && (
        <ComboDetail combo={comboDetail} byId={byId} onAddLines={addLines} onClose={() => setComboDetail(null)} />
      )}
      {upsell && (
        <UpsellSheet suggestions={suggestions} cartQty={qtyOf} added={upsellAdded}
          onAdd={upsellAdd} onContinue={goCheckout} onClose={() => setUpsell(false)} />
      )}
      {langOpen && (
        <div className="sheet-backdrop" onClick={() => setLangOpen(false)}>
          <div className="sheet" role="dialog" aria-label={t('language')} onClick={(e) => e.stopPropagation()}>
            <span className="sheet__grip" />
            <h2><IconGlobe width={20} /> {t('language')}</h2>
            <ul className="lang-list">
              {LANGS.map((l) => (
                <li key={l.code}>
                  <button className={l.code === lang ? 'on' : ''} onClick={() => { setLang(l.code); setLangOpen(false); }} lang={l.code} dir={l.rtl ? 'rtl' : 'ltr'}>
                    <span className="flag">{l.flag}</span>
                    <span className="lang-name">{l.label}{l.sub && <small>{l.sub}</small>}</span>
                    {l.code === lang && <IconCheck width={18} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {result && <TicketModal result={result} onClose={() => setResult(null)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

// ---------- Banners configurables desde /admin ----------
function Banners({ items, onOpen, canOpen }) {
  const [i, setI] = useState(0);
  const ref = useMotion({ max: 4 });
  const touch = useRef(null);
  useEffect(() => {
    if (items.length < 2) return;
    const id = setInterval(() => setI((v) => (v + 1) % items.length), 5000);
    return () => clearInterval(id);
  }, [items.length]);
  const b = items[i % items.length];
  return (
    <div ref={ref} className={`banner motion ${canOpen(b) ? 'clickable' : ''}`}
      onClick={() => canOpen(b) && onOpen(b)}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
        if (Math.abs(dx) > 50 && items.length > 1) setI((v) => (v + (dx < 0 ? 1 : -1) + items.length) % items.length);
      }}>
      <img key={b.id} src={imgUrl(b.image_url)} alt={b.title || ''} />
      {(b.title || b.subtitle) && (
        <div className="banner__txt" key={`t${b.id}`}>
          {b.title && <h2>{b.title}</h2>}
          {b.subtitle && <p>{b.subtitle}</p>}
        </div>
      )}
      {items.length > 1 && (
        <div className="hero__dots" onClick={(e) => e.stopPropagation()}>
          {items.map((x, n) => <i key={x.id} className={n === i ? 'on' : ''} onClick={() => setI(n)} />)}
        </div>
      )}
    </div>
  );
}

// ---------- Hero con producto destacado rotativo ----------
function Hero({ items, onOpen }) {
  const { t, tp } = useI18n();
  const [i, setI] = useState(0);
  const ref = useMotion({ max: 5 });
  useEffect(() => {
    if (items.length < 2) return;
    const id = setInterval(() => setI((v) => (v + 1) % items.length), 4500);
    return () => clearInterval(id);
  }, [items.length]);
  const raw = items[i];
  if (!raw) return null;
  const p = tp(raw);
  const [whole, cents] = money(p.price).split(/(?=\.\d{3}$)/);
  return (
    <div ref={ref} className="hero motion" onClick={() => onOpen(raw)}>
      <div className="hero__img" key={p.id}><img src={imgUrl(p.images[0])} alt={p.name} /></div>
      <div className="hero__txt" key={`t${p.id}`}>
        <h2>{p.name}</h2>
        <p>{p.description}</p>
        <div className="hero__price"><small>{t('from')}</small><b dir="ltr">{whole}<sup>{cents}</sup></b></div>
      </div>
      <div className="hero__dots">{items.map((x, n) => <i key={x.id} className={n === i ? 'on' : ''} />)}</div>
    </div>
  );
}
