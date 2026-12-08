// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// How much of a product goes in a cart (the shop's − / +, and Farm → Users → Create account): one step
// at a time (UNIT_STEP: 250 g, a bunch…), never under the product's minimum. Papaya starts at 1 kg,
// then 1.25, 1.5… (owner's rule, 2026-12-08: one papaya is never 250 or 500 g). The database refuses
// anything else (supabase/schema.sql → orders_before_insert).

import { qtyLabel } from './format';
import { UNIT_STEP, type Product } from './types';

type Sized = Pick<Product, 'unit' | 'min_qty'>;

const round = (n: number) => Math.round(n * 100) / 100;

/** One "+": 250 g, one bunch… */
export const stepOf = (p: Pick<Product, 'unit'>) => UNIT_STEP[p.unit] ?? 1;

/** The least that can be ordered: the product's minimum (up to whole steps), else one step. */
export function leastQty(p: Sized): number {
  const step = stepOf(p);
  const min = Number(p.min_qty ?? 0);
  return min > step ? round(Math.ceil(round(min / step)) * step) : step;
}

/** After "+": the least on the first tap (1 kg of papaya), then one step more. */
export const moreQty = (p: Sized, qty: number) => (qty <= 0 ? leastQty(p) : round(qty + stepOf(p)));

/** After "−": one step less, or 0 (out of the cart) once it would go under the least. */
export function lessQty(p: Sized, qty: number): number {
  const next = round(qty - stepOf(p));
  return next < leastQty(p) ? 0 : next;
}

/** A quantity on the product's steps, and at least the least: for a cart saved before a rule changed (0.5 bunch). */
export function onSteps(p: Sized, qty: number): number {
  const step = stepOf(p);
  return Math.max(leastQty(p), round(Math.round(qty / step) * step));
}

/** Under a minimum set since it went in the cart (500 g of papaya, now from 1 kg)? The cart takes it
 *  out and says why (providers/cart.tsx → sync), rather than doubling it without a word. */
export const underMin = (p: Sized, qty: number) => leastQty(p) > stepOf(p) && qty < leastQty(p);

/** "Minimum 1 kg", for a product whose minimum is more than one step; else null. */
export const minNote = (p: Sized) => (leastQty(p) > stepOf(p) ? `Minimum ${qtyLabel(leastQty(p), p.unit)}` : null);
