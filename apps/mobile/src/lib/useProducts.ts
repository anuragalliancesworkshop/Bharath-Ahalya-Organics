// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { useCallback, useEffect, useState } from 'react';

import { friendlyError } from './format';
import { supabase } from './supabase';
import type { Product } from './types';

/** Loads the product list from Supabase, with pull-to-refresh support. */
export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, category, unit, price, step, available, emoji, photo_url, note, sort_order')
      .order('sort_order')
      .order('name');
    if (error) setError(friendlyError(error.message));
    else {
      setError(null);
      setProducts((data ?? []).map((p) => ({ ...p, price: Number(p.price), step: Number(p.step) })) as Product[]);
    }
    return (data ?? []) as Product[];
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { products, loading, refreshing, error, refresh, reload: load };
}
