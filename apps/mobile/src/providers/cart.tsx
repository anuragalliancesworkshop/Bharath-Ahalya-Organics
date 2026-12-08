// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { roughPrice } from '@/lib/pricing';
import { storage } from '@/lib/storage';
import { UNIT_STEP, type Product, type Unit } from '@/lib/types';

export interface CartLine {
  product: Product;
  qty: number;
}

interface CartState {
  lines: CartLine[];
  count: number;
  /** a rough ₹ (pieces priced by the kilo at the middle of their weight); not shown to customers */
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

/** One "+" for this product: 250 g, one bunch… (see UNIT_STEP). */
const stepOf = (product: Product) => UNIT_STEP[product.unit] ?? 1;

/** A quantity snapped to the product's steps, at least one step, and at least min_qty if set. */
const onSteps = (qty: number, product: Product) => {
  const step = stepOf(product);
  const min = product.min_qty ?? 0;
  const snapped = round(Math.max(step, Math.round(qty / step) * step));
  return min > 0 && snapped < min ? round(Math.ceil(min / step) * step) : snapped;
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

  const add = useCallback((product: Product) => {
    setDropped([]); // the "removed from your cart" notice has been seen
    setItems((prev) => {
      const current = prev[product.id]?.qty ?? 0;
      const step = stepOf(product);
      const min = product.min_qty ?? 0;
      // First add: start at min_qty when it's larger than one step.
      const qty = current === 0 && min > step ? round(min) : round(current + step);
      return { ...prev, [product.id]: { product, qty } };
    });
  }, []);

  const remove = useCallback((product: Product) => {
    setItems((prev) => {
      const current = prev[product.id]?.qty ?? 0;
      const step = stepOf(product);
      const min = product.min_qty ?? 0;
      const qty = round(current - step);
      const next = { ...prev };
      // Remove from cart entirely if qty would drop below min_qty (or zero).
      if (qty <= 0 || (min > 0 && qty < min)) delete next[product.id];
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
        // Sold a different way now (by the piece instead of by the kg): the old amount means nothing
        // in the new unit (4 kg isn't 4 pieces), so it comes out and the customer adds it again.
        else if (fresh.unit !== line.product.unit) dropped.push(`${fresh.name} (now sold ${SOLD_BY[fresh.unit]}: please add it again)`);
        // On the product's steps: a cart saved before a rule change (0.5 bunch).
        else next[fresh.id] = { product: fresh, qty: onSteps(line.qty, fresh) };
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
            // how it's weighed (a weight of one piece set or changed in Farm → Products)
            p.kind !== was?.kind ||
            p.piece_min_g !== was?.piece_min_g ||
            p.piece_max_g !== was?.piece_max_g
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
      total: round(lines.reduce((sum, l) => sum + roughPrice(l.product, l.qty), 0)),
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
