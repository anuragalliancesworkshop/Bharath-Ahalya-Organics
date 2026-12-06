// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// The Shop tab's data, shared by its two screens (category tiles and a category's products):
// loaded once, refreshed on pull-down, and kept in step with the cart.

import { createContext, useContext, useEffect, type ReactNode } from 'react';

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

  // Keep the cart's items in step with the latest list; drop anything now out of stock.
  useEffect(() => {
    if (p.products.length) sync(p.products);
  }, [p.products, sync]);

  const value: ShopState = {
    products: p.products,
    categories: c.categories,
    loading: p.loading || c.loading,
    refreshing: p.refreshing || c.refreshing,
    error: p.error ?? c.error,
    dropped,
    refresh: async () => {
      await Promise.all([p.refresh(), c.refresh()]);
    },
    reload: async () => {
      await Promise.all([p.reload(), c.reload()]);
    },
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopState {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside <ShopProvider>');
  return ctx;
}
