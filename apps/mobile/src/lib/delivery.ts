// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Delivery choices at checkout: the usual delivery to an area (fee per area), or a date and
// time slot the customer picks. A chosen date & time costs its own fee (Farm → Settings), but
// only in areas that charge for delivery: free areas stay free (owner's rule, 2026-12-06).
// The database applies the same rule when the order is saved (orders_before_insert).

import { money } from './format';
import type { Order } from './types';

export const SLOTS = [
  { label: '7 – 9 am', start: 7 },
  { label: '9 – 11 am', start: 9 },
  { label: '11 am – 1 pm', start: 11 },
  { label: '1 – 3 pm', start: 13 },
  { label: '3 – 5 pm', start: 15 },
  { label: '5 – 7 pm', start: 17 },
];

/** Hours of notice the farm needs before a slot starts. */
const LEAD_HOURS = 2;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "2026-12-08" → "Tue 8 Dec" (read as a local date, no time-zone shift). */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${DAYS[date.getDay()]} ${d} ${MONTHS[m - 1]}`;
}

/** Slots still bookable on a day (today: only those starting LEAD_HOURS or more from now). */
export function slotsFor(iso: string, now = new Date()) {
  if (iso !== isoDate(now)) return SLOTS;
  const hour = now.getHours() + now.getMinutes() / 60;
  return SLOTS.filter((s) => s.start >= hour + LEAD_HOURS);
}

/** The next `count` days that still have a bookable slot: [{ iso, label }] with "Today" / "Tomorrow". */
export function deliveryDays(count = 7, now = new Date()) {
  const days: { iso: string; label: string }[] = [];
  for (let i = 0; days.length < count && i < count + 1; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const iso = isoDate(d);
    if (!slotsFor(iso, now).length) continue;
    days.push({ iso, label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayLabel(iso) });
  }
  return days;
}

/** "Free" or "₹200". */
export function feeLabel(fee: number): string {
  return Number(fee) > 0 ? money(Number(fee)) : 'Free';
}

/**
 * The fee for an area: its own fee for the usual delivery; with a chosen date & time, the
 * date-and-time fee instead, unless the area is free (then it stays free).
 */
export function deliveryFee(areaFee: number, chosenTime: boolean, chosenTimeFee: number): number {
  return chosenTime && Number(areaFee) > 0 ? Number(chosenTimeFee) : Number(areaFee);
}

/** One line about how an order is delivered, e.g. "Bangalore · Tue 8 Dec, 9 – 11 am". */
export function deliveryLine(order: Pick<Order, 'delivery_zone' | 'delivery_date' | 'delivery_slot'>): string {
  const when = order.delivery_date ? `${dayLabel(order.delivery_date)}${order.delivery_slot ? `, ${order.delivery_slot}` : ''}` : 'Usual delivery';
  return [order.delivery_zone, when].filter(Boolean).join(' · ');
}
