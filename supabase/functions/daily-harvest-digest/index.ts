// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Called by the daily-harvest-digest cron job (schema.sql, 6 am IST) so every admin's phone gets a
// "here's today's work" push without opening the app (Bharath's request, 2026-12-11). It's a heads-up
// only — the in-app Farm → Delivery → Summary stays the exact, up-to-date picture once items are weighed.

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { checkSecret, sendExpoPush } from '../_shared/expo-push.ts';

type Item = { name: string; unit: string; qty: number; done?: number };
type Order = { id: number; status: string; items: Item[] };

/** Combines each item's ordered quantity (minus what's already done) across a list of orders. */
function totals(orders: Order[]): string[] {
  const sums = new Map<string, { name: string; unit: string; qty: number }>();
  for (const o of orders) {
    for (const it of o.items ?? []) {
      const left = it.qty - (it.done ?? 0);
      if (left <= 0) continue;
      const key = `${it.name}__${it.unit}`;
      const existing = sums.get(key);
      if (existing) existing.qty += left;
      else sums.set(key, { name: it.name, unit: it.unit, qty: left });
    }
  }
  return [...sums.values()].sort((a, b) => b.qty - a.qty).map((r) => `${r.name} ${r.qty}${r.unit}`);
}

Deno.serve(async (req) => {
  const denied = checkSecret(req);
  if (denied) return denied;

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: orders } = await supabase.from('orders').select('id, status, items').in('status', ['confirmed', 'harvesting', 'out_for_delivery']);
  const toHarvest = (orders ?? []).filter((o) => o.status === 'confirmed' || o.status === 'harvesting') as Order[];
  const toDeliver = (orders ?? []).filter((o) => o.status === 'out_for_delivery') as Order[];

  if (toHarvest.length === 0 && toDeliver.length === 0) return new Response('ok'); // nothing to say this morning

  const lines: string[] = [];
  if (toHarvest.length > 0) {
    lines.push(`🧺 Harvest for ${toHarvest.length} order${toHarvest.length === 1 ? '' : 's'}: ${totals(toHarvest).slice(0, 6).join(', ')}`);
  }
  if (toDeliver.length > 0) {
    lines.push(`🚚 Deliver ${toDeliver.length} order${toDeliver.length === 1 ? '' : 's'}: ${totals(toDeliver).slice(0, 6).join(', ')}`);
  }

  const { data: admins } = await supabase.from('profiles').select('id').eq('is_admin', true).eq('password_set', true);
  const adminIds = (admins ?? []).map((a) => a.id as string);
  if (adminIds.length === 0) return new Response('ok');

  const { data: rows } = await supabase.from('push_tokens').select('token').in('user_id', adminIds);
  const tokens = (rows ?? []).map((r) => r.token as string);

  await sendExpoPush(tokens, 'Good morning, Bharath! 🌅', lines.join('\n'));
  return new Response('ok');
});
