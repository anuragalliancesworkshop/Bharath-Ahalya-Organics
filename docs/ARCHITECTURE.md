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
                                   └──────────────────────────────┘
```

Shared brand colours and farm facts live in `packages/brand`.

## 1. Landing site (live)

- **Astro, static output**, hosted on Vercel's free plan.

## 2. Ordering app (built, not yet published)

- **Expo SDK 58 + Expo Router** in `apps/mobile`. The same code builds the Android app and a web version.
- **Accounts:** sign in with a mobile number only (no email, password or SMS); admins add a password of their own. A profile row (name, phone, address) is created automatically on sign-up. Customers can delete their account in the app, as Google Play requires.
- **Shop and cart:** category tiles, then every product with prices and an ⓘ description (a tile shows just its category). Prices appear only there: the cart, checkout and orders show quantities. The cart is kept on the device with per-product quantity steps (0.5 kg, 1 bunch…).
- **Place order:** the customer picks a delivery area (fee per area) and either the usual delivery or a day and time slot (flat fee). The database checks the order and rebuilds its items, prices and fee before saving it to `orders`. Customers follow its status in *My orders*.
- **Farm tab (admins):** all open orders with customer details and tap-to-call, and status updates. Admins also manage products, categories, delivery fees, contact details and other admins.

Details: [`apps/mobile/README.md`](../apps/mobile/README.md).

## 3. Supabase (live)

One free project in Mumbai (`ap-south-1`), the region closest to the farm and its customers. The app, its Android build and the landing site all find it through [`packages/brand/src/backend.ts`](../packages/brand/src/backend.ts) (URL + publishable key, public by design).

See [`supabase/README.md`](../supabase/README.md) for setup and [`supabase/schema.sql`](../supabase/schema.sql) for the full schema and security rules.

## Why one repo

- Brand, contact details and product data are defined once and shared.
- Each piece deploys independently: the landing site keeps running untouched while the app is built.
