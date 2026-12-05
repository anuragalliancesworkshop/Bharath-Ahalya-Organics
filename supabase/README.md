# Supabase setup

The backend for the Ahalya Organics app: database, customer accounts (email + password) and product photos. Free plan.

## Status

Live project: `fagihltvubqoaigltrbe` (free plan, region Sydney `ap-southeast-2`). Set up on 2026-12-05 with the Supabase CLI:
- `schema.sql` applied, with 12 sample products
- email confirmation turned off (`config.jsonc`)
- 12 end-to-end security checks passed: visitors can browse but not edit, sign-up is instant, customers see only their own data, nobody can make themselves admin, account deletion works

The app's public config is in `apps/mobile/.env` (URL + publishable key).

## Working with the CLI

The CLI runs through `npx` (no install needed), and this repo is already linked to the project.

```bash
npx supabase db query --remote -f supabase/schema.sql   # re-apply schema (safe to re-run)
npx supabase config diff                                # compare config.jsonc with the live project
npx supabase config push                                # apply config.jsonc changes
```

## One-time setup (for a new project)

1. Sign up at [supabase.com](https://supabase.com) and create a project:
   - Name: `ahalya-organics`
   - Region: **South Asia (Mumbai)**
   - Save the database password somewhere safe.
2. **SQL Editor → New query**, paste all of [`schema.sql`](schema.sql) and click **Run**. This creates the three tables, the security rules, the photo bucket and 12 sample products.
3. **Authentication → Sign In / Providers → Email**: keep Email enabled and turn **Confirm email** off, so sign-up works instantly without hitting the free plan's email limit.
4. **Project Settings → API**: copy the **Project URL** and the **anon public** key into the app's `.env` file. The anon key is safe to ship inside the app; the security rules decide what it can do.
   Never put the **service_role** key in the app.

## Tables

| Table | Who can read | Who can change |
|---|---|---|
| `products` | Everyone, even logged out | Admin only (Bharath) |
| `profiles` | The customer themselves, and admins | The customer (name, phone, address, area only) |
| `orders` | The customer themselves, and admins | Customers create; admins update the status |

## Everyday use for Bharath

- **Contact details** (WhatsApp, phone, email, location, Instagram): in the app, **Farm → Settings**. They're stored in the `app_settings` table. The landing site shows a change after its next deploy (Vercel → landing project → Deployments → Redeploy).
- **Add or edit products:** Table Editor → `products`. Set `available` to false for "Out of stock".
- **Add a photo:** Storage → `product-photos` → upload, then copy its public URL into the product's `photo_url`.
- **See orders:** Table Editor → `orders`, newest first.

## Make Bharath an admin

After he signs up in the app, run this in the SQL Editor (with his email):

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'his-email@example.com');
```

## Keep the free project awake

Free projects pause after 7 days with no activity. Once the app is live, a daily scheduled ping (a free GitHub Action) keeps it awake; it'll be set up with the app.

---
Developed & maintained by [Anurag Gurumurthy](https://anuraggurumurthy.in).
