// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { qtyLabel } from '@/lib/format';
import { leastQty, lessQty, moreQty, onSteps, underMin } from '@/lib/quantity';
import { storage } from '@/lib/storage';
import type { Product, Unit } from '@/lib/types';

export interface CartLine {
  product: Product;
  qty: number;
}

interface CartState {
  lines: CartLine[];
  count: number;
  /** ₹ at the shop's prices, before weighing; not shown to customers */
  total: number;
  qtyOf: (productId: number) => number;
  add: (product: Product) => void;
  remove: (product: Product) => void;
  drop: (productId: number) => void;
  clear: () => void;
  /** Refresh prices/stock from the latest product list; drops items that are no longer available. Returns names dropped. */
  sync: (products: Product[]) => string[];
  /** what the last sync took out of the cart, each with its reason ("Papaya (no longer available)"), to tell the customer */
  dropped: string[];
}

const KEY = 'ahalya-cart-v1';
const CartContext = createContext<CartState | null>(null);

const round = (n: number) => Math.round(n * 100) / 100;

/** How each unit is sold, for the notice when a product's unit changes. */
const SOLD_BY: Record<Unit, string> = {
  kg: 'by the kg',
  g: 'by weight',
  bunch: 'by the bunch',
  dozen: 'by the dozen',
  piece: 'by the piece',
  litre: 'by the litre',
  pack: 'by the pack',
};

function load(): Record<number, CartLine> {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<number, CartLine>) : {};
  } catch {
    return {};
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Record<number, CartLine>>(load);
  const [dropped, setDropped] = useState<string[]>([]);

  // The cart lives on the phone, so it survives closing the app.
  useEffect(() => {
    try {
      storage?.setItem(KEY, JSON.stringify(items));
    } catch {
      // storage unavailable (private browsing): cart just won't persist
    }
  }, [items]);

  // One step at a time (lib/quantity.ts); the first "Add" is the product's minimum (1 kg of papaya).
  const add = useCallback((product: Product) => {
    setDropped([]); // the "removed from your cart" notice has been seen
    setItems((prev) => ({ ...prev, [product.id]: { product, qty: moreQty(product, prev[product.id]?.qty ?? 0) } }));
  }, []);

  // Out of the cart once it would go under the minimum (or zero).
  const remove = useCallback((product: Product) => {
    setItems((prev) => {
      const qty = lessQty(product, prev[product.id]?.qty ?? 0);
      const next = { ...prev };
      if (qty <= 0) delete next[product.id];
      else next[product.id] = { product, qty };
      return next;
    });
  }, []);

  const drop = useCallback((productId: number) => {
    setItems((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setItems({});
    setDropped([]);
  }, []);

  const sync = useCallback(
    (products: Product[]) => {
      const byId = new Map(products.map((p) => [p.id, p]));
      const dropped: string[] = [];
      const next: Record<number, CartLine> = {};
      for (const line of Object.values(items)) {
        const fresh = byId.get(line.product.id);
        if (!fresh || !fresh.available || !fresh.shown) dropped.push(`${line.product.name} (no longer available)`);
        // Sold a different way now (by the kg instead of by the piece): the old amount means nothing
        // in the new unit (4 pieces aren't 4 kg), so it comes out and the customer adds it again.
        else if (fresh.unit !== line.product.unit) dropped.push(`${fresh.name} (now sold ${SOLD_BY[fresh.unit]}: please add it again)`);
        // Under a minimum set since (500 g of papaya, now from 1 kg): out, with the reason, rather than
        // doubled without a word; the next Add starts at the minimum.
        else if (underMin(fresh, line.qty)) dropped.push(`${fresh.name} (now from ${qtyLabel(leastQty(fresh), fresh.unit)}: please add it again)`);
        // On the product's steps: a cart saved before a rule change (0.5 bunch).
        else next[fresh.id] = { product: fresh, qty: onSteps(fresh, line.qty) };
      }
      const changed =
        dropped.length > 0 ||
        Object.values(next).some((l) => {
          const old = items[l.product.id];
          const p = l.product;
          const was = old?.product;
          return (
            p.price !== was?.price ||
            p.unit !== was?.unit ||
            l.qty !== old?.qty ||
            // its minimum (the cart's − / + read it from here) and how it's weighed
            p.min_qty !== was?.min_qty ||
            p.kind !== was?.kind
          );
        });
      if (changed) setItems(next);
      if (dropped.length) setDropped(dropped);
      return dropped;
    },
    [items],
  );

  const value = useMemo<CartState>(() => {
    const lines = Object.values(items).sort((a, b) => a.product.sort_order - b.product.sort_order);
    return {
      lines,
      count: lines.length,
      total: round(lines.reduce((sum, l) => sum + l.qty * Number(l.product.price), 0)),
      qtyOf: (id) => items[id]?.qty ?? 0,
      add,
      remove,
      drop,
      clear,
      sync,
      dropped,
    };
  }, [items, add, remove, drop, clear, sync, dropped]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
