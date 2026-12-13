import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, loadMenu, uploadTicket, saveOrder, fetchEarlyOpen } from './lib/supabase.js';
import { CATEGORIES, PRODUCTS } from './data/menu.js';
import { money, imgUrl, orderCode, dateLabel } from './lib/format.js';
import { renderTicket } from './lib/ticket.js';
import { newToken, fetchOrder, trackFromUrl, isActive, statusKey } from './lib/orders.js';
import { useMotion } from './lib/motion.js';
import { useI18n, LANGS } from './i18n/index.jsx';
import ProductCard from './components/ProductCard.jsx';
import ProductDetail from './components/ProductDetail.jsx';
import CartView from './components/CartView.jsx';
import CheckoutView from './components/CheckoutView.jsx';
import UpsellSheet from './components/UpsellSheet.jsx';
import OrderTracker from './components/OrderTracker.jsx';
import ComboDetail, { comboFrom, comboAvailable } from './components/ComboDetail.jsx';
import { useOrderTime, isOrderTime } from './lib/hours.js';
import { deliveryFee } from './lib/zones.js';
import { resolveLines, migrateCart, makeLine, addonPrice, addonSizeId, sizeOf } from './lib/pricing.js';
import {
  IconHome, IconCart, IconReceipt, IconStar, IconSearch, IconClose, IconInstall, IconWhatsApp, IconGlobe, IconCheck,
} from './components/Icons.jsx';
import { BUSINESS } from './config.js';
import SocialLinks from './components/SocialLinks.jsx';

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

const EMPTY_CUSTOMER = { name: '', phone: '', type: 'domicilio', address: '', zoneId: '', notes: '', payment: '', cashWith: '' };
const TYPES = ['domicilio', 'recoger']; // el pedido en mesa ya no existe
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;

export default function App() {
  const { t, tp, tc, tsize, lang, setLang, meta } = useI18n();
  const [menu, setMenu] = useState({ categories: CATEGORIES, products: PRODUCTS, source: 'local', banners: [], locations: [], combos: [], zones: [] });
  const [view, setView] = useState('home'); // home | cart | checkout | orders | favs | track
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
  if (!TYPES.includes(customer.type)) { customer.type = 'domicilio'; customer.address = ''; } // tenían guardado "En mesa" (y el n.º de mesa)
  const [location, setLocation] = useState(null);                // GPS: no se guarda entre sesiones
  const [upsell, setUpsell] = useState(false);
  const [upsellAdded, setUpsellAdded] = useState(0);
  const [langOpen, setLangOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trackCode, setTrackCode] = useState(null);             // pedido abierto en el ticket digital
  const [sync, setSync] = useState({ at: 0, offline: false });    // última consulta del estado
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
    document.body.style.overflow = detail || comboDetail || upsell || langOpen ? 'hidden' : '';
  }, [detail, comboDetail, upsell, langOpen]);

  const byId = useMemo(() => Object.fromEntries(menu.products.map((p) => [p.id, p])), [menu.products]);
  const combosById = useMemo(() => Object.fromEntries((menu.combos || []).map((c) => [c.id, c])), [menu.combos]);
  const combos = useMemo(() => (menu.combos || []).filter((c) => comboAvailable(c, byId)), [menu.combos, byId]);
  const orderOpen = useOrderTime(fetchEarlyOpen); // incluye la apertura anticipada desde /admin
  const cartLines = Array.isArray(cart) ? cart : [];
  // Para mostrar al cliente (traducido) y para el restaurante (español).
  const lines = useMemo(() => resolveLines(cartLines, byId, combosById, { name: (x) => tp(x).name, L: { side: t('side'), size: tsize } })
    .map((r) => ({ ...r, img: r.line.kind === 'combo' ? combosById[r.line.comboId]?.image_url : byId[r.line.productId]?.images?.[0] })),
  [cartLines, byId, combosById, tp, t, tsize]);
  const total = lines.reduce((s, l) => s + l.price * l.line.qty, 0); // solo productos
  // Domicilio: el valor de la zona elegida se suma al total a pagar.
  const zone = customer.type === 'domicilio' ? (menu.zones || []).find((z) => z.id === customer.zoneId) || null : null;
  const fee = deliveryFee(customer.type, zone);
  const grandTotal = total + fee;
  const count = lines.reduce((s, l) => s + l.line.qty, 0);
  const qtyOf = (productId) => cartLines.reduce((s, l) => s + (l.kind === 'product' && l.productId === productId ? l.qty : 0), 0);
  const comboQty = (comboId) => cartLines.reduce((s, l) => s + (l.kind === 'combo' && l.comboId === comboId ? l.qty : 0), 0);

  const flash = (msg) => { setToast(msg); clearTimeout(flash.t); flash.t = setTimeout(() => setToast(null), 1800); };

  // ---------- seguimiento del pedido (ticket digital) ----------
  // El pedido queda en localStorage (hasbi.orders) con su token: aunque el cliente cierre la app,
  // al volver se consulta el estado. Mientras la app está abierta se consulta cada 10 s.
  const historyRef = useRef(history);
  historyRef.current = history;
  const openTrack = (code) => { setTrackCode(code); setView('track'); };
  const syncOrders = useCallback(async (extra) => {
    const list = historyRef.current.filter((o) => o.track_token && (isActive(o) || o.order_code === extra));
    if (!list.length) return;
    try {
      const res = await Promise.all(list.map((o) => fetchOrder(supabase, o.order_code, o.track_token)));
      const changed = new Map();
      list.forEach((o, i) => {
        const r = res[i];
        if (r && (r.status !== o.status || r.status_note !== o.status_note || r.total !== o.total
          || (r.delivery_fee ?? 0) !== (o.delivery_fee ?? 0) || (r.delivery_zone ?? null) !== (o.delivery_zone ?? null))) changed.set(o.order_code, r);
      });
      if (changed.size) {
        setHistory((h) => h.map((o) => {
          const r = changed.get(o.order_code);
          return r ? { ...o, status: r.status, status_note: r.status_note, status_at: r.status_at,
            total: r.total, delivery_fee: r.delivery_fee ?? 0, delivery_zone: r.delivery_zone ?? null } : o;
        }));
        const [code, r] = [...changed][0];
        const o = list.find((x) => x.order_code === code);
        const feeChanged = r.total !== o.total || (r.delivery_fee ?? 0) !== (o.delivery_fee ?? 0);
        if (o.status && r.status !== o.status) { flash(`${code}: ${t(statusKey(r.status, o.order_type))}`); navigator.vibrate?.(200); }
        else if (feeChanged) { flash(t('tr_feeChanged', { code })); navigator.vibrate?.(200); }
      }
      setSync({ at: Date.now(), offline: false });
    } catch {
      setSync((s) => ({ ...s, offline: true }));
    }
  }, [setHistory, t]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') syncOrders(trackCode); };
    tick();
    const id = setInterval(tick, 10000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('online', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); window.removeEventListener('online', tick); };
  }, [syncOrders, trackCode]);
  // Enlaces viejos del QR de las mesas (?mesa=1): ya no hay pedido en mesa, solo se limpia la URL.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (!p.has('mesa')) return;
    p.delete('mesa');
    window.history.replaceState(null, '', window.location.pathname + (p.toString() ? `?${p}` : ''));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Al abrir: enlace del ticket (?pedido=…&k=…) o el último pedido activo.
  useEffect(() => {
    const link = trackFromUrl();
    if (!link) {
      const active = historyRef.current.find(isActive);
      if (active) openTrack(active.order_code);
      return;
    }
    window.history.replaceState(null, '', window.location.pathname); // el pedido ya queda guardado en el celular
    fetchOrder(supabase, link.code, link.token).then((r) => {
      if (!r) return flash(t('tr_notFound'));
      const entry = { ...r, track_token: link.token, date_label: dateLabel(new Date(r.created_at)) };
      setHistory((h) => [entry, ...h.filter((o) => o.order_code !== r.order_code)].slice(0, 30));
      openTrack(r.order_code);
    }).catch(() => flash(t('tr_offline')));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  // ---------- flujo: carrito → sugerencias → datos de entrega → ticket digital ----------
  const openUpsell = () => { if (!isOrderTime()) return flash(t('closed_short')); setUpsellAdded(0); setUpsell(true); };
  const upsellAdd = (s, el) => { add(s.product, el, 1, s.sizeId); setUpsellAdded((n) => n + 1); };
  const goCheckout = () => { setUpsell(false); setView('checkout'); };

  const finalize = async (loc) => {
    if (!isOrderTime()) return flash(t('closed_short')); // por si el horario terminó con el formulario abierto
    setBusy(true);
    const delivery = customer.type === 'domicilio';
    const cash = customer.payment === 'efectivo' ? Number(String(customer.cashWith).replace(/\D/g, '')) || null : null;
    const pay = total + (delivery ? fee : 0);
    const order = {
      order_code: orderCode(),
      track_token: newToken(),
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
      cash_with: cash && cash >= pay ? cash : null,
      notes: customer.notes.trim() || null,
      language: lang,
      // Los productos se guardan en español: el pedido lo lee el restaurante.
      items: resolveLines(cartLines, byId, combosById).map(({ line, price, name, options }) => {
        const { key, qty, ...config } = line;
        return {
          id: line.kind === 'combo' ? line.comboId : line.productId, name, price, qty, subtotal: price * qty,
          kind: line.kind, options, config,
        };
      }),
      // Las columnas de domicilio existen desde la migración v8 (que es la que crea las zonas):
      // sin zonas cargadas no se envían, para no romper el pedido si la migración aún no se ejecutó.
      ...((menu.zones || []).length ? { delivery_zone: delivery && zone ? zone.name : null, delivery_fee: delivery ? fee : 0 } : {}),
      total: pay, // productos + domicilio
      ticket_url: null,
    };
    try {
      // La imagen del ticket es un extra para el restaurante: si falla, el pedido sigue.
      try { order.ticket_url = await uploadTicket(await renderTicket(order), order.order_code); }
      catch (e) { console.warn('[Hasbi] ticket no subido:', e?.message); }
      const { date_label, ...row } = order;
      await saveOrder(row); // el pedido ahora llega al restaurante solo por aquí: debe guardarse sí o sí
    } catch (e) {
      console.error('[Hasbi] pedido no guardado:', e);
      flash(t('sendError'));
      setBusy(false);
      return;
    }
    setHistory((h) => [{ ...order, status: 'nuevo', created_at: new Date().toISOString() }, ...h].slice(0, 30));
    setCart([]);
    setCustomer((c) => ({ ...c, notes: '', cashWith: '' }));
    setSync({ at: Date.now(), offline: false });
    openTrack(order.order_code);
    setBusy(false);
  };

  const install = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice.catch(() => {});
    setInstallEvt(null);
  };

  const catName = (id) => tc(menu.categories.find((c) => c.id === id));
  const itemName = (i) => (!i.kind && byId[i.id] ? tp(byId[i.id]).name : i.name); // los pedidos con opciones guardan el nombre completo
  const trackOrder = history.find((o) => o.order_code === trackCode);
  const activeOrder = history.find(isActive);

  return (
    <div className="app">
      <main className="screen">
        {activeOrder && view !== 'track' && view !== 'checkout' && (
          <button className={`live-pill st-${activeOrder.status || 'nuevo'}`} onClick={() => openTrack(activeOrder.order_code)}>
            <i />
            <span>{t('tr_active', { code: activeOrder.order_code })}</span>
            <b>{t(statusKey(activeOrder.status || 'nuevo', activeOrder.order_type))} ›</b>
          </button>
        )}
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
                    <div className="logo-badge"><img src={`${import.meta.env.BASE_URL}brand/h-white.png`} alt="" /></div>
                  </div>
                </>
              )}
            </header>

            {!q && (
              <>
                <div className="brand">
                  <h1><img className="brand__logo" src={`${import.meta.env.BASE_URL}brand/logo-white.png`} alt={BUSINESS.name} width="900" height="453" /></h1>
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
              <SocialLinks />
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
          <CheckoutView total={total} fee={fee} grandTotal={grandTotal} zones={menu.zones || []} zone={zone} types={TYPES}
            count={count} customer={customer} setCustomer={setCustomer}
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

        {view === 'track' && trackOrder && (
          <OrderTracker order={trackOrder} sync={sync} itemName={itemName}
            onBack={() => setView('orders')} onNewOrder={() => setView('home')} />
        )}

        {view === 'orders' && (
          <section>
            <h1 className="page-title">{t('ord_title')}</h1>
            {history.length ? (
              <ul className="orders">
                {history.map((o) => (
                  <li key={o.order_code} className="order">
                    <div className="order__head">
                      <b dir="ltr">{o.order_code}</b>
                      {o.track_token && <span className={`st-chip st-${o.status || 'nuevo'}`}>{t(statusKey(o.status || 'nuevo', o.order_type))}</span>}
                      <span className="muted">{o.date_label}</span>
                    </div>
                    <p className="muted">{o.items.map((i) => `${i.qty}× ${itemName(i)}`).join(' · ')}</p>
                    <div className="order__foot">
                      <strong className="price">{money(o.total)}</strong>
                      <div className="order__btns">
                        <button className="btn-soft sm" onClick={() => {
                          // Pedidos nuevos guardan su configuración; los antiguos se repiten como producto simple.
                          const next = o.items.map((i) => makeLine(i.config ? { ...i.config, qty: i.qty } : { kind: 'product', productId: i.id, qty: i.qty }));
                          setCart(resolveLines(next, byId, combosById).map((r) => r.line)); setView('cart');
                        }}>{t('repeat')}</button>
                        {o.track_token
                          ? <button className="btn-soft sm" onClick={() => openTrack(o.order_code)}>{t('tr_view')}</button>
                          : o.waUrl && <a className="btn-soft sm wa" href={o.waUrl} target="_blank" rel="noopener noreferrer"><IconWhatsApp width={16} /> {t('resend')}</a>}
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
        <button className={view === 'orders' || view === 'track' ? 'on' : ''} onClick={() => setView('orders')} aria-label={t('nav_orders')}><IconReceipt />{activeOrder && <i className="badge dot" />}</button>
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
