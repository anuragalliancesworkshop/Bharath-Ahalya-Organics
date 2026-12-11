// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Called by the orders_notify_status database trigger whenever an order's status changes. Looks up
// the customer's push tokens and sends them a notification for the new status (Bharath's request,
// 2026-12-11: "harvesting", "out for delivery" etc. should each push a notification).

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { checkSecret, sendExpoPush } from '../_shared/expo-push.ts';

// Same wording as the statuses shown in the app (lib/format.ts → statusInfo), as a short push.
const MESSAGE: Partial<Record<string, string>> = {
  confirmed: 'Your order has been accepted — harvesting starts soon. 🌱',
  harvesting: 'Your order is being harvested right now. 🧺',
  out_for_delivery: 'Your order is out for delivery! 🚚',
  partly_delivered: 'Part of your order has been delivered — the rest is coming later.',
  delivered: 'Your order has been delivered. Enjoy! 🙏',
  cancelled: 'Your order was cancelled.',
};

Deno.serve(async (req) => {
  const denied = checkSecret(req);
  if (denied) return denied;

  const { order_id, new_status } = await req.json();
  const body = MESSAGE[new_status as string];
  if (!body) return new Response('ok'); // 'placed' and anything unrecognised: nothing to say

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: order } = await supabase.from('orders').select('id, user_id').eq('id', order_id).maybeSingle();
  if (!order) return new Response('ok');

  const { data: rows } = await supabase.from('push_tokens').select('token').eq('user_id', order.user_id);
  const tokens = (rows ?? []).map((r) => r.token as string);

  await sendExpoPush(tokens, 'Ahalya Organics', `Order #${order.id}: ${body}`, { orderId: order.id });
  return new Response('ok');
});
