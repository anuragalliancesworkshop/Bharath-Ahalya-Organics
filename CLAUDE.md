# Ahalya Organics: rules for working in this repo

Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in

## Hard rules

1. **Free only.** Never create, enable, upgrade or use anything paid: Supabase plan upgrades or add-ons, paid email or SMS providers, Vercel Pro, paid EAS builds, Google Cloud billing, or any metered API. If an action might cost money, stop and ask Anurag first.
2. **Don't change the landing site** (`apps/landing`) unless explicitly asked. It's live on Vercel and deploys from `main`, so anything pushed there goes live.
3. **Credit on every file.** New source files start with:
   ```
   // Ahalya Organics · Farm to Family
   // Designed, developed & maintained by Anurag Gurumurthy · https://anuraggurumurthy.in
   ```
   Any UI gets a small footer credit linking to https://anuraggurumurthy.in.

## Decisions already made

- No payments in any app. Customers pay Bharath on delivery; he confirms the final amount after weighing.
- Order flow: **Place order** saves the order in Supabase with status `placed` ("Awaiting confirmation"). Bharath accepts it in the app's Farm tab; only then does the customer get a **Chat with Bharath on WhatsApp** button with the order typed out. Status updates reach both sides live (Supabase Realtime).
- **Contact details are never hard-coded.** The WhatsApp number, phone, email, location and Instagram handle live in the database's single `app_settings` row. Any admin edits them in the app's Farm → Settings.
  - The app reads them live.
  - The landing site reads them when it's built (`apps/landing/src/lib/contact.ts`), so it shows a change only after its next deploy. If they can't be read, its build fails on purpose and Vercel keeps the last good version live.
  - `packages/brand/src/farm.ts` holds only fixed facts: name, farmer, and `appUrl`, the web app address that the landing site's **Order Now** buttons link to.
- Hosting: two Vercel projects, both built from this repo's `main` branch.
  - The landing site's project (root directory `apps/landing`) serves https://ahalyaorganics.vercel.app.
  - `ahalyaorganics-app` (root directory `apps/mobile`, build settings in `apps/mobile/vercel.json`) serves the web app at https://ahalyaorganics-app.vercel.app.
  - There's no custom domain. A real subdomain like `app.<domain>` needs a bought domain, which costs money (rule 1).
- Backend: Supabase project `fagihltvubqoaigltrbe`, free plan, region **Sydney (`ap-southeast-2`)**. The original plan was Mumbai; moving region means a new project. The schema is in `supabase/schema.sql`, which can safely be run again.
- Login: Supabase email + password, with email confirmation off so sign-up is instant. **No Google sign-in** (no Google Cloud setup).
- The Farm tab shows only for accounts with `profiles.is_admin = true`. That flag is set by hand in SQL (see `supabase/README.md`); customers can't set it themselves.
- Mobile app: Expo (React Native) in `apps/mobile` → Google Play. The same code runs on the web (`npm run app:web`).

## Status (as of 2026-12-05)

- **Landing site:** live on Vercel. Its **Order Now** buttons (top nav and phone menu) now go to the web app. The hero's "Order on WhatsApp" button and the per-product links still open WhatsApp.
- **Supabase:** live, schema applied.
- **Web app:** live at https://ahalyaorganics-app.vercel.app, including the public `/privacy` and `/delete-account` pages that Google Play links to.
- **Android app:** typecheck clean; the Android code bundle builds. **Not published yet**:
  - EAS build settings are in `apps/mobile/eas.json`.
  - Expo account: `bharathsogalapalya`.
  - It will be published from the owner's existing Google account.
  - Steps: `apps/mobile/README.md` → "Publish to Google Play".
- **Admin:** one admin account so far (the owner's).
- **Landing copy:** the AppTeaser and Journey sections still say online ordering is "coming soon".
- **Placeholders:** the produce list on the landing site (`packages/brand/src/produce.ts`) is still a sample.

## Setting up on a new machine

`apps/mobile/.env` and the Supabase CLI link are not in git, so a fresh clone needs:

1. `npm ci` (Node 20+).
2. `apps/mobile/.env`, copied from `.env.example`:
   - URL: `https://fagihltvubqoaigltrbe.supabase.co`
   - Key: the **publishable** key from Supabase → Project Settings → API Keys. Never use the secret / service_role key.

   Without this file the app throws on startup.
3. For the Supabase CLI: `npx supabase login`, then `npx supabase link --project-ref fagihltvubqoaigltrbe`.

Checks: `npm run app:typecheck`. Run the app with `npm run app` (Expo Go on an Android phone) or `npm run app:web`.

## Next up (rough priority order)

1. **Validate orders in the database.** The insert policy checks only `user_id` and `status`, so a customer can submit any prices or total. If `items` isn't a list, it crashes Bharath's Farm tab. Fix: a `before insert` trigger on `orders` that rebuilds items and the total from `products`.
2. **Keep Supabase awake.** Free projects pause after 7 days with no activity. Add a daily ping as a free GitHub Action (promised in `supabase/README.md`, not done yet).
3. **Password reset.** There's no "Forgot password", and Supabase's built-in email only delivers to the project's team members. Fixing this needs an email provider: ask Anurag before picking one (free tier only).
4. **Google Play.**
   - Build with EAS and submit, following `apps/mobile/README.md`.
   - New personal developer accounts need 12 testers for 14 days in closed testing before going to production.
5. **Smaller app fixes:**
   - Checkout silently charges the new price if a price changes after the cart was shown (`checkout.tsx`).
   - A WhatsApp number typed with a leading 0 gives a broken link (`lib/whatsapp.ts`).
   - The "Order sent" notice stays on the Orders tab.
   - Editing a price saves it twice, on submit and again on blur (`admin.tsx`).
   - Signing out doesn't clear the cart.
6. **Stale docs:**
   - The README status table still shows the app as "Next".
   - `supabase/README.md` says 12 sample products, but the schema seeds 10.
   - `packages/brand/src/produce.ts` mentions `apps/web`, which doesn't exist.
   - The landing teaser (`AppTeaser.astro`) promises "Order and pay online", which conflicts with no payments. It's on the landing site, so ask before changing it.
7. **Optional: redeploy the landing site automatically when contact details change.** A free Vercel deploy hook, called by a Supabase database webhook on `app_settings` updates, would do it. Until then, after editing contact details, redeploy the landing project in Vercel.

## Layout

- `apps/landing`: Astro static site (Vercel)
- `apps/mobile`: Expo ordering app (Android + web)
- `packages/brand`: shared colours and the landing site's farm facts
- `supabase/`: database schema, config and setup notes
- `docs/ARCHITECTURE.md`: how the pieces fit together; `apps/mobile/README.md`: screens and code map
