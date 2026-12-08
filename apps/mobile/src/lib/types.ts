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

/**
 * Bharath's three kinds of produce (2026-12-08): solo, one big piece at a time (papaya, coconut);
 * group, many at a time (bananas, onions, mushroom); leaf, greens, never weighed. Solo and group
 * produce is always sold by weight (the owner's rule, 2026-12-08: no pieces) and weighed at harvest
 * (lib/pricing.ts); the database refuses anything else (products_sold_by_weight).
 */
export const KINDS = ['solo', 'group', 'leaf'] as const;
export type Kind = (typeof KINDS)[number];

/** How solo and group produce can be sold: by weight only. Greens (leaf) can be sold any way. */
export const WEIGHT_UNITS: readonly Unit[] = ['kg', 'g'];
export const unitsFor = (kind: Kind | undefined): readonly Unit[] => (kind === undefined || kind === 'leaf' ? UNITS : WEIGHT_UNITS);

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
  /** false = hidden from the shop (out of season): only admins get it from the database */
  shown: boolean;
  /** what the ⓘ button shows: always exactly three bullet points (POINT_COUNT) */
  points: string[];
  sort_order: number;
  /**
   * minimum order quantity, in whole steps: customers can't order less (null = no minimum beyond one
   * step). Papaya: 1 kg (owner's rule, 2026-12-08). The database refuses orders under it.
   */
  min_qty?: number | null;
  /** solo, group or leaf. Undefined until the database has the column (2026-12-08). */
  kind?: Kind;
}

/**
 * Every column ("*"), so the app still loads if it goes live before the database has `shown` and
 * `points` (added 2026-12-06); toProduct fills them in until then.
 */
export const PRODUCT_FIELDS = '*';

/** The ⓘ info is exactly three short bullet points, never a paragraph (owner's rule, 2026-12-06). */
export const POINT_COUNT = 3;
export const POINT_MAX = 140;
/** The farm's general points (the same as the database's default), for a product without its own. */
export const FARM_POINTS = [
  'Grown on our farm without synthetic pesticides or chemical fertilisers.',
  'Picked fresh for your order, never out of cold storage.',
  'Washed, sorted by hand and packed with as little plastic as we can.',
];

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
  /** 6 digits; every customer needs one (owner's rule, 2026-12-06). Undefined until the database has the column. */
  pincode?: string | null;
  /** a Google Maps link to their home, if they added one. Undefined until the database has the column. */
  location_url?: string | null;
  /** 1 once its owner deleted it with "Delete my account" (owner's rule, 2026-12-07), else 0. Set by the database only. */
  deleted?: number;
  created_at?: string;
}

/** A group of pin codes in Farm → Users (Sogalapalya, Channapatna…). Admins only. */
export interface Territory {
  id: number;
  name: string;
  /** full pin codes (562160), or a start that covers every pin code beginning with it (560 = Bangalore) */
  pincodes: string[];
  sort_order: number;
}

export interface OrderItem {
  product_id: number;
  name: string;
  emoji: string | null;
  unit: Unit;
  /** what the customer ordered (never changes) */
  qty: number;
  price: number;
  /**
   * Partial delivery (Bharath's request, 2026-12-07), set only by the database's rules:
   * `later` is kept back from the delivery being harvested now, `done` was delivered already.
   * This delivery = qty − done − later (lib/partial.ts).
   */
  later?: number;
  done?: number;
  /**
   * What this delivery weighed (Bharath's request, 2026-12-07), typed by an admin while harvesting:
   * kg (grams for something sold by the gram). The bill uses it.
   */
  actual?: number;
  /**
   * Set by the database once a split order's delivery is made (2026-12-08): what the deliveries so
   * far weighed, of those that were weighed, and how much of `done` that covers (in `unit`).
   */
  done_actual?: number;
  done_weighed?: number;
  /**
   * How it's weighed, copied from the product when the order was placed (lib/pricing.ts). Orders from
   * before 2026-12-08 have none of these.
   */
  kind?: Kind;
  /** sold by weight: may weigh ± this percent until weighed */
  vary?: number;
}

export const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'harvesting',
  'out_for_delivery',
  /** part delivered, the rest still to come: the same order */
  'partly_delivered',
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
  /** a Google Maps link to the harvest place (https://), opened from the ⓘ info. Undefined until the database has the column. */
  harvest_map_url?: string | null;
  /** produce sold by the kilo may weigh ± this percent until it's weighed (0–50). Undefined until the database has the column. */
  weigh_margin?: number;
  /** the farm's UPI ID ("name@bank", e.g. 9535001169@upi), for the Account payment QR and the
   *  "Out for delivery" / "Delivered" WhatsApp messages. Undefined until the database has the column. */
  upi_id?: string | null;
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
  /** the delivery pin code; undefined/null for orders from before pin codes (2026-12-06) */
  pincode?: string | null;
  /** the customer's Google Maps link when they ordered (copied by the database from their profile) */
  location_url?: string | null;
  /**
   * When any admin tapped "Completed" on a delivered order (owner's rule, 2026-12-08): it then
   * leaves every admin's "Open" list, not just the one who tapped it. null while it's still
   * delivered-but-not-dismissed, or not delivered. The database clears it again if the order
   * leaves 'delivered' (e.g. Undo), so a re-delivery shows up to be completed again.
   */
  completed_at?: string | null;
  created_at: string;
}
