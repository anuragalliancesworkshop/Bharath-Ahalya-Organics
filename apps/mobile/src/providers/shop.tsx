// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The Shop tab's data, shared by its two screens (category tiles and a category's products):
// loaded once, refreshed on pull-down, and kept in step with the cart.

import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';

import type { Category, Product } from '@/lib/types';
import { useCategories, useProducts } from '@/lib/useProducts';
import { useCart } from '@/providers/cart';

interface ShopState {
  products: Product[];
  categories: Category[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  /** names removed from the cart because they went out of stock */
  dropped: string[];
  refresh: () => Promise<void>;
  /** quiet reload (no spinner), e.g. when the tab comes back into view */
  reload: () => Promise<void>;
}

const ShopContext = createContext<ShopState | null>(null);

export function ShopProvider({ children }: { children: ReactNode }) {
  const p = useProducts();
  const c = useCategories();
  const { sync, dropped } = useCart();

  // Only what's shown in the shop. Customers never get hidden products from the database; an admin
  // does (to manage them in the Farm tab), so they're left out here too: the shop looks the same to all.
  const products = useMemo(() => p.products.filter((x) => x.shown), [p.products]);

  // Keep the cart's items in step with the latest list; drop anything now out of stock or hidden.
  useEffect(() => {
    if (p.products.length) sync(p.products);
  }, [p.products, sync]);

  // These must stay the same functions from one render to the next. The shop home reloads when it
  // comes into view (useFocusEffect), which runs again whenever `reload` changes. When they were
  // made fresh on every render, each reload's result re-rendered, made a new `reload` and reloaded
  // again: about 15 requests a second each for products and categories, nonstop, with the
  // "Can't reach the farm" notice flickering whenever one failed (owner's videos, 2026-12-06).
  const { refresh: refreshProducts, reload: reloadProducts } = p;
  const { refresh: refreshCategories, reload: reloadCategories } = c;
  const refresh = useCallback(async () => {
    await Promise.all([refreshProducts(), refreshCategories()]);
  }, [refreshProducts, refreshCategories]);
  const reload = useCallback(async () => {
    await Promise.all([reloadProducts(), reloadCategories()]);
  }, [reloadProducts, reloadCategories]);

  const loading = p.loading || c.loading;
  const refreshing = p.refreshing || c.refreshing;
  const error = p.error ?? c.error;
  const value = useMemo<ShopState>(
    () => ({ products, categories: c.categories, loading, refreshing, error, dropped, refresh, reload }),
    [products, c.categories, loading, refreshing, error, dropped, refresh, reload],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopState {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside <ShopProvider>');
  return ctx;
}
