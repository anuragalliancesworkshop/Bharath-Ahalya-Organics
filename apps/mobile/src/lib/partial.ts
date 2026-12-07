// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Partial delivery (Bharath's request, 2026-12-07). While harvesting, Bharath can keep part of an
// item back for a later delivery (250 g of a 500 g banana, or all of it). It stays one order, with
// one number. The database keeps the amounts on each item and checks every change
// (supabase/schema.sql → orders_before_update); this turns them into what each side sees.

import { dayLabel, isoDate } from './delivery';
import type { Order, OrderItem } from './types';

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Delivered already, in an earlier delivery. */
export const doneQty = (it: OrderItem) => Number(it.done ?? 0);
/** Kept back from the delivery being harvested now. */
export const laterQty = (it: OrderItem) => Number(it.later ?? 0);
/** In the delivery being harvested now (or out for delivery). */
export const nowQty = (it: OrderItem) => round(Number(it.qty) - doneQty(it) - laterQty(it));
/** Not delivered yet. */
export const restQty = (it: OrderItem) => round(Number(it.qty) - doneQty(it));

/** The items with `index` keeping `later` back (0 = none), as the database expects them. */
export function withLater(items: OrderItem[], index: number, later: number): OrderItem[] {
  return items.map((it, i) => {
    if (i !== index) return it;
    const next = { ...it };
    if (later > 0) next.later = round(later);
    else delete next.later;
    return next;
  });
}

/** Effective qty for billing: the actual weighed amount, or the ordered qty if not set. */
export const actualQty = (it: OrderItem) => Number(it.actual ?? it.qty);

/** The items with `index` using `actual` weight (null = remove the override). */
export function withActual(items: OrderItem[], index: number, actual: number | null): OrderItem[] {
  return items.map((it, i) => {
    if (i !== index) return it;
    const next = { ...it };
    if (actual !== null && actual >= 0) next.actual = round(actual);
    else delete next.actual;
    return next;
  });
}

export interface OrderPart {
  key: 'done' | 'now' | 'later' | 'missed';
  title: string;
  /** for the customer, under the part */
  note?: string;
  lines: { item: OrderItem; qty: number }[];
}

/**
 * The order in parts once it's been split (delivered already · this delivery · coming later), or
 * null for an order that goes, or went, in one go: that shows as a plain list.
 */
export function orderParts(order: Pick<Order, 'items' | 'status' | 'delivery_date'>, now = new Date()): OrderPart[] | null {
  const { items, status } = order;
  if (status === 'cancelled' || !items.some((it) => it.done !== undefined || it.later !== undefined)) return null;
  const part = (key: OrderPart['key'], title: string, qty: (it: OrderItem) => number, note?: string): OrderPart => ({
    key,
    title,
    note,
    lines: items.map((item) => ({ item, qty: qty(item) })).filter((l) => l.qty > 0),
  });
  const later = 'Bharath will bring these on another day.';
  let parts: OrderPart[];
  if (status === 'partly_delivered') {
    parts = [part('done', 'Delivered', doneQty), part('later', 'Coming later', restQty, later)];
  } else if (status === 'delivered') {
    if (!items.some((it) => restQty(it) > 0)) return null; // everything arrived, over two deliveries or more
    parts = [part('done', 'Delivered', doneQty), part('missed', 'Not delivered', restQty)];
  } else {
    // Harvesting or out for delivery: today, unless the customer chose a later day.
    const day = order.delivery_date && order.delivery_date > isoDate(now) ? order.delivery_date : null;
    parts = [
      part('done', 'Delivered already', doneQty),
      part('now', day ? `Coming on ${dayLabel(day)}` : 'Coming today', nowQty),
      part('later', 'Coming later', laterQty, later),
    ];
  }
  return parts.filter((p) => p.lines.length);
}
