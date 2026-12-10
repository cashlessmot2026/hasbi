import { describe, it, expect } from 'vitest';
import { statusKey, isActive, isFinal, stepIndex, stepsFor, newToken } from './orders.js';
import { buildCustomerMessage, waPhone } from './whatsapp.js';

const order = {
  order_code: 'H261209-AB12', customer_name: 'Ana Gómez', order_type: 'domicilio', address: 'Cra 1 # 2-3',
  payment_method: 'efectivo', cash_with: 50000, total: 43000, status: 'nuevo',
  items: [{ qty: 1, name: 'Shawarma de pollo', subtotal: 43000, kind: 'combo', options: ['Acompañante: Papas + Coca Cola'] }],
};

describe('estados del pedido', () => {
  it('el paso "enviado" cambia de nombre según el tipo de entrega', () => {
    expect(statusKey('enviado', 'domicilio')).toBe('st_enviado_domicilio');
    expect(statusKey('enviado', 'recoger')).toBe('st_enviado_recoger');
    expect(statusKey('preparando', 'mesa')).toBe('st_preparando');
    expect(statusKey(undefined)).toBe('st_nuevo');
  });
  it('activo = con token, sin estado final y de menos de 24 h', () => {
    const now = new Date().toISOString();
    expect(isActive({ track_token: 'x', status: 'preparando', created_at: now })).toBe(true);
    expect(isActive({ track_token: 'x', status: 'entregado', created_at: now })).toBe(false);
    expect(isActive({ status: 'nuevo', created_at: now })).toBe(false);
    expect(isActive({ track_token: 'x', status: 'nuevo', created_at: '2020-01-01T00:00:00Z' })).toBe(false);
    expect(isFinal('rechazado')).toBe(true);
    expect(stepIndex('enviado')).toBe(3);
  });
  it('en mesa solo hay 3 pasos: Recibido → Preparando → Sale a mesa (final)', () => {
    expect(stepsFor('mesa')).toEqual(['nuevo', 'preparando', 'enviado']);
    expect(stepIndex('preparando', 'mesa')).toBe(1);
    expect(stepIndex('confirmado', 'mesa')).toBe(0);
    expect(isFinal('enviado', 'mesa')).toBe(true);
    expect(isFinal('enviado', 'domicilio')).toBe(false);
    expect(stepsFor('recoger')).toHaveLength(5);
    expect(isActive({ track_token: 'x', status: 'enviado', order_type: 'mesa', created_at: new Date().toISOString() })).toBe(false);
  });
  it('el token tiene 32 caracteres hexadecimales y no se repite', () => {
    const a = newToken();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newToken()).not.toBe(a);
  });
});

describe('mensaje de WhatsApp al cliente', () => {
  it('recibido: saludo, detalle, total, enlace y pide la ubicación si falta', () => {
    const m = buildCustomerMessage(order, 'https://hasbi.online/?pedido=H261209-AB12&k=abc');
    expect(m).toContain('Hola Ana');
    expect(m).toContain('Recibimos tu pedido');
    expect(m).toContain('Shawarma de pollo');
    expect(m).toContain('Papas + Coca Cola');
    expect(m).toContain('TOTAL: $43.000');
    expect(m).toContain('vuelto $7.000');
    expect(m).toContain('https://hasbi.online/?pedido=H261209-AB12&k=abc');
    expect(m).toContain('envíanos tu ubicación');
  });
  it('rechazado: muestra el motivo y no el enlace', () => {
    const m = buildCustomerMessage({ ...order, status: 'rechazado', status_note: 'No hay pollo hoy' }, 'https://x');
    expect(m).toContain('no podemos aceptar');
    expect(m).toContain('Motivo: No hay pollo hoy');
    expect(m).not.toContain('https://x');
  });
  it('en camino: aviso corto con enlace', () => {
    const m = buildCustomerMessage({ ...order, status: 'enviado' }, 'https://x');
    expect(m).toContain('va en camino');
    expect(m).toContain('https://x');
  });
  it('teléfono: un celular colombiano recibe el 57', () => {
    expect(waPhone('300 123 4567')).toBe('573001234567');
    expect(waPhone('+57 300 123 4567')).toBe('573001234567');
    expect(waPhone('')).toBe('');
  });
});
