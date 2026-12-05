# Architecture

> Ahalya Organics · designed, developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in)

Everything runs on free plans. There is one app and one database: the app talks to Supabase directly, with no separate backend. There are no online payments; customers pay Bharath on delivery.

## The pieces

```
 ┌──────────────────────┐        ┌──────────────────────────────────┐
 │ 1. apps/landing      │        │ 2. apps/mobile                   │
 │ Astro, static        │        │ Expo (React Native)              │
 │ Vercel CDN           │        │ Android app → Google Play        │
 │ the farm's story     │        │ (+ web version on Vercel later)  │
 └──────────────────────┘        └────────────────┬─────────────────┘
                                                  │ sign in · browse · order
                                                  ▼
                                   ┌──────────────────────────────┐
                                   │ supabase/                    │
                                   │ auth (email + password)      │
                                   │ products · profiles · orders │
                                   │ product-photos bucket        │
                                   └──────────────────────────────┘
```

Shared brand colours and farm facts live in `packages/brand`.

## 1. Landing site (live)

- **Astro, static output**, hosted on Vercel's free plan.

## 2. Ordering app (built, not yet published)

- **Expo SDK 58 + Expo Router** in `apps/mobile`. The same code builds the Android app and a web version.
- **Accounts:** Supabase email + password. A profile row (name, phone, address) is created automatically on sign-up. Customers can delete their account in the app, as Google Play requires.
- **Shop and cart:** products read from Supabase; the cart is kept on the phone with per-product quantity steps (0.5 kg, 1 bunch…).
- **Place order:** saved to the `orders` table. Customers follow its status in *My orders*.
- **Farm tab (Bharath only):** all open orders with customer details and tap-to-call, status updates, stock toggles and price edits.

Details: [`apps/mobile/README.md`](../apps/mobile/README.md).

## 3. Supabase (live)

See [`supabase/README.md`](../supabase/README.md) for setup and [`supabase/schema.sql`](../supabase/schema.sql) for the full schema and security rules.

## Why one repo

- Brand, contact details and product data are defined once and shared.
- Each piece deploys independently: the landing site keeps running untouched while the app is built.
