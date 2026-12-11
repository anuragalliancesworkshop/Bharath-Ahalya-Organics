// Ahalya Organics · Farm to Family
// Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

// Expo's push service: free, no account or key needed, just POST the tokens and the message.
export async function sendExpoPush(tokens: string[], title: string, body: string, data?: Record<string, unknown>) {
  if (tokens.length === 0) return;
  const messages = tokens.map((to) => ({ to, title, body, data, sound: 'default', channelId: 'default' }));
  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
}

/** Refuses the request unless it carries the same secret the database trigger/cron job sends. */
export function checkSecret(req: Request): Response | null {
  const expected = Deno.env.get('PUSH_NOTIFY_SECRET');
  const got = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!expected || got !== expected) return new Response('Unauthorized', { status: 401 });
  return null;
}
