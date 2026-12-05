// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { Linking } from 'react-native';

import { money, qtyLabel } from './format';
import type { Order } from './types';

/** "98765 43210", "+91 98765-43210" or "919876543210" → "919876543210". Returns null if unusable. */
export function normaliseWhatsApp(input: string | null | undefined): string | null {
  const digits = (input ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/** Opens Bharath's WhatsApp chat with the order typed out. */
export function openOrderChat(number: string, order: Order, customerName?: string | null) {
  const lines = order.items.map((i) => `• ${i.name} × ${qtyLabel(i.qty, i.unit)}`).join('\n');
  const text =
    `Hi Bharath! ${customerName ? `This is ${customerName}. ` : ''}` +
    `About my Ahalya Organics order #${order.id}:\n${lines}\n` +
    `Estimated total: ${money(Number(order.total_estimate))}`;
  return Linking.openURL(`https://wa.me/${number}?text=${encodeURIComponent(text)}`);
}
