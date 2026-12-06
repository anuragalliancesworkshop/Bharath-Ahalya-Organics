// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { useCallback, useEffect, useState } from 'react';

import { friendlyError } from './format';
import { supabase } from './supabase';
import { PRODUCT_FIELDS, type Category, type DeliveryZone, type Product } from './types';

/** Numeric columns can arrive as strings; make them numbers. */
export const toProduct = (p: Product): Product => ({ ...p, price: Number(p.price), step: Number(p.step) });

interface Source<T> {
  fetch: () => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  map: (row: T) => T;
}

const products: Source<Product> = {
  fetch: () => supabase.from('products').select(PRODUCT_FIELDS).order('sort_order').order('name'),
  map: toProduct,
};
const categories: Source<Category> = {
  fetch: () => supabase.from('categories').select('id, name, emoji, sort_order').order('sort_order').order('name'),
  map: (c) => c,
};
const zones: Source<DeliveryZone> = {
  fetch: () => supabase.from('delivery_zones').select('id, name, fee, sort_order').order('sort_order').order('name'),
  map: (z) => ({ ...z, fee: Number(z.fee) }),
};

/** Loads a table from Supabase, with pull-to-refresh support. */
function useTable<T>(source: Source<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, error } = await source.fetch();
    if (error) {
      setError(friendlyError(error.message));
      return null;
    }
    const next = ((data ?? []) as T[]).map(source.map);
    setError(null);
    setRows(next);
    return next;
  }, [source]);

  useEffect(() => {
    reload().finally(() => setLoading(false));
  }, [reload]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  /** Put a saved row straight into the list, without fetching the whole table again. */
  const replace = useCallback(
    (row: T & { id: unknown }) => setRows((rs) => rs.map((r) => ((r as T & { id: unknown }).id === row.id ? source.map(row) : r))),
    [source],
  );

  return { rows, loading, refreshing, error, refresh, reload, replace };
}

export function useProducts() {
  const { rows, ...rest } = useTable(products);
  return { products: rows, ...rest };
}

export function useCategories() {
  const { rows, ...rest } = useTable(categories);
  return { categories: rows, ...rest };
}

export function useZones() {
  const { rows, ...rest } = useTable(zones);
  return { zones: rows, ...rest };
}
