import { describe, it, expect } from 'vitest';
import { priceOf, minPrice, addonPrice, lineKey, linePrice, describeLine, resolveLines, migrateCart } from './pricing.js';

const pizza = (id, p8, p6, extra = {}) => ({
  id, name: id[0].toUpperCase() + id.slice(1), price: p6, categories: ['pizzas'], half_half: true, active: true,
  sizes: [{ id: '8', label: '8 porciones', price: p8 }, { id: '6', label: '6 porciones', price: p6 }], ...extra,
});
const byId = {
  margarita: pizza('margarita', 40000, 32000),
  pollo: pizza('pollo', 60000, 48000),
  borde: { id: 'borde', name: 'Borde de queso', price: 6000, sizes: [{ id: '8', label: '8 porciones', price: 8000 }, { id: '6', label: '6 porciones', price: 6000 }] },
  gaseosa: { id: 'gaseosa', name: 'Gaseosa', price: 4000, sizes: [] },
  shawarma: { id: 'shawarma', name: 'Shawarma mixto', price: 34000, categories: ['shawarma'] },
  papas: { id: 'papas', name: 'Papas francesas', price: 9000 },
  papasCoca: { id: 'papasCoca', name: 'Papas + Coca Cola o H2O', price: 10000, categories: [] },
  incluido: { id: 'incluido', name: 'Ensalada', price: 0 },
};
const combosById = {
  c1: { id: 'c1', name: 'Combo Shawarma', extra_price: 8000, main_products: ['shawarma'], sides: ['papas'], active: true },
  c2: { id: 'c2', name: 'Lleva tu shawarma en combo', extra_price: 0, main_products: ['shawarma'], sides: ['papasCoca', 'incluido'], active: true },
};

describe('priceOf', () => {
  it('usa el precio base sin tamaños', () => expect(priceOf(byId.shawarma)).toBe(34000));
  it('usa el precio del tamaño elegido', () => expect(priceOf(byId.margarita, '8')).toBe(40000));
  it('usa el primer tamaño si no se indica o no existe', () => {
    expect(priceOf(byId.margarita)).toBe(40000);
    expect(priceOf(byId.margarita, 'xx')).toBe(40000);
  });
  it('minPrice devuelve el menor tamaño', () => expect(minPrice(byId.pollo)).toBe(48000));
});

describe('addonPrice', () => {
  it('usa el tamaño coincidente con la pizza', () => expect(addonPrice(byId.borde, '8')).toBe(8000));
  it('usa el precio normal si no tiene tamaños', () => expect(addonPrice(byId.gaseosa, '8')).toBe(4000));
});

describe('linePrice', () => {
  it('mitad y mitad cobra el sabor más costoso', () => {
    expect(linePrice({ kind: 'product', productId: 'margarita', halfId: 'pollo', sizeId: '8' }, byId, combosById)).toBe(60000);
    expect(linePrice({ kind: 'product', productId: 'pollo', halfId: 'margarita', sizeId: '6' }, byId, combosById)).toBe(48000);
  });
  it('combo = principal + extra + acompañante', () => {
    expect(linePrice({ kind: 'combo', comboId: 'c1', mainId: 'shawarma', sideId: 'papas' }, byId, combosById)).toBe(51000);
    expect(linePrice({ kind: 'combo', comboId: 'c2', mainId: 'shawarma', sideId: 'papasCoca' }, byId, combosById)).toBe(44000);
    expect(linePrice({ kind: 'combo', comboId: 'c2', mainId: 'shawarma', sideId: 'incluido' }, byId, combosById)).toBe(34000);
  });
  it('null si el producto o combo no existe', () => {
    expect(linePrice({ kind: 'product', productId: 'nope' }, byId, combosById)).toBeNull();
    expect(linePrice({ kind: 'combo', comboId: 'zz', mainId: 'shawarma', sideId: 'papas' }, byId, combosById)).toBeNull();
    expect(linePrice({ kind: 'combo', comboId: 'c1', mainId: 'nope', sideId: 'papas' }, byId, combosById)).toBeNull();
  });
  it('un adicional con tamaño usa su precio por tamaño', () => {
    expect(linePrice({ kind: 'product', productId: 'borde', sizeId: '6' }, byId, combosById)).toBe(6000);
  });
});

describe('lineKey', () => {
  it('es simétrico en mitad y mitad', () => {
    const a = lineKey({ kind: 'product', productId: 'margarita', halfId: 'pollo', sizeId: '8' });
    const b = lineKey({ kind: 'product', productId: 'pollo', halfId: 'margarita', sizeId: '8' });
    expect(a).toBe(b);
  });
  it('distingue tamaños', () => {
    expect(lineKey({ kind: 'product', productId: 'margarita', sizeId: '8' }))
      .not.toBe(lineKey({ kind: 'product', productId: 'margarita', sizeId: '6' }));
  });
  it('producto simple = p:id', () => expect(lineKey({ kind: 'product', productId: 'a' })).toBe('p:a'));
});

describe('describeLine', () => {
  it('describe mitad y mitad en español', () => {
    const d = describeLine({ kind: 'product', productId: 'margarita', halfId: 'pollo', sizeId: '8' }, byId, combosById);
    expect(d.name).toBe('Margarita / Pollo');
    expect(d.options).toEqual(['8 porciones', '½ Margarita ½ Pollo']);
  });
  it('describe el combo', () => {
    const d = describeLine({ kind: 'combo', comboId: 'c1', mainId: 'shawarma', sideId: 'papas' }, byId, combosById);
    expect(d.name).toBe('Combo Shawarma');
    expect(d.options).toEqual(['Shawarma mixto', 'Acompañante: Papas francesas']);
  });
});

describe('resolveLines y migrateCart', () => {
  it('descarta líneas inválidas', () => {
    const r = resolveLines([
      { key: 'p:shawarma', kind: 'product', productId: 'shawarma', qty: 2 },
      { key: 'p:x', kind: 'product', productId: 'x', qty: 1 },
    ], byId, combosById);
    expect(r).toHaveLength(1);
    expect(r[0].price).toBe(34000);
  });
  it('convierte el carrito viejo', () => {
    expect(migrateCart({ a: 2, b: 0 })).toEqual([{ kind: 'product', productId: 'a', qty: 2, key: 'p:a' }]);
  });
});
