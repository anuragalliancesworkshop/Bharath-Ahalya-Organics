// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

import { useCallback, useEffect, useState } from 'react';

import { friendlyError } from './format';
import { supabase } from './supabase';
import { FARM_POINTS, POINT_COUNT, PRODUCT_FIELDS, type Category, type DeliveryZone, type Product } from './types';

/**
 * Numeric columns can arrive as strings; make them numbers. A product read before the database had
 * `shown` and `points` is shown, with the farm's general points. `kind` and the weight of one piece
 * stay missing until the database has them (2026-12-08), so the product editor knows to leave them out.
 */
export const toProduct = (p: Product): Product => ({
  ...p,
  price: Number(p.price),
  shown: p.shown !== false,
  points: Array.from({ length: POINT_COUNT }, (_, i) => p.points?.[i]?.trim() || FARM_POINTS[i]),
  ...(p.piece_min_g != null && p.piece_max_g != null ? { piece_min_g: Number(p.piece_min_g), piece_max_g: Number(p.piece_max_g) } : {}),
});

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
// Every column ("*"), so checkout still loads if the app is live before the database has
// scheduled_fee (added 2026-12-06); until then a chosen date & time costs the usual fee.
const zones: Source<DeliveryZone> = {
  fetch: () => supabase.from('delivery_zones').select('*').order('sort_order').order('name'),
  map: (z) => ({ ...z, fee: Number(z.fee), scheduled_fee: Number(z.scheduled_fee ?? z.fee) }),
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
