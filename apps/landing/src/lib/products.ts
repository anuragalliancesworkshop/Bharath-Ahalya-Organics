// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// What the farm sells: the same products and categories as the ordering app, read from the database
// when the site is built. Admins change them in the app (Farm → Products / Categories); the site
// shows the change after its next deploy. Like the contact details, a failed read fails the build
// on purpose, so Vercel keeps the last good version live.
//
// Stock and prices change too often for a page that's only rebuilt now and then, so the site shows
// neither. The items are for show only (owner's request, 2026-12-06): ordering happens in the app.

import { backend } from "@ahalya/brand/backend";

export interface Product {
  id: number;
  name: string;
  emoji: string;
  category: string;
  note: string;
}

async function read<T>(path: string): Promise<T[]> {
  const res = await fetch(`${backend.supabaseUrl}/rest/v1/${path}`, { headers: { apikey: backend.supabaseKey } });
  if (!res.ok) throw new Error(`Couldn't read ${path.split("?")[0]} from Supabase (HTTP ${res.status}): ${await res.text()}`);
  return (await res.json()) as T[];
}

const [productRows, categoryRows] = await Promise.all([
  read<{ id: number; name: string; emoji: string | null; category: string; note: string | null }>(
    "products?select=id,name,emoji,category,note&order=sort_order,name",
  ),
  read<{ name: string }>("categories?select=name&order=sort_order,name"),
]);

// The app's category order; a product whose category isn't in the table goes last, as in the app.
const rank = new Map(categoryRows.map((c, i) => [c.name, i]));
const order = (category: string) => rank.get(category) ?? rank.size;

/** Every product, grouped in the app's category order. */
export const products: Product[] = productRows
  .map((p) => ({ id: p.id, name: p.name, emoji: p.emoji || "🌱", category: p.category, note: p.note ?? "" }))
  .sort((a, b) => order(a.category) - order(b.category));

/** Categories that have products (empty ones are hidden, as in the app), in the app's order. */
export const categories: string[] = [...new Set(products.map((p) => p.category))];
