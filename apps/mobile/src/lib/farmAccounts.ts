// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Farm → Users → Create account (owner's request, 2026-12-06): out delivering, Bharath makes an
// account for a neighbour who wants to order, then adds what they want.
//
// It's a real account, exactly like signing up in the app. It's made through a second Supabase
// client (the "helper"), so the admin's own sign-in on this device is untouched. Customers sign in
// with their number alone, so the helper can then place the order as that customer, through the
// same database checks as any other order; the admin's own sign-in then accepts it.

import { backend } from '@ahalya/brand/backend';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { friendlyError } from './format';
import { loginKind, signUpWithPhone } from './phoneAuth';
import { supabase } from './supabase';
import type { Unit } from './types';

let helper: SupabaseClient | null = null;
/** One for the app's lifetime, with its own storage key (supabase-js warns when two clients share one). */
function farmHelper(): SupabaseClient {
  helper ??= createClient(backend.supabaseUrl, backend.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'ahalya-farm-helper' },
  });
  return helper;
}

export interface NewCustomer {
  /** 10 digits */
  phone: string;
  name: string;
  /** 6 digits */
  pincode: string;
  /** what they want; may be empty (just the account). The unit as shown: the database refuses an
   *  amount in a unit the product isn't sold by any more. */
  items: { product_id: number; name: string; qty: number; unit: Unit }[];
  /** the delivery area, when there are items */
  zone: string | null;
  /** false until the database has the orders' pin code column (schema.sql, 2026-12-06) */
  orderPincode: boolean;
}

/** Creates the account and, with items, places the order and accepts it. */
export async function createCustomer(c: NewCustomer): Promise<{ orderId: number | null; accepted: boolean }> {
  const kind = await loginKind(c.phone);
  if (kind === 'invalid') throw new Error('Enter their 10-digit mobile number.');
  if (kind !== 'new') throw new Error('This number already has an account. They sign in with it and order in the app.');

  const h = farmHelper();
  let orderId: number | null = null;
  try {
    await signUpWithPhone(c.phone, c.name, c.pincode, h);
    if (c.items.length) {
      const { data: s } = await h.auth.getSession();
      const { data, error } = await h
        .from('orders')
        .insert({
          user_id: s.session?.user.id,
          // The database fills in names, units and prices from the product list, as for any order.
          items: c.items,
          delivery_name: c.name,
          phone: c.phone,
          delivery_zone: c.zone,
          ...(c.orderPincode ? { pincode: c.pincode } : {}),
        })
        .select('id')
        .single();
      if (error) throw new Error(`The account is made, but not the order: ${friendlyError(error.message)}`);
      orderId = data.id as number;
    }
  } finally {
    // Forget the customer's sign-in on this device (the account stays).
    await h.auth.signOut({ scope: 'local' }).catch(() => {});
  }

  // Taken in person, so it's accepted straight away (as "Accept order" in Orders would).
  let accepted = false;
  if (orderId !== null) {
    const { data } = await supabase.from('orders').update({ status: 'confirmed' }).eq('id', orderId).select('id');
    accepted = !!data?.length;
  }
  return { orderId, accepted };
}
