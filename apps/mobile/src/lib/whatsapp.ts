// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { Linking } from 'react-native';

import { deliveryLine } from './delivery';
import { money, qtyLabel } from './format';
import { orderParts, type OrderPart } from './partial';
import { lineLabel, payableTotal } from './pricing';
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
 * Each item as it finally came out: the weight Bharath typed once it's weighed (with "You chose …"
 * under it if that differs), else what was chosen — never a range (owner's rule, 2026-12-08: no
 * "may vary" anywhere a customer sees). A split order's parts (today, later…) list separately.
 */
function finalLines(order: Order): string {
  const line = (it: OrderItem, qty: number, key: OrderPart['key']) => {
    const label = lineLabel(key, it, qty);
    return `• ${it.emoji ?? '🌱'} ${it.name} – ${label.qty}${label.note ? ` (${label.note})` : ''}`;
  };
  const parts = orderParts(order);
  return parts
    ? parts
        .filter((p) => p.key !== 'missed') // nothing to deliver, and not charged
        .map((p) => `${p.title}:\n${p.lines.map((l) => line(l.item, l.qty, p.key)).join('\n')}`)
        .join('\n')
    : order.items.map((it) => line(it, it.qty, it.done !== undefined ? 'done' : 'now')).join('\n');
}

/** Opens the customer's WhatsApp with a short status-update message for each stage. */
export function openCustomerUpdate(order: Order, forStatus: OrderStatus) {
  const phone = normaliseWhatsApp(order.phone);
  if (!phone) return;
  const name = order.delivery_name ?? 'there';
  const id = `#${order.id}`;
  const simpleLines = order.items.map((it) => `• ${it.emoji ?? '🌱'} ${it.name} – ${qtyLabel(it.qty, it.unit)}`).join('\n');
  const fee = Number(order.delivery_fee ?? 0);

  let text: string;
  switch (forStatus) {
    case 'confirmed':
      // Nothing weighed yet: what was chosen, as one number (never a range: owner's rule, 2026-12-08).
      text = `Hi ${name}! 🌿 Your order ${id} has been accepted.\n\nWe'll start harvesting your fresh produce soon!\n\nYour order:\n${simpleLines}\n\nEstimated total: ${money(payableTotal(order))}${fee ? ` (incl. ${money(fee)} delivery)` : ''}\n\n– Ahalya Organics`;
      break;
    case 'harvesting':
      text = `Hi ${name}! 🌾 We have started harvesting your order ${id}. We will deliver soon!\n\n– Ahalya Organics`;
      break;
    case 'out_for_delivery':
      // Weighed by now: these are the items, final, with the total payable (Bharath's request, 2026-12-08).
      text = `Hi ${name}! 🛵 Your order ${id} is out for delivery!\n\nYour order:\n${finalLines(order)}\n\nTotal payable: ${money(payableTotal(order))}${fee ? ` (incl. ${money(fee)} delivery)` : ''}\n\n– Ahalya Organics`;
      break;
    case 'delivered':
      text = `Hi ${name}! 🌿 Your order ${id} has been delivered.\n\nYour order:\n${finalLines(order)}\n\nTotal payable: ${money(payableTotal(order))}${fee ? ` (incl. ${money(fee)} delivery)` : ''}\n\nThank you for ordering from Ahalya Organics! 🙏\n\n– Ahalya Organics`;
      break;
    default:
      text = `Hi ${name}! Your order ${id} has been updated.\n\n– Ahalya Organics`;
  }
  return Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`);
}
