import { BUSINESS } from '../config.js';
import { money } from './format.js';
import { PAY_LABEL } from './ticket.js';

const TYPE_LABEL = { domicilio: '🛵 Domicilio', recoger: '🏃 Recoger en el local', mesa: '🍽️ En mesa' };
const NEXT_LABEL = {
  preparando: '👨‍🍳 Ya estamos preparando tu pedido.',
  enviado_domicilio: '🛵 Tu pedido va en camino.',
  enviado_recoger: '🏃 Tu pedido está listo para recoger.',
  enviado_mesa: '🍽️ Tu pedido sale a tu mesa. ¡Buen provecho!',
  entregado: '✅ Tu pedido fue entregado. ¡Buen provecho!',
  cancelado: '❌ Tu pedido fue cancelado.',
};

function detail(order) {
  const lines = ['*Detalle:*'];
  (order.items || []).forEach((it) => {
    lines.push(`• ${it.qty} x ${it.kind === 'combo' ? '🎁 ' : ''}${it.name} — ${money(it.subtotal)}`);
    (it.options || []).forEach((o) => lines.push(`   ↳ ${o}`));
  });
  if (order.delivery_fee > 0) {
    lines.push('', `Productos: ${money(order.total - order.delivery_fee)}`);
    lines.push(`🛵 Domicilio${order.delivery_zone ? ` (${order.delivery_zone})` : ''}: ${money(order.delivery_fee)}`);
  }
  lines.push('', `💰 *TOTAL: ${money(order.total)}*`);
  lines.push(TYPE_LABEL[order.order_type] || order.order_type);
  if (order.delivery_zone && !(order.delivery_fee > 0)) lines.push(`📍 Zona: ${order.delivery_zone}`);
  if (order.address) lines.push(`${order.order_type === 'mesa' ? '🪑 Mesa' : '🏠 Dirección'}: ${order.address}`);
  if (order.payment_method) lines.push(`💳 Pago: ${PAY_LABEL[order.payment_method] || order.payment_method}`);
  if (order.cash_with) lines.push(`💵 Pagas con ${money(order.cash_with)} · vuelto ${money(order.cash_with - order.total)}`);
  if (order.notes) lines.push(`📝 Notas: ${order.notes}`);
  return lines;
}

/**
 * Mensaje que el restaurante envía al cliente desde /admin, según el estado del pedido.
 * nuevo/confirmado: "recibimos tu pedido" + detalle + enlace al ticket digital.
 * rechazado: motivo. Otros estados: aviso corto + enlace.
 */
export function buildCustomerMessage(order, link) {
  const name = String(order.customer_name || '').split(' ')[0];
  const head = `Hola${name ? ` ${name}` : ''} 👋, te escribimos de *${BUSINESS.name}*.`;
  const code = `Pedido: *${order.order_code}*`;
  const track = link ? ['', `📲 Mira el progreso de tu pedido en tu ticket digital:`, link] : [];

  if (order.status === 'rechazado') {
    return [head, '',
      `😔 Lo sentimos, no podemos aceptar tu pedido *${order.order_code}*.`,
      order.status_note ? `Motivo: ${order.status_note}` : null,
      '', 'Si quieres, podemos ayudarte a cambiarlo por otro producto. Responde a este mensaje.',
    ].filter((l) => l !== null).join('\n');
  }

  if (order.status === 'nuevo' || order.status === 'confirmado') {
    const lines = [head, '',
      order.status === 'confirmado' ? '✅ ¡Tu pedido fue *aceptado*! Ya lo estamos gestionando.' : '🧾 ¡Recibimos tu pedido!',
      code, '', ...detail(order), ...track];
    if (order.order_type === 'domicilio' && !order.maps_url) lines.push('', '📍 Por favor envíanos tu ubicación (pin) por este chat para el domicilio.');
    lines.push('', '¡Gracias por tu pedido! 🙌');
    return lines.join('\n');
  }

  const key = order.status === 'enviado' ? `enviado_${order.order_type}` : order.status;
  return [head, '', NEXT_LABEL[key] || `Estado: ${order.status}`, code, ...track].join('\n');
}

/** Aviso al cliente cuando el restaurante corrige la zona o el valor del domicilio. */
export function buildDeliveryChangeMessage(order, link) {
  const name = String(order.customer_name || '').split(' ')[0];
  return [
    `Hola${name ? ` ${name}` : ''} 👋, te escribimos de *${BUSINESS.name}*.`, '',
    `🛵 Actualizamos el domicilio de tu pedido *${order.order_code}*:`,
    order.delivery_zone ? `📍 Zona: ${order.delivery_zone}` : null,
    `Domicilio: ${money(order.delivery_fee || 0)}`,
    `Productos: ${money(order.total - (order.delivery_fee || 0))}`,
    `💰 *Nuevo total a pagar: ${money(order.total)}*`,
    order.cash_with ? `💵 Pagas con ${money(order.cash_with)} · vuelto ${money(Math.max(0, order.cash_with - order.total))}` : null,
    ...(link ? ['', '📲 Tu ticket digital ya muestra el nuevo valor:', link] : []),
    '', 'Si tienes alguna duda, responde a este mensaje. ¡Gracias! 🙌',
  ].filter((l) => l !== null).join('\n');
}

/** Teléfono del cliente para WhatsApp: solo dígitos; un celular colombiano de 10 dígitos recibe el 57. */
export const waPhone = (phone) => String(phone || '').replace(/\D/g, '').replace(/^(3\d{9})$/, '57$1');

// Se usa api.whatsapp.com directamente: la redirección de wa.me corrompe los emojis (los cambia por "�").
export const whatsappUrl = (text, phone = BUSINESS.whatsapp) =>
  `https://api.whatsapp.com/send?phone=${phone}${text ? `&text=${encodeURIComponent(text)}` : ''}`;
