import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { CATEGORIES, PRODUCTS } from '../data/menu.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** Carga el menú desde Supabase; si falla o está vacío usa los datos locales. */
export async function loadMenu() {
  try {
    const [cats, prods] = await withTimeout(
      Promise.all([
        supabase.from('categories').select('*').order('sort'),
        supabase.from('products').select('*').order('sort'),
      ]),
      6000
    );
    if (cats.error) throw cats.error;
    if (prods.error) throw prods.error;
    if (!cats.data?.length || !prods.data?.length) throw new Error('menú vacío');
    const [settings, banners, locations, combos, zones] = await withTimeout(Promise.all([
      supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('banners').select('*').order('sort'),
      supabase.from('locations').select('*').order('sort'),
      // Si la migración v4 aún no se ejecutó, la tabla no existe: el menú funciona sin combos.
      supabase.from('combos').select('*').order('sort'),
      // Zonas de domicilio (migración v8). Sin la tabla, el pedido a domicilio funciona sin valor de domicilio.
      supabase.from('delivery_zones').select('id,name,fee,sort').order('fee').order('sort'),
    ]), 6000).catch(() => [{}, {}, {}, {}, {}]);
    return {
      categories: cats.data, products: prods.data, source: 'supabase',
      settings: settings?.data || null, banners: banners?.data || [], locations: locations?.data || [],
      combos: combos?.error ? [] : combos?.data || [],
      zones: zones?.error ? [] : zones?.data || [],
    };
  } catch (err) {
    console.warn('[Hasbi] Usando menú local:', err?.message || err);
    return { categories: CATEGORIES, products: PRODUCTS, source: 'local', settings: null, banners: [], locations: [], combos: [], zones: [] };
  }
}

/** Sube el ticket (PNG) al bucket público "tickets" y devuelve su URL pública. */
export async function uploadTicket(blob, code) {
  const path = `${new Date().toISOString().slice(0, 10)}/${code}.png`;
  const { error } = await withTimeout(
    supabase.storage.from('tickets').upload(path, blob, { contentType: 'image/png', upsert: false }),
    8000
  );
  if (error) throw error;
  return supabase.storage.from('tickets').getPublicUrl(path).data.publicUrl;
}

/** Guarda el pedido. Reintenta una vez si la red falla (el código único evita duplicados). */
export async function saveOrder(order) {
  for (let i = 0; ; i++) {
    try {
      const { error } = await withTimeout(supabase.from('orders').insert(order), 10000);
      if (!error) return;
      if (error.code === '23505' && i > 0) return; // ya quedó guardado en el primer intento
      throw error;
    } catch (e) {
      if (i >= 1) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

/** Día con apertura anticipada de pedidos (settings.early_open_on, migración v10) o null. */
export async function fetchEarlyOpen() {
  const { data, error } = await withTimeout(supabase.from('settings').select('early_open_on').eq('id', 1).maybeSingle(), 6000);
  if (error) return null; // sin la migración v10 no hay apertura anticipada
  return data?.early_open_on || null;
}
