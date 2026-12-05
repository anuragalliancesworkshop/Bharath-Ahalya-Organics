# Architecture

> Ahalya Organics · designed, developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in)

## The three pieces

```
                ┌──────────────────────────┐
                │   packages/brand         │  colours · farm facts · produce list
                └────────────┬─────────────┘
          ┌──────────────────┼──────────────────────┐
          ▼                  ▼                      ▼
 ┌─────────────────┐ ┌──────────────────┐ ┌───────────────────┐
 │ 1. apps/landing │ │ 2. apps/web      │ │ 3. apps/mobile    │
 │ Astro, static   │ │ Next.js          │ │ Capacitor shell   │
 │ Vercel CDN      │ │ Vercel functions │ │ around apps/web   │
 └─────────────────┘ └────────┬─────────┘ └─────────┬─────────┘
                              │                     │
                              ▼                     ▼
                     ┌────────────────────────────────────┐
                     │ Supabase: Postgres + Auth + Storage│
                     └────────────────────────────────────┘
```

## 1. Landing site (built)

- **Astro, static output.** Zero JavaScript framework shipped; a few small inline scripts handle animation.
- Ordering is via WhatsApp deep links (`wa.me`) until piece 2 exists, so the site works for customers from day one.
- Hosted on Vercel's free plan. Static files never go down or cold-start.

## 2. Web ordering app (next phase)

**Vercel can run an app with a database.** Vercel hosts the code (pages + API routes as serverless functions), and the database lives with a managed provider that Vercel connects to. The recommended setup:

- **Next.js** on Vercel at e.g. `shop.ahalyaorganics.in` (or `/shop` on the same domain).
- **Supabase** (free tier) for:
  - Postgres tables: `products`, `orders`, `order_items`, `customers`, `harvest_slots`
  - Auth: phone OTP login, which suits Indian customers better than passwords
  - Storage: product photos that Bharath uploads from his phone
- **Razorpay** for UPI/card payments, or start with cash on delivery.
- A simple `/admin` area so Bharath can mark what's harvest-ready and see today's orders.
- `packages/brand/src/produce.ts` becomes the seed data for the `products` table.

## 3. Mobile app (after the web app)

The cheapest path to an APK that reuses everything from piece 2:

- **Capacitor** wraps the web app in a native Android shell, producing a real APK / Play Store bundle.
- The same code, the same Supabase backend and the same features ship to both web and Android, with one codebase to maintain.
- Native extras when needed: push notifications ("your greens were harvested!"), camera for Bharath's admin uploads.
- If the app later needs a fully native feel, React Native / Expo is the upgrade path, still talking to the same Supabase backend.

## Why one repo

- Brand, contact details and product data are written once in `packages/` and shared.
- Each app deploys independently: the landing site keeps running untouched while the shop is being built.
