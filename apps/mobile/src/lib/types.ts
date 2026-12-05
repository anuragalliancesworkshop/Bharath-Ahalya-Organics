// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Mirrors the tables in supabase/schema.sql.

export type Unit = 'kg' | 'g' | 'bunch' | 'dozen' | 'piece' | 'litre' | 'pack';

export interface Product {
  id: number;
  name: string;
  category: string;
  unit: Unit;
  price: number;
  step: number;
  available: boolean;
  emoji: string | null;
  photo_url: string | null;
  note: string | null;
  sort_order: number;
}

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  area: string | null;
  is_admin: boolean;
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

export interface AppSettings {
  whatsapp_number: string | null;
}

export interface Order {
  id: number;
  user_id: string;
  items: OrderItem[];
  total_estimate: number;
  status: OrderStatus;
  delivery_name: string | null;
  phone: string | null;
  address: string | null;
  note: string | null;
  created_at: string;
}
