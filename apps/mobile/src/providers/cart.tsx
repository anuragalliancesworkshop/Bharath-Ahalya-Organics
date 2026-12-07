// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { storage } from '@/lib/storage';
import { UNIT_STEP, type Product } from '@/lib/types';

export interface CartLine {
  product: Product;
  qty: number;
}

interface CartState {
  lines: CartLine[];
  count: number;
  total: number;
  qtyOf: (productId: number) => number;
  add: (product: Product) => void;
  remove: (product: Product) => void;
  drop: (productId: number) => void;
  clear: () => void;
  /** Refresh prices/stock from the latest product list; drops items that are no longer available. Returns names dropped. */
  sync: (products: Product[]) => string[];
  /** names the last sync dropped (out of stock or removed), to tell the customer */
  dropped: string[];
}

const KEY = 'ahalya-cart-v1';
const CartContext = createContext<CartState | null>(null);

const round = (n: number) => Math.round(n * 100) / 100;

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
        if (!fresh || !fresh.available || !fresh.shown) dropped.push(line.product.name);
        // On the product's steps: a cart saved before a rule change (0.5 bunch) or a unit change.
        else next[fresh.id] = { product: fresh, qty: onSteps(line.qty, fresh) };
      }
      const changed =
        dropped.length > 0 ||
        Object.values(next).some((l) => {
          const old = items[l.product.id];
          return l.product.price !== old?.product.price || l.product.unit !== old?.product.unit || l.qty !== old?.qty;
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
