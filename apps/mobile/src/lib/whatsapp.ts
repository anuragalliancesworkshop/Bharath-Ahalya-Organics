// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { Linking } from 'react-native';

import { deliveryLine } from './delivery';
import { money, qtyLabel } from './format';
import { actualQty, orderParts } from './partial';
import type { Order, OrderItem, OrderStatus } from './types';

/** "98765 43210", "+91 98765-43210", "098765 43210" or "919876543210" → "919876543210". Returns null if unusable. */
export function normaliseWhatsApp(input: string | null | undefined): string | null {
  let digits = (input ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/**
 * Opens Bharath's WhatsApp chat with the order typed out (quantities only, no prices), in its
 * parts once some of it is kept for later (Coming today / Coming later…).
 */
export function openOrderChat(number: string, order: Order, customerName?: string | null) {
  const list = (lines: { item: OrderItem; qty: number }[]) => lines.map((l) => `• ${l.item.name} × ${qtyLabel(l.qty, l.item.unit)}`).join('\n');
  const parts = orderParts(order);
  const lines = parts
    ? parts.map((p) => `${p.title}:\n${list(p.lines)}`).join('\n')
    : list(order.items.map((item) => ({ item, qty: item.qty })));
  const text =
    `Hi Bharath! ${customerName ? `This is ${customerName}. ` : ''}` +
    `About my Ahalya Organics order #${order.id}:\n${lines}\n` +
    `Delivery: ${deliveryLine(order)}`;
  return Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`);
}

/**
 * Opens the customer's WhatsApp with a status-update message so Bharath can notify them at each
 * stage: accepted, harvesting, out for delivery (with bill), delivered (with bill).
 */
export function openCustomerUpdate(order: Order, forStatus: OrderStatus) {
  const phone = normaliseWhatsApp(order.phone);
  if (!phone) return;
  const name = order.delivery_name ?? 'there';
  const id = `#${order.id}`;
  const fee = Number(order.delivery_fee ?? 0);
  const grandTotal = order.items.reduce((sum, it) => sum + actualQty(it) * Number(it.price), 0) + fee;
  const simpleLines = order.items.map((it) => `• ${it.emoji ?? '🌱'} ${it.name} – ${qtyLabel(it.qty, it.unit)}`).join('\n');
  const billedLines = order.items
    .map((it) => {
      const qty = actualQty(it);
      return `• ${it.emoji ?? '🌱'} ${it.name} – ${qtyLabel(qty, it.unit)} – ${money(qty * Number(it.price))}`;
    })
    .join('\n');
  const billedSection = billedLines + (fee ? `\nDelivery: ${money(fee)}` : '') + `\nTotal: ${money(grandTotal)}`;

  let text: string;
  switch (forStatus) {
    case 'confirmed':
      text = `Hi ${name}! 🌿 Your order ${id} has been accepted.\n\nWe'll start harvesting your fresh produce soon!\n\nYour order:\n${simpleLines}\n\nEstimate: ${money(Number(order.total_estimate))}\n\n– Ahalya Organics`;
      break;
    case 'harvesting':
      text = `Hi ${name}! 🌾 We've started harvesting your order ${id}.\n\nIt'll be freshly packed and on its way soon!\n\nYour order:\n${simpleLines}\n\nEstimate: ${money(Number(order.total_estimate))}\n\n– Ahalya Organics`;
      break;
    case 'out_for_delivery':
      text = `Hi ${name}! 🛵 Your order ${id} is out for delivery!\n\nBill:\n${billedSection}\n\n– Ahalya Organics`;
      break;
    case 'delivered':
      text = `Hi ${name}! 🌿 Your order ${id} has been delivered.\n\nThank you for ordering from Ahalya Organics! 🙏\n\nBill:\n${billedSection}\n\n– Ahalya Organics`;
      break;
    default:
      text = `Hi ${name}! Your order ${id} has been updated.\n\n– Ahalya Organics`;
  }
  return Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`);
}
