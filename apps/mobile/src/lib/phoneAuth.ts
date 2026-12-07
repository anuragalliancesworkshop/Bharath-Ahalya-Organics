// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Sign-in by mobile number, with no SMS (SMS costs money). Each number is a Supabase email account
// <10 digits>@phone.ahalyaorganics.app that nobody ever sees. Customers' password is derived from the
// number, so the number alone signs them in; admins set a password of their own (see supabase/schema.sql).

import type { SupabaseClient } from '@supabase/supabase-js';

import { supabase } from './supabase';

export type LoginKind = 'invalid' | 'new' | 'phone' | 'password';

/** "+91 98765-43210", "09876543210" or "9876543210" → "9876543210". null unless it's a 10-digit Indian mobile number. */
export function tenDigitPhone(input: string | null | undefined): string | null {
  let d = (input ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

const email = (phone: string) => `${phone}@phone.ahalyaorganics.app`;
const phonePassword = (phone: string) => `ahalya-phone-${phone}`;

/** What the sign-in screen should do next with this number. */
export async function loginKind(phone: string): Promise<LoginKind> {
  const { data, error } = await supabase.rpc('login_kind', { p_phone: phone });
  if (error) throw error;
  return data as LoginKind;
}

/**
 * Tries the number-only sign-in. Most people are returning customers, so this signs them in with
 * one request instead of two. false = no such customer: new number, or an admin with a password.
 */
export async function trySignInWithPhone(phone: string): Promise<boolean> {
  const { error } = await supabase.auth.signInWithPassword({ email: email(phone), password: phonePassword(phone) });
  if (!error) return true;
  if (/invalid login/i.test(error.message)) return false;
  throw error;
}

/** Signs in a customer (number only) or an admin (number + their own password). */
export async function signInWithPhone(phone: string, password?: string, client: SupabaseClient = supabase) {
  const { error } = await client.auth.signInWithPassword({ email: email(phone), password: password ?? phonePassword(phone) });
  if (error) throw error;
}

/**
 * Creates the account and signs it in. The database fills in the profile (name, phone, and the pin
 * code if it's a valid one). A number whose account was deleted gets that same account back instead
 * (restore_account, owner's rule 2026-12-07). `client`: the farm's helper (lib/farmAccounts.ts) when
 * an admin creates an account for someone, so the admin stays signed in.
 */
export async function signUpWithPhone(phone: string, fullName: string, pincode: string, client: SupabaseClient = supabase) {
  const restored = await client.rpc('restore_account', { p_phone: phone, p_full_name: fullName, p_pincode: pincode });
  if (restored.error) throw restored.error;
  if (restored.data) return signInWithPhone(phone, undefined, client);
  const { data, error } = await client.auth.signUp({
    email: email(phone),
    password: phonePassword(phone),
    options: { data: { full_name: fullName, pincode } },
  });
  if (error) throw error;
  // No session means Supabase → Authentication → "Confirm email" is on; it must be off.
  if (!data.session) await signInWithPhone(phone, undefined, client);
}
