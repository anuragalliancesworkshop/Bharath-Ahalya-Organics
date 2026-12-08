// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { UNIT_STEP, type Kind, type OrderStatus, type Unit } from './types';

/** Bharath's three kinds of produce (2026-12-08), as Farm → Products shows them. */
export const KIND_LABEL: Record<Kind, string> = { solo: 'Solo', group: 'Group', leaf: 'Leaf' };

/** ₹1,250 or ₹63, with Indian digit grouping. No decimals anywhere (owner's rule, 2026-12-08):
 *  round to the nearest rupee, 0.5 rounding up. */
export function money(n: number): string {
  const whole = String(Math.round(n));
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree : lastThree;
  return `₹${grouped}`;
}

/** Trim float noise: 1.5000000001 → "1.5". */
export function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

const plural: Partial<Record<Unit, string>> = { bunch: 'bunches', piece: 'pieces', pack: 'packs', litre: 'litres' };

/** "250 g", "750 g", "1.25 kg", "3 bunches", "1 dozen": under a kilo reads as grams. */
export function qtyLabel(qty: number, unit: Unit): string {
  if (unit === 'kg' && qty < 1) return `${num(qty * 1000)} g`;
  if (unit === 'g' && qty >= 1000) return `${num(qty / 1000)} kg`;
  const word = qty !== 1 && plural[unit] ? plural[unit] : unit;
  return `${num(qty)} ${word}`;
}

/** "9876543210" or "+91-98765 43210" → "+91 98765 43210". Anything else is returned trimmed, as typed. */
export function displayPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  const ten = digits.length === 10 ? digits : digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : null;
  return ten ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : input.trim();
}

export function perUnit(unit: Unit): string {
  return unit === 'piece' ? 'each' : `per ${unit}`;
}

/**
 * The shop's price, as Bharath wants it shown (owner's rule, 2026-12-08): weighed produce (kg, g)
 * shows what one step — 250 g — costs, since that's what the + adds, not the full per-kg price.
 * Everything else (bunch, piece, dozen, litre, pack) is unchanged.
 */
export function shopPrice(p: { price: number | string; unit: Unit }): { amount: number; per: string } {
  if (p.unit === 'kg' || p.unit === 'g') return { amount: Number(p.price) * UNIT_STEP[p.unit], per: 'per 250 g' };
  return { amount: Number(p.price), per: perUnit(p.unit) };
}

/** Each status's name. Its pill's colours (light and dark) are in theme.ts (statusColors). */
export const statusInfo: Record<OrderStatus, { label: string }> = {
  placed: { label: 'Awaiting confirmation' },
  confirmed: { label: 'Confirmed' },
  harvesting: { label: 'Harvesting' },
  out_for_delivery: { label: 'Out for delivery' },
  partly_delivered: { label: 'Partly delivered' },
  delivered: { label: 'Delivered' },
  cancelled: { label: 'Cancelled' },
};

/** The previous step, so an admin can undo an accidental status change. */
export function prevStatus(s: OrderStatus): OrderStatus | null {
  if (s === 'cancelled') return 'placed';
  if (s === 'partly_delivered') return 'out_for_delivery';
  const flow: OrderStatus[] = ['placed', 'confirmed', 'harvesting', 'out_for_delivery', 'delivered'];
  const i = flow.indexOf(s);
  return i > 0 ? flow[i - 1] : null;
}

/** The next step in the order's life, for Bharath's admin screen. */
export function nextStatus(s: OrderStatus): OrderStatus | null {
  // Partly delivered: harvest the rest (the database then takes it on to delivered or partly again).
  if (s === 'partly_delivered') return 'harvesting';
  const flow: OrderStatus[] = ['placed', 'confirmed', 'harvesting', 'out_for_delivery', 'delivered'];
  const i = flow.indexOf(s);
  return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null;
}

/** Button text on Bharath's side for moving an order to `next`. */
export function actionLabel(next: OrderStatus): string {
  switch (next) {
    case 'confirmed':
      return 'Accept order';
    case 'harvesting':
      return 'Start harvesting';
    case 'out_for_delivery':
      return 'Out for delivery';
    case 'delivered':
      return 'Mark delivered';
    default:
      return statusInfo[next].label;
  }
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]}, ${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/** Turn Supabase/auth errors into something a customer understands. */
export function friendlyError(message: string | undefined): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login')) return 'That password isn’t right. Please try again.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'This number already has an account. Tap Continue to sign in.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many tries. Please wait a minute and try again.';
  if (m.includes('should be different')) return 'That’s your current password. Choose a new one.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'New accounts are switched off right now. Please contact the farm.';
  if (m.includes('duplicate key') && m.includes('categories')) return 'There’s already a category with that name.';
  if (m.includes('duplicate key') && m.includes('delivery_zones')) return 'Two delivery areas have the same name.';
  if (m.includes('products_category_fkey')) return 'This category still has products. Move or delete them first.';
  if (m.includes('products_sold_by_weight')) return 'Everything but greens is sold by weight: choose kg (or g). Only Leaf (greens) can be sold by the bunch, piece, dozen or pack.';
  if (m.includes('products_min_qty')) return 'The minimum order is in whole steps: 1, 1.25, 1.5 kg… or whole bunches. Leave it empty for no minimum.';
  if (m.includes('products_kind')) return 'Choose Solo, Group or Leaf.';
  if (m.includes('app_settings_weigh_margin')) return 'Enter a whole number from 0 to 50.';
  if (m.includes('app_settings_upi_id')) return 'That doesn’t look like a UPI ID: name@bank, e.g. 9535001169@upi.';
  if (m.includes('pincode_check')) return 'Please enter a 6-digit pin code.';
  if (m.includes('location_url_check')) return 'That isn’t a Google Maps link. In Google Maps: Share → Copy link, then paste it here.';
  if (m.includes('territories_name_key')) return 'There’s already a territory with that name.';
  if (m.includes('territories_pincodes_check')) return 'Pin codes are 3 to 6 digits each, e.g. 562160, or 560 for all of Bangalore.';
  if (m.includes('territories') && m.includes('does not exist')) return 'Territories need the latest database update (supabase/schema.sql).';
  if (m.includes('network') || m.includes('fetch')) return 'Can’t reach the farm right now. Check your internet and try again.';
  return message || 'Something went wrong. Please try again.';
}
