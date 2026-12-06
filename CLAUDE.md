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
   The visible "Designed, developed & maintained by…" credit appears **only on the landing site**, never in the app (mobile or web): no credit line, name or link on any app screen.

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
- Backend: Supabase project `fagihltvubqoaigltrbe`, free plan, region **Sydney (`ap-southeast-2`)**. The original plan was Mumbai; moving region means a new project. The schema is in `supabase/schema.sql`, which can safely be run again. Test changes to it locally before asking for it to be run (see "Testing the schema" below).
- **Login is by mobile number only:** no email, no password for customers, no SMS/OTP (SMS costs money, rule 1). No Google sign-in.
  - One screen: enter the number. If it has an account, the customer is signed straight in. If not, they enter a name to create the account.
  - Under the hood, each number is a Supabase email account `<10 digits>@phone.ahalyaorganics.app` with a password derived from the number (`lib/phoneAuth.ts`). The `login_kind` database function tells the screen which case it is.
  - Supabase → Authentication → Email must stay **enabled** with **Confirm email off**, or sign-in breaks.
  - Trade-off, accepted by the owner: anyone who knows a customer's number can sign in as them.
- **Sessions:** the phone app stays signed in until **Sign out**. The web app keeps the session in memory only, so a reload signs you out (`persistSession` in `lib/supabase.ts`).
- **Admins** (the owner chose 3 farmer accounts): mobile number **plus a password of their own**.
  - Admin powers need both `profiles.is_admin` and `profiles.password_set`; `is_admin()` checks both.
  - A newly made admin sees the Farm tab, which first asks them to set a password.
  - Only admins can have a password (a database trigger blocks it for anyone else). Removing an admin clears their password, which is also how to reset a forgotten one: remove them, then add them again.
  - The first admin is made in SQL; after that, admins add and remove each other in Farm → Settings → Admins.
- **Prices show only on the shop's product lists** (and the ⓘ info). Cart, checkout, My orders and the WhatsApp message show quantities only (owner's request).
  - The Farm tab's order cards do show prices and the estimate, for the farm's own use.
  - The delivery fee is shown at checkout.
- **Shop home** is category tiles ("All" first), with no heading. Categories live in the `categories` table, and admins manage them in Farm → Categories. A category with no products is hidden from customers.
- **Delivery fees** live in the `delivery_zones` table plus `app_settings.scheduled_delivery_fee`, and admins edit them in Farm → Settings → Delivery. Starting values from the owner:
  - Channapatna and Ramanagara: free.
  - Bangalore: ₹200.
  - Customer picks the date and time: ₹300 in any area.
  - The database computes the fee and rebuilds every order's items and prices from `products` (`orders_before_insert`); nothing money-related is trusted from the app.
- **Products:** admins add, edit and delete them, including the ⓘ description, in Farm → Products. Photo upload was dropped by the owner; products show their emoji.
- Mobile app: Expo (React Native) in `apps/mobile` → Google Play. The same code runs on the web (`npm run app:web`).

## Status (as of 2026-12-06)

- **Mobile-number login, categories, delivery fees, admin product editing:** **live since 2026-12-06.**
  - Schema applied. Clean start done: all old test accounts and orders deleted, products kept, order numbers reset to start at #1. Contact details filled in.
  - Tested live through the app's own API calls: sign-up, sign-in by number, the fees (₹200 / free / ₹300), prices rebuilt by the database, and that customers can't change prices, their number or admin rights, or set a password. The test accounts were deleted afterwards.
  - Claude runs changing SQL on the live database only when the owner explicitly asks.
- **Loading states and a crash fix (2026-12-06, in the code, not yet pushed or deployed):**
  - Because the database is in Sydney, every wait in the app now shows a loading label, and some saves send their requests together instead of one by one.
  - Fixed a crash: placing a second order, or opening Farm → Orders a second time, could blank the whole app. Realtime channel names are now unique per screen visit (`liveTopic` in `lib/supabase.ts`).
  - The customer journey passed in a browser against the live database (see "Testing the app"). The test accounts and orders were deleted, and the order counter was reset to start at #1 again.
- **Admin:** one account so far, the owner's (name "Anurag"). Its own password is **not set yet**, so admin powers stay off until it is set in the Farm tab. The other two farmers still need to sign up and be added in Farm → Settings → Admins.
- **Landing site:** live on Vercel. Its **Order Now** buttons (top nav and phone menu) go to the web app. The hero's "Order on WhatsApp" button and the per-product links still open WhatsApp. It needs a redeploy to pick up the contact details: its build fails on purpose without them, and they were only filled in on 2026-12-06.
- **Web app:** live at https://ahalyaorganics-app.vercel.app (new version), including the public `/privacy` and `/delete-account` pages that Google Play links to.
- **Android app:** **not published yet**.
  - EAS build settings are in `apps/mobile/eas.json`. Expo account: `bharathsogalapalya`.
  - Build versionCode 3 (id `4c86e9f1-1279-4484-a7e9-4135a156db2f`) finished on 2026-12-06, but it predates the loading states and the crash fix above: **don't upload it** (nor versionCode 2, the old version). Build again once those changes are pushed; EAS numbers it 4 by itself (`autoIncrement`).
  - It will be published from the owner's existing Google account. Steps: `apps/mobile/README.md` → "Publish to Google Play".
- **Harvest place:** the owner said produce is harvested at **Sogalapalya**. It's stored in `app_settings.harvest_place` and shown in each product's ⓘ.
- **Landing copy:** the AppTeaser and Journey sections still say online ordering is "coming soon".
- **Placeholders:** the produce list on the landing site (`packages/brand/src/produce.ts`) is still a sample.

## Testing the schema

`supabase/tests/schema-test.mjs` runs `supabase/schema.sql` on an in-memory Postgres (PGlite), with small stand-ins for Supabase's `auth` and `storage` schemas. It never touches the live database; how to run it is at the top of the file.

- It runs the schema twice, then checks: sign-in kinds, the password rules, admin add/remove, the RLS column grants, category rename/delete, and order fees and validation.
- Last run, 2026-12-06: all passed.
- Add a check there for every schema change.

## Testing the app

`npm run app:e2e` (Node 22+) builds the web app and runs `apps/mobile/e2e/customer.mjs` in headless Edge. It runs against the **live** database.

- **What it covers:** sign-up with a throwaway number (9000000301), the category tiles, prices and ⓘ, the cart, two orders (Bangalore ₹200 usual delivery; Channapatna with a chosen day and slot, ₹300), saving account details, sign out and back in, the reload sign-out on the web, the privacy page and deleting the account.
- **What it checks besides that:** that every wait shows its loading label, how long each wait took, and that the page logs no errors.
- **Cleanup:** it deletes the account at the end, which deletes its orders. The orders still use up order numbers, so if no real orders exist yet, reset the counter afterwards (changing SQL on live: only with the owner's OK):
  ```sql
  select setval('public.orders_id_seq', 1, false) where not exists (select 1 from public.orders);
  ```
- **Last run, 2026-12-06:** all 15 steps passed. Typical waits from India: 0.5–3.5 s.
- **Not covered yet:** the Farm (admin) side. It needs an admin account with a password, and creating a test admin on live needs the owner's explicit OK.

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

1. **Finish going live** (see Status): push the loading-state and crash-fix changes (that also redeploys the web app and the landing site), then build the Android app again. The owner sets their admin password; then test the admin side in the app, which so far is tested only locally:
   - accept an order;
   - add a product and a category;
   - change a fee;
   - add and remove an admin.

   Then redeploy the landing site, and add the other two farmers.
2. **Keep Supabase awake.** Free projects pause after 7 days with no activity. Add a daily ping as a free GitHub Action (promised in `supabase/README.md`, not done yet).
3. **Google Play.**
   - Build with EAS and submit, following `apps/mobile/README.md`.
   - New personal developer accounts need 12 testers for 14 days in closed testing before going to production.
4. **Smaller app fixes:**
   - The "Order sent" notice stays on the Orders tab.
   - `npx expo lint` reports 5 errors, all older code: the fetch-on-load pattern in `useEffect` (`react-hooks/set-state-in-effect`), plus a missing display name for the tab icons. They aren't bugs, but they keep lint from passing.
5. **Stale docs:**
   - `packages/brand/src/produce.ts` mentions `apps/web`, which doesn't exist.
   - The landing teaser (`AppTeaser.astro`) promises "Order and pay online", which conflicts with no payments. It's on the landing site, so ask before changing it.
6. **Optional: redeploy the landing site automatically when contact details change.** A free Vercel deploy hook, called by a Supabase database webhook on `app_settings` updates, would do it. Until then, after editing contact details, redeploy the landing project in Vercel.

## Layout

- `apps/landing`: Astro static site (Vercel)
- `apps/mobile`: Expo ordering app (Android + web)
- `packages/brand`: shared colours and the landing site's farm facts
- `supabase/`: database schema, its local test (`tests/`), config and setup notes
- `docs/ARCHITECTURE.md`: how the pieces fit together; `apps/mobile/README.md`: screens and code map
