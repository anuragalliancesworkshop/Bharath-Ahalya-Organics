// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { storage } from '@/lib/storage';
import type { Product } from '@/lib/types';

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
      const qty = round((prev[product.id]?.qty ?? 0) + Number(product.step));
      return { ...prev, [product.id]: { product, qty } };
    });
  }, []);

  const remove = useCallback((product: Product) => {
    setItems((prev) => {
      const current = prev[product.id]?.qty ?? 0;
      const qty = round(current - Number(product.step));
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
        if (!fresh || !fresh.available) dropped.push(line.product.name);
        else next[fresh.id] = { product: fresh, qty: line.qty };
      }
      const changed =
        dropped.length > 0 ||
        Object.values(next).some((l) => l.product.price !== items[l.product.id]?.product.price);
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
