import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { imgUrl, money } from '../lib/format.js';
import { login, loadAll, loadOrders, save, remove, changePassword, getPass, setPass } from './api.js';
import Orders from './Orders.jsx';
import { ProductEditor, CategoryEditor, BannerEditor, LocationEditor, ComboEditor, MapPreview, Field } from './editors.jsx';
import { minPrice } from '../lib/pricing.js';
import Zones from './Zones.jsx';
import EarlyOpen from './EarlyOpen.jsx';
import './admin.css';

const TABS = [
  { id: 'products', label: 'Productos', icon: '🍽️' },
  { id: 'categories', label: 'Categorías', icon: '🗂️' },
  { id: 'combos', label: 'Combos', icon: '🎁' },
  { id: 'banners', label: 'Banners', icon: '🖼️' },
  { id: 'locations', label: 'Ubicaciones', icon: '📍' },
  { id: 'zones', label: 'Domicilios', icon: '🛵' },
  { id: 'settings', label: 'Negocio', icon: '🏪' },
  { id: 'orders', label: 'Pedidos', icon: '🧾' },
  { id: 'security', label: 'Clave', icon: '🔒' },
];

export default function AdminApp() {
  const [authed, setAuthed] = useState(!!getPass());
  useEffect(() => {
    document.title = 'Hasbi · Admin';
    document.documentElement.lang = 'es'; document.documentElement.dir = 'ltr';
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow'; document.head.appendChild(m);
  }, []);
  return authed ? <Panel onLogout={() => { setPass(''); setAuthed(false); }} /> : <Login onOk={() => setAuthed(true)} />;
}

function Login({ onOk }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await login(pin); onOk(); } catch (x) { setErr(x.message); setPin(''); } finally { setBusy(false); }
  };
  return (
    <div className="alogin">
      <form onSubmit={submit} className="alogin__card">
        <img className="alogin__logo" src={`${import.meta.env.BASE_URL}brand/logo-white.png`} alt="Hasbi" />
        <h1>Panel de administración</h1>
        <p>Ingresa la clave para continuar</p>
        <input type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pin}
          onChange={(e) => setPin(e.target.value)} placeholder="••••" aria-label="Clave" />
        {err && <p className="aerr">{err}</p>}
        <button className="abtn primary block" disabled={busy || !pin}>{busy ? 'Verificando…' : 'Entrar'}</button>
        <a href={import.meta.env.BASE_URL} className="alink">← Volver al menú</a>
      </form>
    </div>
  );
}

function Panel({ onLogout }) {
  const [tab, setTab] = useState(() => location.hash.replace('#', '') || 'products');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(null); // { type, item }
  const [toast, setToast] = useState('');
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const refresh = useCallback(async () => {
    try { setData(await loadAll()); setErr(''); }
    catch (e) { if (/clave|intentos/i.test(e.message)) onLogout(); else setErr(e.message); }
  }, [onLogout]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { history.replaceState(null, '', `#${tab}`); }, [tab]);

  // ---------- pedidos en vivo: ya no llegan por WhatsApp, así que se consultan cada 15 s ----------
  const seen = useRef(null); // ids de pedidos ya vistos (null = primera carga, no avisar)
  const [alerts, setAlerts] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted');
  const enableAlerts = async () => {
    beep(); // el navegador solo permite sonido después de un toque: este lo habilita
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    setAlerts(true);
  };
  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.orders.map((o) => o.id));
    if (seen.current) {
      const fresh = data.orders.filter((o) => !seen.current.has(o.id) && o.status === 'nuevo');
      if (fresh.length) {
        beep();
        flash(`🔔 ${fresh.length === 1 ? `Pedido nuevo ${fresh[0].order_code}` : `${fresh.length} pedidos nuevos`}`);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try { new Notification('Hasbi · Pedido nuevo', { body: fresh.map((o) => `${o.order_code} · ${o.customer_name} · ${money(o.total)}`).join(' | '), tag: 'hasbi-order' }); } catch {}
        }
      }
    }
    seen.current = ids;
  }, [data?.orders]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = setInterval(async () => {
      try { const r = await loadOrders(); setData((d) => (d ? { ...d, orders: r.orders || [] } : d)); } catch {}
    }, 15000);
    return () => clearInterval(id);
  }, []);
  const newCount = (data?.orders || []).filter((o) => o.status === 'nuevo').length;
  useEffect(() => { document.title = newCount ? `(${newCount}) Hasbi · Admin` : 'Hasbi · Admin'; }, [newCount]);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200); };
  const saved = (m = 'Guardado ✓') => { setEdit(null); flash(m); refresh(); };
  const quick = async (entity, rec, m) => { try { await save(entity, rec); flash(m); refresh(); } catch (e) { flash(`⚠️ ${e.message}`); } };
  const del = async (entity, id) => { try { await remove(entity, id); flash('Eliminado'); refresh(); } catch (e) { flash(`⚠️ ${e.message}`); } };

  const products = useMemo(() => (data?.products || []).filter((p) =>
    (!catFilter || p.categories.includes(catFilter)) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase()))
  ), [data, q, catFilter]);

  if (!data) return <div className="aloading">{err ? <p className="aerr">{err}</p> : <span className="aspin" />}</div>;
  const catName = (id) => data.categories.find((c) => c.id === id)?.name || id;

  return (
    <div className="admin">
      <aside className="aside">
        <div className="aside__brand"><div className="alogo sm"><img src={`${import.meta.env.BASE_URL}brand/h-white.png`} alt="" /></div><div><b>{data.settings?.business_name}</b><small>Administración</small></div></div>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              <span>{t.icon}</span>{t.label}
              {t.id === 'products' && <i>{data.products.length}</i>}
              {t.id === 'combos' && data.combos && <i>{data.combos.length}</i>}
              {t.id === 'zones' && data.zones && <i>{data.zones.length}</i>}
              {t.id === 'orders' && newCount > 0 && <i className="anew">{newCount}</i>}
            </button>
          ))}
        </nav>
        <EarlyOpen settings={data.settings} flash={flash}
          onChanged={(early_open_on) => setData((d) => ({ ...d, settings: { ...d.settings, early_open_on } }))} />
        <div className="aside__foot">
          <a href={import.meta.env.BASE_URL} target="_blank" rel="noopener noreferrer">↗ Ver menú público</a>
          <button onClick={onLogout}>Cerrar sesión</button>
        </div>
      </aside>

      <main className="amain">
        {tab === 'products' && (
          <section>
            <Head title="Productos" sub={`${data.products.length} productos · ${data.products.filter((p) => !p.active).length} ocultos`}
              action={<button className="abtn primary" onClick={() => setEdit({ type: 'product' })}>＋ Nuevo producto</button>} />
            <div className="afilters">
              <input placeholder="Buscar producto…" value={q} onChange={(e) => setQ(e.target.value)} />
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
                <option value="">Todas las categorías</option>
                {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="alist">
              {products.map((p) => (
                <Row key={p.id} faded={!p.active}
                  img={p.images?.[0]} title={p.name}
                  meta={<>{p.categories.map(catName).join(' · ')} · {p.images?.length || 0} foto(s)
                    {p.featured && <em className="atag">Destacado</em>}{p.upsell && <em className="atag">Sugerido</em>}
                    {p.sizes?.length > 0 && <em className="atag">{p.sizes.length} tamaños</em>}{p.half_half && <em className="atag">½ y ½</em>}
                    {p.addons?.length > 0 && <em className="atag">{p.addons.length} adicionales</em>}{!p.active && <em className="atag off">Oculto</em>}</>}
                  right={<b className="aprice">{p.sizes?.length ? <><small>desde </small>{money(minPrice(p))}</> : money(p.price)}</b>}
                  onEdit={() => setEdit({ type: 'product', item: p })}
                  onToggle={() => quick('products', { ...p, active: !p.active }, p.active ? 'Producto oculto' : 'Producto visible')}
                  active={p.active}
                  onDelete={() => del('products', p.id)} />
              ))}
              {!products.length && <p className="aempty">No hay productos con ese filtro.</p>}
            </div>
          </section>
        )}

        {tab === 'categories' && (
          <section>
            <Head title="Categorías" sub="Organizan el menú" action={<button className="abtn primary" onClick={() => setEdit({ type: 'category' })}>＋ Nueva categoría</button>} />
            <div className="alist">
              {data.categories.map((c) => (
                <Row key={c.id} faded={!c.active} emoji={c.emoji} title={c.name}
                  meta={`${data.products.filter((p) => p.categories.includes(c.id)).length} productos · orden ${c.sort}`}
                  onEdit={() => setEdit({ type: 'category', item: c })} active={c.active}
                  onToggle={() => quick('categories', { ...c, active: !c.active }, 'Actualizado')}
                  onDelete={() => del('categories', c.id)} />
              ))}
            </div>
          </section>
        )}

        {tab === 'combos' && (
          <section>
            <Head title="Combos" sub="Un producto principal + un acompañante. Precio = principal + valor extra + precio del acompañante."
              action={data.combos && <button className="abtn primary" onClick={() => setEdit({ type: 'combo' })}>＋ Nuevo combo</button>} />
            {!data.combos ? (
              <p className="aerr">Falta activar los combos en la base de datos: ejecuta <b>supabase/v4-pizzas-combos.sql</b> en el SQL Editor de Supabase y recarga.</p>
            ) : (
              <div className="alist">
                {data.combos.map((c) => (
                  <Row key={c.id} faded={!c.active} img={c.image_url} emoji="🎁" title={c.name}
                    meta={<>{c.main_products.length} principal(es): {c.main_products.map((id) => data.products.find((p) => p.id === id)?.name || id).join(', ')}
                      {' · '}Acompañante: {c.sides.map((id) => data.products.find((p) => p.id === id)?.name || id).join(' o ')}
                      {!c.active && <em className="atag off">Oculto</em>}</>}
                    right={<b className="aprice">+{money(c.extra_price)}</b>}
                    onEdit={() => setEdit({ type: 'combo', item: c })} active={c.active}
                    onToggle={() => quick('combos', { ...c, active: !c.active }, c.active ? 'Combo oculto' : 'Combo visible')}
                    onDelete={() => del('combos', c.id)} />
                ))}
                {!data.combos.length && <p className="aempty">Aún no hay combos. Crea el primero.</p>}
              </div>
            )}
          </section>
        )}

        {tab === 'banners' && (
          <section>
            <Head title="Banners" sub="Se muestran en la parte superior del menú. Si no hay banners, se muestran los productos destacados."
              action={<button className="abtn primary" onClick={() => setEdit({ type: 'banner' })}>＋ Nuevo banner</button>} />
            <div className="abanners">
              {data.banners.map((b) => (
                <article key={b.id} className={`abanner ${b.active ? '' : 'faded'}`}>
                  <img src={imgUrl(b.image_url)} alt="" />
                  <div><b>{b.title || 'Sin título'}</b><small>{b.subtitle}</small>
                    {b.combo_id ? <small>→ 🎁 {data.combos?.find((c) => c.id === b.combo_id)?.name}</small>
                      : b.product_id && <small>→ {data.products.find((p) => p.id === b.product_id)?.name}</small>}</div>
                  <Actions active={b.active} onEdit={() => setEdit({ type: 'banner', item: b })}
                    onToggle={() => quick('banners', { ...b, active: !b.active }, 'Actualizado')} onDelete={() => del('banners', b.id)} />
                </article>
              ))}
              {!data.banners.length && <p className="aempty">Aún no hay banners. Crea el primero.</p>}
            </div>
          </section>
        )}

        {tab === 'locations' && (
          <section>
            <Head title="Ubicaciones" sub="Sedes del negocio. Aparecen en el menú con botón “Cómo llegar”."
              action={<button className="abtn primary" onClick={() => setEdit({ type: 'location' })}>＋ Agregar ubicación</button>} />
            <div className="alocs">
              {data.locations.map((l) => (
                <article key={l.id} className={`aloc ${l.active ? '' : 'faded'}`}>
                  <MapPreview lat={l.latitude} lng={l.longitude} height={160} />
                  <div className="aloc__body">
                    <b>{l.name}</b>
                    <small>{[l.address, l.city].filter(Boolean).join(', ') || 'Sin dirección'}</small>
                    {l.phone && <small>📞 {l.phone}</small>}{l.hours && <small>🕒 {l.hours}</small>}
                  </div>
                  <Actions active={l.active} onEdit={() => setEdit({ type: 'location', item: l })}
                    onToggle={() => quick('locations', { ...l, active: !l.active }, 'Actualizado')} onDelete={() => del('locations', l.id)} />
                </article>
              ))}
              {!data.locations.length && <p className="aempty">Aún no hay ubicaciones. Agrega la primera sede.</p>}
            </div>
          </section>
        )}

        {tab === 'zones' && <Zones zones={data.zones} flash={flash} onChanged={refresh} />}

        {tab === 'settings' && <Settings settings={data.settings} onSaved={() => saved('Datos del negocio guardados ✓')} />}

        {tab === 'orders' && (
          <Orders orders={data.orders} zones={data.zones || []} onRefresh={refresh} flash={flash} alerts={alerts} onAlerts={enableAlerts}
            onChanged={(o) => setData((d) => ({ ...d, orders: d.orders.map((x) => (x.id === o.id ? o : x)) }))} />
        )}

        {tab === 'security' && <Security onDone={(m) => flash(m)} />}
      </main>

      {edit?.type === 'product' && <ProductEditor product={edit.item} categories={data.categories} products={data.products} existingIds={data.products.map((p) => p.id)} onSaved={() => saved()} onClose={() => setEdit(null)} />}
      {edit?.type === 'combo' && <ComboEditor combo={edit.item} categories={data.categories} products={data.products} onSaved={() => saved()} onClose={() => setEdit(null)} />}
      {edit?.type === 'category' && <CategoryEditor category={edit.item} existingIds={data.categories.map((c) => c.id)} onSaved={() => saved()} onClose={() => setEdit(null)} />}
      {edit?.type === 'banner' && <BannerEditor banner={edit.item} products={data.products} combos={data.combos || []} onSaved={() => saved()} onClose={() => setEdit(null)} />}
      {edit?.type === 'location' && <LocationEditor location={edit.item} onSaved={() => saved()} onClose={() => setEdit(null)} />}
      {toast && <div className="atoast">{toast}</div>}
    </div>
  );
}

const Head = ({ title, sub, action }) => (
  <header className="ahead"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{action}</header>
);

function Actions({ active, onEdit, onToggle, onDelete }) {
  const [confirm, setConfirm] = useState(false);
  if (confirm) return (
    <div className="aactions confirm">
      <span>¿Eliminar?</span>
      <button className="abtn sm danger" onClick={() => { setConfirm(false); onDelete(); }}>Sí, eliminar</button>
      <button className="abtn sm ghost" onClick={() => setConfirm(false)}>No</button>
    </div>
  );
  return (
    <div className="aactions">
      <button className="abtn sm" onClick={onEdit}>✏️ Editar</button>
      <button className="abtn sm ghost" onClick={onToggle} title={active ? 'Ocultar' : 'Mostrar'}>{active ? '👁️' : '🚫'}</button>
      <button className="abtn sm ghost" onClick={() => setConfirm(true)} title="Eliminar">🗑️</button>
    </div>
  );
}

const Row = ({ img, emoji, title, meta, right, faded, ...a }) => (
  <article className={`arow-item ${faded ? 'faded' : ''}`}>
    {img ? <img src={imgUrl(img)} alt="" /> : <span className="aemoji">{emoji}</span>}
    <div className="arow-item__txt"><b>{title}</b><small>{meta}</small></div>
    {right}
    <Actions {...a} />
  </article>
);

function Settings({ settings, onSaved }) {
  const [s, setS] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await save('settings', { ...s, whatsapp: String(s.whatsapp).replace(/\D/g, '') }); onSaved(); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <section>
      <Head title="Datos del negocio" sub="Nombre, eslogan y el WhatsApp que recibe los pedidos." />
      <form className="acard agrid" onSubmit={submit}>
        <Field label="Nombre del negocio"><input value={s.business_name} onChange={set('business_name')} /></Field>
        <Field label="Eslogan"><input value={s.tagline} onChange={set('tagline')} /></Field>
        <Field label="WhatsApp que recibe los pedidos *" hint="Solo números con indicativo de país. Ej: 573232252945">
          <input value={s.whatsapp} onChange={set('whatsapp')} inputMode="numeric" />
        </Field>
        <Field label="Teléfono como se muestra"><input value={s.phone_label} onChange={set('phone_label')} placeholder="+57 323 225 2945" /></Field>
        <Field label="Horario general"><input value={s.hours || ''} onChange={set('hours')} placeholder="Lun–Dom 11:00 a. m. – 10:00 p. m." /></Field>
        <Field label="Instagram"><input value={s.instagram || ''} onChange={set('instagram')} placeholder="@hasbi" /></Field>
        <div className="af wide arow end">
          {err && <p className="aerr">{err}</p>}
          <a className="abtn ghost" href={`https://api.whatsapp.com/send?phone=${String(s.whatsapp).replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">Probar WhatsApp</a>
          <button className="abtn primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </form>
    </section>
  );
}

function Security({ onDone }) {
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (a.length < 4) return setErr('Mínimo 4 caracteres (recomendado 8 o más)');
    if (a !== b) return setErr('Las claves no coinciden');
    setBusy(true);
    try { await changePassword(a); setPass(a); setA(''); setB(''); onDone('Clave actualizada ✓'); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <section>
      <Head title="Clave de acceso" sub="La clave se valida en el servidor. Tras 5 intentos fallidos el acceso se bloquea 15 minutos." />
      <form className="acard agrid" onSubmit={submit} style={{ maxWidth: 520 }}>
        <Field label="Nueva clave" wide><input type="password" value={a} onChange={(e) => setA(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Repite la nueva clave" wide><input type="password" value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" /></Field>
        <div className="af wide arow end">{err && <p className="aerr">{err}</p>}<button className="abtn primary" disabled={busy}>Cambiar clave</button></div>
      </form>
    </section>
  );
}

// Aviso sonoro corto (dos tonos) para pedidos nuevos.
let audioCtx;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume?.();
    [880, 1175].forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      const t0 = audioCtx.currentTime + i * 0.18;
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      o.connect(g).connect(audioCtx.destination); o.start(t0); o.stop(t0 + 0.18);
    });
  } catch {}
}
