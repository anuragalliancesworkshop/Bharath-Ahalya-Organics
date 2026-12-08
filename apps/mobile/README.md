# apps/mobile: Ahalya Organics app

Android app (and web version) built with **Expo SDK 58 + Expo Router**. It talks directly to Supabase; there is no separate backend.

## What it does

| Screen | For | What |
|---|---|---|
| Sign in | Everyone | One screen: enter your mobile number. A known number signs straight in; a new one asks for a name and a 6-digit pin code (starting with 56, already filled in) and creates the account, or brings back a deleted one; an admin's asks for their password. No email, no SMS (see [`lib/phoneAuth.ts`](src/lib/phoneAuth.ts)) |
| Shop | Customers | Category tiles ("All" first, no page heading), then "Everything we have": every product with its **price per 250 g** for anything sold by weight, or its usual unit price otherwise (the only place prices show), + / − in steps fixed by the unit (250 g at a time by the kilo, whole bunches; `UNIT_STEP` in `lib/types.ts`), out-of-stock items greyed, and an ⓘ with exactly three bullet points about the product and the harvest place (tap it to open Google Maps, once the map link is set). Products an admin has hidden (out of season) don't appear at all. Tap a tile to see just that category. On a laptop the tiles share one row across the full width and products go two to a row; on a phone "All" is one big tile across the screen, and the other categories go two to a row below it |
| Cart | Customers | Quantities only. Kept on the device; stock re-synced with the server |
| Checkout | Customers | Quantities only. Delivery area (one full-width tile per row, each with its fee), then the usual delivery or a chosen day and two-hour slot (each area has its own fee for each, e.g. Channapatna free / ₹25, Bangalore ₹200 / ₹300). Both must be picked: nothing is preselected. Delivery details — name, address, pin code only (no locality field: the owner's rule, 2026-12-08, to stop people leaning on it instead of a real address) — remembered, the fee (₹0 when free), **Place order**. Pay on delivery or by UPI |
| My orders | Customers | Order history with **live** status (Supabase Realtime), quantities and delivery, no prices. Each order shows its own "Awaiting confirmation" until Bharath accepts it, then a **Chat with Bharath** button (dark green, WhatsApp logo) opens his WhatsApp chat with the order typed out. If Bharath keeps part of it for later, the order shows "Coming today" / "Coming later", then "Delivered" / "Coming later" (Partly delivered) |
| Account | Customers | A sun / moon switch at the top right turns the whole app dark or light (remembered on the device; light by default). "Your ID": the mobile number (the login, so it's fixed). Edit name, address and pin code (required; no locality field), and optionally paste a Google Maps link to your home (the app keeps just the link, and only accepts Google Maps), sign out (also clears the cart), **delete account** (Google Play requirement). Admins only: a **Payment QR** card — the farm's UPI ID and an animated, logo-embedded QR code for the same, regenerated on request |
| Farm | Admins | First time: set a password. **Orders:** live, with prices — one number each, never a range, even for Bharath (the owner's rule, 2026-12-08); **Accept order**, then Start harvesting → Out for delivery → Mark delivered, or Cancel. A **WhatsApp update** button at each stage messages the customer; once it's out for delivery or delivered, that message also carries the farm's UPI link and ID, with every item's own price alongside it. While harvesting, − / + per item keeps part of it for a later delivery in the same order; Mark delivered then makes it Partly delivered, and **Harvest the rest** (or **Close**, without the rest) follows. Tap-to-call, and a Map button when the customer added their home's link. **Products:** add / edit / delete, prices, stock, shown in the shop or hidden (out of season), the ⓘ's three points. **Categories:** add, rename, reorder, delete. **Users:** *Territories*: every account grouped by pin code (Sogalapalya, Channapatna, Ramanagara, Bangalore, plus any an admin adds), each with call and location buttons, and an editor whose Save / Delete / Cancel buttons are always equal width; *Create account*: for someone met in person (name, number, pin code, and optionally what they want from a compact product list, which places and accepts their order). **Settings:** contact details, harvest place and its Google Maps link, delivery areas and fees, the farm's UPI ID, admins, password |

Sessions: the Android app stays signed in until **Sign out**; the web version signs out on reload.

## Order flow

```
Customer: Place order ──► "Awaiting confirmation"
Bharath:  Farm tab shows it instantly ──► Accept order
Customer: status flips to "Confirmed" instantly ──► "Chat with Bharath" (WhatsApp)
Bharath:  Start harvesting ──► short of something? − keeps it for later (same order)
          Out for delivery ──► Mark delivered ──► "Partly delivered" if anything was kept back
          ──► Harvest the rest ──► … ──► Delivered   (or Close: the rest isn't coming)
```

What's kept back and what's delivered are stored on each item (`later`, `done`), and the database checks every change (`supabase/schema.sql` → `orders_before_update`). `lib/partial.ts` turns them into the parts both sides see.

**Prices** are always whole rupees, never a decimal (the owner's rule, 2026-12-08: 0.5 rounds up, anything less rounds down) — `money()` in `lib/format.ts` is the one place this happens, so every screen gets it for free.

**Weighing** (Bharath's request, 2026-12-08). Every product is solo (one big piece: papaya, coconut), group (many at a time: bananas, onions) or leaf (greens). Everything but greens is sold by weight, 250 g at a time (never by the piece: the owner's rule, 2026-12-08; the database refuses it), from a product's minimum if it has one (Papaya: 1 kg, then 1.25, 1.5…; `lib/quantity.ts`). While harvesting, Bharath types what each solo or group item weighed in its Actual box (kg; "455" is read as 455 g); greens are never weighed. Until then the bill shows a range: ± the farm's margin (Farm → Settings → Weighing, 10 % to start). Each order item keeps how it's weighed from when it was placed. All the money sums are in `lib/pricing.ts`.

The Farm tab only appears for admin accounts. Making the first admin, adding more, and resetting a password: [supabase/README.md](../../supabase/README.md) → Admins.

## Run it

From the repo root:

```bash
npm install
npm run app        # Expo dev server: scan the QR code with the free Expo Go app on an Android phone
npm run app:web    # same app in the browser at http://localhost:8081
```

No config file is needed: the Supabase URL and publishable key (public values only) are in [`packages/brand/src/backend.ts`](../../packages/brand/src/backend.ts), shared with the landing site.

## Deploy the web version (Vercel, free)

The web app is a separate Vercel project from the landing site. Its build settings live in [`vercel.json`](vercel.json): `expo export -p web` → `dist`, with every path served by `index.html` so refreshing `/orders` works.

One-time setup, in Vercel:

1. **Add New → Project**, then import this GitHub repo again (the landing site's project stays as it is).
2. **Project name:** `ahalyaorganics-app`. This gives the address `https://ahalyaorganics-app.vercel.app`, which the landing site's **Order Now** buttons link to. If you choose a different name, update `appUrl` in [`packages/brand/src/farm.ts`](../../packages/brand/src/farm.ts) to match.
3. **Root Directory:** `apps/mobile`. **Framework Preset:** Other (`vercel.json` supplies the build settings).
4. **Environment Variables:** none needed (the app reads `packages/brand/src/backend.ts`). The project still has `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` from before 2026-12-06; they're ignored and can be deleted.
5. **Deploy.** After that, every push to `main` redeploys it.

To use a real subdomain later (e.g. `app.ahalyaorganics.in`):
- Buy the domain. This costs money, so ask Anurag first.
- Add it under each project's **Settings → Domains** (free on Vercel).
- Change `appUrl` in `farm.ts` and `site` in `apps/landing/astro.config.mjs`.

## Publish to Google Play

Builds run on Expo's build service (EAS, free plan) using [`eas.json`](eas.json). The Supabase address comes from `packages/brand/src/backend.ts`, like the web app's.

**Before submitting**
- Check the contact details in the app under **Farm → Settings**. The privacy and deletion pages show them.
- Upload versionCode 5 or later, the first builds that use the Mumbai database. Builds 2–4 use the old Sydney project: don't upload them.
- Google Play links to both pages:
  - Privacy policy: `https://ahalyaorganics-app.vercel.app/privacy`
  - Account deletion: `https://ahalyaorganics-app.vercel.app/delete-account`

**Build** (from `apps/mobile`; you need a free Expo account)
```bash
npx eas-cli login
npx eas-cli init                                        # first time only: adds the project id to app.json (commit it)
npx eas-cli build -p android --profile production       # .aab for Play; say yes to generating a keystore
npx eas-cli build -p android --profile preview          # optional: an .apk to install straight onto a phone
```
- EAS keeps the signing key, and `versionCode` goes up automatically with each build.
- Bump `version` in `app.json` when you want users to see a new version number.
- EAS needs `git` on the PATH; otherwise set `EAS_NO_VCS=1`.

**Play Console** (play.google.com/console)
1. **Create app:** name "Ahalya Organics", type App, free.
2. **Store listing:**
   - short description (80 characters) and full description
   - 512×512 icon
   - 1024×500 feature graphic
   - at least 2 phone screenshots
3. **App content:**
   - Privacy policy: the URL above.
   - App access: sign-in required, by mobile number only (no password or OTP). Tell Google's reviewers to sign in with any 10-digit Indian mobile number, or give them a test number.
   - Ads: none.
   - Content rating questionnaire.
   - Target audience: adults.
   - Data safety:
     - Collected: name, phone number, address and purchase history (no email).
     - Purpose: app functionality and account management.
     - Not shared with anyone; encrypted in transit.
     - Users can delete their data: give the deletion URL above.
4. **Testing → Closed testing:** upload the `.aab` and add testers. New personal developer accounts must keep at least 12 testers opted in for 14 days before they can apply for **Production** access (check Google's current rule).
5. **Production:** upload the same or a newer `.aab` and submit for review.

## Checks

```bash
npm run app:typecheck
npx expo-doctor          # from apps/mobile
npx expo lint            # from apps/mobile; known errors in older screens (see CLAUDE.md → Next up)
npm run app:e2e         # whole customer journey in headless Edge, against the LIVE database (Node 22+)
```

`npm run app:e2e` builds the web app into `dist/` and runs `e2e/customer.mjs`. It signs up a throwaway number (9000000301), places two orders, deletes the account and brings it back with the same number, then deletes it again; screenshots go to a temp folder it prints. Details and the order-number caveat: CLAUDE.md → "Testing the app".

`node e2e/farm-layout.mjs` (after a web build) checks the Farm tab's layout at 360 px, 412 px and 1366 px wide: section buttons never covered, product rows on two tidy lines with the "shown in the shop" switch below, one aligned column on a laptop, Users' two tabs side by side, and partial delivery on both sides (with two made-up orders added in the test browser only). It shows the admin screens to a throwaway customer (9000000302) by rewriting the profile reply in the test browser only; the server still refuses that account any admin data or save. Then it uses Users → Create account to make a real second throwaway account (9000000304) with an order, checks both through the API, and deletes both accounts at the end.

**Waiting on the server:** the database is in Mumbai, so a request usually takes 0.1–0.3 s (it was about 1 s in Sydney, before 2026-12-06), but slow mobile data can stretch that. Every wait shows a loading label (`Loading` in `components/ui.tsx`, or a `Button` with `loading` and a "…ing" title). Keep it that way in new screens, and send independent requests together (`Promise.all`) rather than one after another.

**Dark mode (Account tab's switch):** the phone's own dark mode never changes the app; only this switch does. Because the React Compiler treats imported values as constants, it works like this (`src/theme.ts`):

- `colors` is one object whose values are swapped in place (`setThemeMode`), and the choice is saved on the device under `ahalya-theme` (read synchronously at start-up, so there's no flash).
- Every style sheet is made with `themed(() => ({…}))` instead of `StyleSheet.create({…})`. It rebuilds itself after a switch. **Use `themed` in new files.** A colour used inline (`color={colors.forest700}`) is fine.
- The whole screen tree is remounted on a switch (`<RootNavigator key={mode}>` in `app/_layout.tsx`). Layouts that stay mounted read `useColors()`.
- Status colours live in `statusColors`; anything that needs a new shade gets a token in both palettes (`light` and `dark` in `theme.ts`).

## Code map

```
src/
├── app/                      # screens (Expo Router: every file is a route)
│   ├── _layout.tsx           # fonts, providers, signed-in / signed-out gating (Stack.Protected)
│   ├── sign-in.tsx           # mobile number → sign in / create account / admin password
│   ├── checkout.tsx          # delivery area, usual or chosen date & slot, place order
│   ├── edit-product.tsx      # admins: add / edit / delete a product (?id=)
│   ├── privacy.tsx, delete-account.tsx   # public pages (no sign-in), linked from Google Play
│   └── (tabs)/
│       ├── (shop)/           # Shop tab: index = category tiles + every product, category/[name] = one category
│       ├── cart.tsx, orders.tsx, account.tsx
│       └── admin.tsx         # Farm: Orders, Products, Categories, Users, Settings (contact, delivery, admins, password)
├── components/               # ui.tsx (buttons, inputs, stepper, BackBar…), product-list (row with price + ⓘ sheet),
│                             # cart-bar, order-card (in parts once split), bill-sheet (the Bill: you chose, actual after weighing with + / −, total),
│                             # doc-page, farm-users (Farm → Users: territories, create account),
│                             # harvest-editor (Farm → Orders: − / + to keep for later, the Actual weight boxes),
│                             # qr-code (the animated, logo-embedded UPI payment QR, Account tab, admin only)
├── lib/                      # supabase client, phoneAuth, delivery (days, slots, fees), types,
│                             # formatting, useProducts (+ categories, zones), useSettings, whatsapp,
│                             # location (pin codes, Google Maps links, territory matching),
│                             # farmAccounts (an admin makes a customer's account + order, staying signed in),
│                             # partial (partial delivery: today / later / delivered parts of an order),
│                             # pricing (what each line and order costs: a range until it's weighed),
│                             # quantity (the cart's steps and a product's minimum: Papaya from 1 kg; a saved cart under a new minimum loses that item, with a note),
│                             # upi (the UPI pay-link and ID format, used by the Account QR and the WhatsApp payment block)
├── providers/                # auth (session + profile + admin flags), cart (persisted), shop (Shop tab data)
└── theme.ts                  # brand colours (light + dark palettes, the Dark mode switch, themed()) + fonts
e2e/                          # end-to-end tests: cdp.mjs (tiny browser driver), common.mjs (shared setup),
                              # customer.mjs (the journey), farm-layout.mjs (Farm tab layout)
public/index.html             # the web page Expo builds around the app: Expo's own, plus "light unless the app's switch says dark"
plugins/with-light-only.js    # Android: stops phones forcing their own dark mode on the app
```

---
Developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in).
