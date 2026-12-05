# apps/mobile: Ahalya Organics app

Android app (and web version) built with **Expo SDK 58 + Expo Router**. It talks directly to Supabase; there is no separate backend.

## What it does

| Screen | For | What |
|---|---|---|
| Sign in / Create account | Everyone | Email + password (Supabase Auth). Name and mobile are saved to the profile on sign-up |
| Shop | Customers | Products from Supabase, category filters, + / − in each product's step (0.5 kg, 1 bunch…), out-of-stock items greyed |
| Cart | Customers | Kept on the phone; prices and stock re-synced with the server |
| Checkout | Customers | Delivery details (remembered for next time), then **Place order**, which saves to `orders`. Pay on delivery, no online payment |
| My orders | Customers | Order history with **live** status (Supabase Realtime). Shows "Awaiting confirmation" until Bharath accepts; then a **Chat with Bharath on WhatsApp** button opens his chat with the order typed out |
| Account | Customers | Edit details, sign out, **delete account** (Google Play requirement) |
| Farm | Bharath only | **Orders:** new orders appear live; **Accept order**, then Start harvesting → Out for delivery → Mark delivered, or Cancel; tap-to-call. **Products:** stock on/off, prices. **Settings:** the WhatsApp number customers chat with |

## Order flow

```
Customer: Place order ──► "Awaiting confirmation"
Bharath:  Farm tab shows it instantly ──► Accept order
Customer: status flips to "Confirmed" instantly ──► "Chat with Bharath on WhatsApp"
```

The Farm tab only appears for accounts with `is_admin = true` (see [supabase/README.md](../../supabase/README.md)).

## Run it

From the repo root:

```bash
npm install
npm run app        # Expo dev server: scan the QR code with the free Expo Go app on an Android phone
npm run app:web    # same app in the browser at http://localhost:8081
```

Config lives in `apps/mobile/.env` (Supabase URL + publishable key; public values only).

## Deploy the web version (Vercel, free)

The web app is a separate Vercel project from the landing site. Its build settings live in [`vercel.json`](vercel.json): `expo export -p web` → `dist`, with every path served by `index.html` so refreshing `/orders` works.

One-time setup, in Vercel:

1. **Add New → Project**, then import this GitHub repo again (the landing site's project stays as it is).
2. **Project name:** `ahalyaorganics-app`. This gives the address `https://ahalyaorganics-app.vercel.app`, which the landing site's **Order Now** buttons link to. If you choose a different name, update `appUrl` in [`packages/brand/src/farm.ts`](../../packages/brand/src/farm.ts) to match.
3. **Root Directory:** `apps/mobile`. **Framework Preset:** Other (`vercel.json` supplies the build settings).
4. **Environment Variables:** the same two as `.env`. They're baked in at build time, and without them the app shows a blank page.
   - `EXPO_PUBLIC_SUPABASE_URL` = `https://fagihltvubqoaigltrbe.supabase.co`
   - `EXPO_PUBLIC_SUPABASE_KEY` = the **publishable** key (never the secret key)
5. **Deploy.** After that, every push to `main` redeploys it.

To use a real subdomain later (e.g. `app.ahalyaorganics.in`):
- Buy the domain. This costs money, so ask Anurag first.
- Add it under each project's **Settings → Domains** (free on Vercel).
- Change `appUrl` in `farm.ts` and `site` in `apps/landing/astro.config.mjs`.

## Publish to Google Play

Builds run on Expo's build service (EAS, free plan) using [`eas.json`](eas.json). That file includes the two public Supabase values because `.env` isn't uploaded to the build servers.

**Before submitting**
- Put a real contact email in `contact.email` in [`packages/brand/src/farm.ts`](../../packages/brand/src/farm.ts).
- Push, so the web app redeploys. The privacy and deletion pages show that email, and Google Play links to both pages:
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
   - App access: sign-in required. Give Google's reviewers a test customer login.
   - Ads: none.
   - Content rating questionnaire.
   - Target audience: adults.
   - Data safety:
     - Collected: name, email, phone number, address and purchase history.
     - Purpose: app functionality and account management.
     - Not shared with anyone; encrypted in transit.
     - Users can delete their data: give the deletion URL above.
4. **Testing → Closed testing:** upload the `.aab` and add testers. New personal developer accounts must keep at least 12 testers opted in for 14 days before they can apply for **Production** access (check Google's current rule).
5. **Production:** upload the same or a newer `.aab` and submit for review.

## Checks

```bash
npm run app:typecheck
npx expo-doctor          # from apps/mobile
```

## Code map

```
src/
├── app/                 # screens (Expo Router: every file is a route)
│   ├── _layout.tsx      # fonts, providers, signed-in / signed-out gating (Stack.Protected)
│   ├── sign-in.tsx, sign-up.tsx, checkout.tsx
│   ├── privacy.tsx, delete-account.tsx   # public pages (no sign-in), linked from Google Play
│   └── (tabs)/          # Shop (index), Cart, Orders, Farm (admin), Account
├── components/          # ui.tsx (buttons, inputs, stepper…), order-card.tsx, doc-page.tsx
├── lib/                 # supabase client, types, formatting, useProducts
├── providers/           # auth (session + profile), cart (persisted on device)
└── theme.ts             # brand colours + fonts (same palette as the landing site)
```

---
Developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in).
