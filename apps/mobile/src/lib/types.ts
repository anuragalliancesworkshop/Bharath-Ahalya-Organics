// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Mirrors the tables in supabase/schema.sql.

export const UNITS = ['kg', 'g', 'bunch', 'dozen', 'piece', 'litre', 'pack'] as const;
export type Unit = (typeof UNITS)[number];

export interface Product {
  id: number;
  name: string;
  /** a categories.name */
  category: string;
  unit: Unit;
  price: number;
  step: number;
  available: boolean;
  emoji: string | null;
  photo_url: string | null;
  /** short line under the name */
  note: string | null;
  /** longer text behind the ⓘ button */
  description: string | null;
  sort_order: number;
}

export const PRODUCT_FIELDS = 'id, name, category, unit, price, step, available, emoji, photo_url, note, description, sort_order';

/** The shop's "All" tile (and its route name), so no category may be called this. */
export const ALL_CATEGORY = 'All';

/** A tile on the shop's home screen. */
export interface Category {
  id: number;
  name: string;
  emoji: string | null;
  sort_order: number;
}

/** A delivery area and its fee (0 = free). */
export interface DeliveryZone {
  id: number;
  name: string;
  fee: number;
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
  /** where the produce is grown, shown in each product's ⓘ info */
  harvest_place: string | null;
  /** ₹ when the customer picks their own delivery date and time (any area) */
  scheduled_delivery_fee: number;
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
