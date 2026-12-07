# Architecture

> Ahalya Organics · designed, developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in)

Everything runs on free plans. There is one app and one database: the app talks to Supabase directly, with no separate backend. There are no online payments; customers pay Bharath on delivery.

## The pieces

```
 ┌──────────────────────┐        ┌──────────────────────────────────┐
 │ 1. apps/landing      │        │ 2. apps/mobile                   │
 │ Astro, static        │        │ Expo (React Native)              │
 │ Vercel CDN           │        │ Android app → Google Play        │
 │ the farm's story     │        │ + web version on Vercel          │
 └──────────────────────┘        └────────────────┬─────────────────┘
                                                  │ sign in · browse · order
                                                  ▼
                                   ┌──────────────────────────────┐
                                   │ supabase/                    │
                                   │ auth (mobile number)         │
                                   │ categories · products        │
                                   │ profiles · orders            │
                                   │ delivery_zones · app_settings│
                                   │ territories                  │
                                   └──────────────────────────────┘
```

Shared brand colours, farm facts and the logo (vector, `packages/brand/logo`) live in `packages/brand`.

## 1. Landing site (live)

- **Astro, static output**, hosted on Vercel's free plan.
- **Read from the database when it's built:** the contact details (`app_settings`) and the produce list (`products` and `categories`, the same list the app shows). An admin's change appears on the site after its next deploy; if the database can't be read, the build fails on purpose and Vercel keeps the last good version live.
- **Neighbouring farmers:** the farmer section also has a tile each for two neighbouring farmers, which opens a card about them (website only). The footer's "WhatsApp Bharath" and "Call Bharath" buttons use Bharath's own number without showing it. Both come from `apps/landing/src/data/farmers.ts`.
- **Light, even on a phone in dark mode** (`color-scheme: only light`), which Chrome, Edge, Firefox and Safari respect. Samsung Internet and Mi Browser darken every page anyway, so for them only, while the phone is in dark mode, the site switches to its own night view (`src/styles/night.css`: deep greens, a moon and stars, lit windows), which they leave as it is.
- **The farm on Google Maps:** the farmer section links to the harvest place (`app_settings.harvest_map_url`), once that's set.

## 2. Ordering app (built, not yet published)

- **Expo SDK 58 + Expo Router** in `apps/mobile`. The same code builds the Android app and a web version.
- **Accounts:** sign in with a mobile number only (no email, password or SMS); admins add a password of their own. A profile row (name, phone, pin code, later the address) is created automatically on sign-up. The pin code is required; a Google Maps link to the customer's home is optional (pasted in, never read from the phone). Customers can delete their account in the app, as Google Play requires.
- **Look:** light by default, whatever the phone's setting; the Account tab has a switch for the app's own dark mode, remembered on the device.
- **Shop and cart:** category tiles, then every product with prices and an ⓘ with three bullet points (a tile shows just its category). Products an admin has hidden (out of season) aren't shown, and the database won't take orders for them. Prices appear only there: the cart, checkout and orders show quantities. The cart is kept on the device, in quantity steps fixed by the unit (250 g, 1 bunch…).
- **Place order:** the customer must pick a delivery area (fee per area) and either the usual delivery or a day and time slot (each area has a fee for each). The database checks the order and rebuilds its items, prices and fee before saving it to `orders`. Customers follow its status in *My orders*.
- **Farm tab (admins):** all open orders with customer details, tap-to-call and the customer's home on Google Maps, and status updates. While harvesting, part of an order can be kept for a later delivery: the customer sees what's coming today and later, and it stays one order (partly delivered until the rest arrives). Admins also manage products, categories, delivery fees, contact details and other admins. **Users** groups every account into territories by pin code, and lets an admin create an account (and its first order) for someone met in person, without signing out.

Details: [`apps/mobile/README.md`](../apps/mobile/README.md).

## 3. Supabase (live)

One free project in Mumbai (`ap-south-1`), the region closest to the farm and its customers. The app, its Android build and the landing site all find it through [`packages/brand/src/backend.ts`](../packages/brand/src/backend.ts) (URL + publishable key, public by design).

See [`supabase/README.md`](../supabase/README.md) for setup and [`supabase/schema.sql`](../supabase/schema.sql) for the full schema and security rules.

## Why one repo

- Brand, contact details and product data are defined once and shared.
- Each piece deploys independently: the landing site keeps running untouched while the app is built.
