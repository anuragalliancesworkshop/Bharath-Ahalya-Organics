// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// What produce costs when Bharath weighs it at harvest (his request, 2026-12-08). Customers pick
// 500 g of bananas or 1 kg of papaya; Bharath types what he actually picked in Farm → Orders (the
// Actual box). Until then a weighed line is a range; after that it's exact:
//   - everything but greens is sold by weight (the owner's rule, 2026-12-08: no pieces): until it's
//     weighed, the amount ± the farm's margin (500 g at ±10 %: 450–550 g);
//   - greens (leaf) are never weighed, and nor is anything an older order has by the piece (priced each).
// Each order item carries how it's weighed, copied by the database when the order is placed
// (supabase/schema.sql → orders_before_insert), so a bill never changes with the settings.
// Every amount here is a Range in ₹, already rounded for showing: a range to whole rupees (down and
// up), an exact amount to the paisa. So lines always add up to their totals.

import { money, qtyLabel } from './format';
import { doneQty, laterQty, nowQty, restQty, type OrderPart } from './partial';
import type { Order, OrderItem, OrderStatus } from './types';

/** The farm's ± margin before the database has the setting, and for orders from before 2026-12-08. */
export const DEFAULT_MARGIN = 10;

/** An amount in ₹ that may still change with the weighing: min = max once it's exact. */
export interface Range {
  min: number;
  max: number;
}

export const NONE: Range = { min: 0, max: 0 };
const paise = (n: number) => Math.round(n * 100) / 100;
const exact = (n: number): Range => ({ min: paise(n), max: paise(n) });
/** Whole rupees, down and up, unless it's exact. */
const between = (lo: number, hi: number): Range => (hi - lo < 0.005 ? exact(lo) : { min: Math.floor(lo + 1e-6), max: Math.ceil(hi - 1e-6) });
export const plus = (a: Range, b: Range): Range => ({ min: paise(a.min + b.min), max: paise(a.max + b.max) });
export const total = (ranges: Range[]) => ranges.reduce(plus, NONE);
export const isExact = (r: Range) => Math.abs(r.max - r.min) < 0.005;

/** "₹82.50", or "₹71 – ₹92" while it may still change. */
export function rangeLabel(r: Range): string {
  return isExact(r) ? money(r.min) : `${money(r.min)} – ${money(r.max)}`;
}

/**
 * How much an order item may weigh more or less than chosen until it's weighed at harvest, ± percent;
 * null if it's never weighed (its price is exact).
 */
export function varyOf(it: OrderItem): number | null {
  if (it.vary != null) return Number(it.vary);
  // Placed before 2026-12-08, when everything sold by weight had the Actual box.
  if (it.kind === undefined && (it.unit === 'kg' || it.unit === 'g')) return DEFAULT_MARGIN;
  return null;
}

export const isWeighed = (it: OrderItem) => varyOf(it) !== null;

/** What the Actual box takes: kg, or grams for something sold by the gram. */
export const weighUnit = (it: OrderItem): 'kg' | 'g' => (it.unit === 'g' ? 'g' : 'kg');

/** What `qty` of an item should weigh (in its own unit: kg, or g), or null if it isn't weighed. */
export function expectedWeight(it: OrderItem, qty: number): { min: number; max: number } | null {
  const vary = varyOf(it);
  return vary === null ? null : { min: qty * (1 - vary / 100), max: qty * (1 + vary / 100) };
}

/** ₹ for `qty` of an item (in its own unit) before it's weighed. */
export function estimate(it: OrderItem, qty: number): Range {
  if (qty <= 0) return NONE;
  const price = Number(it.price);
  const weight = expectedWeight(it, qty);
  return weight ? between(weight.min * price, weight.max * price) : exact(qty * price);
}

/** ₹ for a weighed amount (kg, or grams for something sold by the gram: the price is per that). */
const forWeight = (it: OrderItem, weight: number) => exact(weight * Number(it.price));

/** Delivered already: what was weighed, plus anything delivered unweighed at its range. */
export function doneAmount(it: OrderItem): Range {
  const done = doneQty(it);
  if (done <= 0) return NONE;
  if (!isWeighed(it)) return estimate(it, done);
  const covered = Math.min(Number(it.done_weighed ?? 0), done);
  const weighed = covered > 0 ? forWeight(it, Number(it.done_actual ?? 0)) : NONE;
  return plus(weighed, estimate(it, Math.round((done - covered) * 1000) / 1000));
}

/** This delivery: exact once its weight is typed in. */
export function nowAmount(it: OrderItem): Range {
  const now = nowQty(it);
  if (now <= 0) return NONE;
  return isWeighed(it) && it.actual != null ? forWeight(it, Number(it.actual)) : estimate(it, now);
}

/** ₹ for one line of an order's parts (orderParts in lib/partial.ts). Coming later and not delivered aren't weighed yet. */
export function partAmount(key: OrderPart['key'], it: OrderItem, qty: number): Range {
  if (key === 'done') return doneAmount(it);
  if (key === 'now') return nowAmount(it);
  return estimate(it, qty);
}

/** What the customer pays for an item: not what didn't come when an order was closed, nothing when it's cancelled. */
export function itemAmount(it: OrderItem, status: OrderStatus): Range {
  switch (status) {
    case 'cancelled':
      return NONE;
    case 'delivered':
      // In one go (plain), or over several deliveries (each item then has `done`).
      return it.done !== undefined ? doneAmount(it) : nowAmount(it);
    case 'partly_delivered':
      return plus(doneAmount(it), estimate(it, restQty(it)));
    default:
      return total([doneAmount(it), nowAmount(it), estimate(it, laterQty(it))]);
  }
}

/** The produce on an order, without delivery. */
export const produceAmount = (order: Pick<Order, 'items' | 'status'>) => total(order.items.map((it) => itemAmount(it, order.status)));

// ── What the customer chose, against what was weighed (Bharath's request, 2026-12-08) ──
// The bill shows the order as chosen, then as it came out after weighing, with each item's + / −.

/** ₹ for `qty` of an item (in its own unit) as the customer chose it, before any weighing: the amount × the price. */
export function chosenAmount(it: OrderItem, qty: number = Number(it.qty)): number {
  return qty <= 0 ? 0 : paise(qty * Number(it.price));
}

/** "+ ₹4", "− ₹10". */
export const signedMoney = (n: number) => `${n > 0 ? '+' : '−'} ${money(Math.abs(n))}`;

/**
 * What a line of an order weighed, once all of it is weighed (in weighUnit), else null. `key`: the
 * part of the order the line is in (plain lists: 'now', or 'done' once it came over several deliveries).
 */
export function lineWeight(key: OrderPart['key'], it: OrderItem): number | null {
  if (!isWeighed(it)) return null;
  if (key === 'now') return it.actual != null && nowQty(it) > 0 ? Number(it.actual) : null;
  if (key === 'done') {
    const done = doneQty(it);
    return done > 0 && Number(it.done_weighed ?? 0) >= done ? Number(it.done_actual ?? 0) : null;
  }
  return null;
}

/** Some of the item is weighed already: in this delivery, or one made before. */
export const hasWeight = (it: OrderItem) =>
  isWeighed(it) && ((it.actual != null && nowQty(it) > 0) || Number(it.done_weighed ?? 0) > 0);

/**
 * The weighing's + / − on a line: what its weighed part costs, against what the customer chose
 * for that part. 0 while none of it is weighed.
 */
export function weighDiff(key: OrderPart['key'], it: OrderItem): number {
  if (!isWeighed(it)) return 0;
  if (key === 'now') {
    const now = nowQty(it);
    return it.actual != null && now > 0 ? paise(forWeight(it, Number(it.actual)).min - chosenAmount(it, now)) : 0;
  }
  if (key === 'done') {
    const covered = Math.min(Number(it.done_weighed ?? 0), doneQty(it));
    return covered > 0 ? paise(forWeight(it, Number(it.done_actual ?? 0)).min - chosenAmount(it, covered)) : 0;
  }
  return 0;
}

/**
 * The bill's sum, before delivery: what was chosen, + / − for the weighing, − what wasn't
 * delivered when the order was closed. `produce`: produceAmount(order). Once nothing is left to
 * weigh, the weighing is what's left over, so the rows add up to the total to the paisa; until
 * then it's the + / − of what's weighed so far (the total is still a range).
 */
export function billSum(order: Pick<Order, 'items' | 'status'>, produce: Range) {
  const items = order.items;
  const add = (f: (it: OrderItem) => number) => paise(items.reduce((s, it) => s + f(it), 0));
  const chosen = add((it) => chosenAmount(it));
  // Closed without the rest: only a split order's items (they all have `done`) can miss a part.
  const missed = order.status === 'delivered' ? add((it) => (it.done !== undefined ? chosenAmount(it, restQty(it)) : 0)) : 0;
  const weighing = isExact(produce) ? paise(produce.min - chosen + missed) : add((it) => weighDiff('done', it) + weighDiff('now', it));
  return { chosen, weighing, missed, weighed: items.some(hasWeight) };
}

// ── One number, never a range (owner's rule, 2026-12-08: "don't show the amount varying") ──
// Customers never see a min–max range or "may vary" note; only what they chose, or, once weighed,
// the real amount. Farm (admin) screens still show ranges: that uncertainty is useful to Bharath.

/** `range`, once it's exact (weighed); else `chosen`, what was picked for it — never a range. */
export const settledAmount = (range: Range, chosen: number): number => (isExact(range) ? range.min : paise(chosen));

/** The produce total a customer is shown: real where weighed, what they chose otherwise, never a range. */
export function settledProduce(order: Pick<Order, 'items' | 'status'>): number {
  const produce = produceAmount(order);
  const sum = billSum(order, produce);
  return paise(sum.chosen + sum.weighing - sum.missed);
}

/** What the customer owes in all: settledProduce + delivery; 0 if cancelled. */
export function payableTotal(order: Pick<Order, 'items' | 'status' | 'delivery_fee'>): number {
  if (order.status === 'cancelled') return 0;
  return paise(settledProduce(order) + Number(order.delivery_fee ?? 0));
}

/**
 * How a line of an order or bill shows its amount: once weighed, the weight it came to, with what
 * the customer chose under it ("You chose 500 g", or "500 g of your 1 kg" for one delivery of a
 * split order). Before that: the amount, with weightNote.
 */
export function lineLabel(key: OrderPart['key'], it: OrderItem, qty: number): { qty: string; note: string | null } {
  const weight = lineWeight(key, it);
  if (weight === null) return { qty: qtyLabel(qty, it.unit), note: weightNote(key, it) };
  const whole = Number(it.qty);
  return {
    qty: weightLabel(weight, weighUnit(it)),
    note: qty === whole ? `You chose ${qtyLabel(qty, it.unit)}` : `${qtyLabel(qty, it.unit)} of your ${qtyLabel(whole, it.unit)}`,
  };
}

/** "455 g" or "3.751 kg" (to the gram) for a weight in kg; grams as they are. */
export function weightLabel(weight: number, unit: 'kg' | 'g' = 'kg'): string {
  const grams = unit === 'kg' ? weight * 1000 : weight;
  return grams < 1000 ? `${Math.round(grams)} g` : `${Number((grams / 1000).toFixed(3))} kg`;
}

/**
 * The small line under an item on an order or bill that isn't shown at its weight (lineLabel): what
 * it, or the weighed part of it, weighed; else null. `key`: the part of the order the line is in
 * (plain lists: 'now', or 'done' once the item came over several deliveries).
 */
export function weightNote(key: OrderPart['key'], it: OrderItem): string | null {
  const unit = weighUnit(it);
  if (key === 'now' && isWeighed(it) && it.actual != null && nowQty(it) > 0) return `Weighed ${weightLabel(Number(it.actual), unit)}`;
  if (key === 'done' && isWeighed(it) && Number(it.done_weighed ?? 0) > 0) {
    const weight = weightLabel(Number(it.done_actual ?? 0), unit);
    const covered = Number(it.done_weighed);
    // Some deliveries went unweighed: say which part the weight is for.
    return covered >= doneQty(it) ? `Weighed ${weight}` : `${qtyLabel(covered, it.unit)} of it weighed ${weight}`;
  }
  return null;
}

/**
 * What Bharath typed in the Actual box, in the box's unit (kg, or g for something sold by the gram).
 * "0.455", "4.5", "3.751" are kg; "455" or "3751" are read as grams (nothing from this farm weighs
 * 100 kg); "455 g" and "3.7 kg" work too. null if it isn't a weight.
 */
export function parseWeight(input: string, unit: 'kg' | 'g'): number | null {
  const m = input.trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d*)?|\.\d+)\s*(kg|g)?$/);
  if (!m) return null;
  let n = Number(m[1]);
  if (unit === 'kg' && (m[2] === 'g' || (!m[2] && n >= 100))) n /= 1000;
  if (unit === 'g' && m[2] === 'kg') n *= 1000;
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
}

/** A typed weight less than half, or more than double, what this delivery should weigh: worth a second look. */
export function farOff(it: OrderItem, weight: number): boolean {
  const expected = expectedWeight(it, nowQty(it));
  return !!expected && expected.max > 0 && (weight < expected.min / 2 || weight > expected.max * 2);
}
