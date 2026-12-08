// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { Linking } from 'react-native';

import { deliveryLine } from './delivery';
import { qtyLabel } from './format';
import { orderParts } from './partial';
import { isExact, produceAmount, rangeLabel } from './pricing';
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

/** Opens the customer's WhatsApp with a short status-update message for each stage. */
export function openCustomerUpdate(order: Order, forStatus: OrderStatus) {
  const phone = normaliseWhatsApp(order.phone);
  if (!phone) return;
  const name = order.delivery_name ?? 'there';
  const id = `#${order.id}`;
  const simpleLines = order.items.map((it) => `• ${it.emoji ?? '🌱'} ${it.name} – ${qtyLabel(it.qty, it.unit)}`).join('\n');
  const estimate = produceAmount(order);

  let text: string;
  switch (forStatus) {
    case 'confirmed':
      // A range until Bharath weighs it at harvest (lib/pricing.ts).
      text = `Hi ${name}! 🌿 Your order ${id} has been accepted.\n\nWe'll start harvesting your fresh produce soon!\n\nYour order:\n${simpleLines}\n\n${
        isExact(estimate)
          ? `Estimate: ${rangeLabel(estimate)}`
          : `Estimate: ${rangeLabel(estimate)}. Bharath will weigh your produce at harvest and update the bill in the app.`
      }\n\n– Ahalya Organics`;
      break;
    case 'harvesting':
      text = `Hi ${name}! 🌾 We have started harvesting your order ${id}. We will deliver soon!\n\n– Ahalya Organics`;
      break;
    case 'out_for_delivery':
      text = `Hi ${name}! 🛵 Your order ${id} is out for delivery!\n\n– Ahalya Organics`;
      break;
    case 'delivered':
      text = `Hi ${name}! 🌿 Your order ${id} has been delivered. Thank you for ordering from Ahalya Organics! 🙏\n\n– Ahalya Organics`;
      break;
    default:
      text = `Hi ${name}! Your order ${id} has been updated.\n\n– Ahalya Organics`;
  }
  return Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`);
}
