// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Mirrors the tables in supabase/schema.sql.

export const UNITS = ['kg', 'g', 'bunch', 'dozen', 'piece', 'litre', 'pack'] as const;
export type Unit = (typeof UNITS)[number];

/**
 * How much one "+" adds, the same for every product sold the same way (owner's rule, 2026-12-06):
 * 250 g at a time by weight (250 g, 500 g, 750 g, 1 kg, 1.25 kg…), whole bunches, dozens, pieces
 * and packs (never half a bunch). The database checks orders against the same steps.
 */
export const UNIT_STEP: Record<Unit, number> = { kg: 0.25, g: 250, bunch: 1, dozen: 1, piece: 1, litre: 0.5, pack: 1 };

export interface Product {
  id: number;
  name: string;
  /** a categories.name */
  category: string;
  unit: Unit;
  price: number;
  available: boolean;
  emoji: string | null;
  photo_url: string | null;
  /** short line under the name */
  note: string | null;
  /** longer text behind the ⓘ button */
  description: string | null;
  sort_order: number;
}

export const PRODUCT_FIELDS = 'id, name, category, unit, price, available, emoji, photo_url, note, description, sort_order';

/** The shop's "All" tile (and its route name), so no category may be called this. */
export const ALL_CATEGORY = 'All';

/** A tile on the shop's home screen. */
export interface Category {
  id: number;
  name: string;
  emoji: string | null;
  sort_order: number;
}

/** A delivery area and its fees in ₹ (0 = free). */
export interface DeliveryZone {
  id: number;
  name: string;
  /** the usual delivery */
  fee: number;
  /** when the customer picks their own date & time (owner's values: Channapatna and Ramanagara ₹25, Bangalore ₹300) */
  scheduled_fee: number;
  sort_order: number;
}

export interface Profile {
  id: string;
  full_name: string;
  /** the 10-digit mobile number they sign in with */
  phone: string | null;
  address: string | null;
  area: string | null;
  is_admin: boolean;
  /** has a password of their own (set by the database). Admin powers need both flags. */
  password_set: boolean;
}

export interface OrderItem {
  product_id: number;
  name: string;
  emoji: string | null;
  unit: Unit;
  qty: number;
  price: number;
}

export const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'harvesting',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** The single app_settings row, edited by admins in Farm → Settings. */
export interface AppSettings {
  /** digits with country code, e.g. 919876543210 */
  whatsapp_number: string | null;
  /** as shown to people, e.g. +91 98765 43210 */
  contact_phone: string | null;
  contact_email: string | null;
  location: string | null;
  /** handle without @ */
  instagram: string | null;
  /** YouTube channel: handle without @, or a full youtube.com link. Undefined until the database has the column. */
  youtube?: string | null;
  /** where the produce is grown, shown in each product's ⓘ info */
  harvest_place: string | null;
}

export interface Order {
  id: number;
  user_id: string;
  items: OrderItem[];
  /** produce at the prices of the moment; shown only to admins */
  total_estimate: number;
  status: OrderStatus;
  delivery_name: string | null;
  phone: string | null;
  address: string | null;
  note: string | null;
  delivery_zone: string | null;
  delivery_fee: number;
  /** YYYY-MM-DD when the customer chose a date and time, else null (usual delivery) */
  delivery_date: string | null;
  delivery_slot: string | null;
  created_at: string;
}
