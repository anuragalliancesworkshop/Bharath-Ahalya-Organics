# Ahalya Organics: rules for working in this repo

Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

## Hard rules

1. **Free only.** Never create, enable, upgrade or use anything paid: Supabase plan upgrades or add-ons, paid email or SMS providers, Vercel Pro, paid EAS builds, Google Cloud billing, or any metered API. If an action might cost money, stop and ask Anurag first.
2. **Don't change the landing site** (`apps/landing`) unless explicitly asked. It's live on Vercel.
3. **Credit on every file.** New source files start with:
   ```
   // Ahalya Organics · Farm to Family
   // Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in
   ```
   Any UI gets a small footer credit linking to https://anuraggurumurthy.in.

## Decisions already made

- No payments in any app. "Place order" saves the order in Supabase, then opens WhatsApp to Bharath with the cart typed out.
- Backend: Supabase project `fagihltvubqoaigltrbe` (free plan, Mumbai). Schema in `supabase/schema.sql`.
- Login: Supabase email + password. **No Google sign-in** (no Google Cloud setup).
- Mobile app: Expo (React Native) in `apps/mobile` → Google Play.

## Layout

- `apps/landing`: Astro static site (Vercel)
- `apps/mobile`: Expo ordering app
- `packages/brand`: shared colours and farm facts
- `supabase/`: database schema and setup notes
