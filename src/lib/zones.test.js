import { describe, it, expect } from 'vitest';
import { fold, searchZones, deliveryFee } from './zones.js';

const Z = [
  { id: 1, name: 'Centro', fee: 5000 },
  { id: 2, name: 'La Unión', fee: 5000 },
  { id: 3, name: 'Hotel Habibi', fee: 6000 },
  { id: 4, name: 'Hotel Blue Reef', fee: 9000 },
  { id: 5, name: 'Clínica Villareal', fee: 5000 },
  { id: 6, name: 'Sound Bay', fee: 25000 },
];

describe('zonas de domicilio', () => {
  it('busca sin tildes ni mayúsculas', () => {
    expect(fold('  La  UNIÓN ')).toBe('la union');
    expect(searchZones(Z, 'union').map((z) => z.id)).toEqual([2]);
    expect(searchZones(Z, 'clinica').map((z) => z.id)).toEqual([5]);
  });

  it('cada palabra debe aparecer en el nombre', () => {
    expect(searchZones(Z, 'hotel reef').map((z) => z.id)).toEqual([4]);
    expect(searchZones(Z, 'hotel').map((z) => z.id)).toEqual([3, 4]);
  });

  it('primero las que empiezan por el texto', () => {
    const withBarrio = [...Z, { id: 7, name: 'Barrio del Hotel', fee: 1000 }];
    // "Barrio del Hotel" es más barato, pero no empieza por "hotel": va al final
    expect(searchZones(withBarrio, 'hotel').map((z) => z.id)).toEqual([3, 4, 7]);
  });

  it('sin texto devuelve todas, de menor a mayor valor', () => {
    expect(searchZones(Z, '').map((z) => z.fee)).toEqual([5000, 5000, 5000, 6000, 9000, 25000]);
  });

  it('el domicilio solo se cobra a domicilio y con zona', () => {
    expect(deliveryFee('domicilio', Z[3])).toBe(9000);
    expect(deliveryFee('recoger', Z[3])).toBe(0);
    expect(deliveryFee('domicilio', null)).toBe(0);
  });
});
