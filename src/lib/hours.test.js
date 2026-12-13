import { describe, it, expect } from 'vitest';
import { isOrderTime, todayCo } from './hours.js';

// Hora de Colombia (UTC-5) → se expresa en UTC sumando 5 h.
const co = (iso) => new Date(`${iso}-05:00`);

describe('isOrderTime (lunes a sábado, 3:00 p. m. a 10:30 p. m., hora Colombia)', () => {
  it('abierto un lunes a las 3:00 p. m. y a las 10:29 p. m.', () => {
    expect(isOrderTime(co('2026-11-30T15:00:00'))).toBe(true);
    expect(isOrderTime(co('2026-11-30T22:29:59'))).toBe(true);
  });
  it('cerrado antes de las 3:00 p. m. y desde las 10:30 p. m.', () => {
    expect(isOrderTime(co('2026-11-30T14:59:00'))).toBe(false);
    expect(isOrderTime(co('2026-11-30T22:30:00'))).toBe(false);
  });
  it('abierto el sábado en la tarde', () => expect(isOrderTime(co('2026-11-28T18:00:00'))).toBe(true));
  it('cerrado el domingo', () => expect(isOrderTime(co('2026-11-29T18:00:00'))).toBe(false));
  it('usa la hora de Colombia aunque sea otro día en UTC', () => {
    // Sábado 10:00 p. m. en Colombia = domingo 03:00 UTC
    expect(isOrderTime(new Date('2026-11-29T03:00:00Z'))).toBe(true);
  });
});

describe('apertura anticipada desde el admin', () => {
  const h = undefined;
  it('abre antes de las 3:00 p. m. solo el día marcado', () => {
    expect(isOrderTime(co('2026-11-30T10:00:00'), h, '2026-11-30')).toBe(true);
    expect(isOrderTime(co('2026-12-01T10:00:00'), h, '2026-11-30')).toBe(false); // al otro día vuelve el horario normal
  });
  it('también sirve un domingo', () => expect(isOrderTime(co('2026-11-29T11:00:00'), h, '2026-11-29')).toBe(true));
  it('igual cierra a las 10:30 p. m.', () => expect(isOrderTime(co('2026-11-30T22:30:00'), h, '2026-11-30')).toBe(false));
  it('la fecha es la de Colombia, no la de UTC', () => {
    // 9:00 p. m. del lunes 30 en Colombia = martes 1 a las 02:00 UTC
    expect(isOrderTime(new Date('2026-12-01T02:00:00Z'), h, '2026-11-30')).toBe(true);
    expect(todayCo(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11-30');
  });
});
