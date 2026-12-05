# Ahalya Organics
#
**Farm to Family · Natural Farming · Honest Marketing**

The official home of Ahalya Organics, Bharath Puttaswamy's natural-farming startup. Food grown without chemicals, sold directly to families.

One repo, three products, built in phases:

| # | Product | Folder | Status | Hosting |
|---|---------|--------|--------|---------|
| 1 | **Landing website**: tells the farm's story, takes orders via WhatsApp | [`apps/landing`](apps/landing) | ✅ Built | Vercel (static, free tier) |
| 2 | **Ordering app**: accounts, browse produce, cart, place order via WhatsApp | [`apps/mobile`](apps/mobile) | 📝 Next | Google Play (Expo), web version on Vercel later |
| – | **Backend**: products, customers, orders, photos | [`supabase`](supabase) | ✅ Schema ready | Supabase free plan |

Shared code lives in [`packages/`](packages):

- [`packages/brand`](packages/brand): colours, fonts, fixed farm facts (name, farmer, app address) and the produce list.
- **Contact details** (WhatsApp, phone, email, location, Instagram) are not in the code. They live in the database, and any admin edits them in the app under **Farm → Settings**. The landing site shows a change after its next deploy.

```
.
├── apps/
│   ├── landing/        # 1. Astro static site → Vercel
│   └── mobile/         # 2. (next) Expo ordering app → Google Play
├── packages/
│   └── brand/          # shared tokens, farm facts, produce data
├── supabase/
│   └── schema.sql      # database tables, security rules, sample products
├── docs/
│   └── ARCHITECTURE.md # how the three pieces fit together
└── package.json        # npm workspaces root
```

## Run the landing site locally

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs apps/landing/dist
```

## Deploy the landing site to Vercel

1. Push this repo to GitHub.
2. In Vercel, go to **Add New → Project** and import the repo.
3. Set **Root Directory** to `apps/landing`. Vercel auto-detects Astro, so leave the build settings as they are.
4. Deploy. Every push to `main` redeploys automatically.
5. Optional: add a custom domain (e.g. `ahalyaorganics.in`) under **Settings → Domains**, then update `site` in [`apps/landing/astro.config.mjs`](apps/landing/astro.config.mjs).

The site is pure static HTML/CSS served from Vercel's CDN, with no server to keep alive and nothing that sleeps. It stays up 24/7 on the free Hobby plan.

## Credits

Designed, developed and maintained by **[Anurag Gurumurthy](https://anuraggurumurthy.in)**.
For changes, new features or support, get in touch at [anuraggurumurthy.in](https://anuraggurumurthy.in).

## Before going live: things only Bharath can fill in

Search the repo for `TODO`. The main ones:

- [`packages/brand/src/produce.ts`](packages/brand/src/produce.ts): what actually grows, and in which season
- [`apps/landing/src/components/Farmer.astro`](apps/landing/src/components/Farmer.astro): a real photo of Bharath, and confirm the story and quote are in his words
- [`apps/landing/src/components/Journey.astro`](apps/landing/src/components/Journey.astro): confirm the delivery timings match reality
